import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { isTeamRole, isValidEmail, normalizeEmail } from "@/lib/team/team-membership";
import {
  applyAppointmentCompletionInTransaction,
  CompleteAppointmentError,
  isAppointmentCompletionApplied
} from "./complete-appointment-admin";
import { getAdminFirestore } from "./firebase-admin";

/**
 * Sync desktop titolare Beauty&Souls (contratto fissato col desktop).
 *
 * - L'uid è sempre quello del token Firebase verificato (verifyAccount in
 *   team-api, usato dalla route): il desktop legge/scrive solo il proprio
 *   namespace `novabeautyUsers/{uid}` tramite Admin SDK.
 * - GET restituisce profilo + collezioni con Timestamp serializzati ISO.
 * - POST applica i cambiamenti uno alla volta (in ordine), ognuno in
 *   transazione con controllo di conflitto su `baseUpdatedAt`: un errore
 *   o un conflitto su un cambiamento non blocca gli altri.
 * - Whitelist campi per entità dai tipi in `src/types/firestore.ts`;
 *   `ownerId`/`syncId`/`createdAt`/`updatedAt` sono gestiti dal server.
 * - Appuntamento con status "Completato": completamento idempotente in
 *   transazione (seduta pacchetto + scarico magazzino + contatori cliente
 *   una sola volta), logica condivisa con la dipendente.
 * - Operatori: mai cancellati dal desktop (delete = disattiva), membership
 *   e indice inviti preservati/aggiornati come in team-api.
 */

export const MAX_DESKTOP_CHANGES = 500;
const CONFLICT_TOLERANCE_MS = 1000;
const MAX_DOCUMENTS_PER_COLLECTION = 10_000;

const INVITE_INDEX = "beautysoulsOperatorInvites";
const MEMBERSHIP_INDEX = "beautysoulsMemberships";

export type DesktopEntity =
  | "clients"
  | "services"
  | "appointments"
  | "operators"
  | "packages"
  | "products"
  | "suppliers";

export const DESKTOP_ENTITY_COLLECTIONS: Record<DesktopEntity, string> = {
  clients: "clients",
  services: "services",
  appointments: "appointments",
  operators: "operators",
  packages: "treatmentPackages",
  products: "products",
  suppliers: "suppliers"
};

export const DESKTOP_ENTITIES = Object.keys(DESKTOP_ENTITY_COLLECTIONS) as DesktopEntity[];

export class DesktopSyncHttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "DesktopSyncHttpError";
  }
}

export class DesktopSyncValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DesktopSyncValidationError";
  }
}

export type DesktopChangeInput = {
  entity?: unknown;
  id?: unknown;
  op?: unknown;
  data?: unknown;
  baseUpdatedAt?: unknown;
};

export type DesktopChangeResult = {
  entity: string;
  id: string;
  status: "applied" | "conflict" | "error";
  serverUpdatedAt: string | null;
  serverData?: Record<string, unknown> | null;
  message?: string;
};

export type DesktopAccount = { uid: string; email: string };

/* ------------------------------------------------------------------ */
/* Validazione pura                                                    */
/* ------------------------------------------------------------------ */

export function isSafeDesktopId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 128 &&
    !value.includes("/") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value)
  );
}

export function isDesktopEntity(value: unknown): value is DesktopEntity {
  return typeof value === "string" && value in DESKTOP_ENTITY_COLLECTIONS;
}

/** Body POST: invalido (400) solo se struttura/limite sbagliati. */
export function validateDesktopChangesBody(body: unknown): DesktopChangeInput[] {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new DesktopSyncHttpError(400, "Body non valido: atteso un oggetto JSON.");
  }
  const changes = (body as Record<string, unknown>).changes;
  if (!Array.isArray(changes)) {
    throw new DesktopSyncHttpError(400, "Body non valido: manca l'elenco 'changes'.");
  }
  if (changes.length > MAX_DESKTOP_CHANGES) {
    throw new DesktopSyncHttpError(
      400,
      `Troppi cambiamenti in una richiesta: massimo ${MAX_DESKTOP_CHANGES}.`
    );
  }
  return changes as DesktopChangeInput[];
}

/** Config pubblica Firebase per il login desktop (Identity Toolkit REST). */
export function desktopPublicConfig(
  env: Record<string, string | undefined> = process.env
): { apiKey: string; authDomain: string; projectId: string } | null {
  const apiKey = env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? ""
  };
}

type FieldKind = "string" | "number" | "boolean" | "date" | "dateOnly" | "consumptions";
type FieldSpec = {
  kind: FieldKind;
  max?: number;
  nullable?: boolean;
  integer?: boolean;
  min?: number;
  maxValue?: number;
  enum?: readonly string[];
};

const str = (max = 500, nullable = false): FieldSpec => ({ kind: "string", max, nullable });
const num = (options: Partial<FieldSpec> = {}): FieldSpec => ({ kind: "number", ...options });
const bool: FieldSpec = { kind: "boolean" };
const date = (nullable = false): FieldSpec => ({ kind: "date", nullable });
const dateOnly: FieldSpec = { kind: "dateOnly", nullable: true };

