"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StudioHubCard } from "@/components/studio/StudioHubCard";
import { useUnreadNotificationCount } from "@/components/notifications/NotificationBadge";
import { TopHeader } from "@/components/layout/TopHeader";
import { PendingInvitesBanner, useTeamMe } from "@/components/team/TeamAccess";
import { ViewSwitcher } from "@/components/team/ViewSwitcher";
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
      <ViewSwitcher
        active="own"
        ownMode={profile?.aestheticMode}
        membership={team?.memberships[0] ?? null}
        pendingInvitesCount={team?.pendingInvites.length ?? 0}
        onSelect={selectView}
        onCheckInvites={reloadTeam}
      />
      <PendingInvitesBanner invites={team?.pendingInvites ?? []} onAccepted={() => void reloadTeam()} />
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
