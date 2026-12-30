import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { ErrorBoundary } from './components/layout/ErrorBoundary.jsx';
import { reloadOnStaleBuild } from './utils/staleBuild.js';
import './index.css';

reloadOnStaleBuild(window);

// Recharts apre il dettaglio a ogni movimento del dito, anche scorrendo la pagina: così resta solo per il tocco fermo
document.addEventListener("touchmove", (event) => {
  if (event.target.closest?.(".recharts-wrapper")) event.stopPropagation();
  // e quello già aperto si chiude appena si scorre: per Recharts è come se il mouse uscisse dal grafico
  document.querySelectorAll(".recharts-tooltip-wrapper:not(:empty)").forEach((dettaglio) => {
    dettaglio.closest(".recharts-wrapper").dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
  });
}, { capture: true, passive: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary
      fallback={() => (
        <main className="min-h-screen bg-page p-6 text-ink flex flex-col items-center justify-center gap-4 text-center">
          <h1 className="text-xl font-semibold text-ink">Si è verificato un errore</h1>
          <p className="max-w-md text-sm text-muted">
            L’app non è riuscita ad avviarsi. Ricarica la pagina per riprovare.
          </p>
          <button
            type="button"
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent"
            onClick={() => window.location.reload()}
          >
            Ricarica l’app
          </button>
        </main>
      )}
    >
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);