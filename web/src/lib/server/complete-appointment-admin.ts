import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type Firestore,
  type Transaction
} from "firebase-admin/firestore";
import { planServiceConsumption } from "@/lib/magazzino/inventory";
import { planPackageSessionDeduction } from "@/lib/packages/treatment-packages";

/**
 * Completamento appuntamento lato Admin SDK, condiviso tra API dipendente
 * (team-api) e sync desktop titolare (desktop-sync).
 *
 * Idempotente: seduta pacchetto, scarico magazzino ricetta e contatori
 * cliente vengono applicati una sola volta, protetti da
 * `packageSessionDeductedAt` / `stockDeductedAt` e dallo stato precedente.
 * Va eseguito dentro una transazione Firestore: legge servizio, cliente,
 * pacchetto e prodotti, scrive movimenti/prodotti/pacchetto/cliente e
 * restituisce gli aggiornamenti da applicare al documento appuntamento
 * (il chiamante scrive l'appuntamento, così il sync desktop può unire
 * nello stesso write i campi in arrivo).
 */

export class CompleteAppointmentError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "CompleteAppointmentError";
  }
}

export type AppointmentCompletionResult = {
  alreadyCompleted: boolean;
  packageRemainingAfter: number | null;
  /** Campi da scrivere sull'appuntamento (vuoto se già completato). */
  appointmentUpdates: Record<string, unknown>;
};

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value) {
    return (value as { toDate: () => Date }).toDate();
  }
  return new Date(String(value));
}

/** True se il completamento è già stato applicato per intero. */
export function isAppointmentCompletionApplied(data: Record<string, unknown>): boolean {
  return Boolean(
    data.status === "Completato" &&
      data.stockDeductedAt &&
      (!data.packageId || data.packageSessionDeductedAt)
  );
}

