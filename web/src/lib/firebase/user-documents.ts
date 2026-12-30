import type { User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./client";
import { missingBootstrapFields, novabeautyAppFlagUpdate } from "./bootstrap-logic";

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
}
