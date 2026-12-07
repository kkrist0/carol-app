# Configurazione Supabase per C.A.R.O.L.

Gli utenti dell'app non devono creare o configurare un progetto Supabase: si registrano con email/password o Google e ricevono uno spazio dati privato. Chi mantiene l'app configura una sola volta il progetto Supabase e il deployment.

## 1. Progetto e database

1. Crea un progetto Supabase.
2. Esegui `supabase/migrations/20261201000000_create_user_app_state.sql` dal SQL Editor del progetto, oppure collega la Supabase CLI al progetto ed esegui `supabase db push`.
3. La tabella `public.user_app_state` ha RLS attiva. Le policy consentono a un utente autenticato solo l'accesso alla riga con il proprio `auth.uid()`. Il record legacy `app_state/carol_main` non viene letto né importato automaticamente.

## 2. Autenticazione email e Google

In **Authentication → URL Configuration**, configura il Site URL e aggiungi agli URL di redirect consentiti gli URL effettivi dell'app, inclusi `http://localhost:5173` per lo sviluppo e il dominio GitHub Pages in produzione.

Email/password è gestito da Supabase Auth. Configura la verifica email e, per l'invio affidabile in produzione, il servizio SMTP del progetto.

Per Google:

1. Crea un OAuth client web in Google Cloud.
2. Aggiungi come redirect URI autorizzato l'URL di callback mostrato nelle impostazioni del provider Supabase, in genere `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Inserisci Client ID e Client Secret in **Authentication → Providers → Google** in Supabase e abilita il provider.

## 3. App web e GitHub Pages

Per sviluppo locale copia `.env.example` in `.env.local` e imposta:

- `VITE_SUPABASE_URL`: URL del progetto Supabase.
- `VITE_SUPABASE_ANON_KEY`: anon/publishable key del progetto (è previsto che questa chiave sia visibile nel client; non è una chiave `service_role`).
- `VITE_LOGODEV_TOKEN`: publishable key Logo.dev, facoltativa durante lo sviluppo locale.

Per il deploy GitHub Pages aggiungi i valori come **Actions repository variables** con i nomi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; aggiungi anche `VITE_LOGODEV_TOKEN` per abilitare i loghi per tutti gli utenti. Il workflow interrompe il deploy se mancano le prime due. La chiave Logo.dev è una publishable key, quindi è intenzionalmente visibile nel client; non inserirvi credenziali private. Non inserire mai `service_role` in variabili `VITE_*`, nel repository o nel bundle frontend.

## 4. Quotazioni condivise Yahoo e Stooq

Yahoo e Stooq non richiedono una chiave API nell'app; la vecchia impostazione era un URL ponte CORS per utente. Il nuovo endpoint Supabase `market-data` interroga upstream fissi, richiede una sessione valida, accetta solo provider/azioni consentiti e valida i simboli. Non è un proxy URL arbitrario e non richiede chiavi Yahoo/Stooq.

Con Supabase CLI installata:

```text
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy market-data
```

Il runtime delle Edge Functions fornisce `SUPABASE_URL` e `SUPABASE_ANON_KEY`. La funzione verifica nuovamente il JWT dell'utente; non usa `service_role`. Le risposte sono cacheate in memoria per un minuto per istanza e ogni account ha un limite di 120 richieste al minuto per istanza. Questi limiti sono best-effort, non un rate limiter distribuito.

I provider possono limitare o cambiare i propri endpoint e le quotazioni non sono garantite real-time. Verifica e rispetta i termini d'uso e di redistribuzione di Yahoo Finance e Stooq prima di esporre pubblicamente il servizio.

## 5. Loghi aziendali condivisi

Logo.dev fornisce una **publishable key** da usare direttamente nel client: non è necessario un proxy Edge Function. Imposta `VITE_LOGODEV_TOKEN` nel `.env.local` per lo sviluppo e come **Actions repository variable** per GitHub Pages. La chiave viene inclusa nel bundle browser per contratto; eventuali limiti di utilizzo o restrizioni di dominio vanno configurati nel dashboard Logo.dev. Con la variabile presente, i loghi si attivano per tutti e la configurazione individuale viene nascosta; senza di essa, l'app autenticata indica che la configurazione condivisa è in attesa, mentre la modalità solo locale conserva la configurazione personale esistente.

