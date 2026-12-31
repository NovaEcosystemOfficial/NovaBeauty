import { describe, expect, it } from "vitest";
import { ownViewLabels, parsePhoneView, resolvePhoneView } from "./view-context";

describe("phone view context", () => {
  it("solo dipendente entra in vista dipendente", () => {
    expect(resolvePhoneView({ hasMembership: true, hasOwnBusiness: false })).toBe("employee");
  });
  it("solo indipendente resta nella propria attività", () => {
    expect(resolvePhoneView({ hasMembership: false, hasOwnBusiness: true })).toBe("own");
  });
  it("account misto rispetta scelta richiesta o salvata", () => {
    expect(resolvePhoneView({ requested: "employee", hasMembership: true, hasOwnBusiness: true })).toBe("employee");
    expect(resolvePhoneView({ stored: "own", hasMembership: true, hasOwnBusiness: true })).toBe("own");
  });
  it("senza membership non entra in vista dipendente", () => {
    expect(resolvePhoneView({ requested: "employee", hasMembership: false, hasOwnBusiness: true })).toBe("own");
  });
  it("parse ed etichette ruoli", () => {
    expect(parsePhoneView("dipendente")).toBe("employee");
    expect(parsePhoneView("indipendente")).toBe("own");
    expect(ownViewLabels("estetista_indipendente").title).toBe("Estetista indipendente");
    expect(ownViewLabels("centro_estetico").title).toContain("companion titolare");
  });
});
