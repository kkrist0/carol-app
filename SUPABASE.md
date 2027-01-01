# Configurazione Supabase per C.A.R.O.L.

Gli utenti dell'app non devono creare o configurare un progetto Supabase: si registrano con email/password o Google e ricevono uno spazio dati privato. Chi mantiene l'app configura una sola volta il progetto Supabase e il deployment.

## 1. Progetto e database

Il progetto Supabase di produzione è già configurato e contiene lo schema usato dall'app. Per decisione del maintainer, la cronologia SQL delle migration è conservata solo nella copia locale e ignorata da questo repository pubblico. Un clone pubblico non può quindi ricreare il database.

## 2. Autenticazione email e Google

In **Authentication → URL Configuration**, configura il Site URL e aggiungi agli URL di redirect consentiti gli URL effettivi dell'app, inclusi `http://localhost:5173` per lo sviluppo e il dominio GitHub Pages in produzione.

Email/password è gestito da Supabase Auth. Configura la verifica email e, per l'invio affidabile in produzione, il servizio SMTP del progetto.

Per Google:

1. Crea un OAuth client web in Google Cloud.
2. Aggiungi come redirect URI autorizzato l'URL di callback mostrato nelle impostazioni del provider Supabase, in genere `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Inserisci Client ID e Client Secret in **Authentication → Providers → Google** in Supabase e abilita il provider.

## 3. App web e GitHub Pages

