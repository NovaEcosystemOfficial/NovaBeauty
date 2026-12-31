import { NextResponse } from "next/server";
import { isTeamRole, isValidEmail } from "@/lib/team/team-membership";
import {
  listOwnerInvites,
  setInviteStatus,
  TeamHttpError,
  teamErrorResponse,
  upsertInvite,
  verifyAccount
} from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Titolare: lista inviti/operatori del proprio centro (desktop e PWA). */
export async function GET(request: Request) {
  try {
    const owner = await verifyAccount(request);
    return NextResponse.json({ invites: await listOwnerInvites(owner) });
  } catch (error) {
    return teamErrorResponse(error, "Lista dipendenti non disponibile.");
  }
}

/** Titolare: crea/aggiorna invito dipendente (owner = uid del token). */
export async function POST(request: Request) {
  try {
    const owner = await verifyAccount(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(body.email ?? "");
    const displayName = String(body.displayName ?? "").trim();
    const role = body.role;
    if (!isValidEmail(email)) throw new TeamHttpError(400, "Inserisci un'email valida.");
    if (!displayName) throw new TeamHttpError(400, "Inserisci il nome della dipendente.");
    if (!isTeamRole(role)) throw new TeamHttpError(400, "Ruolo non valido.");
    const result = await upsertInvite(owner, {
      operatorId: typeof body.operatorId === "string" && body.operatorId ? body.operatorId : undefined,
      email,
      displayName,
      role
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return teamErrorResponse(error, "Invito non registrato.");
  }
}

/** Titolare: disattiva / riattiva / rimuove una dipendente. */
export async function PATCH(request: Request) {
  try {
    const owner = await verifyAccount(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const operatorId = String(body.operatorId ?? "");
    const action = body.action;
    if (!operatorId) throw new TeamHttpError(400, "Dipendente non indicata.");
    if (action !== "disable" && action !== "enable" && action !== "remove") {
      throw new TeamHttpError(400, "Azione non valida.");
    }
    return NextResponse.json(await setInviteStatus(owner, operatorId, action));
  } catch (error) {
    return teamErrorResponse(error, "Aggiornamento non riuscito.");
  }
}
