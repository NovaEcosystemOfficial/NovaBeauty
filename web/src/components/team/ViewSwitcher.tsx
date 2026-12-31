"use client";

import { Building2, Check, Monitor, RefreshCw, UserRound, UsersRound } from "lucide-react";
import { useState } from "react";
import { ownViewLabels, type AestheticMode, type PhoneView } from "@/lib/team/view-context";
import type { MembershipRecord } from "@/lib/team/team-membership";
import { cn } from "@/lib/utils/cn";

export function ViewSwitcher({
  active,
  ownMode,
  membership,
  pendingInvitesCount = 0,
  onSelect,
  onCheckInvites
}: {
  active: PhoneView;
  ownMode?: AestheticMode;
  membership?: MembershipRecord | null;
  pendingInvitesCount?: number;
  onSelect: (view: PhoneView) => void;
  onCheckInvites?: () => Promise<void> | void;
}) {
  const [showInviteHelp, setShowInviteHelp] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const own = ownViewLabels(ownMode);

  async function checkInvites() {
    if (!onCheckInvites) return;
    setChecking(true);
    setChecked(false);
    try {
      await onCheckInvites();
      setChecked(true);
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-label="Cambia vista" className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-4 shadow-beauty-soft sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[12px] font-black uppercase tracking-[0.16em] text-beauty-primary">Cambia vista</p>
          <h2 className="mt-1 text-[22px] font-black leading-tight text-beauty-text">Come lavori sul telefono?</h2>
        </div>
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-beauty-muted">
          <Monitor className="size-4" aria-hidden="true" /> Titolare centro: desktop
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={active === "own"}
          onClick={() => onSelect("own")}
          className={cn(
            "min-h-32 rounded-[24px] border p-4 text-left transition active:scale-[0.99]",
            active === "own" ? "border-beauty-primary bg-beauty-primary/12" : "border-beauty-border/70 bg-beauty-card/70"
          )}
        >
          <span className="flex items-start justify-between gap-3">
            {ownMode === "centro_estetico" ? (
              <Building2 className="size-7 text-beauty-primary" aria-hidden="true" />
            ) : (
              <UserRound className="size-7 text-beauty-primary" aria-hidden="true" />
            )}
            {active === "own" ? <span className="inline-flex items-center gap-1 rounded-full bg-beauty-primary px-2.5 py-1 text-[12px] font-black text-white"><Check className="size-3.5" /> Attiva</span> : null}
          </span>
          <span className="mt-3 block text-[18px] font-black leading-tight text-beauty-text">{own.title}</span>
          <span className="mt-1 block text-[14px] leading-5 text-beauty-muted">{own.subtitle}</span>
        </button>

        <button
          type="button"
          aria-pressed={active === "employee"}
          onClick={() => {
            if (membership) onSelect("employee");
            else setShowInviteHelp((value) => !value);
          }}
          className={cn(
            "min-h-32 rounded-[24px] border p-4 text-left transition active:scale-[0.99]",
            active === "employee" ? "border-beauty-primary bg-beauty-primary/12" : "border-beauty-border/70 bg-beauty-card/70"
          )}
        >
          <span className="flex items-start justify-between gap-3">
            <UsersRound className="size-7 text-beauty-primary" aria-hidden="true" />
            {active === "employee" ? <span className="inline-flex items-center gap-1 rounded-full bg-beauty-primary px-2.5 py-1 text-[12px] font-black text-white"><Check className="size-3.5" /> Attiva</span> : null}
          </span>
          <span className="mt-3 block text-[18px] font-black leading-tight text-beauty-text">Dipendente</span>
          <span className="mt-1 block text-[14px] leading-5 text-beauty-muted">
            Lavoro in un centro{membership?.businessName ? ` · ${membership.businessName}` : ""}: solo i tuoi appuntamenti assegnati.
          </span>
        </button>
      </div>

      {!membership && showInviteHelp ? (
        <div className="mt-4 rounded-[20px] border border-dashed border-beauty-border bg-beauty-card/60 p-4">
          <p className="text-[15px] leading-6 text-beauty-muted">
            {pendingInvitesCount > 0
              ? "Hai un invito da accettare qui sotto: dopo l’accettazione questa vista si attiva."
              : "Per entrare come dipendente, la titolare deve invitarti da Studio → Dipendenti con la stessa email di questo account. Nessun dato viene mostrato senza invito attivo."}
          </p>
          {onCheckInvites ? (
            <button
              type="button"
              disabled={checking}
              onClick={() => void checkInvites()}
              className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-beauty-primary px-5 font-bold text-white disabled:opacity-60"
            >
              <RefreshCw className={cn("size-4", checking && "animate-spin")} aria-hidden="true" />
              {checking ? "Controllo..." : "Controlla inviti"}
            </button>
          ) : null}
          {checked && pendingInvitesCount === 0 ? (
            <p className="mt-2 text-[14px] font-semibold text-beauty-muted">Nessun invito trovato per questa email.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
