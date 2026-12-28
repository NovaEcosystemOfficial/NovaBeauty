"use client";

import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { Check, Crown, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { SubpageHeader } from "@/components/layout/SubpageHeader";
import { Card } from "@/components/ui/Card";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import { trialEndDate, type SubscriptionStatus } from "@/lib/commercial/commercial-foundations";
import { db } from "@/lib/firebase/client";

type SubscriptionDocument = {
  plan: "free" | "premium";
  status: SubscriptionStatus;
  trialEndsAt?: Timestamp | null;
  currentPeriodEnd?: Timestamp | null;
};

const plans = [
  {
    id: "free" as const,
    name: "Free",
    description: "Per iniziare a organizzare il centro.",
    features: ["Agenda e clienti", "Servizi", "Magazzino base", "Statistiche mensili"]
  },
  {
    id: "premium" as const,
    name: "Premium",
    description: "Per centri che vogliono crescere e automatizzare.",
    features: ["Prenotazioni online", "Promemoria automatici", "Operatori e ruoli", "Backup ed esportazioni avanzate"]
  }
];

export function SubscriptionManager() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<SubscriptionDocument | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      doc(db, `novabeautyUsers/${user.uid}/subscription/main`),
      (snapshot) => {
        setSubscription(snapshot.exists() ? (snapshot.data() as SubscriptionDocument) : null);
      },
      (snapshotError) => {
        console.error("Subscription subscription failed", snapshotError);
        setError("Non siamo riusciti a caricare l'abbonamento.");
      }
    );
  }, [user]);

  async function startTrial() {
    if (!user) return;
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const trialEndsAt = trialEndDate();
      await setDoc(
        doc(db, `novabeautyUsers/${user.uid}/subscription/main`),
        {
          ownerId: user.uid,
          plan: "premium",
          status: "trialing",
          trialEndsAt: Timestamp.fromDate(trialEndsAt),
          currentPeriodEnd: Timestamp.fromDate(trialEndsAt),
          provider: null,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setSuccess(`Prova Premium attiva fino al ${trialEndsAt.toLocaleDateString("it-IT")}.`);
    } catch (saveError) {
      console.error("Trial start failed", saveError);
      setError("Non siamo riusciti ad avviare la prova.");
    } finally {
      setIsSaving(false);
    }
  }

  async function chooseFree() {
    if (!user) return;
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      await setDoc(
        doc(db, `novabeautyUsers/${user.uid}/subscription/main`),
        {
          ownerId: user.uid,
          plan: "free",
          status: "active",
          provider: null,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setSuccess("Piano Free attivo.");
    } catch (saveError) {
      console.error("Free plan save failed", saveError);
      setError("Non siamo riusciti ad attivare il piano Free.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SubpageHeader title="Abbonamento" subtitle="Piani, prova gratuita e stato del centro." backHref={routes.studio} />

      <Card>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-beauty-muted">Stato attuale</p>
        <p className="mt-2 text-[22px] font-bold text-beauty-text">
          {subscription ? `${subscription.plan === "premium" ? "Premium" : "Free"} · ${subscription.status}` : "Nessun piano registrato"}
        </p>
        {subscription?.trialEndsAt ? (
          <p className="mt-1 text-[13px] text-beauty-muted">
            Prova fino al {subscription.trialEndsAt.toDate().toLocaleDateString("it-IT")}
          </p>
        ) : null}
      </Card>

      {error ? <ErrorMessage message={error} /> : null}
      {success ? <SuccessMessage message={success} /> : null}

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((plan) => (
          <Card key={plan.id} className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-beauty-primary/12 text-beauty-primary">
                {plan.id === "premium" ? <Crown className="size-5" aria-hidden="true" /> : <Sparkles className="size-5" aria-hidden="true" />}
              </span>
              <div>
                <h2 className="text-[20px] font-bold text-beauty-text">{plan.name}</h2>
                <p className="text-[13px] text-beauty-muted">{plan.description}</p>
              </div>
            </div>
            <ul className="space-y-2">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-center gap-2 text-[14px] text-beauty-text">
                  <Check className="size-4 text-beauty-mint" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            {plan.id === "premium" ? (
              <PrimaryButton type="button" disabled={isSaving || subscription?.status === "trialing"} onClick={() => void startTrial()} className="w-full">
                {subscription?.status === "trialing" ? "Prova già attiva" : "Prova Premium 14 giorni"}
              </PrimaryButton>
            ) : (
              <PrimaryButton type="button" disabled={isSaving} onClick={() => void chooseFree()} className="w-full">
                Usa piano Free
              </PrimaryButton>
            )}
          </Card>
        ))}
      </div>

      <p className="text-[13px] leading-5 text-beauty-muted">
        I pagamenti reali non sono attivi. Il collegamento a Stripe o altro provider, prezzi e fatturazione
        richiedono autorizzazione e configurazione server.
      </p>
    </div>
  );
}
