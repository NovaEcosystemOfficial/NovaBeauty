"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StudioHubCard } from "@/components/studio/StudioHubCard";
import { useUnreadNotificationCount } from "@/components/notifications/NotificationBadge";
import { TopHeader } from "@/components/layout/TopHeader";
import { PendingInvitesBanner, useTeamMe } from "@/components/team/TeamAccess";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import { studioHubActiveSections } from "@/lib/constants/studio-hub";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import type { PhoneView } from "@/lib/team/view-context";
import type { ProfileDocument } from "@/types/firestore";

export function StudioHome() {
  const unreadCount = useUnreadNotificationCount();
  const router = useRouter();
  const { user } = useAuth();
  const { team, reloadTeam } = useTeamMe();
  const [profile, setProfile] = useState<Partial<ProfileDocument> | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, profilePath(user.uid)), (snapshot) => {
      setProfile(snapshot.exists() ? (snapshot.data() as Partial<ProfileDocument>) : null);
    });
  }, [user]);

  const selectView = (view: PhoneView) => {
    if (user) window.localStorage.setItem(`beautysouls-phone-view-${user.uid}`, view);
    router.push(`${routes.dashboard}?vista=${view === "employee" ? "dipendente" : "indipendente"}`);
  };

  return (
    <div className="space-y-5">
      <TopHeader title="Studio" subtitle="Gestisci attività, strumenti e preferenze Beauty&Souls." />
      {team?.memberships[0] ? (
        <button
          type="button"
          onClick={() => selectView("employee")}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-[24px] border border-beauty-border/70 bg-beauty-elevated/90 px-5 text-left shadow-beauty-soft transition active:scale-[0.99]"
        >
          <span>
            <span className="block text-[15px] font-black text-beauty-text">Vista dipendente</span>
            <span className="mt-0.5 block text-[13px] text-beauty-muted">
              {team.memberships[0].businessName || "Centro collegato"} · solo i tuoi appuntamenti
            </span>
          </span>
          <span className="shrink-0 text-[14px] font-black text-beauty-primary">Apri</span>
        </button>
      ) : null}
      <PendingInvitesBanner invites={team?.pendingInvites ?? []} onAccepted={() => void reloadTeam()} />
      <section className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
        <h2 className="text-[20px] font-black text-beauty-text">Wizard iniziale</h2>
        <p className="mt-2 text-[15px] leading-6 text-beauty-muted">Rivedi intro e ruolo: estetista indipendente, centro o dipendente. Non cancella i tuoi dati.</p>
        <button type="button" onClick={() => setWizardOpen(true)} className="mt-4 inline-flex min-h-12 items-center rounded-full bg-beauty-primary px-6 font-bold text-white shadow-beauty transition active:scale-[0.98]">
          Rivedi intro e ruolo
        </button>
      </section>
      {wizardOpen && user ? (
        <OnboardingWizard userId={user.uid} profile={profile} pendingInvites={team?.pendingInvites ?? []} onTeamReload={reloadTeam} onDone={() => setWizardOpen(false)} replay />
      ) : null}
      <div className="grid gap-3">
        {studioHubActiveSections.map((section) => (
          <StudioHubCard
            key={section.id}
            title={section.title}
            subtitle={section.description}
            href={section.href}
            icon={section.icon}
            tone={section.tone}
            badgeCount={section.id === "notifiche" ? unreadCount : 0}
          />
        ))}
      </div>
    </div>
  );
}
