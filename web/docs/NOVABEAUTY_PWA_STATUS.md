# NovaBeauty PWA — stato e piano commerciale

Aggiornato: 29 dicembre 2026
Branch locale di lavoro: `feature/novabeauty-pwa`
Ambito: solo `web/`. App iOS SwiftUI e Android non sono oggetto di questo piano.

## Stato moduli

| Modulo | Stato | Note |
| --- | --- | --- |
| Autenticazione | Presente | Email/password, registrazione, reset, logout, route guard. Mancano verifica email, cambio password in-app, cancellazione account. |
| Clienti | Presente | CRUD, ricerca/segmenti, import contatti/vCard, scheda. |
| Diario e foto | Presente | Voci e foto prima/dopo su Storage. Da rafforzare privacy/consensi/retention. |
| Servizi | Presente | CRUD, prezzo, durata, categoria, attivo. |
| Appuntamenti | Presente | CRUD, conflitti client-side, stati, duplicazione, preferenza promemoria salvata. |
| Dashboard | Presente | Dati Firestore realtime e incasso giornaliero completato. |
| Statistiche | Completate in branch | Mensili: incasso, ticket medio, stati, grafico giornaliero, top servizi/clienti. |
| Magazzino | Migliorato in branch | Prodotti, fornitori, da ordinare, movimenti carico/scarico/correzione con transazione. |
| Notifiche | Parziale | Centro in-app, token FCM, push di test admin. Manca invio promemoria schedulato. |
| Backup/export | Completato in branch | Backup JSON e CSV clienti/appuntamenti da Impostazioni. Foto diario escluse. |
| PWA | Presente | Manifest standalone, icone 192/512/maskable/apple-touch, service worker, offline fallback, install prompt. |
| Booking pubblico | Implementato, da configurare | Pagina `/book/[slug]`, API server, disponibilità, slot lock transazionali a segmenti 15 minuti, honeypot e rate limit. Servono credenziali Firebase Admin e regole per pubblicazione `publicSalons`. |
| Promemoria automatici | Backend implementato, da schedulare | Endpoint protetto da `CRON_SECRET`, selezione scadenze, claim idempotente, retry 5/15/60 minuti e invio FCM ai dispositivi del titolare. Servono credenziali Admin e cron. |
| Operatori/ruoli | Gestione implementata, accesso da abilitare | Inviti, ruoli, attivazione/disattivazione e rimozione salvati nel centro. Accesso condiviso richiede membership e regole multi-utente. |
| Abbonamento | Piani/trial/webhook implementati, pagamenti non attivi | Free, prova Premium 14 giorni, stato e webhook Stripe con firma verificata. Servono provider, prezzi, checkout e fatturazione. |
| Demo Preview | Completata in branch, solo locale | Attiva solo con `NEXT_PUBLIC_DEMO_MODE=true`. Setup guidato, dashboard operativa, agenda con filtri/conflitti/spostamento/stato Non presentato, ricerca clienti, servizi modificabili, magazzino con alert, statistiche previsto/completato/no-show e link WhatsApp precompilato aperto dall’utente. Dati in `localStorage`, migrazione v1→v2, nessun Firebase e nessun invio automatico. |

## Sicurezza e isolamento dati

- Isolamento attuale: namespace `novabeautyUsers/{uid}` e regole che consentono accesso solo al proprietario autenticato.
- Limite: le regole non validano schema, tipi, dimensioni o frequenza. Storage non limita dimensione/content-type.
- Token FCM salvato come document ID: da sostituire con ID non sensibile.
- Endpoint push di test: richiede admin fuori da development, ma manca rate limiting e usa firma JWT manuale invece di Firebase Admin SDK.
- Mancano App Check, verifica email, export/cancellazione account self-service completi e audit log.
- Booking pubblico e operatori non possono essere attivati in sicurezza senza nuove regole e modello dati approvati.

## Verifiche eseguite in branch

- Vitest: 9 file, 39 test passati il 29 dicembre 2026.
- ESLint: passato.
- TypeScript `tsc --noEmit`: passato.
- Build Next.js produzione con env Firebase finte locali e `NEXT_PUBLIC_DEMO_MODE=true`: passata, 29 pagine; `/demo` 7,15 kB, First Load JS 119 kB.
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
