import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary
      fallback={() => (
        <main className="min-h-screen bg-[#0A0C12] p-6 text-slate-200 flex flex-col items-center justify-center gap-4 text-center">
          <h1 className="text-xl font-semibold text-white">Si è verificato un errore</h1>
          <p className="max-w-md text-sm text-slate-400">
            L’app non è riuscita ad avviarsi. Ricarica la pagina per riprovare.
          </p>
          <button
            type="button"
            className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400"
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