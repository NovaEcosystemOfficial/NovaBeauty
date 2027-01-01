# Beauty&Souls PWA — stato e piano commerciale

Aggiornato: 30 dicembre 2026
Branch locale di lavoro: `feature/novabeauty-pwa`
Ambito: solo `web/`. App iOS SwiftUI e Android non sono oggetto di questo piano.

## V1 stretta approvata (30 dicembre 2026)

Fabio ha approvato la **v1 stretta**: titolare/estetista indipendente che usa la PWA da sola, collegata al Firebase della PWA live. Pacchetti reali subito dopo la v1; dipendenti con account propri, sincronizzazione desktop, prenotazione pubblica, promemoria automatici e Stripe fuori dalla v1.

Chiuso nel codice sul branch (da collaudare live, non ancora in produzione):

- Bootstrap idempotente a registrazione e a ogni login: crea/completa `users/{uid}` (solo flag `apps.novabeauty`, altri flag Nova Core preservati) e `novabeautyUsers/{uid}` con profilo/settings, senza sovrascrivere dati esistenti. Copre gli account Auth preesistenti.
- Pagine pubbliche `/privacy` e `/termini` in italiano, con sezione esplicita su allergie/controindicazioni/foto diario (minimizzazione, consenso della cliente a carico della titolare, nessun consiglio medico) e contatto `fabiodigitalstudio.dev@gmail.com`. **Dati legali mancanti da confermare prima del lancio pubblico**: ragione sociale/nome del titolare del trattamento, P.IVA, sede e responsabile privacy/DPO se applicabile. I testi sono prudenti ma non sostituiscono una revisione legale.
- Consenso obbligatorio non preselezionato in registrazione, con link a privacy/termini e registrazione di data/versione del consenso in `settings/main`.
- Cancellazione account da Impostazioni: conferma forte (scrivere ELIMINA) + reautenticazione password; elimina foto Storage del diario, documenti `novabeautyUsers/{uid}` e sottocollezioni note (incluso diario per cliente), rimuove solo il flag `apps.novabeauty` da `users/{uid}` e infine elimina l'account Auth. Se un passaggio fallisce, l'account Auth non viene eliminato e l'errore dichiara la cancellazione incompleta: l'operazione e' riprovabile.
- Fuori perimetro non raggiungibile dalla UI v1: pannello prenotazione pubblica rimosso dalle Impostazioni; voci Operatori/Abbonamento rimosse dall'hub Studio; pagine `/studio/operatori` e `/studio/abbonamento` mostrano solo un avviso "in arrivo" (il trial Premium non e' piu' attivabile dal client). Il codice backend/manager resta nel repository, non eliminato.
- Nome pubblico **Beauty&Souls** in tutta la UI visibile (login, manifest/metadata, notifiche, demo, nomi file esportati). Restano invariati nomi tecnici: namespace Firestore `novabeautyUsers`, path Storage `apps/novabeauty/...`, package e chiavi localStorage.
- Fix minori: parametro `next` post-login sanitizzato (niente `//host` esterni); rimossa la notifica "Bentornato" a ogni login; date agenda in timezone locale invece di `toISOString()` UTC.

