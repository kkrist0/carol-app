import { useEffect, useMemo, useRef, useState } from "react";
import Modal from "../../components/ui/Modal";
import { BtnGhost, BtnPrimary } from "../../components/ui/Buttons";
import { Label, Select } from "../../components/ui/Forms";
import { download } from "../../hooks/useBackups";
import { CATEGORY_GROUPS, metodiEntrata, metodiSpesa } from "../../config/constants";
import { eur, fmtDate, getCategoryGroups, todayISO, toCsv } from "../../utils/helpers";
import { balancesAt, cents } from "../../utils/finance";
import { applicaImport, CSV_COLUMNS, decodeCsv, preparaImport, readMovimenti, vociDaAbbinare } from "../../utils/importCsv";

const STEPS = ["File", "Categorie", "Conti e metodi", "Riepilogo"];
const VUOTO = { step: 0, file: null, error: "", scelte: { categorie: {}, conti: {}, metodi: {} }, importa: {}, mantieni: false, limit: 50 };
const movimentiLabel = (n) => `${n} ${n === 1 ? "movimento" : "movimenti"}`;

/** Import guidato del CSV. Resta montato: chiudendo per sbaglio le scelte fatte non si perdono. */
export function ImportaMovimenti({ open, onClose, data, update, manualBackup, notify, onImported }) {
  const [state, setState] = useState(VUOTO);
  const [busy, setBusy] = useState(false);
  const topRef = useRef(null);
  const { step, file, error, scelte, importa, mantieni, limit } = state;
  const set = (patch) => setState((s) => ({ ...s, ...patch }));
  const choose = (group, key, value) => setState((s) => ({ ...s, scelte: { ...s.scelte, [group]: { ...s.scelte[group], [key]: value } } }));

  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  const voci = useMemo(() => (file ? vociDaAbbinare(file.righe, data) : null), [file, data]);
  const risultato = useMemo(() => (open && step === 3 ? preparaImport(file.righe, scelte, data) : null), [open, step, file, scelte, data]);

  const loadFile = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    try {
      const read = readMovimenti(decodeCsv(await chosen.arrayBuffer()));
      const found = vociDaAbbinare(read.righe, data);
      const proposte = (list) => Object.fromEntries(list.map((v) => [v.key, v.proposta]));
      setState({ ...VUOTO, file: { ...read, nome: chosen.name }, scelte: { categorie: proposte(found.categorie), conti: proposte(found.conti), metodi: {} } });
    } catch (e) {
      setState({ ...VUOTO, error: e.message || "Impossibile leggere il file." });
    }
  };

  const included = (dup) => importa[dup.riga] ?? !dup.certo;
  const skipped = new Set((risultato?.doppioni || []).filter((d) => !included(d)).map((d) => d.riga));
  const scelti = (risultato?.movimenti || []).filter((m) => !skipped.has(m.riga));

  const confirm = async () => {
    setBusy(true);
    try {
      // senza backup non si importa nulla
      if (!(await manualBackup())) return;
      update((d) => applicaImport(d, { movimenti: scelti, categorie: risultato.categorie }, mantieni, todayISO()));
      notify(`${movimentiLabel(scelti.length)} importati`);
      setState(VUOTO);
      onClose();
      onImported?.(scelti);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Importa movimenti: ${STEPS[step]}`} wide>
      <div ref={topRef} />
      {step === 0 && <FileStep data={data} file={file} error={error} onFile={loadFile} />}
      {step === 1 && <CategorieStep voci={voci.categorie} categories={data.categories} scelte={scelte.categorie} choose={choose} />}
      {step === 2 && <ContiStep voci={voci.conti} accounts={data.accounts} scelte={scelte} choose={choose} />}
      {step === 3 && (
        <RiepilogoStep
          data={data}
          errori={file.errori}
          risultato={risultato}
          scelti={scelti}
          included={included}
          limit={limit}
          mantieni={mantieni}
          set={set}
          setImporta={(riga, value) => setState((s) => ({ ...s, importa: { ...s.importa, [riga]: value } }))}
        />
      )}
      <div className="modal-actions mt-6 flex justify-end gap-3">
        {step === 0
          ? <BtnGhost onClick={onClose}>Annulla</BtnGhost>
          : <BtnGhost onClick={() => set({ step: step - 1 })}>Indietro</BtnGhost>}
        {step < 3
          ? <BtnPrimary key={step} onClick={() => set({ step: step + 1 })} disabled={!file?.righe.length || !data.accounts.length}>Avanti</BtnPrimary>
          : <BtnPrimary key="importa" onClick={confirm} disabled={busy || !scelti.length}>Importa {movimentiLabel(scelti.length)}</BtnPrimary>}
      </div>
    </Modal>
  );
}

function FileStep({ data, file, error, onFile }) {
  const inputRef = useRef(null);
  if (!data.accounts.length) {
    return <p className="text-sm text-ink">Prima di importare crea almeno un conto dalla pagina Conti: ogni movimento deve stare su un conto.</p>;
  }
  return (
    <div className="space-y-4 text-sm text-muted">
      <p>
        Prepara il file in Excel o Google Fogli e scaricalo come CSV. La prima riga contiene i nomi delle colonne,
        poi una riga per movimento. Gli importi sono in euro.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li><b className="text-ink">Data</b>: GG/MM/AAAA oppure AAAA-MM-GG</li>
        <li><b className="text-ink">Tipo</b>: spesa, entrata o trasferimento</li>
        <li><b className="text-ink">Categoria</b> e <b className="text-ink">Conto</b>: come li chiami nel tuo foglio, li abbini dopo. Il gruppo della categoria, se c’è, va dopo il nome (Alimentari Needs)</li>
        <li><b className="text-ink">Importo</b>: sempre positivo, per esempio 1.234,56</li>
        <li>Facoltative: <b className="text-ink">Metodo</b>, <b className="text-ink">Note</b>, <b className="text-ink">Tag</b> (separati da |), <b className="text-ink">Conto destinazione</b> (solo per i trasferimenti)</li>
      </ul>
      <div className="flex flex-wrap gap-3">
        <BtnGhost onClick={() => download("modello-movimenti.csv", "\uFEFF" + toCsv([CSV_COLUMNS]), "text/csv")}>Scarica il modello</BtnGhost>
        <BtnGhost onClick={() => inputRef.current?.click()}>{file ? "Cambia file" : "Scegli il file"}</BtnGhost>
        <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      </div>
      {error && <p role="alert" className="text-down">{error}</p>}
      {file && (
        <>
          <p className="text-ink">
            {file.nome}: {movimentiLabel(file.righe.length)} da importare
            {file.errori.length > 0 && `, ${file.errori.length} righe con errori`}
          </p>
          <Errori errori={file.errori} />
        </>
      )}
    </div>
  );
}

function CategorieStep({ voci, categories, scelte, choose }) {
  if (!voci.length) return <p className="text-sm text-muted">Nel file non ci sono categorie da abbinare.</p>;
  const sorted = [...categories].sort((a, b) => a.ordine - b.ordine);
  return ["spesa", "entrata"].map((tipo) => {
    const list = voci.filter((v) => v.tipo === tipo);
    if (!list.length) return null;
    const entrata = tipo === "entrata";
    const options = sorted
      .filter((c) => getCategoryGroups(c).includes("Entrate") === entrata)
      .flatMap((c) => {
        const groups = entrata ? ["Entrate"] : getCategoryGroups(c);
        return groups.map((g) => ({ value: `${c.id}::${g}`, label: `${c.icona || ""} ${c.nome}${groups.length > 1 ? ` (${g})` : ""}` }));
      });
    const newGroups = entrata ? ["Entrate"] : CATEGORY_GROUPS.filter((g) => g !== "Entrate");
    return (
      <section key={tipo} className="mb-5 last:mb-0">
        <h4 className="mb-2 font-display text-lg text-ink">{entrata ? "Entrate" : "Spese"}</h4>
        <div className="space-y-3">
          {list.map((v) => (
            <div key={v.key} className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:items-center sm:gap-3">
              <p className="min-w-0 break-words text-[15px] text-ink">{v.nome} <span className="text-xs text-muted">{movimentiLabel(v.n)}</span></p>
              <Select required aria-label={`Categoria per ${v.nome}`} value={scelte[v.key] || ""} onChange={(e) => choose("categorie", v.key, e.target.value)}>
                <option value="">Scegli…</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                {newGroups.map((g) => <option key={g} value={`nuova::${g}`}>Crea “{v.nomeNuovo}” in {g}</option>)}
                <option value="skip">Non importare</option>
              </Select>
            </div>
          ))}
        </div>
      </section>
    );
  });
}

function ContiStep({ voci, accounts, scelte, choose }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Il metodo scelto vale per tutti i movimenti di quel conto che nel file non ne hanno uno. Se manca un conto, crealo prima dalla pagina Conti.
      </p>
      {voci.map((v) => {
        const id = scelte.conti[v.key] || "";
        const metodi = scelte.metodi[v.key] || {};
        const metodo = (tipo, label, list) => v[tipo] && id && id !== "skip" && (
          <div className="min-w-0">
            <Label>{label}</Label>
            <Select required value={metodi[tipo] || ""} onChange={(e) => choose("metodi", v.key, { ...metodi, [tipo]: e.target.value })}>
              <option value="">Scegli…</option>
              {list.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </div>
        );
        return (
          <div key={v.key} className="rounded-2xl border border-line p-3">
            <p className="mb-2 break-words text-[15px] text-ink">{v.nome} <span className="text-xs text-muted">{movimentiLabel(v.n)}</span></p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="min-w-0">
                <Label>Conto nell’app</Label>
                <Select required value={id} onChange={(e) => choose("conti", v.key, e.target.value)}>
                  <option value="">Scegli…</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  <option value="skip">Non importare</option>
                </Select>
              </div>
              {metodo("spesa", "Metodo per le uscite", metodiSpesa)}
              {metodo("entrata", "Metodo per le entrate", metodiEntrata)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RiepilogoStep({ data, errori, risultato, scelti, included, limit, mantieni, set, setImporta }) {
  const { doppioni, esclusi, categorie } = risultato;
  const oggi = todayISO();
  const txs = data.transactions.filter((t) => !t.deletedAt);
  const prima = balancesAt(data.accounts, txs, oggi);
  const dopo = balancesAt(data.accounts, [...txs, ...scelti], oggi);
  const changed = data.accounts.filter((a) => cents(prima[a.id]) !== cents(dopo[a.id]));
  const date = scelti.map((m) => m.data).sort();
  const nuove = categorie.filter((c) => scelti.some((m) => m.categoria === c.id));
  const motivi = Object.entries(esclusi.reduce((acc, e) => ({ ...acc, [e.motivo]: (acc[e.motivo] || 0) + 1 }), {}));
  const setTutti = (value) => set({ importa: Object.fromEntries(doppioni.map((d) => [d.riga, value])) });
  const nome = (list, id) => list.find((x) => x.id === id)?.nome || "";
  const descrivi = (t) => [
    t.note,
    nome([...data.categories, ...categorie], t.categoria) || (t.tipo === "trasferimento" ? "Trasferimento" : ""),
    nome(data.accounts, t.conto),
  ].filter(Boolean).join(", ");

  return (
    <div className="space-y-5 text-sm text-muted">
      <div>
        <p className="text-[15px] text-ink">
          {movimentiLabel(scelti.length)} da importare{date.length > 0 && `, dal ${fmtDate(date[0])} al ${fmtDate(date[date.length - 1])}`}.
        </p>
        {nuove.length > 0 && <p>Categorie da creare: {nuove.map((c) => c.nome).join(", ")}.</p>}
        {motivi.map(([motivo, n]) => <p key={motivo}>Esclusi: {movimentiLabel(n)}, {motivo}.</p>)}
      </div>

      <Errori errori={errori} />

      {doppioni.length > 0 && (
        <section>
          <h4 className="font-display text-lg text-ink">Possibili doppioni ({doppioni.length})</h4>
          <p className="mb-2">Hanno la stessa data e lo stesso importo di un movimento già presente. Spunta quelli da importare comunque.</p>
          <div className="mb-2 flex flex-wrap gap-2">
            <BtnGhost onClick={() => setTutti(true)}>Importa tutti</BtnGhost>
            <BtnGhost onClick={() => setTutti(false)}>Salta tutti</BtnGhost>
          </div>
          <ul className="space-y-2">
            {doppioni.slice(0, limit).map((d) => (
              <li key={d.riga}>
                <label className="flex cursor-pointer gap-3 rounded-[10px] border border-line bg-raised p-3">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-(--accent)" checked={included(d)} onChange={(e) => setImporta(d.riga, e.target.checked)} />
                  <span className="min-w-0 break-words">
                    <span className="block text-ink">{fmtDate(d.movimento.data)}, {eur(d.movimento.importo)}: {d.certo ? "quasi certamente già presente" : "da controllare"}</span>
                    <span className="block">Nel file (riga {d.riga}): {descrivi(d.movimento)}</span>
                    <span className="block">Nell’app: {descrivi(d.esistente)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {doppioni.length > limit && (
            <BtnGhost onClick={() => set({ limit: limit + 100 })} className="mt-2 w-full">Mostra altri {Math.min(100, doppioni.length - limit)}</BtnGhost>
          )}
        </section>
      )}

      <section>
        <h4 className="font-display text-lg text-ink">Saldi di oggi</h4>
        {changed.length === 0 ? <p>L’importazione non cambia i saldi di oggi.</p> : (
          <>
            <ul className="my-2 space-y-1">
              {changed.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-x-3">
                  <span className="min-w-0 break-words text-ink">{a.nome}</span>
                  <span className="tabular-nums">{eur(prima[a.id])} → <b className="text-ink">{eur((mantieni ? prima : dopo)[a.id])}</b></span>
                </li>
              ))}
            </ul>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-(--accent)" checked={mantieni} onChange={(e) => set({ mantieni: e.target.checked })} />
              <span>
                <span className="block text-ink">Mantieni i saldi di oggi</span>
                Utile se importi lo storico precedente all’app: viene corretto il saldo iniziale dei conti.
              </span>
            </label>
          </>
        )}
      </section>
    </div>
  );
}

function Errori({ errori }) {
  if (!errori.length) return null;
  return (
    <details className="text-sm text-muted">
      <summary className="cursor-pointer text-down">{errori.length === 1 ? "1 riga scartata" : `${errori.length} righe scartate`}</summary>
      <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
        {errori.slice(0, 100).map((e) => <li key={e.riga}>Riga {e.riga}: {e.motivo}</li>)}
        {errori.length > 100 && <li>e altre {errori.length - 100}.</li>}
      </ul>
    </details>
  );
}
