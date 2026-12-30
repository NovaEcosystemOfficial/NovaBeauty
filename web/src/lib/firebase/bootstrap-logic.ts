/**
 * Logica pura per il bootstrap idempotente.
 * Restituisce solo i campi mancanti: i valori gia' presenti (inclusi
 * createdAt, onboardingCompleted e dati personalizzati) non vengono
 * mai sovrascritti da un login successivo.
 */
export function missingBootstrapFields(
  existing: Record<string, unknown> | null | undefined,
  defaults: Record<string, unknown>
): Record<string, unknown> {
  if (!existing) {
    return { ...defaults };
  }

  const missing: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (!(key in existing) || existing[key] === undefined) {
      missing[key] = value;
    }
  }
  return missing;
}

/**
 * Calcola l'aggiornamento del flag apps.novabeauty preservando gli
 * altri flag Nova Core. Restituisce null se il flag e' gia' attivo.
 */
export function novabeautyAppFlagUpdate(
  existing: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  const apps = existing?.apps;
  const appsRecord =
    apps && typeof apps === "object" && !Array.isArray(apps)
      ? (apps as Record<string, unknown>)
      : {};

  if (appsRecord.novabeauty === true) {
    return null;
  }

  return { apps: { ...appsRecord, novabeauty: true } };
}

/**
 * Il bootstrap deve girare anche quando Firebase ripristina una
 * sessione persistente dopo un ricaricamento (onAuthStateChanged),
 * non solo a login/registrazione espliciti. Una volta per uid e
 * per montaggio del provider: cambi account si', ripetizioni no.
 */
export function shouldRunBootstrapForSession(
  currentUid: string | null | undefined,
  lastBootstrappedUid: string | null | undefined
) {
  return Boolean(currentUid) && currentUid !== lastBootstrappedUid;
}
