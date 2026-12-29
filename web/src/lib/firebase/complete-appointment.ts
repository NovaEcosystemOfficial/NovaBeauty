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
  stockMovementsPath
} from "@/lib/firebase/paths";
import { planServiceConsumption } from "@/lib/magazzino/inventory";
import type {
  AppointmentDocument,
  ClientDocument,
  MagazzinoProductDocument,
  ServiceDocument
} from "@/types/firestore";

/**
 * Completa un appuntamento e scarica la ricetta prodotti in un'unica
 * transazione Firestore. stockDeductedAt rende l'operazione idempotente:
 * una seconda chiamata su un appuntamento già completato non scarica di nuovo.
 * Non collaudata contro Firebase reale in questa iterazione.
 */
export async function completeAppointmentWithStock(userId: string, appointmentId: string) {
  const appointmentRef = doc(db, appointmentsPath(userId), appointmentId);
  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentRef);
    if (!appointmentSnapshot.exists()) throw new Error("Appuntamento non trovato.");
    const appointment = appointmentSnapshot.data() as AppointmentDocument;
    if (appointment.status === "Completato" && appointment.stockDeductedAt) {
      return { alreadyCompleted: true, productCost: appointment.productCostSnapshot ?? 0 };
    }
    if (appointment.status === "Annullato") throw new Error("Non puoi completare un appuntamento annullato.");

    const serviceRef = appointment.serviceId ? doc(db, servicesPath(userId), appointment.serviceId) : null;
    const clientRef = appointment.clientId ? doc(db, clientsPath(userId), appointment.clientId) : null;
    const [serviceSnapshot, clientSnapshot] = await Promise.all([
      serviceRef ? transaction.get(serviceRef) : Promise.resolve(null),
      clientRef ? transaction.get(clientRef) : Promise.resolve(null)
    ]);
    const service = serviceSnapshot?.exists() ? (serviceSnapshot.data() as ServiceDocument) : null;
    const consumptions = service?.consumptions ?? [];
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

    transaction.update(appointmentRef, {
      status: "Completato",
      stockDeductedAt: Timestamp.now(),
      productCostSnapshot: plan.totalCost,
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
    return { alreadyCompleted: false, productCost: plan.totalCost };
  });
}
