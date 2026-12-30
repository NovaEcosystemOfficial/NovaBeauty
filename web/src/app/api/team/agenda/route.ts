import { NextResponse } from "next/server";
import {
  employeeAgenda,
  TeamHttpError,
  teamErrorResponse,
  verifyAccount
} from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Agenda dipendente: solo appuntamenti assegnati a lei. */
export async function GET(request: Request) {
  try {
    const account = await verifyAccount(request);
    const url = new URL(request.url);
    const ownerUid = url.searchParams.get("ownerUid") ?? "";
    const operatorId = url.searchParams.get("operatorId") ?? "";
    if (!ownerUid || !operatorId) throw new TeamHttpError(400, "Centro non indicato.");
    return NextResponse.json(await employeeAgenda(account, ownerUid, operatorId));
  } catch (error) {
    return teamErrorResponse(error, "Agenda non disponibile.");
  }
}
