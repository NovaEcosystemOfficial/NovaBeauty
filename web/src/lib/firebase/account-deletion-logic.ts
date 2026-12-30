/**
 * Logica pura per la cancellazione account v1.
 * Le sottocollezioni note sotto novabeautyUsers/{uid}: clients ha la
 * sottocollezione diario per cliente, gestita a parte.
 */
export const ACCOUNT_SUBCOLLECTIONS = [
  "profile",
  "settings",
  "clients",
  "services",
  "treatmentPackages",
  "appointments",
  "products",
  "suppliers",
  "stockMovements",
  "inventory",
  "notifications",
  "messagingTokens",
  "operators",
  "teamMemberships",
  "subscription",
  "reminderDeliveries"
] as const;

export const DELETE_CONFIRMATION_PHRASE = "ELIMINA";

export function isDeleteConfirmationValid(phrase: string): boolean {
  return phrase.trim().toUpperCase() === DELETE_CONFIRMATION_PHRASE;
}

type DiarioPhotoLike = { storagePath?: unknown };
type DiarioEntryLike = {
  photosBefore?: DiarioPhotoLike[];
  photosAfter?: DiarioPhotoLike[];
  photos?: DiarioPhotoLike[];
};

/** Estrae i path Storage delle foto diario, senza duplicati e solo del proprio utente. */
export function collectOwnDiarioStoragePaths(entries: DiarioEntryLike[], userId: string): string[] {
  const prefix = `apps/novabeauty/users/${userId}/`;
  const paths = new Set<string>();

  for (const entry of entries) {
    const photos = [...(entry.photosBefore ?? []), ...(entry.photosAfter ?? []), ...(entry.photos ?? [])];
    for (const photo of photos) {
      if (typeof photo.storagePath === "string" && photo.storagePath.startsWith(prefix)) {
        paths.add(photo.storagePath);
      }
    }
  }

  return [...paths];
}

export type DeletionStepResult = { step: string; ok: boolean; error?: string };

/** Riassume gli esiti: successo solo se ogni passaggio e' riuscito. */
export function summarizeDeletion(results: DeletionStepResult[]): {
  complete: boolean;
  failedSteps: string[];
} {
  const failedSteps = results.filter((result) => !result.ok).map((result) => result.step);
  return { complete: failedSteps.length === 0, failedSteps };
}
