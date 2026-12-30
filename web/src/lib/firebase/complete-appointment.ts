import {
  Timestamp,
  collection,
  doc,
  runTransaction,
  serverTimestamp
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  appointmentsPath,
  clientsPath,
  productsPath,
  servicesPath,
  stockMovementsPath,
  treatmentPackagesPath
} from "@/lib/firebase/paths";
import { planServiceConsumption } from "@/lib/magazzino/inventory";
import { planPackageSessionDeduction } from "@/lib/packages/treatment-packages";
import type {
  AppointmentDocument,
  ClientDocument,
  MagazzinoProductDocument,
  ServiceDocument,
  TreatmentPackageDocument
} from "@/types/firestore";

/**
 * Completa un appuntamento scaricando in un'unica transazione Firestore
 * la ricetta prodotti e, se collegata, una seduta del pacchetto cliente.
 * stockDeductedAt/packageSessionDeductedAt rendono l'operazione idempotente:
 * una seconda chiamata non scala di nuovo prodotti o seduta.
 */
export async function completeAppointmentWithStock(userId: string, appointmentId: string) {
  const appointmentRef = doc(db, appointmentsPath(userId), appointmentId);
  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentRef);
    if (!appointmentSnapshot.exists()) throw new Error("Appuntamento non trovato.");
    const appointment = appointmentSnapshot.data() as AppointmentDocument;
    if (
      appointment.status === "Completato" &&
      appointment.stockDeductedAt &&
      (!appointment.packageId || appointment.packageSessionDeductedAt)
    ) {
      return {
        alreadyCompleted: true,
        productCost: appointment.productCostSnapshot ?? 0,
        packageRemainingAfter: appointment.packageRemainingAfter ?? null
      };
    }
    if (appointment.status === "Annullato") throw new Error("Non puoi completare un appuntamento annullato.");

    const serviceRef = appointment.serviceId ? doc(db, servicesPath(userId), appointment.serviceId) : null;
    const clientRef = appointment.clientId ? doc(db, clientsPath(userId), appointment.clientId) : null;
    const packageRef = appointment.packageId
      ? doc(db, treatmentPackagesPath(userId), appointment.packageId)
      : null;
    const [serviceSnapshot, clientSnapshot, packageSnapshot] = await Promise.all([
      serviceRef ? transaction.get(serviceRef) : Promise.resolve(null),
      clientRef ? transaction.get(clientRef) : Promise.resolve(null),
      packageRef ? transaction.get(packageRef) : Promise.resolve(null)
    ]);
    const treatmentPackage = packageSnapshot?.exists()
      ? (packageSnapshot.data() as TreatmentPackageDocument)
      : null;
    if (appointment.packageId && !treatmentPackage) {
      throw new Error("Pacchetto collegato non trovato.");
    }
    const packagePlan =
      treatmentPackage && !appointment.packageSessionDeductedAt
        ? planPackageSessionDeduction(
            treatmentPackage,
            appointment.clientId,
            appointment.date.toDate()
          )
        : null;
    const service = serviceSnapshot?.exists() ? (serviceSnapshot.data() as ServiceDocument) : null;
    const consumptions = appointment.stockDeductedAt ? [] : service?.consumptions ?? [];
    const productRefs = consumptions.map((item) => doc(db, productsPath(userId), item.productId));
    const productSnapshots = await Promise.all(productRefs.map((ref) => transaction.get(ref)));
    const products = productSnapshots.flatMap((snapshot, index) =>
      snapshot.exists()
        ? [{
            id: consumptions[index].productId,
            ...(snapshot.data() as MagazzinoProductDocument),
            minimumQuantity: (snapshot.data() as MagazzinoProductDocument).minimumQuantity ?? 0,
            supplierName: (snapshot.data() as MagazzinoProductDocument).supplierNameSnapshot ?? null
          }]
        : []
    );
    const missing = consumptions.filter((item) => !products.some((product) => product.id === item.productId));
    if (missing.length) {
      throw new Error(`Prodotto collegato non trovato: ${missing.map((item) => item.productNameSnapshot || item.productId).join(", ")}.`);
    }
    const plan = planServiceConsumption(consumptions, products);
    if (!plan.ok) {
      const details = plan.shortages
        .map((item) => `${item.product.name}: servono ${item.required}, disponibili ${item.available}`)
        .join("; ");
      throw new Error(`Giacenza insufficiente. ${details}.`);
    }

    for (const line of plan.lines) {
      const productRef = doc(db, productsPath(userId), line.product.id);
      const quantityAfter = Math.round((line.product.quantity - line.quantity) * 1000) / 1000;
      transaction.update(productRef, { quantity: quantityAfter, updatedAt: serverTimestamp() });
      const movementRef = doc(collection(db, stockMovementsPath(userId)));
      transaction.set(movementRef, {
        ownerId: userId,
        syncId: movementRef.id,
        type: "consumo_servizio",
        date: Timestamp.now(),
        productId: line.product.id,
        productNameSnapshot: line.product.name,
        quantity: line.quantity,
        quantityBefore: line.product.quantity,
        quantityAfter,
        unit: line.unit,
        reason: `Consumo per ${appointment.serviceName}`,
        referenceId: appointmentId,
        operatorName: null,
        notes: `Costo prodotti ${line.totalCost.toFixed(2)} EUR`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    if (packageRef && treatmentPackage && packagePlan) {
      transaction.update(packageRef, {
        usedSessions: packagePlan.usedSessions,
        remainingSessions: packagePlan.remainingAfter,
        status: packagePlan.remainingAfter <= 0 ? "exhausted" : "active",
        updatedAt: serverTimestamp()
      });
    }

    transaction.update(appointmentRef, {
      status: "Completato",
      stockDeductedAt: appointment.stockDeductedAt ?? Timestamp.now(),
      productCostSnapshot: appointment.stockDeductedAt
        ? appointment.productCostSnapshot ?? 0
        : plan.totalCost,
      packageNameSnapshot: treatmentPackage?.name ?? appointment.packageNameSnapshot ?? null,
      packageRemainingAfter: packagePlan
        ? packagePlan.remainingAfter
        : appointment.packageRemainingAfter ?? null,
      packageSessionDeductedAt:
        appointment.packageSessionDeductedAt ?? (packagePlan ? Timestamp.now() : null),
      updatedAt: serverTimestamp()
    });

    if (clientRef && clientSnapshot?.exists() && appointment.status !== "Completato") {
      const client = clientSnapshot.data() as ClientDocument;
      transaction.update(clientRef, {
        appointmentsCount: (client.appointmentsCount ?? 0) + 1,
        totalSpent: (client.totalSpent ?? 0) + (appointment.price ?? 0),
        lastVisit: appointment.date,
        updatedAt: serverTimestamp()
      });
    }
    return {
      alreadyCompleted: false,
      productCost: appointment.stockDeductedAt ? appointment.productCostSnapshot ?? 0 : plan.totalCost,
      packageRemainingAfter: packagePlan
        ? packagePlan.remainingAfter
        : appointment.packageRemainingAfter ?? null
    };
  });
}
