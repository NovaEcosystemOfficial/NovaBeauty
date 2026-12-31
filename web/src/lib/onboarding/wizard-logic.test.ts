import { describe, expect, it } from "vitest";
import { shouldShowFirstAccessWizard, wizardRoleDestination } from "./wizard-logic";

describe("wizard primo accesso", () => {
  it("nuovo account incompleto vede il wizard", () => {
    expect(shouldShowFirstAccessWizard({ profileLoaded: true, hasMembership: false })).toBe(true);
  });
  it("account esistente completo non lo rivede", () => {
    expect(
      shouldShowFirstAccessWizard({ profileLoaded: true, onboardingCompleted: true, hasMembership: false })
    ).toBe(false);
  });
  it("chi ha saltato non lo rivede a ogni login", () => {
    expect(
      shouldShowFirstAccessWizard({ profileLoaded: true, onboardingSkipped: true, hasMembership: false })
    ).toBe(false);
  });
  it("dipendente con membership entra dritta nella sua vista", () => {
    expect(shouldShowFirstAccessWizard({ profileLoaded: true, hasMembership: true })).toBe(false);
  });
  it("destinazioni separate per ruolo", () => {
    expect(wizardRoleDestination("independent")).toBe("own");
    expect(wizardRoleDestination("center")).toBe("own");
    expect(wizardRoleDestination("employee")).toBe("employee");
  });
});
