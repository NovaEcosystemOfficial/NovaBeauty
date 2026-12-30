import { NextResponse } from "next/server";
import {
  acceptInvite,
  TeamHttpError,
  teamErrorResponse,
  verifyAccount
} from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dipendente: accetta l'invito corrispondente alla propria email. */
export async function POST(request: Request) {
  try {
    const account = await verifyAccount(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ownerUid = String(body.ownerUid ?? "");
    const operatorId = String(body.operatorId ?? "");
    if (!ownerUid || !operatorId) throw new TeamHttpError(400, "Invito non indicato.");
    const membership = await acceptInvite(account, ownerUid, operatorId);
    return NextResponse.json({ membership });
  } catch (error) {
    return teamErrorResponse(error, "Accettazione non riuscita.");
  }
}
