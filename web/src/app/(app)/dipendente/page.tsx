"use client";

import Link from "next/link";
import { EmployeeView } from "@/components/team/EmployeeView";
import { PendingInvitesBanner, useTeamMe } from "@/components/team/TeamAccess";
import { ViewSwitcher } from "@/components/team/ViewSwitcher";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/Skeleton";
import { routes } from "@/lib/constants/routes";

export default function EmployeePage() {
  const { team, reloadTeam } = useTeamMe();
  const router = useRouter();
  const membership = team?.memberships[0] ?? null;
  return (
    <div className="mx-auto w-full min-w-0 max-w-[430px] space-y-5 pb-4 animate-fade-up lg:max-w-3xl">
      <ViewSwitcher
        active="employee"
        membership={membership}
        pendingInvitesCount={team?.pendingInvites.length ?? 0}
        onSelect={(view) => router.push(`${routes.dashboard}?vista=${view === "employee" ? "dipendente" : "indipendente"}`)}
        onCheckInvites={reloadTeam}
      />
      <PendingInvitesBanner invites={team?.pendingInvites ?? []} onAccepted={() => void reloadTeam()} />
      {team === null ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-36" />
        </div>
      ) : membership ? (
        <EmployeeView membership={membership} />
      ) : (
        <section className="rounded-[28px] border border-dashed border-beauty-border bg-beauty-elevated/70 p-6 text-center">
          <h1 className="text-[24px] font-black text-beauty-text">Nessun centro collegato</h1>
          <p className="mt-2 text-[15px] leading-6 text-beauty-muted">
            Se lavori in un centro, chiedi alla titolare di invitarti da Studio → Dipendenti con la
            stessa email di questo account. L&apos;invito comparirà qui da accettare.
          </p>
          <Link
            href={routes.dashboard}
            className="mt-5 inline-flex min-h-12 items-center rounded-full bg-beauty-primary px-6 font-bold text-white"
          >
            Vai alla vista indipendente
          </Link>
        </section>
      )}
    </div>
  );
}
