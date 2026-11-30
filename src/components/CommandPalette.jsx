import { useEffect, useMemo, useRef, useState } from "react";
import { eur } from "../utils/helpers";
import { CompanyLogo } from "./shared/CompanyLogo";

const normalize = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function CommandPalette({
  open,
  onClose,
  setPage,
  txs,
  credits = [],
  catById,
  accById = {},
  onCreate,
  onEdit,
}) {
  const [q, setQ] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const ref = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setQ("");
      setActiveIndex(0);
      ref.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector(`[data-result-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const data = useMemo(() => {
    const query = normalize(q.trim());
    const actions = [
      { key: "create-account", kind: "action", label: "Nuovo conto", hint: "Aggiungi un conto o una carta", icon: "＋", type: "conto" },
      { key: "create-trip", kind: "action", label: "Nuovo viaggio", hint: "Pianifica una nuova avventura", icon: "＋", type: "viaggio" },
      { key: "create-credit", kind: "action", label: "Nuovo credito", hint: "Registra una somma da riscuotere", icon: "＋", type: "credito" },
      { key: "create-recurring", kind: "action", label: "Nuovo pagamento ricorrente", hint: "Aggiungi una bolletta o un abbonamento", icon: "＋", type: "ricorrente" },
      { key: "create-category", kind: "action", label: "Nuova categoria", hint: "Crea una categoria personalizzata", icon: "＋", type: "categoria" },
      { key: "create-goal", kind: "action", label: "Nuovo obiettivo", hint: "Imposta un traguardo di risparmio", icon: "＋", type: "obiettivo" },
    ]
      .filter((item) => !query || normalize(`${item.label} ${item.hint}`).includes(query))
      .map((item) => ({
        ...item,
        action: () => {
          onCreate(item.type);
          onClose();
        },
      }));
    const transactions = query.length > 1
      ? txs
          .filter((tx) =>
            normalize([
              tx.note,
              tx.compagnia,
              tx.sottocategoria,
              catById[tx.categoria]?.nome,
              catById[tx.categoria]?.gruppo,
              accById[tx.conto]?.nome,
              accById[tx.contoDest]?.nome,
              ...(tx.tags || []),
              tx.data,
            ].filter(Boolean).join(" ")).includes(query)
          )
          .slice(0, 8)
          .map((tx) => ({
            key: `tx-${tx.id}`,
            kind: "transaction",
            label: tx.note || tx.compagnia || catById[tx.categoria]?.nome || "Movimento",
            tx,
            action: () => {
              setPage("movimenti");
              onEdit?.(tx);
              onClose();
            },
          }))
      : [];
    const creditResults = query.length > 1
      ? credits
          .filter((credit) =>
            normalize([
              credit.persona,
              credit.descrizione,
              credit.note,
              credit.email,
              credit.scadenza,
            ].filter(Boolean).join(" ")).includes(query)
          )
          .slice(0, 8)
          .map((credit) => {
            const archived = Number(credit.importo) <= Number(credit.riscosso);
            const excessReceived = Math.max(0, Number(credit.riscosso) - Number(credit.importo));
            return {
              key: `credit-${credit.id}`,
              kind: "credit",
              credit,
              label: credit.persona || "Credito",
              action: () => {
                setPage("crediti");
                onEdit?.("credito", credit);
                onClose();
              },
              hint: [
                credit.descrizione || "Credito personale",
                archived ? (excessReceived > 0 ? "Eccedenza ricevuta" : "Archiviato") : "Aperto",
              ].join(" · "),
            };
          })
      : [];

    return {
      actions,
      transactions,
      credits: creditResults,
    };
  }, [q, txs, credits, catById, accById, setPage, onCreate, onEdit, onClose]);

  if (!open) return null;

  const flatResults = [...data.actions, ...data.transactions, ...data.credits];
  const resultCount = flatResults.length;

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (resultCount ? (index + 1) % resultCount : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (resultCount ? (index - 1 + resultCount) % resultCount : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      flatResults[activeIndex]?.action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center px-0 sm:items-start sm:px-4 sm:pt-20"
      style={{ animation: "fadeIn .15s both" }}
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-label="Chiudi ricerca"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Ricerca globale"
        className="relative flex h-[82dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] border border-white/10 glass-strong shadow-2xl sm:h-[min(680px,calc(100dvh-7rem))] sm:max-w-2xl sm:rounded-2xl"
        style={{ animation: "popIn .25s cubic-bezier(.22,1,.36,1) both" }}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" aria-hidden="true" />
        <div className="shrink-0 px-3 pb-3 pt-2 sm:px-4 sm:pb-4 sm:pt-3">
          <div className="flex h-14 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.07] px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors focus-within:border-indigo-400/50 focus-within:bg-white/[0.09] focus-within:ring-2 focus-within:ring-indigo-400/10 sm:h-16 sm:px-4">
            <svg className="h-5 w-5 shrink-0 text-indigo-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={ref}
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Cerca movimenti, crediti o crea qualcosa…"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-slate-500"
              aria-label="Cerca in tutta l'app"
            />
            {q ? (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  ref.current?.focus();
                }}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-400 hover:text-white"
                aria-label="Cancella ricerca"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="hidden rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-400 sm:block"
                aria-label="Chiudi ricerca"
              >
                Esc
              </button>
            )}
          </div>
        </div>

        <div
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3"
          role="listbox"
          aria-label={`${resultCount} risultati disponibili`}
        >
          {data.actions.length > 0 && (
            <Section title="Azioni">
              {data.actions.map((item) => {
                const index = flatResults.findIndex((result) => result.key === item.key);
                return (
                  <ResultRow
                    key={item.key}
                    item={item}
                    index={index}
                    active={activeIndex === index}
                    onSelect={item.action}
                    onHover={() => setActiveIndex(index)}
                  />
                );
              })}
            </Section>
          )}

          {data.transactions.length > 0 && (
            <Section title="Movimenti">
              {data.transactions.map((item) => {
                const index = flatResults.findIndex((result) => result.key === item.key);
                return (
                  <TransactionRow
                    key={item.key}
                    item={item}
                    tx={item.tx}
                    catById={catById}
                    accById={accById}
                    index={index}
                    active={activeIndex === index}
                    onSelect={item.action}
                    onHover={() => setActiveIndex(index)}
                  />
                );
              })}
            </Section>
          )}

          {data.credits.length > 0 && (
            <Section title="Crediti">
              {data.credits.map((item) => {
                const index = flatResults.findIndex((result) => result.key === item.key);
                return (
                  <CreditRow
                    key={item.key}
                    item={item}
                    index={index}
                    active={activeIndex === index}
                    onSelect={item.action}
                    onHover={() => setActiveIndex(index)}
                  />
                );
              })}
            </Section>
          )}

          {q.trim().length > 0 && resultCount === 0 && (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-300">Nessun risultato</p>
              <p className="mt-1 text-xs text-slate-500">Prova con una nota, una persona, una categoria o il nome di un movimento.</p>
            </div>
          )}

          {q.trim().length === 1 && data.transactions.length === 0 && data.actions.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              Continua a digitare per cercare nei movimenti.
            </div>
          )}
        </div>

        <div className="hidden shrink-0 items-center justify-between border-t border-white/10 px-4 py-2 text-[10px] text-slate-500 sm:flex">
          <span>Cerca movimenti e scorciatoie di creazione</span>
          <span className="flex items-center gap-2">
            <kbd className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5">↑↓</kbd>
            naviga
            <kbd className="ml-1 rounded border border-white/10 bg-white/5 px-1.5 py-0.5">Invio</kbd>
            apri
          </span>
        </div>
      </section>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
        {title}
      </p>
      <div className="grid grid-cols-1 gap-0.5">{children}</div>
    </section>
  );
}

function ResultRow({ item, index, active, onSelect, onHover }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-result-index={index}
      onMouseEnter={onHover}
      onClick={onSelect}
      className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
        active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/[0.06]"
      }`}
    >
      {item.kind === "action" ? (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-400/20 bg-indigo-500/10 text-base text-indigo-200">＋</span>
      ) : (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-base text-slate-300">
          {item.icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{item.label}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">{item.hint}</span>
      </span>
      {active && (
        <kbd className="hidden rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400 sm:block">Invio</kbd>
      )}
    </button>
  );
}

function CreditRow({ item, index, active, onSelect, onHover }) {
  const credit = item.credit;
  const archived = Number(credit.importo) <= Number(credit.riscosso);
  const remaining = Math.max(0, Number(credit.importo) - Number(credit.riscosso || 0));
  const excessReceived = Math.max(0, Number(credit.riscosso || 0) - Number(credit.importo));
  const displayedAmount = excessReceived > 0 ? excessReceived : remaining;
  const dateLabel = credit.scadenza
    ? new Date(`${credit.scadenza}T12:00:00`).toLocaleDateString("it-IT", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-result-index={index}
      onMouseEnter={onHover}
      onClick={onSelect}
      className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
        active ? "bg-white/10" : "hover:bg-white/[0.06]"
      }`}
    >
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border text-base ${
        archived
          ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-300"
          : "border-amber-400/20 bg-amber-500/10 text-amber-200"
      }`}>
        {archived ? "✓" : "€"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-200">{item.label}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
          {[item.hint, dateLabel].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className={`shrink-0 tabular-nums ${archived ? "text-emerald-300" : "text-amber-200"}`}>
        {eur(displayedAmount)}
      </span>
    </button>
  );
}

function TransactionRow({ item, tx, catById, accById, index, active, onSelect, onHover }) {
  const category = catById[tx.categoria];
  const accountName = accById[tx.conto]?.nome;
  const dateLabel = tx.data
    ? new Date(`${tx.data}T12:00:00`).toLocaleDateString("it-IT", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-result-index={index}
      onMouseEnter={onHover}
      onClick={onSelect}
      className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
        active ? "bg-white/10" : "hover:bg-white/[0.06]"
      }`}
    >
      {tx.compagnia ? (
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/10">
          <CompanyLogo
            name={tx.compagnia}
            className="h-full w-full object-cover"
            fallbackNode={<span>{category?.icona || "•"}</span>}
          />
        </span>
      ) : (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-base">
          {category?.icona || "•"}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-200">{item.label}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
          {[category?.nome, accountName, dateLabel].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span
        className={`shrink-0 tabular-nums ${
          tx.tipo === "entrata"
            ? "text-emerald-300"
            : tx.tipo === "trasferimento"
              ? "text-sky-300"
              : "text-rose-300"
        }`}
      >
        {tx.tipo === "entrata" ? "+" : tx.tipo === "spesa" ? "−" : ""}{eur(tx.importo)}
      </span>
    </button>
  );
}
