"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { MailPlus, Trash2, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { SubpageHeader } from "@/components/layout/SubpageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { createTeamInvite, updateTeamInvite } from "@/lib/team/team-client";
import {
  isValidEmail,
  normalizeEmail,
  operatorStatusLabels,
  teamRoleLabels,
  type OperatorStatus,
  type TeamRole
} from "@/lib/team/team-membership";

type OperatorInvite = {
  id: string;
  email: string;
  displayName: string;
  role: TeamRole;
  status: OperatorStatus;
  memberUid?: string | null;
};

export function OperatorsManager() {
  const { user } = useAuth();
  const [operators, setOperators] = useState<OperatorInvite[]>([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<TeamRole>("operator");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) {
      setOperators([]);
      setIsLoading(false);
      return;
    }
    return onSnapshot(
      query(collection(db, `novabeautyUsers/${user.uid}/operators`), orderBy("email", "asc")),
      (snapshot) => {
        setOperators(
          snapshot.docs.map((document) => ({
            id: document.id,
            ...(document.data() as Omit<OperatorInvite, "id">)
          }))
        );
        setIsLoading(false);
      },
      (snapshotError) => {
        console.error("Operators subscription failed", snapshotError);
        setError("Non siamo riusciti a caricare le dipendenti.");
        setIsLoading(false);
      }
    );
  }, [user]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      setError("Inserisci un'email valida.");
      return;
    }
    if (!displayName.trim()) {
      setError("Inserisci il nome della dipendente.");
      return;
    }
    if (operators.some((operator) => normalizeEmail(operator.email) === normalizedEmail)) {
      setError("Questa email è già tra le dipendenti.");
      return;
    }
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      await createTeamInvite(user, { email: normalizedEmail, displayName: displayName.trim(), role });
      setEmail("");
      setDisplayName("");
      setSuccess(
        "Invito registrato. Dille di registrarsi su Beauty&Souls con questa stessa email: troverà l'invito da accettare e vedrà solo i suoi appuntamenti."
      );
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Invito non registrato.");
    } finally {
      setIsSaving(false);
    }
  }

  async function changeStatus(operator: OperatorInvite, action: "disable" | "enable" | "remove") {
    if (!user) return;
    setError("");
    setSuccess("");
    try {
      await updateTeamInvite(user, operator.id, action);
      setSuccess(
        action === "remove"
          ? "Dipendente rimossa: non ha più accesso al centro."
          : action === "disable"
            ? "Dipendente disattivata: accesso bloccato subito."
            : "Dipendente riattivata."
      );
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Aggiornamento non riuscito.");
    }
  }

  return (
    <div className="space-y-5">
      <SubpageHeader
        title="Dipendenti"
        subtitle="Account veri per il team: ognuna vede solo i suoi appuntamenti."
        backHref={routes.studio}
      />
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-primary/12 text-beauty-primary">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-beauty-text">Invita una dipendente</h2>
            <p className="mt-1 text-[13px] leading-5 text-beauty-muted">
              Nessuna email viene inviata in automatico: registri nome ed email qui, lei si registra
              su Beauty&amp;Souls con la stessa email e accetta l&apos;invito. Vedrà solo gli
              appuntamenti assegnati a lei, senza incassi né statistiche del centro.
            </p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={handleInvite}>
          <div className="grid gap-4 md:grid-cols-3">
            <FormField label="Nome" name="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Es. Francesca" required />
            <FormField label="Email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Ruolo</span>
              <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}>
                <option value="operator">Operatrice</option>
                <option value="viewer">Sola lettura</option>
                <option value="admin">Amministratrice</option>
              </select>
              <span className="block text-[12px] font-normal text-beauty-muted">Operatrice inizia e completa i trattamenti; sola lettura guarda soltanto.</span>
            </label>
          </div>
          {error ? <ErrorMessage message={error} /> : null}
          {success ? <SuccessMessage message={success} /> : null}
          <PrimaryButton type="submit" disabled={isSaving}>
            <MailPlus className="size-5" aria-hidden="true" />
            {isSaving ? "Registrazione..." : "Registra invito"}
          </PrimaryButton>
        </form>
      </Card>
      {isLoading ? (
        <Skeleton className="h-24" />
      ) : operators.length === 0 ? (
        <EmptyState title="Nessuna dipendente" description="Invita la prima dipendente: poi assegnale gli appuntamenti dall'agenda." />
      ) : (
        <div className="space-y-3">
          {operators.map((operator) => (
            <Card key={operator.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-bold text-beauty-text">{operator.displayName || operator.email}</p>
                  <p className="truncate text-[13px] text-beauty-muted">{operator.email} · {teamRoleLabels[operator.role] ?? operator.role}</p>
                  <p className="mt-2 inline-flex rounded-full bg-beauty-primary/12 px-3 py-1 text-[12px] font-bold text-beauty-primary">
                    {operatorStatusLabels[operator.status] ?? operator.status}
                    {operator.status === "invited" ? " · in attesa di registrazione" : ""}
                  </p>
                </div>
                <SecondaryButton type="button" className="h-10 px-3" aria-label={`Rimuovi ${operator.displayName || operator.email}`} onClick={() => void changeStatus(operator, "remove")}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </SecondaryButton>
              </div>
              <div className="flex flex-wrap gap-2">
                {operator.status === "disabled" ? (
                  <SecondaryButton type="button" className="h-10 px-3 text-[13px]" onClick={() => void changeStatus(operator, "enable")}>Riattiva</SecondaryButton>
                ) : (
                  <SecondaryButton type="button" className="h-10 px-3 text-[13px]" onClick={() => void changeStatus(operator, "disable")}>Disattiva accesso</SecondaryButton>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
