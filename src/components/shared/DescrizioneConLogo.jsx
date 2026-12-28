import { useEffect, useRef, useState } from "react";
import { Building2, Check, Plus } from "lucide-react";
import { CompanyLogo } from "./CompanyLogo";
import { Input, Label } from "../ui/Forms";
import { knownCompanies, POPULAR_COMPANIES, recognizeCompany } from "../../utils/companies";
import { hasLogoDevKey } from "../../utils/logoDev";

const VOCE = "flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[15px] text-ink hover:bg-field-muted";
const TONDO = "grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-field-muted text-muted";

/**
 * Descrizione con il logo dell'azienda accanto: si sceglie da solo mentre si scrive,
 * toccandolo si cambia o si toglie. Con `semplice` (o senza Logo.dev) è un campo normale.
 */
export function DescrizioneConLogo({ label, value, onChange, compagnia, onCompagnia, history, semplice, ...props }) {
  // il logo che il movimento aveva già resta, se scrivendo non se ne riconosce un altro
  const [iniziale] = useState(compagnia);
  // una scelta fatta a mano non viene più cambiata dalla descrizione
  const [manuale, setManuale] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [anteprima, setAnteprima] = useState("");
  const ref = useRef(null);
  const logo = !semplice && hasLogoDevKey();

  useEffect(() => {
    if (!open) return undefined;
    const fuori = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", fuori);
    return () => document.removeEventListener("pointerdown", fuori);
  }, [open]);

  // l'anteprima del testo libero aspetta che si smetta di scrivere; una descrizione lunga non si invia a Logo.dev
  const daMostrare = query.trim() || (value.trim().split(/\s+/).length <= 2 ? value.trim() : "");
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => setAnteprima(daMostrare), 400);
    return () => clearTimeout(timer);
  }, [open, daMostrare]);

  const scrivi = (testo) => {
    onChange(testo);
    if (logo && !manuale) onCompagnia(recognizeCompany(testo, history) || iniziale);
  };
  const scegli = (nome) => {
    setManuale(true);
    onCompagnia(nome);
    setOpen(false);
  };

  const q = query.trim().toLowerCase();
  const nomi = open
    ? [...new Set([compagnia, ...knownCompanies(history), ...POPULAR_COMPANIES].filter(Boolean))].filter((n) => n.toLowerCase().includes(q)).slice(0, 8)
    : [];
  const libero = query.trim() || value.trim();
  const usaLibero = libero && !nomi.some((n) => n.toLowerCase() === libero.toLowerCase());

  return (
    <div ref={ref} className="relative" onBlur={(e) => { if (e.relatedTarget && !ref.current.contains(e.relatedTarget)) setOpen(false); }}>
      <Label>{label}</Label>
      <div className="relative">
        {logo && (
          <button
            type="button"
            onClick={() => { setQuery(""); setOpen((o) => !o); }}
            aria-haspopup="true"
            aria-expanded={open}
            aria-label={compagnia ? `Logo di ${compagnia}: cambia` : "Scegli il logo"}
            title={compagnia || "Scegli il logo"}
            className="absolute inset-y-0 left-0 grid w-12 place-items-center rounded-[10px]"
          >
            <span className={TONDO}>
              <CompanyLogo name={compagnia} alt="" fallbackNode={<Building2 className="h-4 w-4" aria-hidden="true" />} />
            </span>
          </button>
        )}
        <Input {...props} aria-label={label} value={value} onChange={(e) => scrivi(e.target.value)} className={logo ? "!pl-12" : ""} />
      </div>

      {open && logo && (
        <div
          className="absolute left-0 right-0 z-50 mt-1.5 rounded-2xl border border-edge bg-card p-1.5"
          onKeyDown={(e) => {
            // Esc chiude solo la scelta, non la finestra sotto
            if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
          }}
        >
          <Input
            autoFocus={window.matchMedia("(pointer: fine)").matches}
            aria-label="Cerca una compagnia"
            placeholder="Cerca una compagnia…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (nomi[0] || libero) scegli(q && nomi[0] ? nomi[0] : libero);
            }}
          />
          <div className="mt-1 max-h-60 overflow-y-auto overscroll-contain">
            {nomi.map((n) => (
              <button key={n} type="button" onClick={() => scegli(n)} className={VOCE}>
                <span className={TONDO}><CompanyLogo name={n} alt="" /></span>
                <span className="min-w-0 flex-1 truncate">{n}</span>
                {n === compagnia && <Check className="h-4 w-4 shrink-0 text-accent-ink" aria-label="scelta" />}
              </button>
            ))}
            {usaLibero && (
              <button type="button" onClick={() => scegli(libero)} className={VOCE}>
                <span className={TONDO}>
                  <CompanyLogo name={anteprima === libero ? anteprima : ""} alt="" fallbackNode={<Plus className="h-4 w-4" aria-hidden="true" />} />
                </span>
                <span className="min-w-0 truncate">Usa “{libero}”</span>
              </button>
            )}
            {compagnia && (
              <button type="button" onClick={() => scegli("")} className={`${VOCE} !text-muted`}>
                <span className={TONDO} aria-hidden="true" />Senza logo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
