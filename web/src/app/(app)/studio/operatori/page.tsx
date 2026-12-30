import { ComingSoonPanel } from "@/components/studio/ComingSoonPanel";

// V1 stretta: gli account dipendenti non sono ancora attivi.
// OperatorsManager resta nel codice ma non e' raggiungibile dalla UI v1.
export default function OperatorsPage() {
  return (
    <ComingSoonPanel
      title="Operatori e dipendenti"
      description="Gli account propri per le dipendenti arrivano dopo la prima versione. Per ora Beauty&Souls e' pensata per la titolare o l'estetista indipendente che usa l'app da sola."
    />
  );
}
