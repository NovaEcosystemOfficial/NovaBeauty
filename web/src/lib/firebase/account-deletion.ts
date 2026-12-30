import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  type User
} from "firebase/auth";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  writeBatch,
  type DocumentReference
} from "firebase/firestore";
import { deleteObject, listAll, ref, type StorageReference } from "firebase/storage";
import { db, storage } from "./client";
import {
  ACCOUNT_SUBCOLLECTIONS,
  collectOwnDiarioStoragePaths,
  summarizeDeletion,
  type DeletionStepResult
} from "./account-deletion-logic";

export class AccountDeletionPartialError extends Error {
  failedSteps: string[];

  constructor(failedSteps: string[]) {
    super(
      `Cancellazione incompleta (${failedSteps.join(", ")}). ` +
        "L'account di accesso non e' stato eliminato: puoi riprovare."
    );
    this.name = "AccountDeletionPartialError";
    this.failedSteps = failedSteps;
  }
}

function errorMessage(error: unknown): string {
  const like = error as { code?: string; message?: string };
  return like.code ?? like.message ?? "errore sconosciuto";
}

async function deleteDocumentRefs(refs: DocumentReference[]) {
  for (let index = 0; index < refs.length; index += 400) {
    const batch = writeBatch(db);
    for (const refToDelete of refs.slice(index, index + 400)) {
      batch.delete(refToDelete);
    }
    await batch.commit();
  }
}

async function listStorageObjectsRecursively(
  folder: StorageReference,
  found: StorageReference[]
): Promise<void> {
  const listing = await listAll(folder);
  found.push(...listing.items);
  for (const prefix of listing.prefixes) {
    await listStorageObjectsRecursively(prefix, found);
  }
}

/**
 * Cancellazione completa account Beauty&Souls v1.
 * Ordine prudente: reautenticazione, foto Storage, documenti Firestore,
 * rimozione del solo flag apps.novabeauty da users/{uid} (Nova Core e
 * le altre app restano), infine delete Auth.
 * Se un passaggio fallisce, l'account Auth NON viene eliminato e viene
 * lanciato AccountDeletionPartialError: l'operazione e' idempotente e
 * puo' essere riprovata. Il successo viene dichiarato solo a fine completa.
 */
export async function deleteAccountAndData(user: User, password: string): Promise<void> {
  if (!user.email) {
    throw new Error("Account senza email: cancellazione non disponibile da qui. Contatta il supporto.");
  }

  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);

  const userId = user.uid;
  const results: DeletionStepResult[] = [];

  // 1) Raccogli i path foto diario prima di cancellare i documenti.
  let diarioPhotoPaths: string[] = [];
  try {
    const clientsSnapshot = await getDocs(collection(db, `novabeautyUsers/${userId}/clients`));
    const entries: Array<Record<string, unknown>> = [];
    for (const clientDoc of clientsSnapshot.docs) {
      const diarioSnapshot = await getDocs(
        collection(db, `novabeautyUsers/${userId}/clients/${clientDoc.id}/diario`)
      );
      for (const entryDoc of diarioSnapshot.docs) {
        entries.push(entryDoc.data());
      }
    }
    diarioPhotoPaths = collectOwnDiarioStoragePaths(entries, userId);
    results.push({ step: "lettura diario", ok: true });
  } catch (error) {
    results.push({ step: "lettura diario", ok: false, error: errorMessage(error) });
  }

  // 2) File Storage: foto note dal diario + scansione della cartella utente.
  try {
    const objects = new Map<string, StorageReference>();
    for (const path of diarioPhotoPaths) {
      objects.set(path, ref(storage, path));
    }
    try {
      const listed: StorageReference[] = [];
      await listStorageObjectsRecursively(ref(storage, `apps/novabeauty/users/${userId}`), listed);
      for (const item of listed) {
        objects.set(item.fullPath, item);
      }
    } catch (listError) {
      // Se la cartella non esiste, listAll puo' fallire: le foto note
      // dal diario restano comunque da eliminare sotto.
      const code = (listError as { code?: string }).code ?? "";
      if (!code.includes("object-not-found") && objects.size === 0) {
        throw listError;
      }
    }

    const deletions = await Promise.allSettled(
      [...objects.values()].map((objectRef) => deleteObject(objectRef))
    );
    const failures = deletions.filter(
      (result) =>
        result.status === "rejected" &&
        !String((result.reason as { code?: string })?.code ?? "").includes("object-not-found")
    );
    if (failures.length > 0) {
      throw new Error(`${failures.length} file Storage non eliminati`);
    }
    results.push({ step: "file Storage", ok: true });
  } catch (error) {
    results.push({ step: "file Storage", ok: false, error: errorMessage(error) });
  }

  // 3) Documenti Firestore: diario per cliente, sottocollezioni, radice.
  try {
    const clientsSnapshot = await getDocs(collection(db, `novabeautyUsers/${userId}/clients`));
    for (const clientDoc of clientsSnapshot.docs) {
      const diarioSnapshot = await getDocs(
        collection(db, `novabeautyUsers/${userId}/clients/${clientDoc.id}/diario`)
      );
      await deleteDocumentRefs(diarioSnapshot.docs.map((entryDoc) => entryDoc.ref));
    }

    for (const subcollection of ACCOUNT_SUBCOLLECTIONS) {
      const snapshot = await getDocs(collection(db, `novabeautyUsers/${userId}/${subcollection}`));
      await deleteDocumentRefs(snapshot.docs.map((document) => document.ref));
    }

    await deleteDocumentRefs([doc(db, `novabeautyUsers/${userId}`)]);
    results.push({ step: "dati Firestore", ok: true });
  } catch (error) {
    results.push({ step: "dati Firestore", ok: false, error: errorMessage(error) });
  }

  // 4) Solo il flag Beauty&Souls da users/{uid}: Nova Core resta intatto.
  try {
    const coreRef = doc(db, `users/${userId}`);
    const coreSnapshot = await getDoc(coreRef);
    if (coreSnapshot.exists()) {
      await updateDoc(coreRef, { "apps.novabeauty": deleteField() });
    }
    results.push({ step: "flag Nova Core", ok: true });
  } catch (error) {
    results.push({ step: "flag Nova Core", ok: false, error: errorMessage(error) });
  }

  const summary = summarizeDeletion(results);
  if (!summary.complete) {
    throw new AccountDeletionPartialError(summary.failedSteps);
  }

  // 5) Solo alla fine, con dati gia' rimossi: account Auth.
  await deleteUser(user);
}