Resta da collaudare live prima di account veri (nessuna di queste verifiche e' stata eseguita in questa sessione):

1. Regole Firestore/Storage **live** in console Firebase: copiarle, confrontarle col repo, non deployare le regole del repo cosi' come sono sul progetto condiviso Nova (rischio namespace altre app e backup iOS). Verificare isolamento con due account nostri.
2. Collaudo end-to-end sul Firebase della PWA: registrazione con consenso, login di account preesistente senza bootstrap, agenda/clienti/servizi/magazzino/statistiche/export, completamento con scarico magazzino, cancellazione account completa.
3. Indici Firestore richiesti dalle query (es. servizi `category`+`name`, appuntamenti per data) da verificare/creare in console.
4. Dati legali del titolare e revisione privacy/termini prima del lancio pubblico.
5. Decisione su verifica email in registrazione (oggi assente nella PWA).

## Livello app vera — pacchetti reali, onboarding e polish (30 dicembre 2026 sera)

Fabio ha chiesto di portare la produzione "a un livello da app vera". Implementato nel codice sul branch, da verificare da loggato dopo redeploy:

- **Pacchetti reali su Firestore** in `novabeautyUsers/{uid}/treatmentPackages`: CRUD completo da Studio → Pacchetti sedute (cliente, servizio, sedute totali/usate/residue, prezzo, acquisto, scadenza, note), filtri attivi/in scadenza/esauriti/scaduti, ricerca, valore residuo e riepilogo. Accesso anche dalla scheda cliente con cliente preselezionata.
- **Collegamento appuntamento-pacchetto** con selettore vero in agenda: solo pacchetti della cliente selezionata, non esauriti/scaduti alla data dell'appuntamento. Completamento in un'unica transazione Firestore: scala 1 seduta + scarico ricetta magazzino, protezione doppio completamento tramite `packageSessionDeductedAt`/`stockDeductedAt`, blocco se pacchetto di altra cliente, esaurito, scaduto o non trovato. Dashboard: quarta KPI "Sedute pacchetto residue" reale e sezione "Pacchetti da controllare". Backup JSON include `treatmentPackages`.
- **Onboarding reale leggero** in dashboard al primo accesso/profilo incompleto: "Come lavori?" Lavoro da sola / Ho un centro, nome attività, luogo studio/domicilio/entrambi oppure cabine, orari; salva su profilo Firestore esistente, saltabile con `onboardingSkippedAt` e non ripetuto. "Lavoro in un centro" mostrato come in arrivo: nessuna vista dipendente finta finché membership reali non esistono.
- **Polish mobile** demo-like: card più grandi e arrotondate, stati vuoti con prossima azione, niente overflow orizzontale, input/select leggibili a ~390px senza zoom iOS, coerenza scuro/rosa su agenda/clienti/servizi/magazzino/statistiche tramite componenti condivisi.
- Verifiche locali: 71 test passati (5 nuovi logica pacchetti), lint, typecheck e build ok con env Firebase fittizie; nuova route `/studio/pacchetti`. Non verificato live con account: CRUD pacchetti, transazione completamento e onboarding vanno provati da Fabio da loggato; regole live console, collaudo due account e dati legali restano aperti.

## Posizionamento di lancio

NovaBeauty viene adattata in via prioritaria a **estetiste indipendenti e centri estetici** in Italia. Barber shop e parrucchieri sono fuori dal posizionamento iniziale: il modello resta estendibile, ma setup, servizi preimpostati, schede cliente, pacchetti, richiami, cabine/operatrici, domicilio e comunicazione demo sono aesthetic-first. Fabio ha contatti reali in entrambi i segmenti estetici da usare per validazione e feedback.

## Stato moduli

| Modulo | Stato | Note |
| --- | --- | --- |
| Autenticazione | Presente | Email/password, registrazione, reset, logout, route guard. Mancano verifica email, cambio password in-app, cancellazione account. |
| Clienti | Migliorati in branch | CRUD, ricerca/segmenti, import contatti/vCard, scheda; campi opzionali allergie, controindicazioni, farmaci/condizioni dichiarate, preferenze e prossimo richiamo. Dati sensibili da minimizzare e proteggere con regole/consensi prima del lancio; nessun consiglio medico. |
| Diario e foto | Presente | Voci e foto prima/dopo su Storage. Da rafforzare privacy/consensi/retention. |
| Servizi | Migliorati in branch | CRUD, prezzo, durata, categoria, attivo, ricetta prodotti consumati, costo prodotti e margine indicativo. |
| Appuntamenti | Migliorati in branch | CRUD, conflitti client-side per cabina/operatrice o con buffer spostamento domicilio, stati, duplicazione, promemoria, luogo/indirizzo/pacchetto; completamento Firestore transazionale con scarico ricetta e protezione doppio scarico, da collaudare su Firebase test. Selettore pacchetto reale per cliente e scarico seduta transazionale insieme al magazzino, da collaudare da loggato. |
| Dashboard | Demo-like reale | KPI incasso previsto/completato, trattamenti oggi, sedute pacchetto residue, prossimo appuntamento, richiami WhatsApp e pacchetti da controllare da Firestore. |
| Statistiche | Completate in branch | Mensili: incasso, ticket medio, stati, grafico giornaliero, top servizi/clienti. |
| Magazzino professionale | Implementato in branch | Prodotti con marca/categoria/unità/costi/prezzo vendita/fornitore/scadenza/barcode/soglia/obiettivo; movimenti tipizzati e tracciati; ricette servizio; riordino per fornitore con quantità consigliata, totale e messaggi; alert scorte/scadenze; valore magazzino. Demo: CRUD prodotti/fornitori, inventario rapido, CSV import/export e barcode con fallback. |
| Notifiche | Parziale | Centro in-app, token FCM, push di test admin. Manca invio promemoria schedulato. |
| Backup/export | Completato in branch | Backup JSON e CSV clienti/appuntamenti da Impostazioni. Foto diario escluse. |
| PWA | Presente | Manifest standalone, icone 192/512/maskable/apple-touch, service worker, offline fallback, install prompt. |
| Booking pubblico | Implementato, da configurare | Pagina `/book/[slug]`, API server, disponibilità, slot lock transazionali a segmenti 15 minuti, honeypot e rate limit. Servono credenziali Firebase Admin e regole per pubblicazione `publicSalons`. |
| Promemoria automatici | Backend implementato, da schedulare | Endpoint protetto da `CRON_SECRET`, selezione scadenze, claim idempotente, retry 5/15/60 minuti e invio FCM ai dispositivi del titolare. Servono credenziali Admin e cron. |
| Operatori/ruoli | Gestione implementata, accesso da abilitare | Inviti, ruoli, attivazione/disattivazione e rimozione salvati nel centro. Accesso condiviso richiede membership e regole multi-utente. |
| Abbonamento | Piani/trial/webhook implementati, pagamenti non attivi | Free, prova Premium 14 giorni, stato e webhook Stripe con firma verificata. Servono provider, prezzi, checkout e fatturazione. |
| Demo Preview | Completata in branch, solo locale | Attiva solo con `NEXT_PUBLIC_DEMO_MODE=true`. Intro approvata in 3 schermate (agenda senza caos, scheda cliente/pacchetti, desktop + PWA team) con mock UI CSS, Salta/Continua/indicatori/swipe, poi scelta “Come lavori?”: Lavoro da sola, Ho un centro estetico, Lavoro in un centro. Wizard riapribile dal pulsante “Intro / cambia ruolo”: estetista indipendente con PWA completa, titolare centro con card desktop/invito dipendente dimostrativi, dipendente generica con PWA companion limitata ai propri appuntamenti. Setup centro estetico/estetista indipendente (studio, domicilio o entrambi), dashboard operativa, agenda con cabina/operatrice oppure luogo/indirizzo/buffer spostamento, schede cliente estetiche, pacchetti sedute con scadenza e scarico anti-doppio-conteggio, richiami suggeriti per trattamento, servizi estetici modificabili, magazzino professionale con ricette, scarico al completamento, inventario, riordini, CSV e barcode; statistiche con costi/margini/pacchetti e link WhatsApp precompilato aperto dall’utente. Dati in `localStorage`, migrazione v1/v2/v3/v4/v5→v6 con normalizzazione del vecchio seed capelli/barba preservando dati personalizzati, nessun Firebase e nessun invio automatico. |

## Sicurezza e isolamento dati

- Isolamento attuale: namespace `novabeautyUsers/{uid}` e regole che consentono accesso solo al proprietario autenticato.
- Limite: le regole non validano schema, tipi, dimensioni o frequenza. Storage non limita dimensione/content-type.
- Token FCM salvato come document ID: da sostituire con ID non sensibile.
- Endpoint push di test: richiede admin fuori da development, ma manca rate limiting e usa firma JWT manuale invece di Firebase Admin SDK.
- Mancano App Check, verifica email, export/cancellazione account self-service completi e audit log.
- Booking pubblico e operatori non possono essere attivati in sicurezza senza nuove regole e modello dati approvati.

## Verifiche eseguite in branch

- Vitest: 10 file, 54 test passati il 29 dicembre 2026, inclusi intro/ruoli/migrazione v6, magazzino professionale e adattamento estetico: seed coerente, pacchetti/doppio scarico seduta, richiami, conflitti cabina/operatrice e buffer domicilio.
- ESLint: passato.
- TypeScript `tsc --noEmit`: passato.
- Build Next.js produzione con env Firebase finte locali e `NEXT_PUBLIC_DEMO_MODE=true`: passata, 29 pagine; `/demo` 22,5 kB, First Load JS 142 kB.
- Server locale: login, manifest, service worker e icona 512 verificati via HTTP.
- Non verificati: Firebase reale, installazione su iPhone/Android fisici, screenshot responsive su device, pagamenti, invio promemoria.

## Prossimo piano

1. Account Firebase di test e verifica end-to-end statistiche, movimenti ed export.
2. Hardening regole Firestore/Storage con emulator test, App Check e limiti upload.
3. Booking pubblico: slug salone, profilo pubblico minimo, disponibilità, richieste/prenotazioni, anti-spam, conferma.
4. Promemoria: job server idempotenti, retry/log, canale iniziale FCM o WhatsApp in base a costi/consensi.
5. Modello salone multi-operatore con membership e ruoli applicati nelle regole.
6. Abbonamenti Stripe o provider scelto, trial 14 giorni, webhook e fatturazione italiana.
7. CI web obbligatoria su pull request: test, lint, typecheck, build, audit dipendenze.

## Configurazioni esterne necessarie

1. Firebase Admin server: `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`.
2. Regole Firestore da approvare e deployare separatamente: il titolare deve poter creare/aggiornare solo `publicSalons/{slug}` con `ownerId` uguale al proprio UID; lettura pubblica e scritture booking devono restare server-side tramite Admin SDK, non client anonimi.
3. Cron esterno o Vercel Cron che chiami `POST /api/reminders/run` con header `Authorization: Bearer $CRON_SECRET`, per esempio ogni 5 minuti.
4. Membership operatori: collection di associazione utente-centro e regole che concedano accesso in base a ruolo/stato; invio email invito tramite provider scelto.
5. Pagamenti: account Stripe o provider scelto, prezzi Free/Premium, checkout, `STRIPE_WEBHOOK_SECRET`, fatturazione italiana e gating server delle funzioni Premium.
6. Collaudo Firebase reale: booking concorrente sullo stesso slot, promemoria FCM, export, movimenti, statistiche e permessi operatori.


## Demo locale vs app reale

La demo Preview è uno strumento di prova e vendita: usa dati di esempio persistiti nel browser del dispositivo e non legge/scrive Firestore, Storage o Auth. Il pulsante WhatsApp apre soltanto un messaggio precompilato; l’invio resta un’azione manuale dell’utente. Le funzioni reali restano quelle collegate a Firebase e richiedono collaudo con progetto di test prima del lancio. La logica di conflitto appuntamenti è condivisa tra demo e agenda reale tramite `src/lib/scheduling/appointment-conflicts.ts`.

La proposta di hardening Firebase è documentata in `web/docs/FIREBASE_RULES_PROPOSAL.md`; non è stata applicata né deployata.


## Magazzino professionale — note tecniche

- Logica pura condivisa in `src/lib/magazzino/inventory.ts`: consumi servizio, costo/margine, alert, valore, riordino per fornitore, differenze inventario, CSV prodotti/ordini.
- Demo v3: prodotti/fornitori/movimenti locali, ricette modificabili, conferma scarico al completamento, blocco giacenza insufficiente, anti-doppio-scarico, inventario rapido, ordini WhatsApp/email precompilati, import CSV con anteprima/errori, export CSV reali e scansione barcode tramite `BarcodeDetector`/camera solo se supportata dal browser, con fallback manuale.
- App reale: campi Firestore opzionali e compatibili (`unit`, `targetQuantity`, `salePrice`, `ServiceDocument.consumptions`, metadati movimento, `stockDeductedAt`, `productCostSnapshot`). Il completamento usa `src/lib/firebase/complete-appointment.ts` in transazione: stato, prodotti, movimenti e statistiche cliente; se già completato con scarico registrato non ripete lo scarico.
- Limite: transazione reale, regole e dati esistenti non sono stati collaudati contro Firebase test/produzione in questa iterazione. Prima del lancio servono emulator/test account, verifica concorrenza e migrazione dati reali.


## Adattamento estetico — note tecniche

- Demo v4: modalità Centro estetico con cabine/operatrici, oppure Estetista indipendente con ricezione a casa/studio, domicilio o entrambe e buffer spostamento predefinito.
- Seed demo: ceretta, pulizia/trattamento viso, corpo/massaggio, manicure semipermanente, pedicure, laminazione ciglia; prodotti e ricette coerenti, nessun servizio capelli/barba.
- Scheda cliente demo/reale: allergie, controindicazioni, farmaci/condizioni rilevanti dichiarate, preferenze, storico, prossimo richiamo e pacchetti. Privacy: raccogliere il minimo necessario, evitare diagnosi/consigli medici e definire consensi, retention, export/cancellazione e regole prima di dati reali.
- Pacchetti demo: creazione, sedute residue, scadenza, alert, collegamento appuntamento e scarico seduta idempotente insieme allo scarico prodotti. App reale: `TreatmentPackageDocument` e path `treatmentPackages` predisposti; CRUD pacchetti reale e transazione completa seduta+prodotti restano da implementare/collaudare su Firebase test.
- Richiami demo: regole suggerite (semipermanente 21 giorni, ceretta 28, laminazione/pulizia viso 42, ecc.), richiamo manuale programmato e WhatsApp precompilato senza invio automatico.
- App reale compatibile: profilo con modalità/luogo/orari/buffer/cabine/operatrici; cliente con campi estetici opzionali; appuntamento con luogo/cabina/operatrice/indirizzo/buffer/pacchetto. Nessuna migrazione distruttiva; campi assenti restano tollerati. Non collaudato contro Firebase reale.


## Intro + prototipo wizard ruoli e vista dipendente

- Demo v6 aggiunge `introSeen` e mantiene `demoRole` (`independent` / `owner` / `employee`), `employeeName`, `startedAt`, `issueReportedAt` e `issueNote`, con migrazione compatibile da v1-v5 e senza cancellare dati salvati. Chi non ha ancora `introSeen=true` — inclusi utenti esistenti con ruolo già scelto — vede una volta l’intro in 3 schermate all’apertura di `/demo`; completata o saltata, non viene riproposta ai reload. Il pulsante “Intro / cambia ruolo” resta sempre disponibile per rivederla o cambiare ruolo senza perdere dati.
- Scelta finale “Come lavori?” con nota “Puoi cambiare in qualsiasi momento”: “Lavoro da sola” entra nella PWA demo completa; “Ho un centro estetico” mostra spiegazione desktop completo su PC, download Windows disabilitato perché build/collegamento sono in preparazione, codice/link invito dipendente chiaramente demo e poi entra nella demo centro; “Lavoro in un centro” entra nella PWA companion dipendente generica.
- Dipendente di esempio Francesca: seed con tre appuntamenti oggi, prossimo evidenziato alle 16:00 per manicure semipermanente in Cabina 4, cliente, durata, note/allergie/controindicazioni/preferenze, pacchetto residuo, countdown, timeline filtrata per operatrice e azioni locali Inizia trattamento / Completa / Segnala problema o ritardo. Completamento riusa la logica demo esistente con scarico seduta/prodotti anti-doppio-conteggio.
- La vista dipendente non mostra incassi totali, statistiche centro, magazzino completo o clienti di altre operatrici. La notifica 15:55 è solo una simulazione visiva locale chiaramente etichettata demo.
- Se nei dati salvati manca una giornata dipendente, la vista usa un fallback dimostrativo dedicato persistito separatamente (`novabeauty-demo-francesca-v1`) senza sovrascrivere l’agenda utente e dichiarandolo in UI.
- Limiti reali invariati: nessuna sincronizzazione desktop/PWA, nessun account dipendente reale, nessun invito reale, nessuna notifica push reale e Stripe non collegato in questo prototipo. Servono modello membership/permessi, regole Firebase approvate/testate, backend notifiche e checkout/webhook server-side prima del lancio.

## Servizi classici preimpostati (30 dicembre 2026)

- Catalogo in `src/lib/services/default-services.ts`: Ceretta completa, Pulizia viso, Trattamento viso, Trattamento corpo, Massaggio rilassante, Manicure semipermanente, Pedicure estetico, Laminazione ciglia, Definizione sopracciglia, Make-up, con categoria, durata, prezzo indicativo, descrizione e `recallAfterDays`. Prezzi/durate sono punti di partenza modificabili dalla titolare.
- Semina automatica idempotente nel bootstrap (`seedDefaultServicesIfNeeded`): solo se catalogo vuoto e flag `settings/main.defaultServicesSeededAt` mai impostato; id documento deterministici `default-<slug>` contro duplicati da login concorrenti. Account esistenti con zero servizi li ricevono al prossimo accesso; servizi cancellati volontariamente non vengono ricreati.
- UI Servizi: con catalogo vuoto pulsante "Aggiungi servizi classici" che reinserisce solo i mancanti per nome, senza duplicati. I preimpostati sono modificabili/eliminabili come gli altri e compaiono nei selettori agenda/pacchetti.

### Fix semina servizi su sessione persistente (30 dicembre 2026, notte)

- Causa: il bootstrap con semina girava solo a login/registrazione espliciti; `onAuthStateChanged` ripristinava la sessione senza bootstrap, quindi un account gia' loggato che ricaricava non riceveva i servizi classici.
- Fix: bootstrap idempotente anche al ripristino sessione in `AuthContext` (una volta per uid, logica pura `shouldRunBootstrapForSession` testata), tentativo di semina anche all'apertura Servizi con catalogo vuoto (`ensureDefaultServicesSeeded`), flag scritto nello stesso batch dei servizi, fallback query Servizi senza `orderBy` composito con ordinamento lato client ed errore visibile se anche il fallback fallisce. Pulsante manuale "Aggiungi servizi classici" resta a catalogo vuoto.

## Logout visibile in Impostazioni (31 dicembre 2026)

- Bug UX riferito da Fabio loggato: in Studio/Impostazioni non si trovava il logout; esisteva solo in fondo al profilo "Il mio studio" (`ProfileForm` → `LogoutButton`), con etichetta inglese "Logout".
- Fix: pulsante rinominato "Esci", stile distinto dal rosso distruttivo di elimina account; nuova sezione "Account" in `AppSettings` sopra "Elimina account e dati" con email account corrente, spiegazione che i dati restano salvati e redirect a `/login` dopo `signOut`.

## Dipendenti con account veri (31 dicembre 2026)

- Modello membership: la titolare invita nome+email+ruolo (Operatrice / Sola lettura / Amministratrice) da Studio → Dipendenti; invito in `novabeautyUsers/{ownerUid}/operators/{operatorId}` con stato invited/active/disabled. Nessuna email inviata in automatico: la dipendente si registra con la stessa email, vede il banner invito (o sceglie "Lavoro in un centro" nell'onboarding) e accetta.
- Sicurezza senza modifiche alle regole live: tutto l'accesso dipendente passa da API Next.js server (`/api/team/*`) con Firebase Admin; ogni route verifica ID token, email, membership attiva e operatorId. Indici top-level `beautysoulsOperatorInvites` / `beautysoulsMemberships` scritti solo da Admin SDK (niente collectionGroup, niente indici composti). Disattivazione/rimozione dalla titolare = accesso API negato subito. Il client dipendente non legge mai il namespace della titolare.
- Agenda titolare: selettore operatrice vera (operatorId + operatorName snapshot), conflitti per operatrice/cabina; appuntamenti senza operatorId restano della titolare. Segnalazioni dipendente visibili sulla card agenda + notifica in-app alla titolare; notifica in-app anche a completamento dipendente.
- Vista dipendente reale (dashboard automatica se membership attiva senza attività propria configurata; selettore contesto se è anche titolare; rotta `/dipendente`): oggi/prossimi solo suoi appuntamenti, cabina, cliente, trattamento, note/allergie/controindicazioni/preferenze, pacchetto residue. Azioni Inizia / Completa (transazione server: stato + seduta pacchetto + scarico magazzino una sola volta) / Segnala problema-ritardo. Sola lettura non può agire. Niente incassi, statistiche, magazzino completo o clienti altrui.
- Push reale 5 minuti prima: non attiva, richiede cron/FCM da configurare; nessuna simulazione spacciata per push.
- Verifiche: 86 test Vitest passati (5 nuovi membership), lint ok, typecheck ok, build ok env fittizie con route `/api/team/*` e `/dipendente`. Collaudo autenticato titolare+dipendente da fare da Fabio in produzione; regole Firebase live ancora da verificare in console.

## Sync desktop titolare — API PWA (31 dicembre 2026)

Lato PWA implementata l'API di sincronizzazione per il gestionale desktop della titolare (il desktop la implementa in parallelo sullo stesso contratto). Nessun deploy eseguito in questa sessione: va collaudata da loggata dopo il redeploy, con le credenziali Firebase Admin già previste per le API team.

- `GET /api/desktop/config` (pubblico): `{ apiKey, authDomain, projectId }` da `NEXT_PUBLIC_FIREBASE_*`, gli stessi valori già esposti al browser; 503 se manca `apiKey`. Serve al desktop per il login via Identity Toolkit REST.
- `GET /api/desktop/sync` (Bearer ID token Firebase, verificato come le API dipendenti; uid sempre dal token): `{ account, profile, clients, services, appointments, operators, packages, products, suppliers, serverTime }` dal namespace `novabeautyUsers/{uid}` (`packages` = `treatmentPackages`, `profile` = `profile/main` o `null`). Ogni documento `{ id, ...campi, createdAt, updatedAt }` con Timestamp serializzati ISO; operatori con alias `name`/`active` per il desktop. Massimo 10.000 documenti per collezione, nessuna paginazione.
- `POST /api/desktop/sync` (Bearer): body `{ changes: [{ entity, id, op: "upsert"|"delete", data, baseUpdatedAt }] }`, massimo 500 cambiamenti e 5 MB. Risposta `{ results: [{ entity, id, status: "applied"|"conflict"|"error", serverUpdatedAt, serverData?, message? }], serverTime }`: errori e conflitti sono per-documento e non bloccano il batch (400 solo body non valido, 401/403 auth, 503 configurazione server mancante). Cambiamenti applicati in ordine, ognuno in transazione.
- Conflitti: dati identici = `applied` idempotente senza scrittura; documento esistente con dati diversi e `baseUpdatedAt` assente o diverso dall'`updatedAt` server oltre 1 secondo = `conflict` con `serverData`, nessuna scrittura; `baseUpdatedAt` valorizzato ma documento sparito sul server = `conflict` con `serverData: null` (cancellato nel frattempo, non viene ricreato alla cieca). Delete con base non corrispondente = `conflict`; delete di documento assente = `applied`.
- Whitelist campi per entità dai tipi `src/types/firestore.ts` (`src/lib/server/desktop-sync.ts`): campi sconosciuti ignorati, stringhe troncate, numeri finiti e in range, status appuntamento in enum, date parseabili normalizzate. `ownerId`/`syncId` impostati dal server, `createdAt` preservato, `updatedAt` server timestamp; alla creazione vengono riempiti i default PWA. Nome obbligatorio (clienti/servizi/prodotti/fornitori/pacchetti/operatori), data obbligatoria per gli appuntamenti, cliente obbligatorio per i pacchetti.
- Appuntamento upsert con status `Completato`: completamento idempotente nella stessa transazione dell'upsert (logica condivisa con la dipendente in `src/lib/server/complete-appointment-admin.ts`, estratta da `team-api` senza cambiare il comportamento dipendente): seduta pacchetto, scarico magazzino ricetta e contatori cliente una sola volta (`stockDeductedAt`/`packageSessionDeductedAt` gestiti dal server, non scrivibili dal desktop). Se pacchetto/prodotto manca o la giacenza non basta, il cambiamento è `error` e nulla viene scritto.
- Operatori: il desktop scrive `displayName`/`name`, `email`, `role`, `phone`, `color`, `active`; `status`/`memberUid` non sono scrivibili e vengono preservati, così membership e inviti non si rompono. Nuovo operatore o email cambiata aggiorna l'indice inviti `beautysoulsOperatorInvites` (nuovo con email = `invited`); email duplicata o uguale a quella della titolare = `error`. `active: false` disattiva, `active: true` riattiva (`active` se già collegata, altrimenti `invited`). Delete operatore = disattivazione (`status: disabled`, indici aggiornati), mai cancellazione, con nota nel risultato.
- Limiti noti: niente paginazione/delta sync (snapshot completo a ogni GET); cancellare un cliente non elimina la sottocollezione diario/foto; cancellare un appuntamento completato non storna seduta/magazzino/contatori; il profilo è in sola lettura via sync (niente upsert `profile`); nessuna verifica live con token/desktop reale in questa sessione.
- Verifiche locali: test unitari nuovi in `src/lib/server/desktop-sync.test.ts` (whitelist, validazione, serializzazione, conflitti/idempotenza) più suite completa, lint, typecheck e build con env Firebase fittizie e `NEXT_PUBLIC_DEMO_MODE=true` (esiti nella sessione di lavoro).

## Chiarimento viste telefono — 31 dicembre 2026 notte

- Selettore "Cambia vista / Come lavori sul telefono?" in Home e Studio, stile wizard demo: **Estetista indipendente** (Lavoro da sola, studio/domicilio/entrambi, gestionale completo proprio account) e **Dipendente** (Lavoro in un centro, solo appuntamenti assegnati se membership attiva). Senza invito la card dipendente spiega l'invito email della titolare e offre "Controlla inviti", senza dati finti.
- Titolare centro: gestionale completo su desktop; sul telefono l'attività esistente è etichettata secondariamente "Centro · companion titolare", dati invariati. Niente "vista titolare" come modalità telefono principale.
- Account misto indipendente/titolare + dipendente: cambio contesto senza logout, scelta ricordata per account e via `?vista=dipendente|indipendente`; vista dipendente senza incassi/statistiche/magazzino completo. Solo dipendente entra dritta in vista dipendente; solo indipendente nella dashboard completa.
- Onboarding "Come lavori?" allineato: Lavoro da sola / Ho un centro estetico (desktop completo, telefono companion/dipendenti) / Lavoro in un centro.

## Wizard primo accesso separato per ruolo — 31 dicembre 2026

- Fabio ha chiesto un wizard proprio: estetista indipendente e dipendente non devono vedere la stessa schermata. Primo accesso profilo incompleto: wizard a tutto schermo stile intro demo crema/verde/oro, 3 schermate saltabili, poi "Come lavori?" con tre esperienze separate.
- Lavoro da sola / Estetista indipendente: setup nome attività, studio/domicilio/entrambi, orari; entra nella dashboard completa senza card dipendente in Home.
- Ho un centro estetico: spiega desktop titolare + dipendenti PWA, setup centro/cabine/orari, entra companion; inviti dipendenti da Studio.
- Lavoro in un centro / Dipendente: schermata separata invito, controlla/accetta invito email, entra solo vista dipendente; nessun gestionale completo, incassi, magazzino o statistiche. Invito esistente proposto nel wizard.
- Account esistenti completi o che hanno saltato: niente wizard forzato a ogni login; membership attiva entra dritta in vista dipendente. Home pulita per ruolo; "Cambia vista" spostato in Studio per account misti/cambio consapevole, rimosso da Home e pagina dipendente.
- Logica pura `src/lib/onboarding/wizard-logic.ts` con test; verifiche locali 115 test, lint, typecheck, build env fittizie.

### Fix trigger/replay wizard — 31 dicembre 2026

- Fabio loggato con account esistente non vedeva partire il wizard: comportamento atteso per account completo/saltato, ma mancava un modo manuale per rivederlo/collaudarlo.
- Trigger reso robusto: snapshot profilo ricevuto anche se documento assente o in errore abilita il wizard per nuovo/incompleto, senza aspettare tutte le sottoscrizioni dashboard.
- Studio: sezione "Wizard iniziale" con pulsante "Rivedi intro e ruolo" per account esistenti; replay senza cancellare dati, chiusura senza scritture, aggiornamento ruolo/setup solo dopo conferma esplicita.
- Test trigger/replay aggiunti; verifiche locali 117 test, lint, typecheck, build env fittizie.

## Invito dipendente desktop → PWA — contratto API (31 dicembre 2026)

- `GET /api/team/invites` (Bearer token Firebase titolare, owner sempre dall'uid del token; senza token 401): `{ invites: [{ operatorId, displayName, email, role, status }] }` con gli operatori del solo namespace `novabeautyUsers/{ownerUid}/operators`, status `invited|active|disabled`, ordinati per nome; `memberUid` mai esposto. Serve al desktop titolare per mostrare inviti/stato dipendenti senza leggere Firestore.
- `POST /api/team/invites` (titolare): crea/aggiorna invito `{ operatorId?, email, displayName, role }`, risposta 201 `{ ok: true, operatorId, status }`; email normalizzata, duplicata 409, stessa email titolare 400, nessuna email inviata: la dipendente accetta dalla PWA (wizard / Controlla inviti) registrandosi con la stessa email.
- `PATCH /api/team/invites` (titolare): `{ operatorId, action: "disable"|"enable"|"remove" }`, risposta `{ ok: true, operatorId, status }` (`status: "removed"` per remove, altrimenti `disabled|active|invited`).
- Logica pura `toOwnerInviteSummaries` in `src/lib/team/team-membership.ts` con test (ordinamento, default sicuri, niente memberUid); `listOwnerInvites` in `src/lib/server/team-api.ts` (max 1000 operatori).
- Verifiche locali: 118 test Vitest, lint, typecheck, build env fittizie ok.

## Vista dipendente separata e auto-refresh — 1 gennaio 2027

- Collaudo Fabio: invito desktop→PWA e appuntamento assegnato funzionano, ma la dipendente doveva ricaricare manualmente l'app e vedeva ancora la navigazione gestionale completa (Clienti/Agenda/Servizi/Studio).
- Agenda dipendente: polling leggero ogni 20 secondi solo con app visibile e online, refresh immediato a focus, ritorno visibile e ritorno online; indicatore "Aggiornato alle HH:MM", avviso nuovi appuntamenti, deduplica per id e nessuna sovrapposizione di richieste.
- Shell dipendente separata: barra inferiore solo Oggi / Appuntamenti / Profilo. Profilo con nome capitalizzato, centro, ruolo, stato notifiche onesto (push non ancora attive), Esci; cambio alla propria attività solo discreto in Profilo per account misti. Account solo dipendente non vede l'attività indipendente.
- Studio titolare/indipendente: rimossa la card grande "Cambia vista"; se esiste membership resta solo una riga discreta "Vista dipendente · Apri".
- Dettaglio appuntamento invariato e limitato: cliente, trattamento, cabina, note/allergie/controindicazioni/preferenze necessarie, pacchetto residue, Inizia/Completa/Segnala problema. Sicurezza API dipendente invariata.
- Fix tap Profilo (collaudo Fabio): la navigazione hash tramite Next può aggiornare l'URL senza emettere `hashchange`; barra dipendente e vista ora si sincronizzano anche con evento esplicito al tap e `popstate`, così Oggi/Appuntamenti/Profilo cambiano subito.
