export type WizardRole = "independent" | "center" | "employee";

export function shouldShowFirstAccessWizard(input: {
  profileLoaded: boolean;
  onboardingCompleted?: boolean | null;
  onboardingSkipped?: boolean;
  hasMembership: boolean;
  dismissed?: boolean;
}): boolean {
  if (!input.profileLoaded || input.dismissed) return false;
  if (input.hasMembership) return false;
  if (input.onboardingCompleted || input.onboardingSkipped) return false;
  return true;
}

export function shouldShowWizardReplay(input: { replayRequested: boolean; dismissed?: boolean }): boolean {
  return input.replayRequested && !input.dismissed;
}

export function wizardRoleDestination(role: WizardRole): "own" | "employee" {
  return role === "employee" ? "employee" : "own";
}
