import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { planServiceConsumption } from "@/lib/magazzino/inventory";
import { planPackageSessionDeduction, packageRemainingSessions } from "@/lib/packages/treatment-packages";
import {
  canAcceptInvite,
  canEmployeeAct,
  isMembershipActive,
  isTeamRole,
  normalizeEmail,
  type MembershipRecord,
  type OperatorRecord,
  type OperatorStatus,
  type TeamRole
} from "@/lib/team/team-membership";
import { createVerify } from "node:crypto";
import { getAdminFirestore, ServerConfigurationError } from "./firebase-admin";

/**
 * API dipendenti: unico canale di accesso della dipendente ai dati del
 * centro. Ogni route verifica l'ID token Firebase lato server e la
 * membership attiva; il client della dipendente non legge mai il namespace
 * della titolare. Gli indici top-level (inviti per email, membership per
 * uid) sono scritti solo da Admin SDK, quindi non richiedono modifiche
 * alle regole Firestore live.
 */

const INVITE_INDEX = "beautysoulsOperatorInvites";
const MEMBERSHIP_INDEX = "beautysoulsMemberships";

export class TeamHttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "TeamHttpError";
  }
}

export type VerifiedAccount = { uid: string; email: string };

/**
 * Verifica ID token Firebase senza firebase-admin/auth: quel modulo rompe
 * il bundling Vercel (jwks-rsa -> jose ESM, ERR_REQUIRE_ESM a runtime).
 * Verifica RS256 contro i certificati pubblici Google securetoken,
 * con controllo iss/aud/exp/sub come da documentazione Firebase.
 */
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function googleSecureTokenCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.expiresAt > Date.now()) return certCache.certs;
  const response = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!response.ok) throw new TeamHttpError(503, "Verifica sessione non disponibile. Riprova.");
  const certs = (await response.json()) as Record<string, string>;
  const maxAge = /max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "");
  certCache = { certs, expiresAt: Date.now() + (maxAge ? Number(maxAge[1]) * 1000 : 3600_000) };
  return certs;
}

function decodeJwtPart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

export async function verifyAccount(request: Request): Promise<VerifiedAccount> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    throw new TeamHttpError(401, "Accesso richiesto: sessione non valida.");
  }
  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new ServerConfigurationError("Configurazione server mancante: FIREBASE_ADMIN_PROJECT_ID");
  }
  const parts = token.split(".");
  if (parts.length !== 3) throw new TeamHttpError(401, "Sessione non valida: accedi di nuovo.");
  let jwtHeader: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    jwtHeader = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    throw new TeamHttpError(401, "Sessione non valida: accedi di nuovo.");
  }
  if (jwtHeader.alg !== "RS256" || typeof jwtHeader.kid !== "string") {
    throw new TeamHttpError(401, "Sessione non valida: accedi di nuovo.");
  }
  const certs = await googleSecureTokenCerts();
  const cert = certs[jwtHeader.kid];
  if (!cert) throw new TeamHttpError(401, "Sessione non valida: accedi di nuovo.");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  const signatureOk = verifier.verify(cert, Buffer.from(parts[2], "base64url"));
  const nowSeconds = Math.floor(Date.now() / 1000);
  const valid =
    signatureOk &&
    payload.iss === `https://securetoken.google.com/${projectId}` &&
    payload.aud === projectId &&
    typeof payload.exp === "number" &&
    payload.exp > nowSeconds &&
    typeof payload.iat === "number" &&
    payload.iat <= nowSeconds + 300 &&
    typeof payload.sub === "string" &&
    payload.sub.length > 0;
  if (!valid) throw new TeamHttpError(401, "Sessione scaduta o non valida: accedi di nuovo.");
  const email = normalizeEmail(typeof payload.email === "string" ? payload.email : "");
  if (!email) {
    throw new TeamHttpError(403, "Account senza email: non può essere collegato a un centro.");
  }
  return { uid: payload.sub as string, email };
}

