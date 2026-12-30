import { describe, expect, it } from "vitest";
import {
  DEFAULT_SERVICES,
  defaultServiceDocId,
  missingDefaultServices,
  shouldSeedDefaultServices
} from "./default-services";

describe("DEFAULT_SERVICES", () => {
  it("contiene i servizi estetici classici con durata, prezzo e richiamo", () => {
    expect(DEFAULT_SERVICES.map((service) => service.name)).toEqual([
      "Ceretta completa",
      "Pulizia viso",
      "Trattamento viso",
      "Trattamento corpo",
      "Massaggio rilassante",
      "Manicure semipermanente",
      "Pedicure estetico",
      "Laminazione ciglia",
      "Definizione sopracciglia",
      "Make-up"
    ]);
    for (const service of DEFAULT_SERVICES) {
      expect(service.durationMinutes).toBeGreaterThan(0);
      expect(service.price).toBeGreaterThan(0);
      expect(service.recallAfterDays).toBeGreaterThan(0);
      expect(service.category.length).toBeGreaterThan(0);
    }
  });

  it("usa id documento deterministici per evitare duplicati in caso di login concorrenti", () => {
    expect(defaultServiceDocId("ceretta-completa")).toBe("default-ceretta-completa");
    const ids = DEFAULT_SERVICES.map((service) => defaultServiceDocId(service.slug));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("shouldSeedDefaultServices", () => {
  it("semina per account esistente con catalogo vuoto e nessun flag", () => {
    expect(shouldSeedDefaultServices({ existingServicesCount: 0 })).toBe(true);
  });

  it("non semina se il catalogo ha gia' servizi", () => {
    expect(shouldSeedDefaultServices({ existingServicesCount: 3 })).toBe(false);
  });

  it("non ricrea i servizi cancellati volontariamente se il flag e' presente", () => {
    expect(
      shouldSeedDefaultServices({
        defaultServicesSeededAt: "2026-12-30T23:00:00.000Z",
        existingServicesCount: 0
      })
    ).toBe(false);
  });
});

describe("missingDefaultServices", () => {
  it("esclude i nomi gia' presenti ignorando maiuscole e spazi", () => {
    const missing = missingDefaultServices([" massaggio rilassante ", "Pulizia Viso", "Servizio mio"]);
    expect(missing.map((service) => service.name)).not.toContain("Massaggio rilassante");
    expect(missing.map((service) => service.name)).not.toContain("Pulizia viso");
    expect(missing).toHaveLength(DEFAULT_SERVICES.length - 2);
  });

  it("restituisce tutto il catalogo classico se non esiste nulla", () => {
    expect(missingDefaultServices([])).toHaveLength(DEFAULT_SERVICES.length);
  });
});
