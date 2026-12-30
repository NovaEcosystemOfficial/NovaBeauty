"use client";

import { UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import {
  acceptTeamInvite,
  fetchTeamMe,
  type PendingInvite,
  type TeamMeResponse
} from "@/lib/team/team-client";
import { teamRoleLabels } from "@/lib/team/team-membership";

export function useTeamMe() {
  const { user } = useAuth();
  const [team, setTeam] = useState<TeamMeResponse | null>(null);
  const [teamError, setTeamError] = useState("");
  const reload = useCallback(async () => {
    if (!user) return;
    try {
      setTeam(await fetchTeamMe(user));
      setTeamError("");
    } catch (error) {
      // Ambiente senza Admin configurato: la dashboard titolare resta usabile.
      console.error("Team membership check failed", error);
      setTeam({ memberships: [], pendingInvites: [] });
      setTeamError(error instanceof Error ? error.message : "");
    }
  }, [user]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { team, teamError, reloadTeam: reload };
}

export function PendingInvitesBanner({
  invites,
  onAccepted
}: {
  invites: PendingInvite[];
  onAccepted: () => void;
}) {
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  if (invites.length === 0 && !success) return null;

  async function accept(invite: PendingInvite) {
    if (!user) return;
    setBusyId(invite.operatorId);
    setError("");
    try {
      await acceptTeamInvite(user, invite.ownerUid, invite.operatorId);
      setSuccess(`Benvenuta nel team di ${invite.businessName}! Ora vedi i tuoi appuntamenti.`);
      onAccepted();
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : "Accettazione non riuscita.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      aria-label="Inviti dipendente"
      className="space-y-3 rounded-[28px] border border-beauty-primary/40 bg-beauty-primary/10 p-5 shadow-beauty-soft"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-primary text-white">
          <UsersRound className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[20px] font-black text-beauty-text">Hai un invito come dipendente</h2>
          <p className="mt-1 text-[14px] leading-5 text-beauty-muted">
            Accettalo per vedere solo i tuoi appuntamenti, con cabina e trattamento.
          </p>
        </div>
      </div>
      {invites.map((invite) => (
        <div
          key={`${invite.ownerUid}-${invite.operatorId}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-beauty-border/70 bg-beauty-elevated/90 p-4"
        >
          <div className="min-w-0">
            <p className="font-bold text-beauty-text">{invite.businessName}</p>
            <p className="text-[13px] text-beauty-muted">
              {invite.displayName} · {teamRoleLabels[invite.role]}
            </p>
          </div>
          <PrimaryButton
            type="button"
            disabled={busyId === invite.operatorId}
            onClick={() => void accept(invite)}
          >
            {busyId === invite.operatorId ? "Accettazione..." : "Accetta invito"}
          </PrimaryButton>
        </div>
      ))}
      {error ? <ErrorMessage message={error} /> : null}
      {success ? <SuccessMessage message={success} /> : null}
    </section>
  );
}
