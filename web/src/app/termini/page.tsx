import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Termini di servizio",
  description: "Termini di servizio di Beauty&Souls, gestionale per estetiste e centri estetici."
};

export default function TerminiPage() {
  return (
    <LegalPage title="Termini di servizio" updatedAt="30 dicembre 2026">
      <section className="space-y-2">
        <h2>Il servizio</h2>
        <p>
          Beauty&amp;Souls e&apos; un gestionale per estetiste indipendenti e centri estetici:
          agenda, clienti, servizi, magazzino, statistiche ed esportazioni. Alcune funzioni
          possono essere in anteprima, modificate o introdotte gradualmente; le funzioni non
          ancora attive sono indicate come tali nell&apos;app e non vanno considerate disponibili.
        </p>
        <p>
          Per assistenza puoi scrivere a{" "}
          <a className="font-semibold text-beauty-primary" href="mailto:fabiodigitalstudio.dev@gmail.com">
            fabiodigitalstudio.dev@gmail.com
          </a>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2>Account e responsabilita&apos;</h2>
        <ul>
          <li>Devi fornire un&apos;email valida e custodire la password: le attivita&apos; svolte dal tuo account sono attribuite a te.</li>
          <li>Sei responsabile dei dati che inserisci, inclusi dati delle clienti, note su allergie o controindicazioni dichiarate e fotografie del diario.</li>
          <li>Devi avere il consenso o un&apos;altra base giuridica adeguata per inserire dati delle clienti e devi informarle secondo la normativa privacy.</li>
          <li>Non inserire dati non necessari, diagnosi mediche o contenuti illeciti. Beauty&amp;Souls non fornisce consigli medici.</li>
          <li>Non tentare di accedere ad account o dati altrui, aggirare misure di sicurezza o usare il servizio per spam o attivita&apos; illecite.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>Dati, backup ed esportazione</h2>
        <p>
          I dati di lavoro che inserisci restano tuoi. Dalle impostazioni puoi esportare backup
          JSON e file CSV; le fotografie del diario non sono incluse nel backup JSON. Ti
          consigliamo di esportare periodicamente una copia dei dati importanti.
        </p>
        <p>
          Puoi eliminare singoli dati oppure cancellare account e dati dalle impostazioni. La
          cancellazione dell&apos;account e&apos; definitiva e richiede la password attuale.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Disponibilita&apos; e modifiche</h2>
        <p>
          Lavoriamo per mantenere il servizio disponibile e sicuro, ma possono esserci
          manutenzioni, interruzioni dei fornitori cloud o errori. Il servizio e&apos; fornito
          &quot;cosi&apos; com&apos;e&apos;&quot; nei limiti consentiti dalla legge; resta ferma la
          responsabilita&apos; per dolo o colpa grave e per i diritti inderogabili previsti dalla
          normativa applicabile.
        </p>
        <p>
          Possiamo aggiornare funzioni e questi termini. Per modifiche rilevanti daremo avviso
          nell&apos;app o via email e, quando richiesto, chiederemo un nuovo consenso.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Piani e pagamenti</h2>
        <p>
          Eventuali piani a pagamento, prezzi, prove gratuite e condizioni di rinnovo o
          cancellazione saranno indicati chiaramente prima dell&apos;acquisto. Nessun pagamento
          viene addebitato senza una tua azione esplicita di acquisto.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Legge applicabile</h2>
        <p>
          Questi termini sono regolati dalla legge italiana, salvi i diritti inderogabili
          riconosciuti dalla normativa applicabile.
        </p>
      </section>
    </LegalPage>
  );
}
