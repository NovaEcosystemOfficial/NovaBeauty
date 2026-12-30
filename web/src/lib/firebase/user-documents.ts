import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch
} from "firebase/firestore";
import {
  DEFAULT_SERVICES,
  defaultServiceDocId,
  shouldSeedDefaultServices
} from "@/lib/services/default-services";
import { db } from "./client";
import { missingBootstrapFields, novabeautyAppFlagUpdate } from "./bootstrap-logic";
import { servicesPath, settingsPath } from "./paths";

export class BootstrapWriteError extends Error {
  code: string;
  path: string;

  constructor(path: string, error: unknown) {
    const firebaseLikeError = error as { code?: string; message?: string };
    const code = firebaseLikeError.code ?? "unknown";
    const message = firebaseLikeError.message ?? "Errore sconosciuto";

    super(`Firestore bootstrap failed at ${path}: ${code} - ${message}`);
    this.name = "BootstrapWriteError";
    this.code = code;
    this.path = path;
    this.cause = error;
  }
}

export type BootstrapOptions = {
  /** Timestamp ISO del consenso privacy/termini dato in registrazione. */
  legalConsentAcceptedAt?: string;
};

/**
 * Bootstrap idempotente: sicuro da eseguire a ogni login.
 * Crea i documenti mancanti e completa i campi assenti senza
 * sovrascrivere dati, flag Nova Core o impostazioni esistenti.
 * Serve anche agli account Auth preesistenti (es. creati da iOS o da
 * un'altra app Nova) che entrano per la prima volta nella PWA.
 */
export async function createUserBootstrapDocuments(user: User, options: BootstrapOptions = {}) {
  const timestamp = serverTimestamp();
  const email = user.email ?? "";
  const displayName = user.displayName ?? "";

  const documents: Array<{ path: string; defaults: Record<string, unknown> }> = [
    {
      path: `novabeautyUsers/${user.uid}`,
      defaults: {
        ownerId: user.uid,
        email,
        displayName,
        createdAt: timestamp,
        updatedAt: timestamp,
        onboardingCompleted: false
      }
    },
    {
      path: `novabeautyUsers/${user.uid}/profile/main`,
      defaults: {
        ownerId: user.uid,
        syncId: user.uid,
        email,
        displayName,
        businessName: displayName || "Beauty&Souls",
        phone: "",
        address: "",
        openingHours: "",
        description: "",
        businessType: "estetica",
        imageUrl: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        onboardingCompleted: false
      }
    },
    {
      path: `novabeautyUsers/${user.uid}/settings/main`,
      defaults: {
        ownerId: user.uid,
        email,
        displayName,
        theme: "estetica",
        locale: "it-IT",
        currency: "EUR",
        createdAt: timestamp,
        updatedAt: timestamp,
        onboardingCompleted: false,
        ...(options.legalConsentAcceptedAt
          ? {
              legalConsentAcceptedAt: options.legalConsentAcceptedAt,
              legalConsentVersion: "2026-12-30"
            }
          : {})
      }
    }
  ];

  // Documento Nova Core users/{uid}: completa i campi base mancanti e
  // attiva solo il flag novabeauty, preservando gli altri flag apps.
  const corePath = `users/${user.uid}`;
  try {
    const coreRef = doc(db, corePath);
    const coreSnapshot = await getDoc(coreRef);
    const coreExisting = coreSnapshot.exists() ? coreSnapshot.data() : null;
    const coreMissing = missingBootstrapFields(coreExisting, {
      email,
      displayName,
      createdAt: timestamp
    });
    const flagUpdate = novabeautyAppFlagUpdate(coreExisting);
    const coreUpdate = { ...coreMissing, ...(flagUpdate ?? {}) };

    if (Object.keys(coreUpdate).length > 0) {
      await setDoc(coreRef, { ...coreUpdate, updatedAt: timestamp }, { merge: true });
    }
  } catch (error) {
    throw new BootstrapWriteError(corePath, error);
  }

  for (const document of documents) {
    try {
      const ref = doc(db, document.path);
      const snapshot = await getDoc(ref);
      const existing = snapshot.exists() ? snapshot.data() : null;
      const missing = missingBootstrapFields(existing, document.defaults);

      if (Object.keys(missing).length > 0) {
        await setDoc(ref, missing, { merge: true });
      }
    } catch (error) {
      throw new BootstrapWriteError(document.path, error);
    }
  }

  try {
    await ensureDefaultServicesSeeded(user);
  } catch (error) {
    throw new BootstrapWriteError(servicesPath(user.uid), error);
  }
}

/**
 * Semina una sola volta i servizi estetici classici se il catalogo
 * e' vuoto e il flag non e' mai stato impostato. Copre anche gli
 * account esistenti creati prima di questa funzione: al prossimo
 * accesso trovano il catalogo pronto. Id documento deterministici:
 * login concorrenti non creano duplicati. Se la titolare cancella
 * i servizi, il flag impedisce di ricrearli a ogni login.
 */
export async function ensureDefaultServicesSeeded(user: User): Promise<number> {
  const settingsRef = doc(db, settingsPath(user.uid));
  const settingsSnapshot = await getDoc(settingsRef);
  const settings = settingsSnapshot.exists() ? settingsSnapshot.data() : null;

  if (settings?.defaultServicesSeededAt) {
    return 0;
  }

  const existing = await getDocs(query(collection(db, servicesPath(user.uid)), limit(1)));
  const timestamp = serverTimestamp();
  const batch = writeBatch(db);

  if (
    shouldSeedDefaultServices({
      defaultServicesSeededAt: settings?.defaultServicesSeededAt,
      existingServicesCount: existing.size
    })
  ) {
    for (const service of DEFAULT_SERVICES) {
      const serviceRef = doc(db, servicesPath(user.uid), defaultServiceDocId(service.slug));
      batch.set(serviceRef, {
        ownerId: user.uid,
        syncId: serviceRef.id,
        name: service.name,
        category: service.category,
        durationMinutes: service.durationMinutes,
        price: service.price,
        description: service.description,
        active: true,
        recallAfterDays: service.recallAfterDays,
        consumptions: [],
        source: "template",
        templateId: "beautysouls-classici",
        createdAt: timestamp,
        updatedAt: timestamp
      });
    }
  }

  // Il flag viene scritto nello stesso batch dei servizi: se la
  // creazione fallisce, il flag non resta impostato senza servizi.
  batch.set(
    settingsRef,
    { defaultServicesSeededAt: timestamp, updatedAt: timestamp },
    { merge: true }
  );
  await batch.commit();
  return shouldSeedDefaultServices({
    defaultServicesSeededAt: settings?.defaultServicesSeededAt,
    existingServicesCount: existing.size
  })
    ? DEFAULT_SERVICES.length
    : 0;
}