## 6. Promemoria email manuali per i crediti

L'invio manuale parte dal riepilogo **Totale da ricevere per persona** in Crediti e invia una sola email consolidata per il gruppo aperto con lo stesso nome ed email, elencando il residuo e l'IBAN di ciascun credito. I crediti senza email non hanno l'azione di invio. Non sono attivi scheduler, `pg_cron` o invii automatici.

`send-debt-reminder` verifica il JWT e rilegge crediti e conti dalla proiezione compatibile `user_app_state`. Per i riepiloghi multipli usa `debt_reminder_batches` e claim idempotenti; dopo la conferma del provider aggiorna `remindersSent` e la cronologia tipizzata in modo atomico. Il percorso singolo resta disponibile per i promemoria schedulati. Le tabelle `user_mail_connections`, `reminder_logs` e `debt_reminder_batches` hanno RLS; il client non può leggere i token o le password SMTP.

### Provider email

L'ordine è Gmail → SMTP, scegliendo il primo metodo configurato. Se il metodo scelto fallisce, l'invio si ferma e mostra un errore: non viene usato silenziosamente un mittente diverso. Se nessun metodo è configurato, il pulsante di invio non è disponibile e la UI porta alle Impostazioni.

Supabase Edge Functions non consentono connessioni SMTP in uscita sulle porte **25** e **587**. Il form rifiuta tali porte; usa una porta supportata dal provider, per esempio **465 con SSL/TLS**. Mittente SMTP e account C.A.R.O.L. devono coincidere. Il test SMTP invia un messaggio all'email registrata dell'utente.

### Google Gmail

In Google Cloud:

1. Abilita Gmail API sul progetto e aggiungi lo scope sensibile `https://www.googleapis.com/auth/gmail.send` alla schermata OAuth.
2. Usa lo stesso OAuth Web Client già configurato nel provider Google di Supabase. Il login Google chiede lo scope; un account Email/Password può collegare da Impostazioni un'identità Google anche con un indirizzo diverso. L'email principale C.A.R.O.L. resta invariata, mentre i promemoria Gmail vengono inviati dall'indirizzo Google verificato e collegato.
3. Se l'app OAuth è in **Testing**, autorizza gli account come test user. Google limita questa lista a 100 account e i refresh token per autorizzazioni con scope aggiuntivi possono scadere dopo 7 giorni. Ricollega l'account per recuperare l'accesso; per eliminare i limiti serve la verifica OAuth, con branding, homepage pubblica, privacy policy e demo dello scope.

Google dichiara che l'uso standard di Gmail API non ha costo per richiesta, ma applica quote; gratuito non significa illimitato. Prima di aumentare i volumi o aggiungere invii schedulati, ricontrolla le quote e le tariffe aggiornate.

