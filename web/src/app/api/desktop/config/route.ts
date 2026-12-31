import { NextResponse } from "next/server";
import { desktopPublicConfig } from "@/lib/server/desktop-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Config pubblica Firebase per il login desktop via Identity Toolkit REST.
 * Sono gli stessi valori NEXT_PUBLIC_* già esposti al browser e in
 * firebase-messaging-sw-config.json: nessuna credenziale server.
 */
export async function GET() {
  const config = desktopPublicConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Configurazione desktop non disponibile su questo ambiente." },
      { status: 503 }
    );
  }
  return NextResponse.json(config, {
    headers: { "Cache-Control": "no-store" }
  });
}