export const APPOINTMENT_STATUSES = ["Prenotato", "Confermato", "Completato", "Annullato"] as const;

/**
 * Whitelist campi scrivibili dal desktop, dai tipi firestore.ts.
 * Esclusi di proposito (gestiti dal server): ownerId, syncId, createdAt,
 * updatedAt e, per gli appuntamenti, stockDeductedAt,
 * packageSessionDeductedAt, productCostSnapshot, packageRemainingAfter,
 * completedByOperatorId. Per gli operatori status/memberUid non sono
 * scrivibili: si preservano (vedi applyOperatorUpsert).
 */
const FIELD_SPECS: Record<DesktopEntity, Record<string, FieldSpec>> = {
  clients: {
    name: str(200),
    surname: str(200),
    phone: str(50),
    email: str(320),
    birthDate: dateOnly,
    notes: str(5000, true),
    allergies: str(2000, true),
    contraindications: str(2000, true),
    healthNotes: str(2000, true),
    preferences: str(2000, true),
    nextRecallDate: dateOnly,
    photoUrl: str(2000, true),
    lastVisit: date(true),
    appointmentsCount: num({ integer: true, min: 0, maxValue: 1_000_000 }),
    totalSpent: num({ min: 0, maxValue: 100_000_000 }),
    favorite: bool,
    source: { kind: "string", max: 20, enum: ["manual", "contacts", "vcard"] }
  },
  services: {
    name: str(200),
    category: str(200),
    price: num({ nullable: true, min: 0, maxValue: 1_000_000 }),
    durationMinutes: num({ nullable: true, integer: true, min: 0, maxValue: 1440 }),
    description: str(2000, true),
    active: bool,
    recallAfterDays: num({ nullable: true, integer: true, min: 0, maxValue: 3650 }),
    consumptions: { kind: "consumptions" },
    source: { kind: "string", max: 20, enum: ["manual", "template"] },
    templateId: str(128, true)
  },
  appointments: {
    date: date(),
    clientId: str(128),
    clientNameSnapshot: str(300),
    serviceName: str(300),
    serviceId: str(128, true),
    price: num({ min: 0, maxValue: 1_000_000 }),
    startTime: str(10),
    endTime: str(10),
    durationMinutes: num({ integer: true, min: 0, maxValue: 1440 }),
    notes: str(5000, true),
    status: { kind: "string", max: 20, enum: APPOINTMENT_STATUSES },
    reminderMinutes: num({ integer: true, min: 0, maxValue: 10_080 }),
    locationType: {
      kind: "string",
      max: 20,
      nullable: true,
      enum: ["centro", "studio", "domicilio"]
    },
    room: str(100, true),
    operatorId: str(128, true),
    operatorName: str(200, true),
    startedAt: date(true),
    startedByOperatorId: str(128, true),
    issueNote: str(1000, true),
    issueDelayMinutes: num({ nullable: true, integer: true, min: 0, maxValue: 1440 }),
    issueReportedAt: date(true),
    issueReportedByOperatorId: str(128, true),
    address: str(500, true),
    travelBufferMinutes: num({ nullable: true, integer: true, min: 0, maxValue: 1440 }),
    packageId: str(128, true),
    packageNameSnapshot: str(300, true),
    notificationIdentifier: str(200, true)
  },
  operators: {
    displayName: str(200),
    email: str(320, true),
    role: { kind: "string", max: 20, enum: ["admin", "operator", "viewer"] },
    phone: str(50, true),
    color: str(50, true),
    active: bool
  },
  packages: {
    clientId: str(128),
    clientNameSnapshot: str(300, true),
    serviceId: str(128),
    serviceNameSnapshot: str(300, true),
    name: str(300),
    totalSessions: num({ integer: true, min: 0, maxValue: 10_000 }),
    usedSessions: num({ integer: true, min: 0, maxValue: 10_000 }),
    remainingSessions: num({ integer: true, min: 0, maxValue: 10_000 }),
    status: { kind: "string", max: 20, enum: ["active", "exhausted", "expired"] },
    price: num({ min: 0, maxValue: 1_000_000 }),
    purchasedAt: date(),
    expiresAt: date(true),
    notes: str(5000, true)
  },
  products: {
    name: str(300),
    brand: str(200, true),
    category: str(200, true),
    supplierId: str(128, true),
    supplierNameSnapshot: str(300, true),
    quantity: num({ min: 0, maxValue: 10_000_000 }),
    minimumQuantity: num({ min: 0, maxValue: 10_000_000 }),
    minimumThreshold: num({ min: 0, maxValue: 10_000_000 }),
    targetQuantity: num({ nullable: true, min: 0, maxValue: 10_000_000 }),
    unit: str(30, true),
    purchasePrice: num({ nullable: true, min: 0, maxValue: 1_000_000 }),
    salePrice: num({ nullable: true, min: 0, maxValue: 1_000_000 }),
    batchNumber: str(100, true),
    expiryDate: dateOnly,
    internalCode: str(100, true),
    barcode: str(100, true),
    notes: str(5000, true),
    active: bool,
    supplierLink: str(2000)
  },
  suppliers: {
    name: str(300),
    phone: str(50, true),
    email: str(320, true),
    whatsapp: str(50, true),
    website: str(2000, true),
    catalogUrl: str(2000, true),
    address: str(500, true),
    notes: str(5000, true),
    active: bool
  }
};