export async function applyAppointmentCompletionInTransaction(input: {
  db: Firestore;
  transaction: Transaction;
  ownerUid: string;
  appointmentId: string;
  /** Dati effettivi dell'appuntamento (esistenti uniti a quelli in arrivo). */
  data: Record<string, unknown>;
  /** Stato prima di questo completamento: i contatori cliente si muovono solo se non era già "Completato". */
  previousStatus: unknown;
  /** Nome operatrice/titolare registrato sui movimenti di magazzino. */
  operatorName: string;
  /** Se undefined preserva `completedByOperatorId` esistente. */
  completedByOperatorId?: string | null;
  /** Messaggi d'errore rivolti alla dipendente ("avvisa la titolare"). */
  employeeWording?: boolean;
}): Promise<AppointmentCompletionResult> {
  const { db, transaction, ownerUid, appointmentId, data } = input;
  const suffix = input.employeeWording ? ": avvisa la titolare." : ".";
  if (isAppointmentCompletionApplied(data)) {
    return {
      alreadyCompleted: true,
      packageRemainingAfter: (data.packageRemainingAfter as number) ?? null,
      appointmentUpdates: {}
    };
  }

  const now = FieldValue.serverTimestamp();
  const serviceRef = data.serviceId
    ? db.doc(`novabeautyUsers/${ownerUid}/services/${data.serviceId}`)
    : null;
  const clientRef = data.clientId
    ? db.doc(`novabeautyUsers/${ownerUid}/clients/${data.clientId}`)
    : null;
  const packageRef = data.packageId
    ? db.doc(`novabeautyUsers/${ownerUid}/treatmentPackages/${data.packageId}`)
    : null;
  const [serviceSnapshot, clientSnapshot, packageSnapshot] = await Promise.all([
    serviceRef ? transaction.get(serviceRef) : Promise.resolve(null),
    clientRef ? transaction.get(clientRef) : Promise.resolve(null),
    packageRef ? transaction.get(packageRef) : Promise.resolve(null)
  ]);
  const treatmentPackage = packageSnapshot?.exists ? packageSnapshot.data() : null;
  if (data.packageId && !treatmentPackage) {
    throw new CompleteAppointmentError(409, `Pacchetto collegato non trovato${suffix}`);
  }
  const appointmentDate = toDate(data.date);
  let packagePlan = null;
  if (treatmentPackage && !data.packageSessionDeductedAt) {
    try {
      packagePlan = planPackageSessionDeduction(
        treatmentPackage as never,
        String(data.clientId ?? ""),
        appointmentDate
      );
    } catch (error) {
      throw new CompleteAppointmentError(
        409,
        error instanceof Error ? error.message : "Pacchetto non utilizzabile."
      );
    }
  }
  const consumptions = data.stockDeductedAt
    ? []
    : ((serviceSnapshot?.exists ? serviceSnapshot.data()?.consumptions : []) ?? []);
  const productRefs: DocumentReference[] = consumptions.map((item: { productId: string }) =>
    db.doc(`novabeautyUsers/${ownerUid}/products/${item.productId}`)
  );
  const productSnapshots = await Promise.all(productRefs.map((ref) => transaction.get(ref)));
  const products = productSnapshots.flatMap((snapshot, index) =>
    snapshot.exists
      ? [
          {
            id: consumptions[index].productId,
            ...(snapshot.data() as Record<string, unknown>),
            minimumQuantity: (snapshot.data()?.minimumQuantity as number) ?? 0,
            supplierName: (snapshot.data()?.supplierNameSnapshot as string) ?? null
          }
        ]
      : []
  );
  const missing = consumptions.filter(
    (item: { productId: string }) => !products.some((product) => product.id === item.productId)
  );
  if (missing.length) {
    throw new CompleteAppointmentError(409, `Prodotto collegato non trovato${suffix}`);
  }
  const plan = planServiceConsumption(consumptions, products as never);
  if (!plan.ok) {
    const details = plan.shortages
      .map((item) => `${item.product.name}: servono ${item.required}, disponibili ${item.available}`)
      .join("; ");
    throw new CompleteAppointmentError(409, `Giacenza insufficiente. ${details}.`);
  }

  for (const line of plan.lines) {
    const productRef = db.doc(`novabeautyUsers/${ownerUid}/products/${line.product.id}`);
    const quantityAfter = Math.round((line.product.quantity - line.quantity) * 1000) / 1000;
    transaction.update(productRef, { quantity: quantityAfter, updatedAt: now });
    const movementRef = db.collection(`novabeautyUsers/${ownerUid}/stockMovements`).doc();
    transaction.set(movementRef, {
      ownerId: ownerUid,
      syncId: movementRef.id,
      type: "consumo_servizio",
      date: Timestamp.now(),
      productId: line.product.id,
      productNameSnapshot: line.product.name,
      quantity: line.quantity,
      quantityBefore: line.product.quantity,
      quantityAfter,
      unit: line.unit,
      reason: `Consumo per ${data.serviceName}`,
      referenceId: appointmentId,
      operatorName: input.operatorName,
      notes: `Costo prodotti ${line.totalCost.toFixed(2)} EUR`,
      createdAt: now,
      updatedAt: now
    });
  }
  if (packageRef && packagePlan) {
    transaction.update(packageRef, {
      usedSessions: packagePlan.usedSessions,
      remainingSessions: packagePlan.remainingAfter,
      status: packagePlan.remainingAfter <= 0 ? "exhausted" : "active",
      updatedAt: now
    });
  }
  if (clientRef && clientSnapshot?.exists && input.previousStatus !== "Completato") {
    const client = clientSnapshot.data() as Record<string, unknown>;
    transaction.update(clientRef, {
      appointmentsCount: ((client.appointmentsCount as number) ?? 0) + 1,
      totalSpent: ((client.totalSpent as number) ?? 0) + ((data.price as number) ?? 0),
      lastVisit: data.date,
      updatedAt: now
    });
  }

  const packageRemainingAfter = packagePlan
    ? packagePlan.remainingAfter
    : ((data.packageRemainingAfter as number) ?? null);
  return {
    alreadyCompleted: false,
    packageRemainingAfter,
    appointmentUpdates: {
      status: "Completato",
      completedByOperatorId:
        input.completedByOperatorId !== undefined
          ? input.completedByOperatorId
          : ((data.completedByOperatorId as string | null) ?? null),
      stockDeductedAt: data.stockDeductedAt ?? Timestamp.now(),
      productCostSnapshot: data.stockDeductedAt
        ? ((data.productCostSnapshot as number) ?? 0)
        : plan.totalCost,
      packageRemainingAfter,
      packageSessionDeductedAt:
        data.packageSessionDeductedAt ?? (packagePlan ? Timestamp.now() : null)
    }
  };
}

/**
 * Completamento dipendente: transazione con verifica assegnazione/stato,
 * stessa logica idempotente della titolare. Usato da team-api.
 */
export async function completeAppointmentAdmin(input: {
  db: Firestore;
  ownerUid: string;
  appointmentId: string;
  operatorId: string;
  operatorName: string;
}): Promise<{ alreadyCompleted: boolean; packageRemainingAfter: number | null }> {
  const { db, ownerUid, appointmentId, operatorId } = input;
  const appointmentRef = db.doc(`novabeautyUsers/${ownerUid}/appointments/${appointmentId}`);
  const result = await db.runTransaction(async (transaction) => {
    const fresh = await transaction.get(appointmentRef);
    if (!fresh.exists) throw new CompleteAppointmentError(404, "Appuntamento non trovato.");
    const data = fresh.data() as Record<string, unknown>;
    if (data.operatorId !== operatorId) {
      throw new CompleteAppointmentError(403, "Questo appuntamento non è assegnato a te.");
    }
    if (data.status === "Annullato") {
      throw new CompleteAppointmentError(409, "Non puoi completare un appuntamento annullato.");
    }
    const completion = await applyAppointmentCompletionInTransaction({
      db,
      transaction,
      ownerUid,
      appointmentId,
      data,
      previousStatus: data.status,
      operatorName: input.operatorName,
      completedByOperatorId: operatorId,
      employeeWording: true
    });
    if (!completion.alreadyCompleted) {
      transaction.update(appointmentRef, {
        ...completion.appointmentUpdates,
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    return completion;
  });
  return {
    alreadyCompleted: result.alreadyCompleted,
    packageRemainingAfter: result.packageRemainingAfter
  };
}