Per sviluppo locale crea `.env.local` (ignorato da Git) e imposta:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-or-publishable-key>
VITE_LOGODEV_TOKEN=<optional-publishable-key>
VITE_TMDB_TOKEN=<optional-api-read-access-token>
```

`VITE_SUPABASE_ANON_KEY` è prevista visibile nel client e non deve mai essere sostituita con una chiave `service_role`.

Per il deploy GitHub Pages aggiungi i valori come **Actions repository variables** con i nomi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; aggiungi anche `VITE_LOGODEV_TOKEN` per abilitare i loghi per tutti gli utenti e `VITE_TMDB_TOKEN` per la ricerca di film e serie nella Wishlist (l'«API Read Access Token» di TMDB, non la chiave breve; è di sola lettura e finisce anch'esso nel bundle). Il workflow interrompe il deploy se mancano le prime due. La chiave Logo.dev è una publishable key, quindi è intenzionalmente visibile nel client; non inserirvi credenziali private. Non inserire mai `service_role` in variabili `VITE_*`, nel repository o nel bundle frontend.

## 4. Quotazioni condivise Yahoo

Yahoo non richiede una chiave API nell'app; la vecchia impostazione era un URL ponte CORS per utente. Il nuovo endpoint Supabase `market-data` interroga upstream fissi, richiede una sessione valida, accetta solo provider/azioni consentiti e valida i simboli. Non è un proxy URL arbitrario e non richiede chiavi Yahoo. Sono supportate solo quotazioni in EUR.

Con Supabase CLI installata:

```text
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy market-data
```

Il runtime delle Edge Functions fornisce `SUPABASE_URL` e `SUPABASE_ANON_KEY`. La funzione verifica nuovamente il JWT dell'utente; non usa `service_role`. Le risposte sono cacheate in memoria per un minuto per istanza e ogni account ha un limite di 120 richieste al minuto per istanza. Questi limiti sono best-effort, non un rate limiter distribuito.

I provider possono limitare o cambiare i propri endpoint e le quotazioni non sono garantite real-time. Verifica e rispetta i termini d'uso e di redistribuzione di Yahoo Finance prima di esporre pubblicamente il servizio.

### Chiusura mensile del portafoglio

La funzione `portfolio-close` salva il valore di fine mese di ogni portafoglio. La avvia il database (`pg_cron` e `pg_net`) ogni mattina dal 1° al 5 del mese, così recupera un giorno senza quotazioni e le operazioni registrate in ritardo. I valori scritti a mano non vengono toccati; se manca anche un solo prezzo il mese non si salva.

```text
supabase functions deploy portfolio-close
```

Non accetta sessioni utente (`verify_jwt = false` in `config.toml`): richiede una chiave propria, generata dalla migrazione e conservata in Supabase Vault, che dà accesso solo a questa funzione. Per avviarla subito, esegui dall'SQL Editor il comando salvato in `cron.job`. L'esito è nei log della funzione.

## 5. Loghi aziendali condivisi

Logo.dev fornisce una **publishable key** da usare direttamente nel client: non è necessario un proxy Edge Function. Imposta `VITE_LOGODEV_TOKEN` nel `.env.local` per lo sviluppo e come **Actions repository variable** per GitHub Pages. La chiave viene inclusa nel bundle browser per contratto; eventuali limiti di utilizzo o restrizioni di dominio vanno configurati nel dashboard Logo.dev. Con la variabile presente, i loghi si attivano per tutti e la configurazione individuale viene nascosta; senza di essa, l'app autenticata indica che la configurazione condivisa è in attesa, mentre la modalità solo locale conserva la configurazione personale esistente.

## 6. Promemoria email manuali per i crediti

L'invio manuale parte dal riepilogo **Totale da ricevere per persona** in Crediti e invia una sola email consolidata per il gruppo aperto con lo stesso nome ed email, che raggruppa i residui per conto di rimborso, con il totale di ciascuno e il suo IBAN; i crediti da saldare in contanti (conti di tipo `Contanti`) sono in coda, e il saluto usa solo il nome. I crediti senza email non hanno l'azione di invio. Non sono attivi scheduler, `pg_cron` o invii automatici.

`send-debt-reminder` verifica il JWT e usa RPC autenticate per leggere crediti e conti dalle tabelle tipizzate. `reminder_logs` è l'unico registro dei promemoria: una riga per richiesta, con `credit_ids` per un invio singolo o consolidato e stato/idempotenza del provider. La cronologia mostrata per ogni credito è derivata dai log inviati; non ci sono tabelle separate per batch o storico. Anche per un solo credito si usa il riepilogo. Le tabelle `user_mail_connections` e `reminder_logs` hanno RLS; il client non può leggere i token.

### Invio

I promemoria partono solo da Gmail, con l'account Google che l'utente ha collegato. Se l'invio non è attivo, il pulsante in Crediti porta alle Impostazioni.

### Google Gmail

In Google Cloud:

1. Abilita Gmail API sul progetto e aggiungi lo scope sensibile `https://www.googleapis.com/auth/gmail.send` alla schermata OAuth.
2. Usa lo stesso OAuth Web Client già configurato nel provider Google di Supabase. Il login Google chiede solo nome ed email; lo scope viene chiesto solo quando si attivano i promemoria da Impostazioni → Account. Un account Email/Password può collegare da Impostazioni un'identità Google anche con un indirizzo diverso. L'email principale C.A.R.O.L. resta invariata, mentre i promemoria Gmail vengono inviati dall'indirizzo Google verificato e collegato.
3. Se l'app OAuth è in **Testing**, autorizza come test user gli account che attivano i promemoria (per il solo accesso non serve). Google limita questa lista a 100 account e i refresh token per autorizzazioni con scope aggiuntivi possono scadere dopo 7 giorni. Ricollega l'account per recuperare l'accesso; per eliminare i limiti serve la verifica OAuth, con branding, homepage pubblica, privacy policy e demo dello scope.

Google dichiara che l'uso standard di Gmail API non ha costo per richiesta, ma applica quote; gratuito non significa illimitato. Prima di aumentare i volumi o aggiungere invii schedulati, ricontrolla le quote e le tariffe aggiornate.

