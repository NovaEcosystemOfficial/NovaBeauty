import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminFirestore, ServerConfigurationError } from "@/lib/server/firebase-admin";
import { verifyStripeSignature } from "@/lib/subscription/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StripeEvent = {
  type: string;
  data: {
    object: {
      metadata?: { ownerId?: string };
      status?: string;
      current_period_end?: number;
      trial_end?: number | null;
    };
  };
};

export async function POST(request: Request) {
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: "Webhook pagamenti non configurato." },
        { status: 503 }
      );
    }

    const payload = await request.text();
    const signature = request.headers.get("stripe-signature") || "";
    if (!verifyStripeSignature(payload, signature, secret)) {
      return NextResponse.json({ error: "Firma webhook non valida." }, { status: 400 });
    }

    const event = JSON.parse(payload) as StripeEvent;
    const ownerId = event.data.object.metadata?.ownerId;
    if (!ownerId) {
      return NextResponse.json({ received: true, ignored: "missing ownerId" });
    }

    const statusByStripeStatus: Record<string, string> = {
      trialing: "trialing",
      active: "active",
      past_due: "past_due",
      canceled: "cancelled",
      unpaid: "expired",
      incomplete_expired: "expired"
    };
    const status = statusByStripeStatus[event.data.object.status || ""] || "expired";
    const periodEnd = event.data.object.current_period_end
      ? Timestamp.fromMillis(event.data.object.current_period_end * 1000)
      : null;
    const trialEnd = event.data.object.trial_end
      ? Timestamp.fromMillis(event.data.object.trial_end * 1000)
      : null;

    await getAdminFirestore()
      .doc(`novabeautyUsers/${ownerId}/subscription/main`)
      .set(
        {
          ownerId,
          plan: status === "expired" || status === "cancelled" ? "free" : "premium",
          status,
          provider: "stripe",
          currentPeriodEnd: periodEnd,
          trialEndsAt: trialEnd,
          lastWebhookEvent: event.type,
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );

    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof ServerConfigurationError) {
      return NextResponse.json(
        { error: "Webhook pagamenti non configurato: mancano credenziali Firebase Admin." },
        { status: 503 }
      );
    }
    console.error("Subscription webhook failed", error);
    return NextResponse.json({ error: "Webhook non elaborato." }, { status: 500 });
  }
}
