import Link from "next/link";
import type { ReactNode } from "react";
import { routes } from "@/lib/constants/routes";

type LegalPageProps = {
  title: string;
  updatedAt: string;
  children: ReactNode;
};

export function LegalPage({ title, updatedAt, children }: LegalPageProps) {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-beauty-muted">
          Beauty&amp;Souls
        </p>
        <h1 className="text-[30px] font-bold text-beauty-text">{title}</h1>
        <p className="text-[13px] text-beauty-muted">Ultimo aggiornamento: {updatedAt}</p>
      </header>
      <div className="space-y-5 text-[15px] leading-7 text-beauty-text [&_h2]:text-[18px] [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
      <footer className="flex flex-wrap gap-4 border-t border-beauty-border pt-4 text-[13px] font-semibold text-beauty-primary">
        <Link href={routes.privacy}>Privacy</Link>
        <Link href={routes.termini}>Termini</Link>
        <Link href={routes.login}>Accedi</Link>
        <Link href={routes.register}>Registrati</Link>
      </footer>
    </main>
  );
}