Fonti: [Gmail API quotas](https://developers.google.com/workspace/gmail/api/guides/quotas), [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [OAuth audience e Testing](https://support.google.com/cloud/answer/15549945?hl=en), [verifica scope sensibili](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), [limiti Supabase Edge Functions](https://supabase.com/docs/guides/functions/limits).

### Secret e deploy

I seguenti valori vanno configurati nei **Supabase Edge Function Secrets**, mai in `VITE_*`, nel bundle o nel repository:

- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` dello stesso OAuth Web Client usato dal provider Google Supabase.
- `MAIL_ENCRYPTION_KEY`: 32 byte casuali codificati Base64. Serve a cifrare le credenziali prima di salvarle.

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
supabase functions deploy mail-settings send-debt-reminder --use-api
```

`supabase db push --remote` va eseguito solo dalla copia locale dell'operatore che conserva la cronologia SQL completa; dalla repo pubblica fallisce perché le migration già applicate non sono presenti localmente.

`mail-settings` e `send-debt-reminder` mantengono `verify_jwt = true`. Le funzioni gestiscono `OPTIONS` per CORS e verificano di nuovo l'utente con `getUser()`.

### Metadata e schedulazione futura

`remindersSent` è derivato da `reminder_logs` per ciascun credito e contiene `id`, `sentAt`, `provider`, `recipient` e `messageId`. Ogni log include `source` (`manual`/`scheduled`), `status`, `idempotency_key`, `scheduled_for` e l'array `credit_ids`. Oggi l'invio è solo manuale e nessun job lo programma: `source` e `scheduled_for` restano per un futuro invio programmato, che chiamerà le stesse funzioni del riepilogo con il ruolo `service_role`.

## Schema relazionale tipizzato

Il database di produzione usa tabelle dedicate per movimenti, conti, categorie, crediti, viaggi e relative entità, lavoro, investimenti e impostazioni, con RLS e RPC autenticate. Il registro JSONB intermedio, la proiezione utente `user_app_state`, l'archivio della migrazione e il vecchio singleton `app_state` sono stati rimossi dopo il cutover. I tipi conto sono una lista statica nel client (`Conto corrente`, `Conto virtuale`, `Contanti`, `Carta di credito`, `Buoni pasto`, `Altro`), validata anche con un vincolo SQL; non esiste più un catalogo per-account. La cronologia invii è consolidata in `reminder_logs`; `debt_reminder_batches` e `user_credit_reminder_history` sono stati rimossi. `user_sync_state` tiene la revisione di sincronizzazione di ogni account. Le tabelle hanno RLS attiva e nessuna policy: si leggono e scrivono solo attraverso le funzioni.

### Cifratura dei dati

Le informazioni personali sono cifrate nel database e le funzioni SQL le cifrano e decifrano senza che l'app debba occuparsene. Protegge da chi sfoglia le tabelle o ottiene una copia del database, non da chi amministra il progetto. Una descrizione generale è nella [documentazione tecnica](docs/SVILUPPO.md#cifratura).

**Senza la chiave di cifratura i dati non si recuperano.** L'operatore ne conserva una copia fuori da Supabase e la verifica prima di spostare il database in un altro progetto.

Al primo accesso autenticato senza una baseline di sincronizzazione, i dati cloud esistenti sono autoritativi e la cache locale non genera conflitti; se il cloud è vuoto, i dati iniziali locali possono essere usati per inizializzarlo. Dopo la prima sincronizzazione, le modifiche concorrenti allo stesso record richiedono una scelta esplicita. Lo schema live è mantenuto nel progetto Supabase; i file SQL per ricrearlo sono esclusi da questo repository pubblico. Il vecchio provider Supabase anonimo nelle Impostazioni è stato rimosso; la sync autenticata con Supabase resta attiva.

## Dati già presenti

Al primo accesso con un nuovo account, se il browser contiene dati locali precedenti, l'app chiede esplicitamente se importarli. La copia locale originale non viene cancellata. Scegliendo di iniziare senza importazione, l'app avvia un nuovo spazio con le impostazioni iniziali standard, senza importare transazioni o altri dati personali. Il vecchio singleton `app_state/carol_main` è stato dismesso e non viene usato né trasferito negli spazi autenticati.

Con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` configurate, l'accesso è obbligatorio: non è prevista una modalità ospite sul deployment condiviso, così i dati restano associati all'utente autenticato. Se le variabili frontend Supabase non sono configurate, l'app resta utilizzabile in modalità solo locale, senza autenticazione né sincronizzazione cloud; tale modalità non va usata come deployment multiutente.
