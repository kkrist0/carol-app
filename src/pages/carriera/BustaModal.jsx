import { useMemo, useState } from "react";
import { conA, eur, labelMk, parseMk, mkOf, todayISO, uid } from "../../utils/helpers";
import { contrattoDelMese, nettoTotale } from "../../utils/contratti";
import { cents } from "../../utils/finance";
import { scritto, stimaBusta } from "../../utils/tfr";
import { BtnPrimary, BtnGhost, BtnDanger } from "../../components/ui/Buttons";
import { Dettagli } from "../../components/ui/Dettagli";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { MESI } from "../../config/constants";

export function BustaModal({ busta, data, jobs, onClose, onSave, onDelete }) {
  const [f, setF] = useState(() => {
    const b = busta;
    // busta nuova: contratto e RAL si compilano da soli
    const job = b.id ? null : jobs.find((j) => j.id === b.jobId) || contrattoDelMese(jobs, b.mese, todayISO());
    return {
      id: b.id || uid(),
      jobId: b.jobId || job?.id || jobs[0]?.id || "",
      mese: b.mese,
      ral: b.ral ?? (job?.ral || ""),
      tfr: b.tfr || "",
      tfrFondo: b.tfrFondo ?? "",
      tfrAnno: b.tfrAnno ?? "",
      fondoMio: b.fondoMio ?? "",
      fondoAzienda: b.fondoAzienda ?? "",
      lordo: b.lordo ?? "",
      bonus: b.bonus ?? "",
      straordinari: b.straordinari ?? "",
      rimborsi: b.rimborsi ?? "",
      tredicesima: b.tredicesima ?? "",
      quattordicesima: b.quattordicesima ?? "",
      trattenute: b.trattenute ?? "",
      note: b.note || "",
    };
  });

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (v) => Number(v) || 0;
  // cambiando contratto cambia anche la RAL
  const conContratto = (x, job) => (job && job.id !== x.jobId ? { ...x, jobId: job.id, ral: job.ral || "" } : x);
  const setMese = (mese) => setF((x) => (busta.id ? { ...x, mese } : conContratto({ ...x, mese }, contrattoDelMese(jobs, mese, todayISO()))));

  // gli importi da salvare, che sono anche quelli del netto mostrato in fondo
  const importi = Object.fromEntries(["lordo", "bonus", "straordinari", "rimborsi", "tredicesima", "quattordicesima", "trattenute"].map((k) => [k, num(f[k])]));
  const totale = nettoTotale(importi);

  const { y, m } = parseMk(f.mese);
  const anni = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - 8 + i);
  // due buste nello stesso mese vanno bene solo se sono di due contratti: succede cambiando azienda
  const doppia = (data.payslips || []).some((p) => p.mese === f.mese && p.jobId === f.jobId && p.id !== f.id)
    && `C'è già la busta di ${labelMk(f.mese).toLowerCase()}${jobs.length > 1 ? " per questo contratto" : ""}: scegli un altro mese, oppure modifica quella.`;

  const facoltativo = (v) => (scritto(v) ? Number(v) : null);
  // nei campi vuoti si legge quanto si aspetta l'app: se la busta dice altro, basta scriverlo
  const stima = useMemo(() => {
    const num = (v) => Number(v) || 0;
    return stimaBusta(data, { id: f.id, jobId: f.jobId, mese: f.mese, ral: num(f.ral), lordo: num(f.lordo), bonus: num(f.bonus), straordinari: num(f.straordinari), trattenute: num(f.trattenute), tredicesima: num(f.tredicesima), quattordicesima: num(f.quattordicesima), tfr: num(f.tfr) }, todayISO());
  }, [data, f.id, f.jobId, f.mese, f.ral, f.lordo, f.bonus, f.straordinari, f.trattenute, f.tredicesima, f.quattordicesima, f.tfr]);
  const correzione = (data.tfrEntries || []).find((t) => !t.tipo && t.mese === f.mese && t.maturato > 0);
  const circa = (v) => (v > 0 ? `circa ${v.toLocaleString("it-IT", { useGrouping: "always", minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "0,00");

  // la quota dell'anno cresce di mese in mese: una cifra fuori posto renderebbe negativo un mese
  const quoteLette = (data.payslips || [])
    .filter((p) => p.id !== f.id && p.jobId === f.jobId && p.mese.startsWith(`${y}-`) && scritto(p.tfrAnno))
    .sort((a, b) => a.mese.localeCompare(b.mese));
  const quotaPrima = quoteLette.findLast((p) => p.mese < f.mese);
  const quotaDopo = quoteLette.find((p) => p.mese > f.mese);
  const limitiQuota = {
    min: quotaPrima?.tfrAnno,
    max: quotaDopo?.tfrAnno,
    "data-modal-message": (quotaPrima || quotaDopo) && `È il totale da gennaio, non la quota del mese: ${[quotaPrima, quotaDopo].filter(Boolean).map((p) => `${conA(labelMk(p.mese).split(" ")[0].toLowerCase())} hai scritto ${eur(p.tfrAnno)}`).join(", ")}.`,
  };

  const campo = (k, label, placeholder = "0,00", props) => (
    <div key={k}>
      <Label>{label}{"\u00a0€"}</Label>
      <Input
        type="number"
        inputMode="decimal"
        step="0.01"
        required={k === "lordo"}
        min={k === "lordo" ? "0" : undefined}
        placeholder={placeholder}
        value={f[k]}
        onChange={(e) => set(k, e.target.value)}
        {...props}
      />
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={
        busta.id ? `Busta paga · ${labelMk(f.mese)}` : "Nuova busta paga"
      }
      wide
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div data-modal-invalid={String(Boolean(doppia))} data-modal-message="Cambia mese: questa busta c'è già.">
            <Label>Mese</Label>
            <Select
              value={m}
              onChange={(e) => setMese(mkOf(y, Number(e.target.value)))}
            >
              {MESI.map((l, i) => (
                <option key={i} value={i}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Anno</Label>
            <Select
              value={y}
              onChange={(e) => setMese(mkOf(Number(e.target.value), m))}
            >
              {[...new Set([parseMk(busta.mese).y, y, ...anni])].sort().map((yy) => (
                <option key={yy} value={yy}>
                  {yy}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {doppia && <p className="text-sm text-warn">{doppia}</p>}
        {jobs.length > 1 && (
          <div>
            <Label>Contratto</Label>
            <Select
              value={f.jobId}
              onChange={(e) => {
                const job = jobs.find((j) => j.id === e.target.value);
                setF((x) => conContratto(x, job));
              }}
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.azienda} · {j.ruolo}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          {campo("lordo", "Stipendio lordo")}
          {campo("trattenute", "Trattenute", undefined, {
            // il limite è il totale, non lo stipendio: in una busta di chiusura lo superano davvero
            max: cents(totale + importi.trattenute),
            "data-modal-message": "Le trattenute superano il totale della busta: controlla la cifra.",
          })}
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-ink">TFR, come scritto in busta</legend>
          <p className="mb-3 mt-1 text-xs text-muted">Sul cedolino sono di solito «Fondo TFR al 31/12» e «Quota anno». Bastano ogni tanto: gli altri mesi li stima l&apos;app.</p>
          <div className="grid grid-cols-2 items-end gap-4">
            {campo("tfrFondo", `TFR in azienda al 31/12/${y - 1}`, circa(stima.fondo))}
            {campo("tfrAnno", `Quota TFR ${y}`, circa(stima.anno), limitiQuota)}
          </div>
        </fieldset>

        <Dettagli label="Bonus, 13ª, 14ª e altri dettagli" open={Boolean(busta.tfr || scritto(busta.fondoMio) || scritto(busta.fondoAzienda) || busta.bonus || busta.straordinari || busta.rimborsi || busta.tredicesima || busta.quattordicesima || busta.note)}>
          <div className="mt-2 grid grid-cols-2 items-end gap-4">
            {campo("tredicesima", "Tredicesima netta")}
            {campo("quattordicesima", "Quattordicesima netta")}
            {campo("bonus", "Bonus lordo")}
            {campo("straordinari", "Straordinari lordi")}
            {campo("rimborsi", "Rimborso spese")}
            <div>
              <Label>RAL del periodo €</Label>
              <Input type="number" inputMode="decimal" placeholder="es. 34000" value={f.ral} onChange={(e) => set("ral", e.target.value)} />
            </div>
            {stima.contributi && campo("fondoMio", "Al fondo pensione, mio", circa(stima.contributi.mio))}
            {stima.contributi && campo("fondoAzienda", "Al fondo pensione, azienda", circa(stima.contributi.azienda))}
            <div className="col-span-2">
              {campo("tfr", "Quota TFR del solo mese")}
              <p className="mt-1 text-xs text-muted">{correzione ? `Ora vale la correzione a mano di ${eur(correzione.maturato)}: scrivi una cifra per sostituirla.` : "Solo se la busta non riporta la quota dell'anno."}</p>
            </div>
            <div className="col-span-2">
              <Label>Note</Label>
              <Input placeholder="es. permessi non retribuiti" value={f.note} onChange={(e) => set("note", e.target.value)} />
            </div>
          </div>
        </Dettagli>

        <div className="rounded-xl bg-raised border border-line p-3 flex items-center justify-between">
          <span className="text-sm text-muted">Netto del mese</span>
          <span className="font-display text-lg text-up tabular-nums">
            {eur(totale)}
          </span>
        </div>
      </div>

      <div className="modal-actions flex justify-end gap-3 mt-6">
        {busta.id && <BtnDanger onClick={() => onDelete(busta)}>Elimina busta</BtnDanger>}
        <div className="flex-1" />
        <BtnGhost onClick={onClose}>Annulla</BtnGhost>
        <BtnPrimary
          onClick={() =>
            onSave({
              id: f.id,
              jobId: f.jobId,
              mese: f.mese,
              auto: false,
              note: f.note,
              ral: num(f.ral),
              tfr: num(f.tfr),
              tfrFondo: facoltativo(f.tfrFondo),
              tfrAnno: facoltativo(f.tfrAnno),
              fondoMio: facoltativo(f.fondoMio),
              fondoAzienda: facoltativo(f.fondoAzienda),
              ...importi,
              netto: cents(importi.lordo - importi.trattenute),
            })
          }
        >
          {busta.id ? "Salva busta" : "Aggiungi busta"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
