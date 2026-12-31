import { NextResponse } from "next/server";
import {
  applyDesktopSync,
  DesktopSyncHttpError,
  getDesktopSync,
  validateDesktopChangesBody
} from "@/lib/server/desktop-sync";
import { ServerConfigurationError } from "@/lib/server/firebase-admin";
import { TeamHttpError, verifyAccount } from "@/lib/server/team-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 5_000_000;

function desktopErrorResponse(error: unknown, fallback: string) {
  if (error instanceof TeamHttpError || error instanceof DesktopSyncHttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ServerConfigurationError) {
    return NextResponse.json(
      { error: "Sincronizzazione desktop non ancora configurata su questo ambiente." },
      { status: 503 }
    );
  }
  console.error("Desktop sync API failed", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/**
 * Sync desktop titolare: l'uid viene solo dal token Firebase verificato.
 * GET = snapshot completo del proprio namespace, date in ISO.
 */
export async function GET(request: Request) {
  try {
    const account = await verifyAccount(request);
    return NextResponse.json(await getDesktopSync(account));
  } catch (error) {
    return desktopErrorResponse(error, "Sincronizzazione non disponibile.");
  }
}

/**
 * POST = batch di cambiamenti con controllo conflitti per documento.
 * Errori/conflitti sono per-change; il batch fallisce solo per
 * auth/body non valido o configurazione server mancante.
 */
export async function POST(request: Request) {
  try {
    const account = await verifyAccount(request);
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > MAX_BODY_BYTES) {
      throw new DesktopSyncHttpError(400, "Richiesta troppo grande: riduci il numero di cambiamenti.");
    }
    const body = await request.json().catch(() => {
      throw new DesktopSyncHttpError(400, "Body non valido: atteso JSON.");
    });
    const changes = validateDesktopChangesBody(body);
    return NextResponse.json(await applyDesktopSync(account, changes));
  } catch (error) {
    return desktopErrorResponse(error, "Sincronizzazione non riuscita.");
  }
}
