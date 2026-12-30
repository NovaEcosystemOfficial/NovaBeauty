import type { LucideIcon } from "lucide-react";
import { BarChart3, Bell, Boxes, Download, Settings2, Store, TicketPercent, UsersRound } from "lucide-react";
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
    id: "pacchetti",
    title: "Pacchetti sedute",
    description: "Sedute residue, scadenze e valore dei pacchetti clienti.",
    href: routes.studioPacchetti,
    icon: TicketPercent,
    tone: "primary"
  },
  {
    id: "dipendenti",
    title: "Dipendenti",
    description: "Invita il team: ognuna vede solo i suoi appuntamenti.",
    href: routes.studioOperatori,
    icon: UsersRound,
    tone: "primary"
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
    id: "abbonamento",
    title: "Abbonamento",
    description: "Piani e pagamenti: in arrivo, nessuna attivazione nella v1.",
    enabled: false
  },
  {
    id: "prenotazione-pubblica",
    title: "Prenotazione pubblica",
    description: "Pagina di prenotazione per le clienti: in arrivo dopo la v1.",
    enabled: false
  },
  {
    id: "integrazioni",
    title: "Integrazioni",
    description: "Collegamenti con servizi esterni.",
    enabled: false
  }
];