/** Valori di default alla creazione, così la PWA non vede campi mancanti. */
const CREATE_DEFAULTS: Record<DesktopEntity, Record<string, unknown>> = {
  clients: {
    name: "", surname: "", phone: "", email: "", birthDate: null, notes: null,
    allergies: null, contraindications: null, healthNotes: null, preferences: null,
    nextRecallDate: null, photoUrl: null, lastVisit: null, appointmentsCount: 0,
    totalSpent: 0, favorite: false, source: "manual"
  },
  services: {
    name: "", category: "", price: null, durationMinutes: null, description: null,
    active: true, recallAfterDays: null, consumptions: [], source: "manual", templateId: null
  },
  appointments: {
    clientId: "", clientNameSnapshot: "", serviceName: "", serviceId: null, price: 0,
    startTime: "", endTime: "", durationMinutes: 0, notes: null, status: "Prenotato",
    reminderMinutes: 60, locationType: null, room: null, operatorId: null,
    operatorName: null, startedAt: null, startedByOperatorId: null, issueNote: null,
    issueDelayMinutes: null, issueReportedAt: null, issueReportedByOperatorId: null,
    address: null, travelBufferMinutes: null, packageId: null, packageNameSnapshot: null,
    notificationIdentifier: null
  },
  operators: {
    displayName: "", email: "", role: "operator", phone: null, color: null, active: true
  },
  packages: {
    clientId: "", clientNameSnapshot: null, serviceId: "", serviceNameSnapshot: null,
    name: "", totalSessions: 1, usedSessions: 0, remainingSessions: 1, status: "active",
    price: 0, expiresAt: null, notes: null
  },
  products: {
    name: "", brand: null, category: null, supplierId: null, supplierNameSnapshot: null,
    quantity: 0, minimumQuantity: 0, minimumThreshold: 0, targetQuantity: null, unit: null,
    purchasePrice: null, salePrice: null, batchNumber: null, expiryDate: null,
    internalCode: null, barcode: null, notes: null, active: true, supplierLink: ""
  },
  suppliers: {
    name: "", phone: null, email: null, whatsapp: null, website: null, catalogUrl: null,
    address: null, notes: null, active: true
  }
};

function parseDateValue(field: string, value: unknown): Date {
  if (typeof value === "number" && Number.isFinite(value)) {
    const fromEpoch = new Date(value);
    if (!Number.isNaN(fromEpoch.getTime())) return fromEpoch;
  }
  if (typeof value === "string" && value.trim()) {
    const text = value.trim();
    // Data senza ora: mezzogiorno UTC, così il giorno di calendario non
    // scivola in nessun fuso ragionevole.
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text)
      ? new Date(`${text}T12:00:00.000Z`)
      : new Date(text);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  throw new DesktopSyncValidationError(`Campo '${field}': data non valida.`);
}

function sanitizeConsumptions(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > 50) {
    throw new DesktopSyncValidationError("Campo 'consumptions': elenco non valido (max 50).");
  }
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new DesktopSyncValidationError("Campo 'consumptions': voce non valida.");
    }
    const record = item as Record<string, unknown>;
    if (!isSafeDesktopId(record.productId)) {
      throw new DesktopSyncValidationError("Campo 'consumptions': productId non valido.");
    }
    const quantity = record.quantity;
    if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
      throw new DesktopSyncValidationError("Campo 'consumptions': quantità non valida.");
    }
    const snapshot = record.productNameSnapshot;
    const unit = record.unit;
    return {
      productId: record.productId,
      productNameSnapshot:
        typeof snapshot === "string" ? snapshot.trim().slice(0, 300) : null,
      quantity,
      unit: typeof unit === "string" ? unit.trim().slice(0, 30) : null
    };
  });
}

function sanitizeField(field: string, spec: FieldSpec, value: unknown): unknown {
  if (value === null || value === undefined) {
    if (spec.nullable) return null;
    throw new DesktopSyncValidationError(`Campo '${field}': valore mancante.`);
  }
  switch (spec.kind) {
    case "string": {
      if (typeof value !== "string") {
        throw new DesktopSyncValidationError(`Campo '${field}': atteso testo.`);
      }
      const text = value.trim().slice(0, spec.max ?? 500);
      if (spec.enum && !spec.enum.includes(text)) {
        throw new DesktopSyncValidationError(
          `Campo '${field}': valore '${text}' non ammesso (${spec.enum.join(", ")}).`
        );
      }
      return text;
    }
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new DesktopSyncValidationError(`Campo '${field}': atteso un numero finito.`);
      }
      const number = spec.integer ? Math.round(value) : value;
      if (spec.min !== undefined && number < spec.min) {
        throw new DesktopSyncValidationError(`Campo '${field}': valore troppo piccolo.`);
      }
      if (spec.maxValue !== undefined && number > spec.maxValue) {
        throw new DesktopSyncValidationError(`Campo '${field}': valore troppo grande.`);
      }
      return number;
    }
    case "boolean": {
      if (typeof value !== "boolean") {
        throw new DesktopSyncValidationError(`Campo '${field}': atteso vero/falso.`);
      }
      return value;
    }
    case "date":
      return parseDateValue(field, value).toISOString();
    case "dateOnly": {
      if (typeof value === "string" && !value.trim()) return null;
      const parsed = parseDateValue(field, value);
      return parsed.toISOString().slice(0, 10);
    }
    case "consumptions":
      return sanitizeConsumptions(value);
  }
}

