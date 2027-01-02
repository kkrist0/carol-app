import { lazy, Suspense, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { BtnGhost } from "../../components/ui/Buttons";
import { SUPPORTED_CURRENCIES } from "../../config/constants";

// porta con sé l'archivio delle città: si scarica solo se serve
const CampoLuogo = lazy(() => import("../../components/shared/CampoLuogo").then((m) => ({ default: m.CampoLuogo })));

export function PreferenzeSettings({ data, update, notify }) {
  const currentTheme = data?.settings?.theme || "dark";
  const currentCurrency = data?.settings?.currency || "EUR";

  const casa = data?.settings?.casa;
  const [scegliCasa, setScegliCasa] = useState(false);
  const setCasa = (nuova) => update((d) => {
    d.settings = { ...d.settings };
    if (nuova) d.settings.casa = nuova; else delete d.settings.casa;
    return d;
  });

  return (
    <Card className="p-4 sm:p-6">
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <h3 className="text-body font-semibold text-ink">Tema</h3>
            <p className="mt-1 text-sm text-muted">Scuro (consigliato) o chiaro.</p>
          </div>
          <Segmented
            label="Tema"
            className="max-sm:w-full max-sm:[&_button]:flex-1 sm:shrink-0"
            value={currentTheme}
            onChange={(theme) => {
              update((d) => {
                if (!d.settings) d.settings = {};
                d.settings.theme = theme;
                return d;
              });
              notify(theme === "dark" ? "Tema scuro attivato" : "Tema chiaro attivato");
            }}
            options={[
              { value: "dark", label: <span className="flex items-center gap-2"><Moon className="h-4 w-4" aria-hidden="true" />Scuro</span> },
              { value: "light", label: <span className="flex items-center gap-2"><Sun className="h-4 w-4" aria-hidden="true" />Chiaro</span> },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h3 className="text-body font-semibold text-ink">Valuta</h3>
            <p className="mt-1 text-sm text-muted">I dati restano salvati in euro: cambia solo come li vedi.</p>
          </div>
          <Segmented
            label="Valuta di visualizzazione"
            className="max-sm:w-full max-sm:[&_button]:flex-1 sm:shrink-0"
            value={currentCurrency}
            onChange={(code) => {
              const chosen = SUPPORTED_CURRENCIES.find((c) => c.code === code);
              update((d) => {
                if (!d.settings) d.settings = {};
                d.settings.currency = code;
                return d;
              });
              notify(`Valuta impostata su ${chosen.name} (${chosen.symbol})`);
            }}
            options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.code }))}
          />
        </div>

        <div className="border-t border-line pt-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-body font-semibold text-ink">Casa</h3>
              <p className="mt-1 text-sm text-muted">{casa ? casa.nome : "Il punto da cui si contano i km dei viaggi."}</p>
            </div>
            {casa && <BtnGhost onClick={() => { setCasa(null); notify("Casa tolta", { undo: () => setCasa(casa) }); }}>Togli</BtnGhost>}
            {!casa && !scegliCasa && <BtnGhost onClick={() => setScegliCasa(true)}>Scegli</BtnGhost>}
          </div>
          {!casa && scegliCasa && (
            <div className="mt-2 min-h-20 sm:max-w-md">
              <Suspense fallback={null}>
                <CampoLuogo label="Città" onScegli={(p) => { setCasa({ nome: p.nome, lat: p.lat, lon: p.lon }); setScegliCasa(false); notify(`Casa impostata: ${p.nome}`); }} />
              </Suspense>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
