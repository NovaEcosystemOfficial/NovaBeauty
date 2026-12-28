"use client";

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc
} from "firebase/firestore";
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
import type { OperatorRole } from "@/lib/commercial/commercial-foundations";

type OperatorInvite = {
  id: string;
  email: string;
  displayName: string;
  role: Exclude<OperatorRole, "owner">;
  status: "invited" | "active" | "disabled";
};

const roleLabels: Record<OperatorInvite["role"], string> = {
  admin: "Amministratore",
  operator: "Operatore",
  viewer: "Sola lettura"
};

export function OperatorsManager() {
  const { user } = useAuth();
  const [operators, setOperators] = useState<OperatorInvite[]>([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<OperatorInvite["role"]>("operator");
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
          snapshot.docs.map((document) => ({ id: document.id, ...(document.data() as Omit<OperatorInvite, "id">) }))
        );
        setIsLoading(false);
      },
      (snapshotError) => {
        console.error("Operators subscription failed", snapshotError);
        setError("Non siamo riusciti a caricare gli operatori.");
        setIsLoading(false);
      }
    );
  }, [user]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Inserisci un'email valida.");
      return;
    }
    if (operators.some((operator) => operator.email === normalizedEmail)) {
      setError("Questo operatore è già presente.");
      return;
    }

    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const inviteRef = doc(collection(db, `novabeautyUsers/${user.uid}/operators`));
      await setDoc(inviteRef, {
        ownerId: user.uid,
        email: normalizedEmail,
        displayName: displayName.trim(),
        role,
        status: "invited",
        invitedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setEmail("");
      setDisplayName("");
      setSuccess("Invito registrato. L'accesso diventa attivo dopo l'accettazione e l'abilitazione membership.");
    } catch (saveError) {
      console.error("Operator invite failed", saveError);
      setError("Non siamo riusciti a registrare l'invito.");
    } finally {
      setIsSaving(false);
    }
  }

  async function updateOperator(operator: OperatorInvite, changes: Partial<OperatorInvite>) {
    if (!user) return;
    try {
      await updateDoc(doc(db, `novabeautyUsers/${user.uid}/operators/${operator.id}`), {
        ...changes,
        updatedAt: serverTimestamp()
      });
    } catch (updateError) {
      console.error("Operator update failed", updateError);
      setError("Non siamo riusciti ad aggiornare l'operatore.");
    }
  }

  async function removeOperator(operator: OperatorInvite) {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `novabeautyUsers/${user.uid}/operators/${operator.id}`));
      setSuccess("Operatore rimosso.");
    } catch (deleteError) {
      console.error("Operator delete failed", deleteError);
      setError("Non siamo riusciti a rimuovere l'operatore.");
    }
  }

  return (
    <div className="space-y-5">
      <SubpageHeader title="Operatori" subtitle="Team, inviti, ruoli e permessi del centro." backHref={routes.studio} />

      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-primary/12 text-beauty-primary">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-beauty-text">Invita un operatore</h2>
            <p className="mt-1 text-[13px] leading-5 text-beauty-muted">
              L&apos;invito e il ruolo vengono salvati nel centro. L&apos;accesso condiviso richiede
              l&apos;abilitazione delle membership nelle regole Firebase.
            </p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={handleInvite}>
          <div className="grid gap-4 md:grid-cols-3">
            <FormField label="Nome" name="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            <FormField label="Email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Ruolo</span>
              <select
                className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none"
                value={role}
                onChange={(event) => setRole(event.target.value as OperatorInvite["role"])}
              >
                <option value="admin">Amministratore</option>
                <option value="operator">Operatore</option>
                <option value="viewer">Sola lettura</option>
              </select>
            </label>
          </div>
          {error ? <ErrorMessage message={error} /> : null}
          {success ? <SuccessMessage message={success} /> : null}
          <PrimaryButton type="submit" disabled={isSaving}>
            <MailPlus className="size-5" aria-hidden="true" />
            {isSaving ? "Invio..." : "Registra invito"}
          </PrimaryButton>
        </form>
      </Card>

      {isLoading ? (
        <Skeleton className="h-24" />
      ) : operators.length === 0 ? (
        <EmptyState title="Nessun operatore" description="Invita il primo membro del team." />
      ) : (
        <div className="space-y-3">
          {operators.map((operator) => (
            <Card key={operator.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-bold text-beauty-text">{operator.displayName || operator.email}</p>
                  <p className="truncate text-[13px] text-beauty-muted">
                    {operator.email} · {roleLabels[operator.role]} · {operator.status}
                  </p>
                </div>
                <SecondaryButton type="button" className="h-10 px-3" onClick={() => void removeOperator(operator)}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </SecondaryButton>
              </div>
              <div className="flex flex-wrap gap-2">
                <SecondaryButton type="button" className="h-9 px-3 text-[13px]" onClick={() => void updateOperator(operator, { status: "active" })}>
                  Attiva
                </SecondaryButton>
                <SecondaryButton type="button" className="h-9 px-3 text-[13px]" onClick={() => void updateOperator(operator, { status: "disabled" })}>
                  Disattiva
                </SecondaryButton>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
