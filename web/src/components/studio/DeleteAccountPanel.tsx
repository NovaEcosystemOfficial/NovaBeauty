"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import {
  AccountDeletionPartialError,
  deleteAccountAndData
} from "@/lib/firebase/account-deletion";
import { DELETE_CONFIRMATION_PHRASE, isDeleteConfirmationValid } from "@/lib/firebase/account-deletion-logic";
import { getReadableAuthError } from "@/lib/firebase/errors";

export function DeleteAccountPanel() {
  const { user } = useAuth();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!user) {
      setError("Sessione non valida. Accedi di nuovo.");
      return;
    }
    if (!isDeleteConfirmationValid(confirmation)) {
      setError(`Per confermare scrivi ${DELETE_CONFIRMATION_PHRASE}.`);
      return;
    }

    setIsDeleting(true);
    try {
      await deleteAccountAndData(user, password);
      router.replace(routes.login);
    } catch (deletionError) {
      if (deletionError instanceof AccountDeletionPartialError) {
        setError(deletionError.message);
      } else {
        setError(getReadableAuthError(deletionError));
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Card className="space-y-4 border-beauty-danger/30">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-danger/10 text-beauty-danger">
          <Trash2 className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-[16px] font-bold text-beauty-text">Elimina account e dati</h3>
          <p className="mt-1 text-[13px] leading-5 text-beauty-muted">
            Elimina in modo permanente il tuo account Beauty&amp;Souls, clienti, agenda, servizi,
            magazzino, diario e fotografie. L&apos;operazione non puo&apos; essere annullata: prima
            scarica un backup se vuoi conservare una copia.
          </p>
        </div>
      </div>

      {!isOpen ? (
        <button
          type="button"
          className="inline-flex h-11 items-center justify-center rounded-[15px] border border-beauty-danger/40 px-4 text-[14px] font-semibold text-beauty-danger"
          onClick={() => setIsOpen(true)}
        >
          Voglio eliminare il mio account
        </button>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <FormField
            label="Password attuale"
            name="delete-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <FormField
            label={`Scrivi ${DELETE_CONFIRMATION_PHRASE} per confermare`}
            name="delete-confirmation"
            type="text"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            required
          />
          {error ? <ErrorMessage message={error} /> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isDeleting}
              className="inline-flex h-11 items-center justify-center rounded-[15px] bg-beauty-danger px-4 text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {isDeleting ? "Eliminazione in corso..." : "Elimina definitivamente"}
            </button>
            <button
              type="button"
              disabled={isDeleting}
              className="inline-flex h-11 items-center justify-center rounded-[15px] border border-beauty-border px-4 text-[14px] font-semibold text-beauty-text disabled:opacity-60"
              onClick={() => {
                setIsOpen(false);
                setPassword("");
                setConfirmation("");
                setError("");
              }}
            >
              Annulla
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