Fonti: [Gmail API quotas](https://developers.google.com/workspace/gmail/api/guides/quotas), [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [OAuth audience e Testing](https://support.google.com/cloud/answer/15549945?hl=en), [verifica scope sensibili](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), [limiti Supabase Edge Functions](https://supabase.com/docs/guides/functions/limits).

### Secret e deploy

I seguenti valori vanno configurati nei **Supabase Edge Function Secrets**, mai in `VITE_*`, nel bundle o nel repository:

- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` dello stesso OAuth Web Client usato dal provider Google Supabase.
- `MAIL_ENCRYPTION_KEY`: 32 byte casuali codificati Base64. Le credenziali persistenti sono cifrate con AES-256-GCM prima di essere salvate.

Si può caricare un file `.env` **fuori dal repository** con:

```powershell
supabase secrets set --env-file "$env:USERPROFILE\.copilot\mail-reminder-secrets.env"
```

Per generare la chiave di cifratura in PowerShell e salvarla direttamente in quel file:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$key = [Convert]::ToBase64String($bytes)
Add-Content -LiteralPath "$env:USERPROFILE\.copilot\mail-reminder-secrets.env" -Value "MAIL_ENCRYPTION_KEY=$key"
$rng.Dispose()
Remove-Variable key,bytes,rng
```

Dopo aver collegato il progetto:

```powershell
supabase config push
supabase db push --remote
supabase functions deploy mail-settings send-debt-reminder --use-api
```

`mail-settings` e `send-debt-reminder` mantengono `verify_jwt = true`. Le funzioni gestiscono `OPTIONS` per CORS e verificano di nuovo l'utente con `getUser()`.

### Metadata e schedulazione futura

`remindersSent` è la cronologia manuale di ogni credito: elementi con `id`, `sentAt`, `provider`, `recipient` e `messageId`. Il campo opzionale `reminderSchedule` è riservato ai metadati v2, per esempio `{ enabled, cadence, nextAt, timezone }`; in v1 non viene interpretato e non esistono job schedulati. `reminder_logs` include già `source` (`manual`/`scheduled`) e `scheduled_for` per la futura pianificazione.

## Schema relazionale tipizzato e migrazione per account

`20261206160000_add_relational_user_data.sql` ha introdotto lo schema relazionale transitorio `user_app_records`. `20261207110000_add_typed_user_state.sql` aggiunge invece tabelle dedicate per ciascun tipo di dato (movimenti, conti, categorie, crediti, viaggi e relative entità, lavoro, investimenti e impostazioni), con RLS, vincoli e RPC autenticate per lettura e scrittura atomica. I valori monetari sono memorizzati come `numeric`; i riferimenti storici non validi rilevati durante l'audit restano preservati senza imporre vincoli che li cancellerebbero.

Applicare la migration tipizzata crea schema e funzioni, ma non copia né modifica i dati degli utenti. La conversione avviene al primo accesso autenticato di ciascun account: viene archiviato uno snapshot immutabile di `user_app_state`, i dati vengono controllati e importati nelle tabelle tipizzate, quindi la vecchia riga viene mantenuta come proiezione di compatibilità. ID duplicati, malformati o riferimenti incompatibili bloccano la conversione di quel singolo account; i dati sorgente non vengono corretti né eliminati automaticamente e l'account può essere riprovato dopo la risoluzione.

`user_app_state` e lo snapshot non vengono eliminati: le Edge Function dei promemoria continuano a usare la proiezione e la cronologia server-side `remindersSent` viene preservata. Al primo accesso autenticato senza una baseline di sincronizzazione, i dati cloud esistenti sono autoritativi e la cache locale non genera conflitti; se il cloud è vuoto, i dati iniziali locali possono essere usati per inizializzarlo. Dopo la prima sincronizzazione, le modifiche concorrenti allo stesso record richiedono una scelta esplicita, senza sovrascrittura silenziosa.

`20261207120000_remove_intermediate_user_records.sql` rimuove il registro JSONB intermedio e le relative RPC. Prima del cleanup è stato verificato che contenesse record solo per il pilota già convertito e che il suo stato tipizzato coincidesse con la proiezione legacy; gli altri account restano migrabili da `user_app_state`. La riga legacy e lo snapshot immutabile restano disponibili per compatibilità e rollback. L'eliminazione dell'account continua a cancellare i dati collegati tramite le policy e le relazioni previste.

## Dati già presenti

Al primo accesso con un nuovo account, se il browser contiene dati locali precedenti, l'app chiede esplicitamente se importarli. La copia locale originale non viene cancellata. Scegliendo di iniziare senza importazione, l'app avvia un nuovo spazio con le impostazioni iniziali standard, senza importare transazioni o altri dati personali. I dati del record Supabase legacy condiviso non vengono trasferiti automaticamente, perché non hanno un proprietario verificabile e potrebbero appartenere a un altro utente.

Con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` configurate, l'accesso è obbligatorio: non è prevista una modalità ospite sul deployment condiviso, così i dati restano associati all'utente autenticato. Se le variabili frontend Supabase non sono configurate, l'app resta utilizzabile in modalità solo locale, senza autenticazione né sincronizzazione cloud; tale modalità non va usata come deployment multiutente.
