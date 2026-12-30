import { ComingSoonPanel } from "@/components/studio/ComingSoonPanel";

// V1 stretta: piani, trial Premium e pagamenti non sono attivi.
// SubscriptionManager resta nel codice ma non e' raggiungibile dalla UI v1,
// cosi' il trial non e' attivabile dal client.
export default function SubscriptionPage() {
  return (
    <ComingSoonPanel
      title="Abbonamento"
      description="Piani e pagamenti arrivano in una fase successiva. Nella prima versione non c'e' nulla da attivare o pagare."
    />
  );
}
