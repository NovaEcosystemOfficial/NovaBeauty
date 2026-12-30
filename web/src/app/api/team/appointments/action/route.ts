import { NextResponse } from "next/server";
import {
  employeeAppointmentAction,
  TeamHttpError,
  teamErrorResponse,
  verifyAccount,
  type EmployeeAction
} from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dipendente: inizia / completa / segnala un suo appuntamento. */
export async function POST(request: Request) {
  try {
    const account = await verifyAccount(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ownerUid = String(body.ownerUid ?? "");
    const operatorId = String(body.operatorId ?? "");
    const appointmentId = String(body.appointmentId ?? "");
    const action = body.action as EmployeeAction;
    if (!ownerUid || !operatorId || !appointmentId) {
      throw new TeamHttpError(400, "Appuntamento non indicato.");
    }
    if (action !== "start" && action !== "complete" && action !== "report") {
      throw new TeamHttpError(400, "Azione non valida.");
    }
    const result = await employeeAppointmentAction(account, {
      ownerUid,
      operatorId,
      appointmentId,
      action,
      note: typeof body.note === "string" ? body.note : undefined,
      delayMinutes: typeof body.delayMinutes === "number" ? body.delayMinutes : undefined
    });
    return NextResponse.json(result);
  } catch (error) {
    return teamErrorResponse(error, "Azione non riuscita.");
  }
}
