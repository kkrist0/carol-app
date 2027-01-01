import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { eur, labelMk, parseMk, mkOf, todayISO, uid } from "../../utils/helpers";
import { contrattoDelMese } from "../../utils/contratti";
import { scritto, stimaBusta } from "../../utils/tfr";
import { BtnPrimary, BtnGhost, BtnDanger } from "../../components/ui/Buttons";
import { Input, Select, Label } from "../../components/ui/Forms";
import Modal from "../../components/ui/Modal";
import { MESI } from "../../config/constants";

export function BustaModal({ busta, data, jobs, anno, onClose, onSave, onDelete }) {
  const [f, setF] = useState(() => {
    const b = busta;
    const mese = b.mese || mkOf(anno, new Date().getMonth());
    // busta nuova: contratto e RAL si compilano da soli
    const job = b.id ? null : jobs.find((j) => j.id === b.jobId) || contrattoDelMese(jobs, mese, todayISO());
    return {
      id: b.id || uid(),
      jobId: b.jobId || job?.id || jobs[0]?.id || "",
      mese,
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
  const [showExtra, setShowExtra] = useState(() => Boolean(busta.tfr || scritto(busta.fondoMio) || scritto(busta.fondoAzienda) || busta.bonus || busta.straordinari || busta.rimborsi || busta.tredicesima || busta.quattordicesima || busta.note));

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (v) => Number(v) || 0;
  // cambiando contratto cambia anche la RAL
  const conContratto = (x, job) => (job && job.id !== x.jobId ? { ...x, jobId: job.id, ral: job.ral || "" } : x);
  const setMese = (mese) => setF((x) => (busta.id ? { ...x, mese } : conContratto({ ...x, mese }, contrattoDelMese(jobs, mese, todayISO()))));

  const nettoCalcolato = num(f.lordo) - num(f.trattenute);
  const totale =
    nettoCalcolato +
    num(f.bonus) +
    num(f.straordinari) +
    num(f.rimborsi) +
    num(f.tredicesima) +
    num(f.quattordicesima);

  const { y, m } = parseMk(f.mese);

  const facoltativo = (v) => (scritto(v) ? Number(v) : null);
  // nei campi vuoti si legge quanto si aspetta l'app: se la busta dice altro, basta scriverlo
  const stima = useMemo(() => {
    const num = (v) => Number(v) || 0;
    return stimaBusta(data, { id: f.id, jobId: f.jobId, mese: f.mese, ral: num(f.ral), lordo: num(f.lordo), tredicesima: num(f.tredicesima), quattordicesima: num(f.quattordicesima), tfr: num(f.tfr) }, todayISO());
  }, [data, f.id, f.jobId, f.mese, f.ral, f.lordo, f.tredicesima, f.quattordicesima, f.tfr]);
  const correzione = (data.tfrEntries || []).find((t) => !t.tipo && t.mese === f.mese && t.maturato > 0);
  const circa = (v) => (v > 0 ? `circa ${v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "0,00");

  const campo = (k, label, placeholder = "0,00") => (
    <div key={k}>
      <Label>{label} €</Label>
      <Input
        type="number"
        inputMode="decimal"
        step="0.01"
        required={k === "lordo"}
        min={k === "lordo" ? "0" : undefined}
        placeholder={placeholder}
        value={f[k]}
        onChange={(e) => set(k, e.target.value)}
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

        <fieldset>
          <legend className="text-sm font-semibold text-ink">TFR, come scritto in busta</legend>
          <p className="mb-3 mt-1 text-xs text-muted">Bastano ogni tanto: gli altri mesi li stima l&apos;app.</p>
          <div className="grid grid-cols-2 items-end gap-4">
            {campo("tfrFondo", `Fondo al 31/12/${y - 1}`, circa(stima.fondo))}
            {campo("tfrAnno", `Quota ${y}`, circa(stima.anno))}
          </div>
        </fieldset>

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
                  <Label>RAL del periodo €</Label>
                  <Input type="number" inputMode="decimal" placeholder="es. 34000" value={f.ral} onChange={(e) => set("ral", e.target.value)} />
                </div>
                <div>
                  {campo("tfr", "Quota TFR del solo mese")}
                  <p className="mt-1 text-xs leading-tight text-muted">{correzione ? `Ora vale la correzione a mano di ${eur(correzione.maturato)}: scrivi una cifra per sostituirla.` : "Solo se la busta non riporta la quota dell'anno."}</p>
                </div>
                {stima.contributi && campo("fondoMio", "Al fondo pensione, mio", circa(stima.contributi.mio))}
                {stima.contributi && campo("fondoAzienda", "Al fondo pensione, azienda", circa(stima.contributi.azienda))}
                <div className="col-span-2">
                  <Label>Note</Label>
                  <Input placeholder="es. permessi non retribuiti" value={f.note} onChange={(e) => set("note", e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        </div>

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
              lordo: num(f.lordo),
              netto: nettoCalcolato,
              bonus: num(f.bonus),
              straordinari: num(f.straordinari),
              rimborsi: num(f.rimborsi),
              tredicesima: num(f.tredicesima),
              quattordicesima: num(f.quattordicesima),
              trattenute: num(f.trattenute),
            })
          }
        >
          {busta.id ? "Salva busta" : "Aggiungi busta"}
        </BtnPrimary>
      </div>
    </Modal>
  );
}
