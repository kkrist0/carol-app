import { Moon, Sun } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { SUPPORTED_CURRENCIES } from "../../config/constants";

export function PreferenzeSettings({ data, update, notify }) {
  const currentTheme = data?.settings?.theme || "dark";
  const currentCurrency = data?.settings?.currency || "EUR";

  return (
    <Card className="p-4 sm:p-5">
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Tema</h3>
            <p className="mt-0.5 text-sm text-muted">Scuro (consigliato) o chiaro.</p>
          </div>
          <Segmented
            label="Tema"
            className="max-sm:w-full max-sm:[&_button]:flex-1"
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

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Valuta</h3>
            <p className="mt-0.5 text-sm text-muted">I dati restano salvati in euro: cambia solo come li vedi.</p>
          </div>
          <Segmented
            label="Valuta di visualizzazione"
            className="max-sm:w-full max-sm:[&_button]:flex-1"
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
