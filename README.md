# C.A.R.O.L.

*Casual and Almost Reliable Overarching Lifesystem*

**Un «secondo cervello» per la finanza personale: spese, patrimonio, lavoro, investimenti, crediti e viaggi raccolti in un'unica applicazione in italiano.**

[**Apri l'app**](https://kkrist0.github.io/carol-app/) · [Il progetto](#il-progetto) · [Funzionalità](#funzionalità) · [Dati e riservatezza](#dati-e-riservatezza) · [Stato del progetto](#stato-del-progetto) · [Documentazione tecnica](docs/SVILUPPO.md)

![Il Riepilogo: patrimonio, andamento, entrate e uscite del mese](docs/screenshots/riepilogo.png)

<sub>Tutte le schermate di questa pagina usano dati inventati.</sub>

## Il progetto

Le informazioni che riguardano il denaro sono di solito sparse tra app della banca, piattaforma di investimento, buste paga in PDF, fogli di calcolo e memoria personale. C.A.R.O.L. nasce per essere un **«secondo cervello»**: un solo posto in cui conservare e collegare tutto ciò che, in modo più o meno diretto, ha a che fare con la finanza nella vita di una persona.

| Domanda | Risposta dell'app |
| --- | --- |
| Quanto vale il patrimonio oggi? | Liquidità, investimenti, TFR e crediti, sommati o separati |
| Dove sono finiti i soldi questo mese? | Spese per categoria, conto e giorno |
| I limiti prefissati sono rispettati? | Budget mensili e obiettivi di risparmio |
| Cosa c'è da pagare e cosa da ricevere? | Scadenze ricorrenti e crediti aperti |
| Come sta andando il lavoro? | Buste paga, confronto con l'anno precedente, TFR accumulato |

### A chi si rivolge

L'app è pensata per privati che vogliono una visione completa delle proprie finanze senza costruirsi un foglio di calcolo, in particolare:

- **lavoratori dipendenti in Italia**, con tredicesima, quattordicesima, TFR e buoni pasto;
- chi **investe già o intende iniziare**, in ETF, azioni o crypto;
- chi **divide spese** con altre persone e vuole tenere il conto dei rimborsi.

Non è un software di contabilità per aziende o partite IVA e non fornisce consulenza finanziaria o fiscale.

### Cosa la distingue

- **Visione d'insieme:** ambiti di solito separati alimentano lo stesso quadro. Una spesa di viaggio, per esempio, compare anche nei conti e nei report.
- **Nessun collegamento alla banca:** i movimenti si inseriscono a mano in pochi secondi e non servono credenziali bancarie.
- **Pensata per il contesto italiano:** lingua, contratto, mensilità aggiuntive e TFR.
- **Dati esportabili** in qualsiasi momento.

## Primi passi

1. **Accesso:** dalla [pagina dell'app](https://kkrist0.github.io/carol-app/), con email e password o con Google. Ogni account ha il proprio spazio.
2. **Configurazione:** in **Conti** si aggiungono i conti con il saldo iniziale; in **Categorie** le voci di spesa e di entrata, raggruppate in necessità, desideri, investimenti ed entrate.
3. **Uso quotidiano:** il pulsante **+**, sempre visibile, registra spese, entrate e trasferimenti. I saldi si aggiornano da soli.
4. **Lettura:** il **Riepilogo** mostra il quadro generale, il **Report** il dettaglio di un mese, un anno o un periodo.

L'app si può aggiungere alla schermata Home del telefono (**Condividi → Aggiungi a Home** su iPhone, **menu → Installa app** su Android) e si apre a tutto schermo.

## Funzionalità

### Movimenti e Report

Lo storico completo si cerca e si filtra per periodo, tipo, categoria e conto; i movimenti eliminati restano nel cestino e sono recuperabili. Un movimento con data futura entra nel saldo quel giorno, salvo scegliere **Conta già da oggi**.

![Movimenti: ricerca, filtri e storico per mese](docs/screenshots/movimenti.png)

Il Report confronta entrate e uscite, scompone le spese per categoria e per giorno e riassume l'anno. I trasferimenti tra conti propri non contano come entrate né come uscite.

![Report: entrate, uscite e spese per categoria](docs/screenshots/report.png)

### Ricorrenti, Budget e Obiettivi

- **Ricorrenti:** affitto, abbonamenti e rate, con scadenze e peso mensile. La registrazione del pagamento richiede un tocco.
- **Budget:** un limite mensile per categoria o sottocategoria, con il residuo o lo sforamento.
- **Obiettivi:** traguardi di risparmio con avanzamento visibile.

### Crediti e Rubrica

Tengono traccia di chi deve restituire cosa, anche dividendo un importo tra più persone, e dei rimborsi ricevuti. Collegando Gmail o un server di posta è possibile inviare manualmente un **promemoria email** con importo e IBAN. La Rubrica raccoglie i contatti.

![Crediti: chi deve cosa e da quando](docs/screenshots/crediti.png)

### Investimenti

Per ogni strumento si registrano acquisti, vendite e dividendi; l'app calcola valore, capitale investito, rendimento e ripartizione del portafoglio. La vista **Mercato** presenta i principali ETF europei.

Le quotazioni sono in euro, provengono da servizi esterni e non sono garantite in tempo reale. Quelle di ETF e azioni richiedono un account collegato; il prezzo si può sempre inserire a mano.

![Investimenti: valore del portafoglio, rendimento e allocazione](docs/screenshots/investimenti.png)

### Lavoro

Contratti, buste paga e TFR, con il netto percepito nell'anno e il confronto sugli stessi mesi dell'anno precedente. È una sezione informativa, che non modifica i conti; TFR, tasse e contributi sono **stime**.

![Lavoro: andamento dello stipendio e TFR](docs/screenshots/lavoro.png)

### Viaggi

Un mappamondo riunisce viaggi fatti, in programma e desiderati. Ogni viaggio ha un budget e le proprie spese; in **Modalità viaggio** il pulsante **+** le assegna direttamente al viaggio in corso.

![Viaggi: mappamondo, prossimo viaggio e statistiche](docs/screenshots/viaggi.png)

Ogni continente mostra la **percentuale di Stati visitati**. Al **100%** diventa **d'oro**: si colora sul mappamondo insieme ai segnaposto dei suoi viaggi, e il suo pulsante si accende con una corona. Contano i viaggi conclusi o in corso; i territori non sovrani, come la Groenlandia, non sono richiesti.

![Il Sud America completato al 100%, colorato d'oro](docs/screenshots/viaggi-continente.png)

### Telefono e computer

L'interfaccia si adatta allo schermo, con barra in basso sul telefono e menu laterale sul computer. L'ordine delle sezioni è personalizzabile.

<p>
  <img src="docs/screenshots/mobile-riepilogo.png" alt="Il Riepilogo su telefono" width="270">
  <img src="docs/screenshots/mobile-movimenti.png" alt="I Movimenti su telefono" width="270">
</p>

Sono disponibili tema scuro e chiaro e la visualizzazione in euro, dollaro, franco svizzero o sterlina.

![Il Riepilogo con il tema chiaro](docs/screenshots/tema-chiaro.png)

## Dati e riservatezza

- **Salvataggio automatico** nel browser e sull'account, per ritrovare i dati su ogni dispositivo.
- **Connessione assente:** se cade durante l'uso, le modifiche partono al ritorno della rete. In caso di modifiche in conflitto tra due dispositivi, l'app chiede quale tenere.
- **Portabilità:** movimenti esportabili e importabili in CSV (per esempio da un foglio Excel o Google, abbinando categorie e conti) e copia completa in JSON, reimportabile.
- **Backup automatici** nel browser, ripristinabili dalle Impostazioni.
- **Allegati delle buste paga:** restano solo sul dispositivo su cui sono stati caricati.
- **Separazione degli account:** ciascuno accede solo ai propri dati. I dati **non sono però cifrati end-to-end** e chi gestisce il progetto ha accesso tecnico al database.
- **Servizi esterni:** Yahoo Finance e CoinGecko (quotazioni), OpenStreetMap e Wikipedia (luoghi e foto), Logo.dev (loghi), un servizio di cambi valuta e, per i promemoria, il provider email dell'utente.

## Stato del progetto

C.A.R.O.L. è online ed è in sviluppo attivo dall'agosto 2026.

| Periodo (2026) | Tappe principali |
| --- | --- |
| Agosto | Prima versione online, tema e valuta, adattamento al telefono |
| Settembre | Nuovo Riepilogo, budget per sottocategoria, loghi delle aziende |
| Ottobre | Rinnovo dell'interfaccia |
| Novembre | Pagamenti ricorrenti, crediti, promemoria email |
| Dicembre | Account e sincronizzazione, rubrica, nuova interfaccia e sezione Viaggi, correzioni su integrità dei dati e calcoli |

## Documentazione

- [Documentazione tecnica](docs/SVILUPPO.md): tecnologie, avvio in locale e architettura.
- [Configurazione del server](SUPABASE.md): Supabase, accesso ed email.
