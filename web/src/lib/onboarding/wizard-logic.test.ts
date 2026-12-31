import { describe, expect, it } from "vitest";
import { shouldShowFirstAccessWizard, shouldShowWizardReplay, wizardRoleDestination } from "./wizard-logic";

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
  it("replay manuale parte anche per account esistente completo", () => {
    expect(shouldShowWizardReplay({ replayRequested: true })).toBe(true);
    expect(shouldShowWizardReplay({ replayRequested: true, dismissed: true })).toBe(false);
    expect(shouldShowWizardReplay({ replayRequested: false })).toBe(false);
  });
  it("profilo assente ma snapshot ricevuto è primo accesso", () => {
    expect(shouldShowFirstAccessWizard({ profileLoaded: true, onboardingCompleted: undefined, hasMembership: false })).toBe(true);
  });
  it("destinazioni separate per ruolo", () => {
    expect(wizardRoleDestination("independent")).toBe("own");
    expect(wizardRoleDestination("center")).toBe("own");
    expect(wizardRoleDestination("employee")).toBe("employee");
  });
});
