import { NextResponse } from "next/server";
import {
  activeMembershipsFor,
  pendingInvitesFor,
  teamErrorResponse,
  verifyAccount
} from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Membership attive + inviti in attesa per l'account loggato. */
export async function GET(request: Request) {
  try {
    const account = await verifyAccount(request);
    const [memberships, pendingInvites] = await Promise.all([
      activeMembershipsFor(account),
      pendingInvitesFor(account)
    ]);
    return NextResponse.json({ memberships, pendingInvites });
  } catch (error) {
    return teamErrorResponse(error, "Non siamo riusciti a verificare il tuo accesso al centro.");
  }
}
