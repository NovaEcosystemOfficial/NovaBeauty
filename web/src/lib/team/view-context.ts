export type PhoneView = "own" | "employee";
export type AestheticMode = "estetista_indipendente" | "centro_estetico" | null | undefined;

export function parsePhoneView(value: string | null | undefined): PhoneView | null {
  if (value === "dipendente" || value === "employee") return "employee";
  if (value === "indipendente" || value === "own" || value === "mia-attivita") return "own";
  return null;
}

export function resolvePhoneView(input: {
  requested?: PhoneView | null;
  stored?: PhoneView | null;
  hasMembership: boolean;
  hasOwnBusiness: boolean;
}): PhoneView {
  if (input.requested === "employee" && input.hasMembership) return "employee";
  if (input.requested === "own") return "own";
  if (input.stored === "employee" && input.hasMembership) return "employee";
  if (input.stored === "own") return "own";
  if (input.hasMembership && !input.hasOwnBusiness) return "employee";
  return "own";
}

export function ownViewLabels(mode: AestheticMode) {
  if (mode === "centro_estetico") {
    return {
      title: "Centro · companion titolare",
      subtitle: "La tua attività sul telefono. Il gestionale completo del centro resta su desktop."
    };
  }
  return {
    title: "Estetista indipendente",
    subtitle: "Lavoro da sola: studio, domicilio o entrambi, gestionale completo sul telefono."
  };
}
