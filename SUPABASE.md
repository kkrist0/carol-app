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

Per il deploy GitHub Pages aggiungi gli stessi due valori come **Actions repository variables** con i nomi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Il workflow interrompe il deploy se mancano. Non inserire mai `service_role` in variabili `VITE_*`, nel repository o nel bundle frontend.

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

## Dati già presenti

Al primo accesso con un nuovo account, se il browser contiene dati locali precedenti, l'app chiede esplicitamente se importarli. La copia locale originale non viene cancellata. Scegliendo di iniziare senza importazione, l'app avvia un nuovo spazio con le impostazioni iniziali standard, senza importare transazioni o altri dati personali. I dati del record Supabase legacy condiviso non vengono trasferiti automaticamente, perché non hanno un proprietario verificabile e potrebbero appartenere a un altro utente.

Se le variabili frontend Supabase non sono configurate, l'app resta utilizzabile in modalità solo locale, senza autenticazione né quotazioni condivise. Tale modalità non va usata come deployment multiutente.
