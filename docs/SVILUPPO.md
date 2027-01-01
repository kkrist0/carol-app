# Documentazione tecnica

[← Torna al README](../README.md)

## Tecnologie

| Parte | Scelta |
| --- | --- |
| Interfaccia | React 19, Vite, Tailwind CSS v4, JavaScript |
| Grafici e icone | Recharts, lucide-react, globe.gl |
| Server | Supabase: autenticazione, Postgres con RLS, Edge Functions (Deno, TypeScript) |
| Test | `node:test` (e `deno test` per le Edge Functions) |
| Pubblicazione | GitHub Actions su GitHub Pages |

## Avvio in locale

Serve Node 24.

```sh
git clone https://github.com/kkrist0/carol-app.git
cd carol-app
npm install
npm run dev
```

L'app si apre su `http://localhost:5173/carol-app/`.

**Senza configurare nulla** parte in modalità solo locale: niente accesso, i dati restano nel browser. Quotazioni condivise, sincronizzazione e promemoria email richiedono Supabase.

Per collegare un progetto Supabase serve un file `.env.local`:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<chiave anon o publishable>
VITE_LOGODEV_TOKEN=<facoltativa, per i loghi>
VITE_TMDB_TOKEN=<facoltativa, per cercare film e serie>
```

> **Limite importante:** le migration SQL non sono pubblicate, quindi da questo repository non si può ricreare il database. I dettagli sono in [SUPABASE.md](../SUPABASE.md).

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server di sviluppo |
| `npm run build` | Build di produzione in `dist/` |
| `npm run preview` | Prova la build |
| `npm run lint` | ESLint |
| `npm test` | Tutti i test JavaScript |

## Struttura

```text
src/
  App.jsx        accesso, navigazione, azioni sui movimenti
  pages/         una pagina per file, le sue parti nella cartella omonima
  components/    ui, charts, auth, layout, shared
  hooks/         dati sincronizzati, backup, portafoglio, carriera, viaggi
  services/      salvataggio locale, sincronizzazione, quotazioni, email, ricerca di titoli
  utils/         calcoli e normalizzazione dei dati
supabase/functions/
  market-data          proxy delle quotazioni
  portfolio-close      valore del portafoglio a fine mese, avviata dal database
  mail-settings        credenziali email, cifrate
  send-debt-reminder   invio dei promemoria
```

## Come funzionano i dati

```mermaid
flowchart LR
  A[Interfaccia] -->|ogni modifica| B[(Browser)]
  B -->|solo le differenze| C[(Supabase)]
  C -->|se il cloud è più recente| D[Unione a tre vie]
  D --> A
```

- Tutto lo stato è un unico oggetto, modificato tramite `update()` e passato alle pagine.
- Ogni modifica si salva nel browser (localStorage, o IndexedDB se lo spazio finisce) e subito dopo si invia al server.
- L'invio è protetto da un numero di revisione. In caso di conflitto il client confronta la propria copia, quella del server e l'ultima base comune; se lo stesso record è cambiato da entrambe le parti decide l'utente.
- I movimenti eliminati sono marcati, non cancellati. I saldi sono sempre ricalcolati dal saldo iniziale più i movimenti.
- Gli importi sono salvati in euro e convertiti solo in visualizzazione.

### Cifratura

- I dati viaggiano su HTTPS e le informazioni personali (importi, testi, nomi, contatti, luoghi) sono cifrate anche dentro il database, separatamente per ogni account.
- Se ne occupa il server: l'interfaccia riceve e invia i dati già in chiaro, sulla connessione protetta, e non contiene chiavi di cifratura.
- Restano leggibili solo le informazioni che servono a far funzionare il database, come date, tipi e collegamenti fra le voci.
- **Non è end-to-end.** Protegge se qualcuno ottiene una copia del database o ne sfoglia le tabelle, non da chi amministra il progetto.
- Nel browser i dati locali e i backup non sono cifrati: li protegge l'accesso al dispositivo.

## Controlli e pubblicazione

Ogni push su `main` esegue lint, test, controllo e test delle Edge Functions e build; se tutto passa, pubblica su GitHub Pages sotto `/carol-app/`. Vedi [deploy.yml](../.github/workflows/deploy.yml).
