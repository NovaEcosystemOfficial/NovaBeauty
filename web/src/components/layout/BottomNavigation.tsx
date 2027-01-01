"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { Calendar, CalendarDays, Home, PanelsTopLeft, Scissors, UserRound, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { NotificationBadge } from "@/components/notifications/NotificationBadge";
import { useTeamMe } from "@/components/team/TeamAccess";
import { useAuth } from "@/contexts/AuthContext";
import { mainNavigation } from "@/lib/constants/navigation";
import { isStudioSectionPath, routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import {
  EMPLOYEE_TAB_CHANGE_EVENT,
  employeeNavigation,
  parseEmployeeTab,
  type EmployeeTab
} from "@/lib/team/employee-view";
import { parsePhoneView, resolvePhoneView } from "@/lib/team/view-context";
import { cn } from "@/lib/utils/cn";
import type { ProfileDocument } from "@/types/firestore";

const icons = {
  home: Home,
  clients: Users,
  appointments: Calendar,
  services: Scissors,
  studio: PanelsTopLeft
};

const employeeIcons: Record<EmployeeTab, typeof Home> = {
  oggi: CalendarDays,
  appuntamenti: Calendar,
  profilo: UserRound
};

export function BottomNavigation() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { team } = useTeamMe();
  const [profile, setProfile] = useState<Partial<ProfileDocument> | null>(null);
  const [storedView, setStoredView] = useState<ReturnType<typeof parsePhoneView>>(null);
  const [employeeTab, setEmployeeTab] = useState<EmployeeTab>("oggi");

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, profilePath(user.uid)), (snapshot) => {
      setProfile(snapshot.exists() ? (snapshot.data() as Partial<ProfileDocument>) : null);
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const sync = () => {
      const requested = parsePhoneView(new URLSearchParams(window.location.search).get("vista"));
      const stored = parsePhoneView(window.localStorage.getItem(`beautysouls-phone-view-${user.uid}`));
      setStoredView(requested || stored);
      setEmployeeTab(parseEmployeeTab(window.location.hash));
    };
    const syncEmployeeTab = (event: Event) => {
      const tab = (event as CustomEvent<EmployeeTab>).detail;
      if (tab) setEmployeeTab(tab);
      else sync();
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    window.addEventListener(EMPLOYEE_TAB_CHANGE_EVENT, syncEmployeeTab);
    window.addEventListener("storage", sync);
    window.addEventListener("beautysouls-phone-view-change", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
      window.removeEventListener(EMPLOYEE_TAB_CHANGE_EVENT, syncEmployeeTab);
      window.removeEventListener("storage", sync);
      window.removeEventListener("beautysouls-phone-view-change", sync);
    };
  }, [user, pathname]);

  const hasMembership = Boolean(team?.memberships[0]);
  const hasOwnBusiness = Boolean(profile?.onboardingCompleted && profile?.businessName);
  const activeView = resolvePhoneView({
    requested: pathname === routes.dipendente ? "employee" : storedView,
    hasMembership,
    hasOwnBusiness
  });
  const employeeMode = hasMembership && activeView === "employee";

  if (employeeMode) {
    return (
      <nav aria-label="Navigazione dipendente" className="fixed inset-x-0 bottom-0 z-50 border-t border-beauty-border/80 bg-beauty-surface/88 shadow-beauty-floating backdrop-blur-xl">
        <div className="mx-auto grid h-16 max-w-md grid-cols-3 pb-[max(env(safe-area-inset-bottom),0px)]">
          {employeeNavigation.map((item) => {
            const Icon = employeeIcons[item.tab];
            const isActive = employeeTab === item.tab;
            return (
              <Link
                key={item.tab}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  setEmployeeTab(item.tab);
                  window.dispatchEvent(
                    new CustomEvent<EmployeeTab>(EMPLOYEE_TAB_CHANGE_EVENT, { detail: item.tab })
                  );
                }}
                className={cn(
                  "flex min-h-16 touch-manipulation flex-col items-center justify-center gap-1 text-[12px] text-beauty-muted transition",
                  isActive && "text-beauty-primary"
                )}
              >
                <span className={cn("grid size-8 place-items-center rounded-full", isActive && "bg-beauty-primary/12")}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-beauty-border/80 bg-beauty-surface/88 shadow-beauty-floating backdrop-blur-xl">
      <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 pb-[max(env(safe-area-inset-bottom),0px)]">
        {mainNavigation.map((item) => {
          const Icon = icons[item.icon];
          const isActive = item.icon === "studio" ? isStudioSectionPath(pathname) : pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[12px] text-beauty-muted transition",
                isActive && "text-beauty-primary"
              )}
            >
              <span className={cn("relative grid size-8 place-items-center rounded-full", isActive && "bg-beauty-primary/12")}>
                <Icon aria-hidden="true" className="size-5" />
                {item.icon === "studio" ? <NotificationBadge /> : null}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
