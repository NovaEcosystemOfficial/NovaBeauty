import Link from "next/link";
import { DemoApp } from "@/components/demo/DemoApp";
import { isDemoModeEnabled } from "@/lib/demo/demo-data";
import { routes } from "@/lib/constants/routes";

export default function DemoPage() {
  if (!isDemoModeEnabled()) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-xl place-items-center px-4 text-center">
        <div className="space-y-4">
          <h1 className="text-3xl font-bold">Demo non attiva</h1>
          <p className="text-beauty-muted">La modalità demo è disponibile solo negli ambienti Preview configurati.</p>
          <Link className="inline-flex h-12 items-center rounded-[15px] bg-beauty-primary px-5 font-semibold text-white" href={routes.login}>
            Vai al login
          </Link>
        </div>
      </main>
    );
  }

  return <DemoApp />;
}