/**
 * Applica la whitelist a `data`: campi sconosciuti/gestiti dal server
 * ignorati, stringhe troncate, date normalizzate ISO. Solo i campi
 * presenti in input compaiono in output (semantica merge).
 */
export function sanitizeDesktopData(
  entity: DesktopEntity,
  data: unknown
): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new DesktopSyncValidationError("Campo 'data': atteso un oggetto con i campi da salvare.");
  }
  const input = { ...(data as Record<string, unknown>) };
  // Operatori: il desktop può mandare `name`, in PWA è `displayName`.
  if (entity === "operators" && input.displayName === undefined && input.name !== undefined) {
    input.displayName = input.name;
  }
  const specs = FIELD_SPECS[entity];
  const sanitized: Record<string, unknown> = {};
  for (const [field, spec] of Object.entries(specs)) {
    if (Object.prototype.hasOwnProperty.call(input, field) && input[field] !== undefined) {
      sanitized[field] = sanitizeField(field, spec, input[field]);
    }
  }

  if (entity === "operators" && typeof sanitized.email === "string") {
    sanitized.email = normalizeEmail(sanitized.email);
    if (sanitized.email && !isValidEmail(sanitized.email as string)) {
      throw new DesktopSyncValidationError("Campo 'email': email operatrice non valida.");
    }
  }
  if (entity === "packages") {
    const total = sanitized.totalSessions as number | undefined;
    const used = sanitized.usedSessions as number | undefined;
    const remaining = sanitized.remainingSessions as number | undefined;
    if (total !== undefined && used !== undefined && used > total) {
      throw new DesktopSyncValidationError("Pacchetto: sedute usate superiori alle totali.");
    }
    if (total !== undefined && remaining !== undefined && remaining > total) {
      throw new DesktopSyncValidationError("Pacchetto: sedute residue superiori alle totali.");
    }
    if (total !== undefined && used !== undefined && remaining === undefined) {
      sanitized.remainingSessions = Math.max(0, total - used);
    }
    if (total !== undefined && remaining !== undefined && used === undefined) {
      sanitized.usedSessions = Math.max(0, total - remaining);
    }
  }

  const requiredNameField =
    entity === "operators" ? "displayName" : entity === "appointments" ? "serviceName" : "name";
  if (
    entity !== "appointments" &&
    typeof sanitized[requiredNameField] === "string" &&
    !(sanitized[requiredNameField] as string).trim()
  ) {
    throw new DesktopSyncValidationError(`Campo '${requiredNameField}': nome obbligatorio.`);
  }
  return sanitized;
}

/** Controlli minimi alla creazione di un nuovo documento. */
export function validateDesktopCreate(
  entity: DesktopEntity,
  effective: Record<string, unknown>
): void {
  const name = entity === "operators" ? effective.displayName : effective.name;
  if (entity !== "appointments" && !(typeof name === "string" && name.trim())) {
    throw new DesktopSyncValidationError("Nome obbligatorio per creare il documento.");
  }
  if (entity === "appointments" && !effective.date) {
    throw new DesktopSyncValidationError("Appuntamento senza data: campo 'date' obbligatorio.");
  }
  if (entity === "packages") {
    if (!(typeof effective.clientId === "string" && effective.clientId.trim())) {
      throw new DesktopSyncValidationError("Pacchetto senza cliente: campo 'clientId' obbligatorio.");
    }
    if (!((effective.totalSessions as number) >= 1)) {
      throw new DesktopSyncValidationError("Pacchetto: almeno 1 seduta totale.");
    }
  }
}

/* ------------------------------------------------------------------ */
/* Serializzazione e confronto                                         */
/* ------------------------------------------------------------------ */

function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Timestamp) return value.toMillis();
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value === "object" && "toDate" in value) {
    const parsed = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function timestampToIso(value: unknown): string | null {
  const millis = toMillis(value);
  return millis === null ? null : new Date(millis).toISOString();
}

export function serializeDesktopValue(value: unknown): unknown {
  const millis =
    value instanceof Timestamp ||
    value instanceof Date ||
    (value !== null && typeof value === "object" && "toDate" in value)
      ? toMillis(value)
      : null;
  if (millis !== null) return new Date(millis).toISOString();
  if (Array.isArray(value)) return value.map(serializeDesktopValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        serializeDesktopValue(item)
      ])
    );
  }
  return value;
}

