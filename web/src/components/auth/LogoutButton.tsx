"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { useAuth } from "@/contexts/AuthContext";
import { getReadableAuthError } from "@/lib/firebase/errors";
import { routes } from "@/lib/constants/routes";

type LogoutButtonProps = {
  showEmail?: boolean;
};

export function LogoutButton({ showEmail = false }: LogoutButtonProps) {
  const { logout, user } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setError("");
    setIsSubmitting(true);

    try {
      await logout();
      router.replace(routes.login);
    } catch (authError) {
      setError(getReadableAuthError(authError));
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      {showEmail && user?.email ? (
        <p className="break-all text-[13px] text-beauty-muted">
          Account collegato: <span className="font-semibold text-beauty-text">{user.email}</span>
        </p>
      ) : null}
      <button
        type="button"
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[15px] border border-beauty-primary/50 bg-beauty-primary/15 px-5 text-[15px] font-bold text-beauty-primary transition active:scale-[0.98] disabled:opacity-60"
        disabled={isSubmitting}
        onClick={handleLogout}
      >
        <LogOut aria-hidden="true" className="size-5" />
        {isSubmitting ? "Uscita in corso..." : "Esci"}
      </button>
      {error ? <ErrorMessage message={error} /> : null}
    </div>
  );
}
