import { Suspense } from "react";
import { PackagesManager } from "@/components/packages/PackagesManager";
import { TopHeader } from "@/components/layout/TopHeader";
import { Skeleton } from "@/components/ui/Skeleton";

export default function StudioPacchettiPage() {
  return (
    <div className="space-y-6">
      <TopHeader title="Pacchetti sedute" subtitle="Sedute residue, scadenze e valore reale" />
      <Suspense fallback={<Skeleton className="h-40 rounded-[28px]" />}>
        <PackagesManager />
      </Suspense>
    </div>
  );
}