/** Documento Firestore -> JSON desktop: id + campi, Timestamp in ISO. */
export function serializeDesktopDocument(
  id: string,
  data: Record<string, unknown>,
  entity?: DesktopEntity
): Record<string, unknown> {
  const serialized = serializeDesktopValue(data) as Record<string, unknown>;
  delete serialized.id;
  const document: Record<string, unknown> = {
    id,
    ...serialized,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt)
  };
  if (entity === "operators") {
    // Alias comodi per il desktop, senza perdere i campi PWA.
    if (document.name === undefined) document.name = document.displayName ?? "";
    if (document.active === undefined) document.active = document.status !== "disabled";
  }
  return document;
}

function normalizeComparable(value: unknown): unknown {
  if (value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.map(normalizeComparable);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, normalizeComparable(item)])
    );
  }
  return value;
}

/**
 * True se i campi in arrivo coincidono già col documento server
 * (upsert idempotente). Campi assenti sul server valgono il default di
 * creazione; stringa vuota e null sono equivalenti; le date si
 * confrontano come istanti.
 */
export function isDesktopDataIdentical(
  entity: DesktopEntity,
  sanitized: Record<string, unknown>,
  existing: Record<string, unknown>
): boolean {
  const specs = FIELD_SPECS[entity];
  const defaults = CREATE_DEFAULTS[entity];
  for (const [field, incoming] of Object.entries(sanitized)) {
    let current: unknown = existing[field];
    if (current === undefined) {
      if (entity === "operators" && field === "active") current = existing.status !== "disabled";
      else if (entity === "operators" && field === "displayName") current = existing.name;
      else if (entity === "products" && field === "minimumQuantity") current = existing.minimumThreshold;
      else if (entity === "products" && field === "minimumThreshold") current = existing.minimumQuantity;
      else if (entity === "packages" && field === "remainingSessions" && typeof existing.totalSessions === "number") {
        current = Math.max(0, existing.totalSessions - ((existing.usedSessions as number) ?? 0));
      } else if (entity === "packages" && field === "usedSessions" && typeof existing.totalSessions === "number") {
        current =
          typeof existing.remainingSessions === "number"
            ? Math.max(0, existing.totalSessions - existing.remainingSessions)
            : existing.usedSessions;
      }
    }
    if (current === undefined) current = defaults[field] ?? null;

    if (specs[field]?.kind === "date") {
      if (toMillis(incoming) !== toMillis(current)) return false;
      continue;
    }
    if (field === "consumptions") {
      const normalizeList = (list: unknown) =>
        (Array.isArray(list) ? list : []).map((item) => {
          const record = (item ?? {}) as Record<string, unknown>;
          return normalizeComparable({
            productId: record.productId ?? null,
            productNameSnapshot: record.productNameSnapshot ?? null,
            quantity: record.quantity ?? null,
            unit: record.unit ?? null
          });
        });
      if (JSON.stringify(normalizeList(incoming)) !== JSON.stringify(normalizeList(current))) {
        return false;
      }
      continue;
    }
    if (JSON.stringify(normalizeComparable(incoming)) !== JSON.stringify(normalizeComparable(current))) {
      return false;
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Conflitti                                                           */
/* ------------------------------------------------------------------ */

export function parseBaseUpdatedAt(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || Number.isNaN(new Date(value).getTime())) {
    throw new DesktopSyncValidationError("Campo 'baseUpdatedAt': data ISO o null attesi.");
  }
  return new Date(value);
}

function withinTolerance(a: number, b: number): boolean {
  return Math.abs(a - b) <= CONFLICT_TOLERANCE_MS;
}

export type DesktopDecision = "apply" | "conflict" | "noop";

/**
 * Regole di conflitto upsert: dati identici = noop idempotente; documento
 * esistente con dati diversi e base assente/diversa (oltre 1s) =
 * conflitto; base valorizzata ma documento sparito (cancellato sul
 * server) = conflitto con serverData null.
 */
export function decideDesktopUpsert(input: {
  exists: boolean;
  identical: boolean;
  baseUpdatedAt: Date | null;
  serverUpdatedAt: unknown;
}): DesktopDecision {
  if (!input.exists) return input.baseUpdatedAt ? "conflict" : "apply";
  if (input.identical) return "noop";
  if (!input.baseUpdatedAt) return "conflict";
  const serverMillis = toMillis(input.serverUpdatedAt);
  if (serverMillis === null) return "conflict";
  return withinTolerance(input.baseUpdatedAt.getTime(), serverMillis) ? "apply" : "conflict";
}

export function decideDesktopDelete(input: {
  exists: boolean;
  baseUpdatedAt: Date | null;
  serverUpdatedAt: unknown;
}): DesktopDecision {
  if (!input.exists) return "noop";
  const serverMillis = toMillis(input.serverUpdatedAt);
  if (!input.baseUpdatedAt) return serverMillis === null ? "apply" : "conflict";
  if (serverMillis === null) return "conflict";
  return withinTolerance(input.baseUpdatedAt.getTime(), serverMillis) ? "apply" : "conflict";
}

/* ------------------------------------------------------------------ */
/* Lettura (GET)                                                       */
/* ------------------------------------------------------------------ */

export async function getDesktopSync(account: DesktopAccount) {
  const db = getAdminFirestore();
  const base = `novabeautyUsers/${account.uid}`;
  const [profileSnapshot, ...collectionSnapshots] = await Promise.all([
    db.doc(`${base}/profile/main`).get(),
    ...DESKTOP_ENTITIES.map((entity) =>
      db.collection(`${base}/${DESKTOP_ENTITY_COLLECTIONS[entity]}`).limit(MAX_DOCUMENTS_PER_COLLECTION).get()
    )
  ]);
  const byEntity = Object.fromEntries(
    DESKTOP_ENTITIES.map((entity, index) => [
      entity,
      collectionSnapshots[index].docs
        .map((doc) => serializeDesktopDocument(doc.id, doc.data(), entity))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    ])
  ) as Record<DesktopEntity, Record<string, unknown>[]>;
  return {
    account: { uid: account.uid, email: account.email },
    profile: profileSnapshot.exists
      ? serializeDesktopDocument("main", profileSnapshot.data() as Record<string, unknown>)
      : null,
    clients: byEntity.clients,
    services: byEntity.services,
    appointments: byEntity.appointments,
    operators: byEntity.operators,
    packages: byEntity.packages,
    products: byEntity.products,
    suppliers: byEntity.suppliers,
    serverTime: new Date().toISOString()
  };
}

/* ------------------------------------------------------------------ */
/* Scrittura (POST)                                                    */
/* ------------------------------------------------------------------ */

function toFirestoreFields(
  entity: DesktopEntity,
  sanitized: Record<string, unknown>
): Record<string, unknown> {
  const specs = FIELD_SPECS[entity];
  return Object.fromEntries(
    Object.entries(sanitized).map(([field, value]) => [
      field,
      specs[field]?.kind === "date" && typeof value === "string"
        ? Timestamp.fromDate(new Date(value))
        : value
    ])
  );
}

type TransactionOutcome =
  | { kind: "applied"; serverUpdatedAt: string | null; reread: boolean; message?: string }
  | { kind: "conflict"; serverUpdatedAt: string | null; serverData: Record<string, unknown> | null };

function inviteIndexId(ownerUid: string, operatorId: string) {
  return `${ownerUid}_${operatorId}`;
}

function membershipIndexId(memberUid: string, ownerUid: string, operatorId: string) {
  return `${memberUid}_${ownerUid}_${operatorId}`;
}

async function applyUpsert(
  db: Firestore,
  account: DesktopAccount,
  entity: DesktopEntity,
  id: string,
  sanitized: Record<string, unknown>,
  baseUpdatedAt: Date | null
): Promise<TransactionOutcome> {
  const ref = db.doc(`novabeautyUsers/${account.uid}/${DESKTOP_ENTITY_COLLECTIONS[entity]}/${id}`);
  const outcome = await db.runTransaction(async (transaction): Promise<TransactionOutcome> => {
    const snapshot = await transaction.get(ref);
    const existing = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
    const identical = existing ? isDesktopDataIdentical(entity, sanitized, existing) : false;
    const decision = decideDesktopUpsert({
      exists: Boolean(existing),
      identical,
      baseUpdatedAt,
      serverUpdatedAt: existing?.updatedAt
    });
    if (decision === "conflict") {
      return {
        kind: "conflict",
        serverUpdatedAt: timestampToIso(existing?.updatedAt),
        serverData: existing ? serializeDesktopDocument(id, existing, entity) : null
      };
    }

    const firestoreFields = toFirestoreFields(entity, sanitized);
    const effective: Record<string, unknown> = {
      ...CREATE_DEFAULTS[entity],
      ...(existing ?? {}),
      ...firestoreFields
    };
    if (entity === "packages" && !existing && effective.purchasedAt === undefined) {
      effective.purchasedAt = Timestamp.now();
    }

    // Completamento da applicare anche se i campi sono già identici
    // (es. stato Completato arrivato prima, scarichi non ancora fatti).
    const needsCompletion =
      entity === "appointments" &&
      sanitized.status === "Completato" &&
      !isAppointmentCompletionApplied({ ...effective, status: "Completato" });

    // Operatori identici ma indice inviti mancante/stale: riallinea.
    let inviteIndexStale = false;
    if (entity === "operators" && decision === "noop") {
      const email = normalizeEmail((effective.email as string) ?? "");
      if (email) {
        const indexSnapshot = await transaction.get(
          db.collection(INVITE_INDEX).doc(inviteIndexId(account.uid, id))
        );
        const index = indexSnapshot.exists ? indexSnapshot.data() : null;
        inviteIndexStale =
          !index ||
          index.email !== email ||
          index.displayName !== effective.displayName ||
          index.role !== effective.role ||
          index.status !== (existing?.status ?? "invited");
      }
    }

    if (decision === "noop" && !needsCompletion && !inviteIndexStale) {
      return { kind: "applied", serverUpdatedAt: timestampToIso(existing?.updatedAt), reread: false };
    }
    if (!existing) validateDesktopCreate(entity, { ...effective, ...sanitized });

    const now = FieldValue.serverTimestamp();
    let writeData: Record<string, unknown> = existing
      ? { ...firestoreFields }
      : { ...CREATE_DEFAULTS[entity], ...firestoreFields, createdAt: now };
    if (entity === "packages" && !existing && writeData.purchasedAt === undefined) {
      writeData.purchasedAt = Timestamp.now();
    }
    writeData.ownerId = account.uid;
    writeData.syncId = id;
    writeData.updatedAt = now;

    if (entity === "operators") {
      const email = normalizeEmail((sanitized.email as string | undefined) ?? (existing?.email as string) ?? "");
      if (email && email === account.email) {
        throw new DesktopSyncValidationError(
          "Non puoi invitare la tua stessa email: sei già la titolare."
        );
      }
      if (email) {
        const sameEmail = await transaction.get(
          db.collection(`novabeautyUsers/${account.uid}/operators`).where("email", "==", email).limit(5)
        );
        if (sameEmail.docs.some((doc) => doc.id !== id)) {
          throw new DesktopSyncValidationError("Questa email è già tra le dipendenti del centro.");
        }
      }
      const memberUid = (existing?.memberUid as string | null) ?? null;
      const displayName =
        (sanitized.displayName as string | undefined) ??
        (existing?.displayName as string | undefined) ??
        (existing?.name as string | undefined) ??
        "";
      const role = isTeamRole(sanitized.role)
        ? sanitized.role
        : isTeamRole(existing?.role)
          ? existing.role
          : "operator";
      let status = (existing?.status as string | undefined) ?? "invited";
      if (sanitized.active === false) status = "disabled";
      else if (sanitized.active === true && status === "disabled") {
        status = memberUid ? "active" : "invited";
      }
      writeData = {
        ...writeData,
        displayName,
        email,
        role,
        phone: sanitized.phone !== undefined ? sanitized.phone : ((existing?.phone as string | null) ?? null),
        color: sanitized.color !== undefined ? sanitized.color : ((existing?.color as string | null) ?? null),
        active: status !== "disabled",
        status,
        memberUid
      };
      if (!existing && email) writeData.invitedAt = now;
      transaction.set(ref, writeData, { merge: true });
      const inviteRef = db.collection(INVITE_INDEX).doc(inviteIndexId(account.uid, id));
      if (email) {
        transaction.set(inviteRef, {
          ownerUid: account.uid,
          operatorId: id,
          email,
          displayName,
          role,
          status,
          updatedAt: now
        });
      } else {
        transaction.delete(inviteRef);
      }
      if (memberUid) {
        const membershipUpdate = { status, role, displayName, updatedAt: now };
        transaction.set(
          db.collection(MEMBERSHIP_INDEX).doc(membershipIndexId(memberUid, account.uid, id)),
          membershipUpdate,
          { merge: true }
        );
        transaction.set(
          db.doc(`novabeautyUsers/${memberUid}/teamMemberships/${account.uid}_${id}`),
          membershipUpdate,
          { merge: true }
        );
      }
      return { kind: "applied", serverUpdatedAt: null, reread: true };
    }

    if (entity === "appointments" && sanitized.status === "Completato") {
      const completion = await applyAppointmentCompletionInTransaction({
        db,
        transaction,
        ownerUid: account.uid,
        appointmentId: id,
        data: effective,
        previousStatus: existing?.status ?? null,
        operatorName: (effective.operatorName as string) || "Titolare",
        completedByOperatorId:
          (effective.operatorId as string | null) ??
          ((existing?.completedByOperatorId as string | null) ?? null)
      });
      writeData = { ...writeData, ...completion.appointmentUpdates };
    }

    transaction.set(ref, writeData, { merge: true });
    return { kind: "applied", serverUpdatedAt: null, reread: true };
  });

  if (outcome.kind === "applied" && outcome.reread) {
    const fresh = await ref.get().catch(() => null);
    outcome.serverUpdatedAt =
      timestampToIso(fresh?.data()?.updatedAt) ?? new Date().toISOString();
  }
  return outcome;
}

async function applyDelete(
  db: Firestore,
  account: DesktopAccount,
  entity: DesktopEntity,
  id: string,
  baseUpdatedAt: Date | null
): Promise<TransactionOutcome> {
  const ref = db.doc(`novabeautyUsers/${account.uid}/${DESKTOP_ENTITY_COLLECTIONS[entity]}/${id}`);
  const outcome = await db.runTransaction(async (transaction): Promise<TransactionOutcome> => {
    const snapshot = await transaction.get(ref);
    const existing = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
    if (entity === "operators" && existing?.status === "disabled") {
      return {
        kind: "applied",
        serverUpdatedAt: timestampToIso(existing.updatedAt),
        reread: false,
        message: "Operatore già disattivato: non viene cancellato, per preservare membership e inviti."
      };
    }
    const decision = decideDesktopDelete({
      exists: Boolean(existing),
      baseUpdatedAt,
      serverUpdatedAt: existing?.updatedAt
    });
    if (decision === "conflict") {
      return {
        kind: "conflict",
        serverUpdatedAt: timestampToIso(existing?.updatedAt),
        serverData: existing ? serializeDesktopDocument(id, existing, entity) : null
      };
    }
    if (decision === "noop" || !existing) {
      return { kind: "applied", serverUpdatedAt: null, reread: false };
    }
    if (entity === "operators") {
      // Delete operatore = disattiva, per non rompere membership/inviti.
      const now = FieldValue.serverTimestamp();
      const inviteRef = db.collection(INVITE_INDEX).doc(inviteIndexId(account.uid, id));
      const inviteSnapshot = await transaction.get(inviteRef);
      const memberUid = existing.memberUid as string | null;
      const membershipRef = memberUid
        ? db.collection(MEMBERSHIP_INDEX).doc(membershipIndexId(memberUid, account.uid, id))
        : null;
      const teamMembershipRef = memberUid
        ? db.doc(`novabeautyUsers/${memberUid}/teamMemberships/${account.uid}_${id}`)
        : null;
      const [membershipSnapshot, teamMembershipSnapshot] = await Promise.all([
        membershipRef ? transaction.get(membershipRef) : Promise.resolve(null),
        teamMembershipRef ? transaction.get(teamMembershipRef) : Promise.resolve(null)
      ]);
      transaction.set(ref, { status: "disabled", active: false, updatedAt: now }, { merge: true });
      if (inviteSnapshot.exists) {
        transaction.set(inviteRef, { status: "disabled", updatedAt: now }, { merge: true });
      }
      if (membershipRef && membershipSnapshot?.exists) {
        transaction.set(membershipRef, { status: "disabled", updatedAt: now }, { merge: true });
      }
      if (teamMembershipRef && teamMembershipSnapshot?.exists) {
        transaction.set(teamMembershipRef, { status: "disabled", updatedAt: now }, { merge: true });
      }
      return {
        kind: "applied",
        serverUpdatedAt: null,
        reread: true,
        message: "Operatore disattivato (non cancellato), per preservare membership e inviti."
      };
    }
    transaction.delete(ref);
    return { kind: "applied", serverUpdatedAt: null, reread: false };
  });

  if (outcome.kind === "applied" && outcome.reread) {
    const fresh = await ref.get().catch(() => null);
    outcome.serverUpdatedAt =
      timestampToIso(fresh?.data()?.updatedAt) ?? new Date().toISOString();
  }
  return outcome;
}

async function applyOneChange(
  db: Firestore,
  account: DesktopAccount,
  change: DesktopChangeInput
): Promise<DesktopChangeResult> {
  const entityLabel = typeof change?.entity === "string" ? change.entity : "";
  const idLabel = typeof change?.id === "string" ? change.id : "";
  const errorResult = (message: string): DesktopChangeResult => ({
    entity: entityLabel,
    id: idLabel,
    status: "error",
    serverUpdatedAt: null,
    message
  });
  try {
    if (!change || typeof change !== "object") return errorResult("Cambiamento non valido.");
    if (!isDesktopEntity(change.entity)) {
      return errorResult(`Entità non valida: '${entityLabel}'.`);
    }
    if (!isSafeDesktopId(change.id)) return errorResult("Id documento non valido.");
    if (change.op !== "upsert" && change.op !== "delete") {
      return errorResult("Operazione non valida: atteso 'upsert' o 'delete'.");
    }
    const baseUpdatedAt = parseBaseUpdatedAt(change.baseUpdatedAt);
    const outcome =
      change.op === "delete"
        ? await applyDelete(db, account, change.entity, change.id, baseUpdatedAt)
        : await applyUpsert(
            db,
            account,
            change.entity,
            change.id,
            sanitizeDesktopData(change.entity, change.data),
            baseUpdatedAt
          );
    if (outcome.kind === "conflict") {
      return {
        entity: change.entity,
        id: change.id,
        status: "conflict",
        serverUpdatedAt: outcome.serverUpdatedAt,
        serverData: outcome.serverData,
        message: "Il documento è cambiato sul server dopo l'ultima sincronizzazione."
      };
    }
    return {
      entity: change.entity,
      id: change.id,
      status: "applied",
      serverUpdatedAt: outcome.serverUpdatedAt,
      ...(outcome.message ? { message: outcome.message } : {})
    };
  } catch (error) {
    if (error instanceof DesktopSyncValidationError || error instanceof CompleteAppointmentError) {
      return errorResult(error.message);
    }
    console.error("Desktop sync change failed", entityLabel, idLabel, error);
    return errorResult("Errore interno durante la sincronizzazione di questo documento.");
  }
}

export async function applyDesktopSync(account: DesktopAccount, changes: DesktopChangeInput[]) {
  // Fuori dal per-change: configurazione server mancante = 503, non
  // 500 errori identici nel batch.
  const db = getAdminFirestore();
  const results: DesktopChangeResult[] = [];
  for (const change of changes) {
    results.push(await applyOneChange(db, account, change));
  }
  return { results, serverTime: new Date().toISOString() };
}
