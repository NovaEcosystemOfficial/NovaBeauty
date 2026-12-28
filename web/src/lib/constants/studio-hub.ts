import type { LucideIcon } from "lucide-react";
import { BarChart3, Bell, Boxes, Crown, Download, Settings2, Store, Users } from "lucide-react";
import { routes } from "@/lib/constants/routes";

export type StudioHubSectionTone = "primary" | "gold" | "mint" | "lavender";

export type StudioHubSection = {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  tone: StudioHubSectionTone;
};

export const studioHubActiveSections: StudioHubSection[] = [
  {
    id: "mio-studio",
    title: "Il mio studio",
    description: "Dati, contatti e informazioni dell'attività.",
    href: routes.studioMioStudio,
    icon: Store,
    tone: "gold"
  },
  {
    id: "notifiche",
    title: "Notifiche",
    description: "Push, promemoria e cronologia.",
    href: routes.notifications,
    icon: Bell,
    tone: "primary"
  },
  {
    id: "magazzino",
    title: "Magazzino",
    description: "Prodotti, consumi e scorte.",
    href: routes.studioMagazzino,
    icon: Boxes,
    tone: "mint"
  },
  {
    id: "statistiche",
    title: "Statistiche",
    description: "Incassi, appuntamenti e andamento mensile.",
    href: routes.statistics,
    icon: BarChart3,
    tone: "mint"
  },
  {
    id: "backup-esportazioni",
    title: "Backup ed esportazioni",
    description: "Scarica backup JSON e CSV dei dati.",
    href: routes.studioSettings,
    icon: Download,
    tone: "mint"
  },
  {
    id: "operatori",
    title: "Operatori",
    description: "Team, inviti, ruoli e permessi.",
    href: routes.studioOperatori,
    icon: Users,
    tone: "lavender"
  },
  {
    id: "abbonamento",
    title: "Abbonamento",
    description: "Piano Free, prova Premium e stato.",
    href: routes.studioAbbonamento,
    icon: Crown,
    tone: "gold"
  },
  {
    id: "impostazioni",
    title: "Impostazioni",
    description: "Preferenze dell'app e configurazione.",
    href: routes.studioSettings,
    icon: Settings2,
    tone: "lavender"
  }
];

export type StudioHubFutureSection = {
  id: string;
  title: string;
  description: string;
  enabled: false;
};

export const studioHubFutureSections: StudioHubFutureSection[] = [
  {
    id: "integrazioni",
    title: "Integrazioni",
    description: "Collegamenti con servizi esterni.",
    enabled: false
  }
];
