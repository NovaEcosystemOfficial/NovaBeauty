import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Informativa privacy",
  description: "Informativa privacy di Beauty&Souls, gestionale per estetiste e centri estetici."
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Informativa privacy" updatedAt="30 dicembre 2026">
      <section className="space-y-2">
        <h2>Chi tratta i dati</h2>
        <p>
          Beauty&amp;Souls e&apos; un gestionale per estetiste indipendenti e centri estetici. Per
          domande sulla privacy o per esercitare i tuoi diritti puoi scrivere a{" "}
          <a className="font-semibold text-beauty-primary" href="mailto:fabiodigitalstudio.dev@gmail.com">
            fabiodigitalstudio.dev@gmail.com
          </a>
          .
        </p>
        <p>
          L&apos;estetista o il centro che usa Beauty&amp;Souls decide quali dati delle proprie
          clienti inserire ed e&apos; responsabile di avere una base giuridica adeguata e di
          informare le clienti. Beauty&amp;Souls fornisce lo strumento tecnico di gestione.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Quali dati raccogliamo</h2>
        <ul>
          <li>Dati account della titolare: email, password gestita dal sistema di autenticazione, nome e dati dell&apos;attivita&apos; inseriti nel profilo.</li>
          <li>Dati di lavoro inseriti dalla titolare: clienti, contatti, appuntamenti, servizi, prodotti, fornitori, movimenti di magazzino, note e richiami.</li>
          <li>Diario cliente: note sui trattamenti e fotografie prima/dopo caricate volontariamente dalla titolare.</li>
          <li>Dati tecnici necessari al funzionamento: token per le notifiche sul dispositivo, se attivate, e registri tecnici di sicurezza.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>Allergie, controindicazioni e fotografie</h2>
        <p>
          I campi su allergie, controindicazioni, farmaci o condizioni dichiarate e le fotografie
          del diario possono contenere dati particolarmente delicati. Vanno inseriti solo se
          davvero utili al trattamento, solo con informazioni fornite dalla cliente e solo se la
          titolare ha il consenso o un&apos;altra base giuridica adeguata.
        </p>
        <p>
          Beauty&amp;Souls non fornisce diagnosi ne&apos; consigli medici. Le note servono a
          ricordare quanto dichiarato dalla cliente e quanto osservato durante il trattamento
          estetico: in caso di dubbi sulla salute, il trattamento va sospeso e la cliente va
          invitata a rivolgersi a un professionista sanitario.
        </p>
        <p>
          Principio guida: minimizzazione. Non inserire dati sanitari non necessari, documenti di
          identita&apos;, dati di pagamento delle clienti o fotografie non pertinenti.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Perche&apos; li usiamo</h2>
        <ul>
          <li>Far funzionare account, agenda, schede cliente, magazzino, statistiche ed esportazioni.</li>
          <li>Proteggere l&apos;account e prevenire accessi non autorizzati.</li>
          <li>Inviare comunicazioni tecniche o di servizio indispensabili.</li>
          <li>Rispettare obblighi di legge.</li>
        </ul>
        <p>Non vendiamo i dati personali e non li usiamo per pubblicita&apos; di terzi.</p>
      </section>

      <section className="space-y-2">
        <h2>Dove sono conservati</h2>
        <p>
          I dati sono conservati su servizi cloud Google Firebase (autenticazione, database e
          archivio file) e l&apos;applicazione e&apos; distribuita tramite provider di hosting.
          Questi fornitori trattano i dati per nostro conto secondo le rispettive condizioni e
          misure di sicurezza. L&apos;accesso ai dati di lavoro e&apos; riservato all&apos;account
          della titolare.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Per quanto tempo</h2>
        <p>
          I dati restano finche&apos; l&apos;account e&apos; attivo o finche&apos; la titolare non li
          cancella. La titolare puo&apos; eliminare singoli clienti, appuntamenti e altri dati, ed
          esportare un backup dalle impostazioni. Con la cancellazione dell&apos;account da
          Impostazioni vengono rimossi account, dati di lavoro e fotografie collegate, salvo
          eventuali copie tecniche temporanee dei sistemi di backup dei fornitori, eliminate
          secondo i loro cicli ordinari, e salvo dati che la legge obbliga a conservare.
        </p>
      </section>

      <section className="space-y-2">
        <h2>I tuoi diritti</h2>
        <p>
          Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilita&apos; e
          opposizione nei casi previsti dalla normativa privacy, scrivendo a{" "}
          <a className="font-semibold text-beauty-primary" href="mailto:fabiodigitalstudio.dev@gmail.com">
            fabiodigitalstudio.dev@gmail.com
          </a>
          . Se sei una cliente di un&apos;estetista o di un centro, la richiesta va rivolta in
          primo luogo a loro, che decidono quali tuoi dati inserire nel gestionale. Puoi anche
          proporre reclamo all&apos;Autorita&apos; Garante per la protezione dei dati personali.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Modifiche</h2>
        <p>
          Questa informativa puo&apos; essere aggiornata quando cambiano funzioni o norme. La data
          in alto indica l&apos;ultima versione; per modifiche rilevanti chiederemo un nuovo
          consenso quando richiesto.
        </p>
      </section>
    </LegalPage>
  );
}
