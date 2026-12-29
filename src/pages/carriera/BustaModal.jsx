import { useState, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { eur, labelMk, parseMk, mkOf, todayISO, uid } from "../../utils/helpers";
import { contrattoDelMese } from "../../hooks/useCarriera";
import { BtnPrimary, BtnGhost, BtnDanger } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { MESI } from "../../config/constants";
import { CedolinoBox } from "./Cedolino";

export function BustaModal({ open, busta, jobs, anno, onClose, onSave, onDelete, notify }) {
  const [f, setF] = useState(null);
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
  if (!open) {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowExtra(false);
    return;
  }
  const timer = setTimeout(() => {
    const b = busta || {};
    const mese = b.mese || mkOf(anno, new Date().getMonth());
    // busta nuova: contratto e RAL si compilano da soli
    const job = b.id ? null : contrattoDelMese(jobs, mese, todayISO());
    setF({
      id: b.id || uid(),
      jobId: b.jobId || job?.id || jobs[0]?.id || "",
      mese,
      ral: b.ral ?? (job?.ral || ""),
      tfr: b.tfr ?? "",
      cedolino: b.cedolino || null,
      lordo: b.lordo ?? "",
      netto: b.netto ?? "",
      bonus: b.bonus ?? "",
      straordinari: b.straordinari ?? "",
      rimborsi: b.rimborsi ?? "",
      premio: b.premio ?? "",
      tredicesima: b.tredicesima ?? "",
      quattordicesima: b.quattordicesima ?? "",
      altre: b.altre ?? "",
      trattenute: b.trattenute ?? "",
      note: b.note || "",
      auto: false,
    });
    if (
      b.bonus ||
      b.straordinari ||
      b.rimborsi ||
      b.tredicesima ||
      b.quattordicesima ||
      b.note
    ) {
      setShowExtra(true);
    }
  }, 0);
  return () => clearTimeout(timer);
}, [open, busta, jobs, anno]);

  if (!open || !f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (v) => Number(v) || 0;
  // cambiando contratto cambia anche la RAL
  const conContratto = (x, job) => (job && job.id !== x.jobId ? { ...x, jobId: job.id, ral: job.ral || "" } : x);
  const setMese = (mese) => setF((x) => (busta?.id ? { ...x, mese } : conContratto({ ...x, mese }, contrattoDelMese(jobs, mese, todayISO()))));

  const nettoCalcolato = num(f.lordo) - num(f.trattenute);
  const totale =
    nettoCalcolato +
    num(f.bonus) +
    num(f.straordinari) +
    num(f.rimborsi) +
    num(f.premio) +
    num(f.tredicesima) +
    num(f.quattordicesima) +
    num(f.altre);

  const { y, m } = parseMk(f.mese);

  const campo = (k, label) => (
    <div key={k}>
      <Label>{label}</Label>
      <Input
        type="number"
        inputMode="decimal"
        step="0.01"
        required={k === "lordo"}
        min={k === "lordo" ? "0" : undefined}
        placeholder="0,00"
        value={f[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        busta?.id ? `Busta paga · ${labelMk(f.mese)}` : "Nuova busta paga"
      }
      wide
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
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
              {Array.from(
                { length: 12 },
                (_, i) => new Date().getFullYear() - 8 + i
              ).map((yy) => (
                <option key={yy} value={yy}>
                  {yy}
                </option>
              ))}
            </Select>
          </div>
        </div>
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
          {campo("trattenute", "Trattenute")}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowExtra(!showExtra)}
            aria-expanded={showExtra}
            className="flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink transition-colors w-full text-left"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${showExtra ? "" : "-rotate-90"}`} aria-hidden="true" />
            Bonus, straordinari e altri dettagli
          </button>

          <div
            className={`grid transition-all duration-600 ease-in-out ${
              showExtra
                ? "grid-rows-[1fr] opacity-100 mt-4"
                : "grid-rows-[0fr] opacity-0 mt-0"
            }`}
          >
            <div className="overflow-hidden" inert={!showExtra}>
              <div className="grid grid-cols-2 gap-4 pb-1">
                {campo("bonus", "Bonus")}
                {campo("straordinari", "Straordinari")}
                {campo("rimborsi", "Rimborso spese")}
                {campo("tredicesima", "Tredicesima")}
                {campo("quattordicesima", "Quattordicesima")}
                <div>
                  <Label>RAL del periodo</Label>
                  <Input type="number" inputMode="decimal" placeholder="es. 34000" value={f.ral} onChange={(e) => set("ral", e.target.value)} />
                </div>
                <div>
                  {campo("tfr", "TFR maturato nel mese")}
                  <p className="mt-1 text-xs leading-tight text-muted">Se vuoto, calcolato in automatico.</p>
                </div>
                <div className="col-span-2">
                  <Label>Note</Label>
                  <Input placeholder="es. permessi non retribuiti" value={f.note} onChange={(e) => set("note", e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <CedolinoBox
          payslipId={f.id}
          valore={f.cedolino}
          bozza={f.allegato}
          onChange={(cedolino, allegato) => setF((x) => ({ ...x, cedolino, allegato }))}
          notify={notify}
        />

        <div className="rounded-xl bg-raised border border-line p-3 flex items-center justify-between">
          <span className="text-xs text-muted">
            Totale percepito nel mese
          </span>
          <span className="font-display text-lg text-up tabular-nums">
            {eur(totale)}
          </span>
        </div>
      </div>

      <div className="modal-actions flex justify-end gap-3 mt-6">
        {busta?.id && <BtnDanger onClick={() => onDelete(busta)}>Elimina busta</BtnDanger>}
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
              cedolino: f.cedolino,
              lordo: num(f.lordo),
              netto: nettoCalcolato,
              bonus: num(f.bonus),
              straordinari: num(f.straordinari),
              rimborsi: num(f.rimborsi),
              premio: num(f.premio),
              tredicesima: num(f.tredicesima),
              quattordicesima: num(f.quattordicesima),
              altre: num(f.altre),
              trattenute: num(f.trattenute),
            }, f.allegato)
          }
        >
          {busta?.id ? "Salva busta" : "Aggiungi busta"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
