export type DefaultService = {
  slug: string;
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
  description: string;
  recallAfterDays: number;
};

/**
 * Servizi estetici classici preimpostati.
 * Durate e prezzi sono solo punti di partenza indicativi:
 * la titolare puo' modificarli o eliminarli come qualsiasi servizio.
 */
export const DEFAULT_SERVICES: DefaultService[] = [
  {
    slug: "ceretta-completa",
    name: "Ceretta completa",
    category: "Epilazione",
    durationMinutes: 60,
    price: 45,
    description: "Epilazione completa gambe e inguine. Prezzo indicativo modificabile.",
    recallAfterDays: 28
  },
  {
    slug: "pulizia-viso",
    name: "Pulizia viso",
    category: "Viso",
    durationMinutes: 60,
    price: 55,
    description: "Pulizia profonda del viso con maschera finale. Prezzo indicativo modificabile.",
    recallAfterDays: 42
  },
  {
    slug: "trattamento-viso",
    name: "Trattamento viso",
    category: "Viso",
    durationMinutes: 75,
    price: 70,
    description: "Trattamento viso idratante e illuminante. Prezzo indicativo modificabile.",
    recallAfterDays: 35
  },
  {
    slug: "trattamento-corpo",
    name: "Trattamento corpo",
    category: "Corpo",
    durationMinutes: 75,
    price: 75,
    description: "Trattamento corpo drenante o rimodellante. Prezzo indicativo modificabile.",
    recallAfterDays: 14
  },
  {
    slug: "massaggio-rilassante",
    name: "Massaggio rilassante",
    category: "Corpo",
    durationMinutes: 60,
    price: 60,
    description: "Massaggio rilassante corpo intero. Prezzo indicativo modificabile.",
    recallAfterDays: 30
  },
  {
    slug: "manicure-semipermanente",
    name: "Manicure semipermanente",
    category: "Unghie",
    durationMinutes: 60,
    price: 35,
    description: "Manicure con smalto semipermanente. Prezzo indicativo modificabile.",
    recallAfterDays: 21
  },
  {
    slug: "pedicure-estetico",
    name: "Pedicure estetico",
    category: "Unghie",
    durationMinutes: 60,
    price: 40,
    description: "Pedicure estetico completo. Prezzo indicativo modificabile.",
    recallAfterDays: 35
  },
  {
    slug: "laminazione-ciglia",
    name: "Laminazione ciglia",
    category: "Ciglia e sopracciglia",
    durationMinutes: 60,
    price: 55,
    description: "Laminazione e tinta ciglia. Prezzo indicativo modificabile.",
    recallAfterDays: 42
  },
  {
    slug: "definizione-sopracciglia",
    name: "Definizione sopracciglia",
    category: "Ciglia e sopracciglia",
    durationMinutes: 30,
    price: 20,
    description: "Definizione e sistemazione sopracciglia. Prezzo indicativo modificabile.",
    recallAfterDays: 28
  },
  {
    slug: "make-up",
    name: "Make-up",
    category: "Make-up",
    durationMinutes: 60,
    price: 50,
    description: "Trucco giorno o cerimonia. Prezzo indicativo modificabile.",
    recallAfterDays: 90
  }
];

export function defaultServiceDocId(slug: string) {
  return `default-${slug}`;
}

function normalizeName(name: string | null | undefined) {
  return (name ?? "").trim().toLowerCase();
}

/**
 * La semina automatica avviene una sola volta: solo se il flag non e'
 * mai stato impostato e il catalogo e' vuoto. Se la titolare cancella
 * i servizi in seguito, il flag impedisce di ricrearli a ogni login.
 */
export function shouldSeedDefaultServices(input: {
  defaultServicesSeededAt?: unknown;
  existingServicesCount: number;
}) {
  return !input.defaultServicesSeededAt && input.existingServicesCount === 0;
}

/** Servizi classici non ancora presenti, confronto per nome normalizzato. */
export function missingDefaultServices(existingNames: Array<string | null | undefined>) {
  const existing = new Set(existingNames.map(normalizeName).filter(Boolean));
  return DEFAULT_SERVICES.filter((service) => !existing.has(normalizeName(service.name)));
}
