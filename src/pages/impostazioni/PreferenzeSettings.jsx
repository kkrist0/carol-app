import { Moon, Sun } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { SUPPORTED_CURRENCIES } from "../../config/constants";

export function PreferenzeSettings({ data, update, notify }) {
  const currentTheme = data?.settings?.theme || "dark";
  const currentCurrency = data?.settings?.currency || "EUR";

  return (
    <Card className="mb-4 p-4 sm:p-5">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <span className="block text-[15px] font-semibold text-ink">Tema</span>
            <span className="text-sm text-muted">Scuro (consigliato) o chiaro.</span>
          </div>
          <Segmented
            label="Tema"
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
              { value: "dark", label: <span className="flex items-center gap-1.5"><Moon className="h-4 w-4" aria-hidden="true" />Scuro</span> },
              { value: "light", label: <span className="flex items-center gap-1.5"><Sun className="h-4 w-4" aria-hidden="true" />Chiaro</span> },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="block text-[15px] font-semibold text-ink">Valuta</span>
            <span className="text-sm text-muted">I dati restano salvati in euro: cambia solo come li vedi.</span>
          </div>
          <Segmented
            label="Valuta di visualizzazione"
            block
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
      </div>
    </Card>
  );
}
