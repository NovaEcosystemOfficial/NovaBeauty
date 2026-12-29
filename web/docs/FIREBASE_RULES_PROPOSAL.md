# Proposta regole Firebase — da revisionare, non deployata

Data: 29 dicembre 2026  
Ambito: preparazione locale in `web/docs/`. Questo documento **non** modifica `firestore.rules`, `storage.rules`, Firebase produzione o configurazioni reali.

## Obiettivi

1. Mantenere isolamento per titolare (`novabeautyUsers/{uid}`).
2. Validare tipi, lunghezze e stati degli appuntamenti.
3. Preparare booking pubblico e operatori senza aprire scritture anonime.
4. Limitare upload immagini per dimensione e content-type.
5. Testare con Firebase Emulator prima di qualsiasi deploy approvato.

## Principi proposti

- Lettura/scrittura dati salone solo al proprietario autenticato finché non esiste un modello membership verificato.
- `publicSalons/{slug}`: lettura pubblica solo dei campi vetrina; creazione/aggiornamento solo dal proprietario con `ownerId == request.auth.uid`; prenotazioni e slot lock scritti solo da backend Admin SDK.
- Operatori: accesso solo tramite documento membership separato, con ruolo e stato attivo verificati nelle regole; nessun accesso basato solo su email inserita dal client.
- Appuntamenti: stato limitato a `Prenotato`, `Confermato`, `Completato`, `Annullato` nell’app reale finché il tipo Firestore non include `Non presentato`; durata e prezzo numerici con limiti ragionevoli; stringhe con lunghezza massima.
- Storage diario: solo proprietario, immagini, dimensione massima da definire (proposta iniziale 10 MB), path coerente con UID.
- Nessuna regola `allow read, write: if true`.

## Checklist prima di un eventuale deploy

1. Copiare la proposta in file regole in un branch dedicato e revisionarla.
2. Scrivere test Emulator per proprietario, altro utente, anonimo, booking pubblico e operatore.
3. Verificare migrazione dati esistenti e compatibilità iOS/Android.
4. Deploy solo su progetto Firebase di test.
5. Solo dopo collaudo e autorizzazione esplicita di Fabio, valutare produzione.

## Limite attuale

Le regole non sono state modificate né testate contro Firebase Emulator in questa iterazione, perché il perimetro autorizzato è solo `web/` e non include deploy o credenziali reali.
