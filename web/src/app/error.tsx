"use client";

import { PrimaryButton } from "@/components/ui/PrimaryButton";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center px-4 text-center">
      <h1 className="text-[28px] font-bold text-beauty-text">Qualcosa non ha funzionato</h1>
      <p className="mt-3 text-[15px] leading-6 text-beauty-muted">
        Riprova tra qualche istante. I dati salvati non vengono modificati da questo errore.
      </p>
      <PrimaryButton type="button" onClick={reset} className="mt-6">
        Riprova
      </PrimaryButton>
    </main>
  );
}