export function teamErrorResponse(error: unknown, fallback: string) {
  if (error instanceof TeamHttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ServerConfigurationError) {
    return NextResponse.json(
      { error: "Servizio dipendenti non ancora configurato su questo ambiente." },
      { status: 503 }
    );
  }
  console.error("Team API failed", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

function operatorRef(db: Firestore, ownerUid: string, operatorId: string) {
  return db.doc(`novabeautyUsers/${ownerUid}/operators/${operatorId}`);
}

function inviteIndexId(ownerUid: string, operatorId: string) {
  return `${ownerUid}_${operatorId}`;
}

function membershipIndexId(memberUid: string, ownerUid: string, operatorId: string) {
  return `${memberUid}_${ownerUid}_${operatorId}`;
}

async function businessNameOf(db: Firestore, ownerUid: string): Promise<string> {
  const snapshot = await db.doc(`novabeautyUsers/${ownerUid}/profile/main`).get();
  const name = snapshot.exists ? (snapshot.data()?.businessName as string | undefined) : undefined;
  return name?.trim() || "Centro estetico";
}

/** La titolare crea/aggiorna un invito; ownerUid è sempre l'uid del token. */
export async function upsertInvite(
  owner: VerifiedAccount,
  input: { operatorId?: string; email: string; displayName: string; role: TeamRole }
) {
  const db = getAdminFirestore();
  const email = normalizeEmail(input.email);
  if (email === owner.email) {
    throw new TeamHttpError(400, "Non puoi invitare la tua stessa email: sei già la titolare.");
  }
  const operators = db.collection(`novabeautyUsers/${owner.uid}/operators`);
  const existingByEmail = await operators.where("email", "==", email).limit(5).get();
  const duplicate = existingByEmail.docs.find((doc) => doc.id !== input.operatorId);
  if (duplicate) {
    throw new TeamHttpError(409, "Questa email è già tra le dipendenti del centro.");
  }

  const ref = input.operatorId ? operators.doc(input.operatorId) : operators.doc();
  const current = input.operatorId ? await ref.get() : null;
  if (input.operatorId && !current?.exists) {
    throw new TeamHttpError(404, "Dipendente non trovata.");
  }
  const previous = current?.data() as OperatorRecord | undefined;
  const now = FieldValue.serverTimestamp();
  const record: Record<string, unknown> = {
    ownerId: owner.uid,
    email,
    displayName: input.displayName.trim(),
    role: input.role,
    status: previous?.status ?? "invited",
    memberUid: previous?.memberUid ?? null,
    updatedAt: now
  };
  if (!previous) {
    record.invitedAt = now;
    record.createdAt = now;
  }
  const batch = db.batch();
  batch.set(ref, record, { merge: true });
  batch.set(db.collection(INVITE_INDEX).doc(inviteIndexId(owner.uid, ref.id)), {
    ownerUid: owner.uid,
    operatorId: ref.id,
    email,
    displayName: input.displayName.trim(),
    role: input.role,
    status: record.status,
    updatedAt: now
  });
  await batch.commit();
  return { operatorId: ref.id, status: record.status as OperatorStatus };
}

/** Disattiva/riattiva/rimuove: effetto immediato sulle API dipendente. */
export async function setInviteStatus(
  owner: VerifiedAccount,
  operatorId: string,
  action: "disable" | "enable" | "remove"
) {
  const db = getAdminFirestore();
  const ref = operatorRef(db, owner.uid, operatorId);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new TeamHttpError(404, "Dipendente non trovata.");
  const operator = snapshot.data() as OperatorRecord;
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();
  if (action === "remove") {
    batch.delete(ref);
    batch.delete(db.collection(INVITE_INDEX).doc(inviteIndexId(owner.uid, operatorId)));
    if (operator.memberUid) {
      batch.delete(
        db.collection(MEMBERSHIP_INDEX).doc(membershipIndexId(operator.memberUid, owner.uid, operatorId))
      );
      batch.delete(
        db.doc(`novabeautyUsers/${operator.memberUid}/teamMemberships/${owner.uid}_${operatorId}`)
      );
    }
  } else {
    const status: OperatorStatus =
      action === "disable" ? "disabled" : operator.memberUid ? "active" : "invited";
    batch.set(ref, { status, updatedAt: now }, { merge: true });
    batch.set(
      db.collection(INVITE_INDEX).doc(inviteIndexId(owner.uid, operatorId)),
      { status, updatedAt: now },
      { merge: true }
    );
    if (operator.memberUid) {
      batch.set(
        db.collection(MEMBERSHIP_INDEX).doc(membershipIndexId(operator.memberUid, owner.uid, operatorId)),
        { status, updatedAt: now },
        { merge: true }
      );
      batch.set(
        db.doc(`novabeautyUsers/${operator.memberUid}/teamMemberships/${owner.uid}_${operatorId}`),
        { status, updatedAt: now },
        { merge: true }
      );
    }
  }
  await batch.commit();
  return { ok: true };
}

type InviteIndexRecord = {
  ownerUid: string;
  operatorId: string;
  email: string;
  displayName: string;
  role: TeamRole;
  status: OperatorStatus;
};

/** Inviti in attesa per l'email verificata dal token. */
export async function pendingInvitesFor(account: VerifiedAccount) {
  const db = getAdminFirestore();
  const snapshot = await db.collection(INVITE_INDEX).where("email", "==", account.email).limit(20).get();
  const invites = [];
  for (const doc of snapshot.docs) {
    const index = doc.data() as InviteIndexRecord;
    if (index.ownerUid === account.uid) continue;
    const operatorSnapshot = await operatorRef(db, index.ownerUid, index.operatorId).get();
    if (!operatorSnapshot.exists) continue;
    const operator = operatorSnapshot.data() as OperatorRecord;
    if (!canAcceptInvite(operator, account.email, account.uid)) continue;
    if (operator.memberUid === account.uid && operator.status === "active") continue;
    invites.push({
      ownerUid: index.ownerUid,
      operatorId: index.operatorId,
      displayName: operator.displayName,
      role: operator.role,
      businessName: await businessNameOf(db, index.ownerUid)
    });
  }
  return invites;
}

/** Accettazione: collega memberUid e crea la membership leggibile. */
export async function acceptInvite(
  account: VerifiedAccount,
  ownerUid: string,
  operatorId: string
): Promise<MembershipRecord> {
  const db = getAdminFirestore();
  const ref = operatorRef(db, ownerUid, operatorId);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new TeamHttpError(404, "Invito non trovato.");
  const operator = snapshot.data() as OperatorRecord;
  if (!canAcceptInvite(operator, account.email, account.uid)) {
    throw new TeamHttpError(
      403,
      "Questo invito non corrisponde alla tua email o è stato disattivato dalla titolare."
    );
  }
  const businessName = await businessNameOf(db, ownerUid);
  const now = FieldValue.serverTimestamp();
  const membership: MembershipRecord = {
    ownerUid,
    operatorId,
    memberUid: account.uid,
    email: account.email,
    displayName: operator.displayName,
    role: isTeamRole(operator.role) ? operator.role : "operator",
    status: "active",
    businessName
  };
  const batch = db.batch();
  batch.set(
    ref,
    { status: "active", memberUid: account.uid, acceptedAt: now, updatedAt: now },
    { merge: true }
  );
  batch.set(
    db.collection(INVITE_INDEX).doc(inviteIndexId(ownerUid, operatorId)),
    { status: "active", updatedAt: now },
    { merge: true }
  );
  batch.set(db.collection(MEMBERSHIP_INDEX).doc(membershipIndexId(account.uid, ownerUid, operatorId)), {
    ...membership,
    updatedAt: now
  });
  batch.set(db.doc(`novabeautyUsers/${account.uid}/teamMemberships/${ownerUid}_${operatorId}`), {
    ...membership,
    updatedAt: now
  });
  await batch.commit();
  return membership;
}

/** Membership attive verificate contro il documento operatore del centro. */
export async function activeMembershipsFor(account: VerifiedAccount): Promise<MembershipRecord[]> {
  const db = getAdminFirestore();
  const snapshot = await db
    .collection(MEMBERSHIP_INDEX)
    .where("memberUid", "==", account.uid)
    .limit(20)
    .get();
  const memberships: MembershipRecord[] = [];
  for (const doc of snapshot.docs) {
    const index = doc.data() as MembershipRecord;
    const operatorSnapshot = await operatorRef(db, index.ownerUid, index.operatorId).get();
    if (!operatorSnapshot.exists) continue;
    const operator = operatorSnapshot.data() as OperatorRecord;
    if (!isMembershipActive(operator, account.uid)) continue;
    memberships.push({
      ownerUid: index.ownerUid,
      operatorId: index.operatorId,
      memberUid: account.uid,
      email: account.email,
      displayName: operator.displayName,
      role: isTeamRole(operator.role) ? operator.role : "operator",
      status: "active",
      businessName: index.businessName ?? (await businessNameOf(db, index.ownerUid))
    });
  }
  return memberships;
}

async function requireMembership(
  account: VerifiedAccount,
  ownerUid: string,
  operatorId: string
): Promise<MembershipRecord> {
  const memberships = await activeMembershipsFor(account);
  const membership = memberships.find(
    (item) => item.ownerUid === ownerUid && item.operatorId === operatorId
  );
  if (!membership) {
    throw new TeamHttpError(403, "Accesso al centro non attivo: chiedi alla titolare di riattivarti.");
  }
  return membership;
}

function dateKeyOf(value: unknown): string {
  const date =
    value instanceof Timestamp
      ? value.toDate()
      : value && typeof value === "object" && "toDate" in value
        ? (value as { toDate: () => Date }).toDate()
        : new Date(String(value));
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Agenda dipendente: solo i suoi appuntamenti, dati minimi necessari. */
export async function employeeAgenda(account: VerifiedAccount, ownerUid: string, operatorId: string) {
  const membership = await requireMembership(account, ownerUid, operatorId);
  const db = getAdminFirestore();
  const snapshot = await db
    .collection(`novabeautyUsers/${ownerUid}/appointments`)
    .where("operatorId", "==", operatorId)
    .limit(300)
    .get();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const horizon = new Date(today.getTime() + 30 * 86_400_000);

  const appointments = [];
  for (const doc of snapshot.docs) {
    const data = doc.data();
    const date = data.date instanceof Timestamp ? data.date.toDate() : new Date(String(data.date));
    if (Number.isNaN(date.getTime()) || date < today || date > horizon) continue;
    let client: Record<string, unknown> | null = null;
    if (data.clientId) {
      const clientSnapshot = await db.doc(`novabeautyUsers/${ownerUid}/clients/${data.clientId}`).get();
      if (clientSnapshot.exists) client = clientSnapshot.data() as Record<string, unknown>;
    }
    let packageRemaining: number | null = null;
    if (data.packageId) {
      const packageSnapshot = await db
        .doc(`novabeautyUsers/${ownerUid}/treatmentPackages/${data.packageId}`)
        .get();
      if (packageSnapshot.exists) {
        packageRemaining = packageRemainingSessions(packageSnapshot.data() as never);
      }
    }
    appointments.push({
      id: doc.id,
      dateKey: dateKeyOf(data.date),
      startTime: data.startTime ?? "",
      endTime: data.endTime ?? "",
      durationMinutes: data.durationMinutes ?? 0,
      serviceName: data.serviceName ?? "",
      clientName: data.clientNameSnapshot ?? "",
      status: data.status ?? "Prenotato",
      room: data.room ?? null,
      locationType: data.locationType ?? null,
      address: data.locationType === "domicilio" ? (data.address ?? null) : null,
      notes: data.notes ?? null,
      startedAt: data.startedAt instanceof Timestamp ? data.startedAt.toDate().toISOString() : null,
      issueNote: data.issueNote ?? null,
      issueDelayMinutes: data.issueDelayMinutes ?? null,
      allergies: (client?.allergies as string | null) ?? null,
      contraindications: (client?.contraindications as string | null) ?? null,
      preferences: (client?.preferences as string | null) ?? null,
      packageName: data.packageNameSnapshot ?? null,
      packageRemaining
    });
  }
  appointments.sort((a, b) => `${a.dateKey} ${a.startTime}`.localeCompare(`${b.dateKey} ${b.startTime}`));
  return { membership, appointments };
}

async function notifyOwner(
  db: Firestore,
  ownerUid: string,
  title: string,
  description: string,
  priority: "normal" | "high" = "normal"
) {
  const ref = db.collection(`novabeautyUsers/${ownerUid}/notifications`).doc();
  await ref.set({
    ownerId: ownerUid,
    title,
    description,
    type: "appointment",
    priority,
    date: FieldValue.serverTimestamp(),
    read: false,
    action: "/appointments",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
}

export type EmployeeAction = "start" | "complete" | "report";

/** Inizia / completa / segnala: transazione server con seduta+magazzino. */
export async function employeeAppointmentAction(
  account: VerifiedAccount,
  input: {
    ownerUid: string;
    operatorId: string;
    appointmentId: string;
    action: EmployeeAction;
    note?: string;
    delayMinutes?: number;
  }
) {
  const membership = await requireMembership(account, input.ownerUid, input.operatorId);
  if (!canEmployeeAct(membership.role)) {
    throw new TeamHttpError(403, "Il tuo ruolo è sola lettura: non puoi modificare gli appuntamenti.");
  }
  const db = getAdminFirestore();
  const appointmentRef = db.doc(
    `novabeautyUsers/${input.ownerUid}/appointments/${input.appointmentId}`
  );
  const appointmentSnapshot = await appointmentRef.get();
  if (!appointmentSnapshot.exists) throw new TeamHttpError(404, "Appuntamento non trovato.");
  const appointment = appointmentSnapshot.data() as Record<string, unknown>;
  if (appointment.operatorId !== input.operatorId) {
    throw new TeamHttpError(403, "Questo appuntamento non è assegnato a te.");
  }
  const employeeName = membership.displayName || account.email;
  const now = FieldValue.serverTimestamp();

  if (input.action === "start") {
    if (appointment.status === "Annullato" || appointment.status === "Completato") {
      throw new TeamHttpError(409, "Appuntamento già chiuso: non può essere iniziato.");
    }
    if (!appointment.startedAt) {
      await appointmentRef.set(
        { startedAt: now, startedByOperatorId: input.operatorId, updatedAt: now },
        { merge: true }
      );
    }
    return { ok: true, alreadyStarted: Boolean(appointment.startedAt) };
  }

  if (input.action === "report") {
    const note = (input.note ?? "").trim().slice(0, 500);
    if (!note) throw new TeamHttpError(400, "Scrivi cosa sta succedendo.");
    const delay = Math.max(0, Math.min(240, Math.floor(input.delayMinutes ?? 0)));
    await appointmentRef.set(
      {
        issueNote: note,
        issueDelayMinutes: delay || null,
        issueReportedAt: now,
        issueReportedByOperatorId: input.operatorId,
        updatedAt: now
      },
      { merge: true }
    );
    await notifyOwner(
      db,
      input.ownerUid,
      "Segnalazione dipendente",
      `${employeeName}: ${note}${delay ? ` (ritardo ${delay} min)` : ""} — ${appointment.clientNameSnapshot ?? "cliente"}, ${appointment.serviceName ?? ""} ${appointment.startTime ?? ""}`,
      "high"
    );
    return { ok: true };
  }

  // complete: stessa logica idempotente della titolare, lato Admin.
  const result = await db.runTransaction(async (transaction) => {
    const fresh = await transaction.get(appointmentRef);
    if (!fresh.exists) throw new TeamHttpError(404, "Appuntamento non trovato.");
    const data = fresh.data() as Record<string, unknown>;
    if (data.operatorId !== input.operatorId) {
      throw new TeamHttpError(403, "Questo appuntamento non è assegnato a te.");
    }
    if (data.status === "Annullato") {
      throw new TeamHttpError(409, "Non puoi completare un appuntamento annullato.");
    }
    if (
      data.status === "Completato" &&
      data.stockDeductedAt &&
      (!data.packageId || data.packageSessionDeductedAt)
    ) {
      return { alreadyCompleted: true, packageRemainingAfter: (data.packageRemainingAfter as number) ?? null };
    }

    const serviceRef = data.serviceId
      ? db.doc(`novabeautyUsers/${input.ownerUid}/services/${data.serviceId}`)
      : null;
    const clientRef = data.clientId
      ? db.doc(`novabeautyUsers/${input.ownerUid}/clients/${data.clientId}`)
      : null;
    const packageRef = data.packageId
      ? db.doc(`novabeautyUsers/${input.ownerUid}/treatmentPackages/${data.packageId}`)
      : null;
    const [serviceSnapshot, clientSnapshot, packageSnapshot] = await Promise.all([
      serviceRef ? transaction.get(serviceRef) : Promise.resolve(null),
      clientRef ? transaction.get(clientRef) : Promise.resolve(null),
      packageRef ? transaction.get(packageRef) : Promise.resolve(null)
    ]);
    const treatmentPackage = packageSnapshot?.exists ? packageSnapshot.data() : null;
    if (data.packageId && !treatmentPackage) {
      throw new TeamHttpError(409, "Pacchetto collegato non trovato: avvisa la titolare.");
    }
    const appointmentDate =
      data.date instanceof Timestamp ? data.date.toDate() : new Date(String(data.date));
    let packagePlan = null;
    if (treatmentPackage && !data.packageSessionDeductedAt) {
      try {
        packagePlan = planPackageSessionDeduction(
          treatmentPackage as never,
          String(data.clientId),
          appointmentDate
        );
      } catch (error) {
        throw new TeamHttpError(409, error instanceof Error ? error.message : "Pacchetto non utilizzabile.");
      }
    }
    const consumptions = data.stockDeductedAt
      ? []
      : ((serviceSnapshot?.exists ? serviceSnapshot.data()?.consumptions : []) ?? []);
    const productRefs = consumptions.map((item: { productId: string }) =>
      db.doc(`novabeautyUsers/${input.ownerUid}/products/${item.productId}`)
    );
    const productSnapshots = await Promise.all(
      productRefs.map((ref: ReturnType<Firestore["doc"]>) => transaction.get(ref))
    );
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
      throw new TeamHttpError(409, "Prodotto collegato non trovato: avvisa la titolare.");
    }
    const plan = planServiceConsumption(consumptions, products as never);
    if (!plan.ok) {
      const details = plan.shortages
        .map((item) => `${item.product.name}: servono ${item.required}, disponibili ${item.available}`)
        .join("; ");
      throw new TeamHttpError(409, `Giacenza insufficiente. ${details}.`);
    }

    for (const line of plan.lines) {
      const productRef = db.doc(`novabeautyUsers/${input.ownerUid}/products/${line.product.id}`);
      const quantityAfter = Math.round((line.product.quantity - line.quantity) * 1000) / 1000;
      transaction.update(productRef, { quantity: quantityAfter, updatedAt: now });
      const movementRef = db.collection(`novabeautyUsers/${input.ownerUid}/stockMovements`).doc();
      transaction.set(movementRef, {
        ownerId: input.ownerUid,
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
        referenceId: input.appointmentId,
        operatorName: employeeName,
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
    transaction.update(appointmentRef, {
      status: "Completato",
      completedByOperatorId: input.operatorId,
      stockDeductedAt: data.stockDeductedAt ?? Timestamp.now(),
      productCostSnapshot: data.stockDeductedAt ? ((data.productCostSnapshot as number) ?? 0) : plan.totalCost,
      packageRemainingAfter: packagePlan
        ? packagePlan.remainingAfter
        : ((data.packageRemainingAfter as number) ?? null),
      packageSessionDeductedAt: data.packageSessionDeductedAt ?? (packagePlan ? Timestamp.now() : null),
      updatedAt: now
    });
    if (clientRef && clientSnapshot?.exists && data.status !== "Completato") {
      const client = clientSnapshot.data() as Record<string, unknown>;
      transaction.update(clientRef, {
        appointmentsCount: ((client.appointmentsCount as number) ?? 0) + 1,
        totalSpent: ((client.totalSpent as number) ?? 0) + ((data.price as number) ?? 0),
        lastVisit: data.date,
        updatedAt: now
      });
    }
    return {
      alreadyCompleted: false,
      packageRemainingAfter: packagePlan
        ? packagePlan.remainingAfter
        : ((data.packageRemainingAfter as number) ?? null)
    };
  });

  if (!result.alreadyCompleted) {
    await notifyOwner(
      db,
      input.ownerUid,
      "Trattamento completato",
      `${employeeName} ha completato ${appointment.serviceName ?? "il trattamento"} di ${appointment.clientNameSnapshot ?? "cliente"}.`
    );
  }
  return { ok: true, ...result };
}
