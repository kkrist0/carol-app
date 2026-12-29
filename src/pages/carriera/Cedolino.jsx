import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FileText, Link2, X } from "lucide-react";
import { cedoliniStore } from "../../services/cedoliniStore";
import { BtnGhost } from "../../components/ui/Buttons";
import { Input } from "../../components/ui/Forms";
import { Spinner } from "../../components/ui/Spinner";

/** `bozza` è il file scelto e non ancora salvato: finché la busta non si salva, sul dispositivo non cambia nulla. */
export function CedolinoBox({ payslipId, valore, bozza, onChange, notify }) {
  const [drag, setDrag] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [errore, setErrore] = useState("");
  const [anteprima, setAnteprima] = useState(null);
  const [visore, setVisore] = useState(false);
  const inputRef = useRef(null);
  const [modoLink, setModoLink] = useState(valore?.tipo === "link");
  const [link, setLink] = useState(valore?.url || "");

  useEffect(() => {
  let vivo = true;
  let timer;

  if (valore?.tipo === "file" && bozza) {
    timer = setTimeout(() => {
      if (vivo) setAnteprima(bozza);
    }, 0);
  } else if (valore?.tipo === "file" && payslipId) {
    cedoliniStore.leggi(payslipId).then((d) => {
      if (vivo) setAnteprima(d);
    });
  } else {
    timer = setTimeout(() => {
      if (vivo) setAnteprima(null);
    }, 0);
  }

  return () => {
    vivo = false;
    if (timer) clearTimeout(timer);
  };
}, [valore, bozza, payslipId]);

  const gestisciFile = async (file) => {
    if (!file) return;
    setErrore("");
    setCaricando(true);
    try {
      const data = await cedoliniStore.prepara(file);
      onChange({ tipo: "file", nome: file.name, mime: data.mime, dimensione: data.dimensione }, data);
    } catch (e) {
      setErrore(e.suggerimento ? `${e.message} ${e.suggerimento}` : e.message);
    }
    setCaricando(false);
  };

  const rimuovi = () => {
    onChange(null);
    setAnteprima(null);
    setLink("");
  };

  const vuoto = !valore;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <label className="text-xs text-muted">
          Cedolino
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModoLink((v) => !v)}
            className="text-xs text-accent-ink hover:text-accent-ink transition-colors"
          >
            {modoLink ? "carica un file" : "usa un link"}
          </button>
        </div>
      </div>

      {modoLink ? (
        <div className="flex gap-2">
          <Input
            placeholder="https://..."
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <BtnGhost
            onClick={() => {
              const u = link.trim();
              if (u) {
                onChange({ tipo: "link", url: u, nome: "Cedolino" });
                notify?.("Collegamento salvato");
              }
            }}
          >
            Salva
          </BtnGhost>
        </div>
      ) : vuoto ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            gestisciFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-xl border border-dashed p-4 text-center cursor-pointer transition-all ${
            drag
              ? "border-accent bg-accent-soft"
              : "border-edge hover:border-edge hover:bg-field-muted"
          }`}
        >
          {caricando ? (
            <span className="flex items-center justify-center gap-2 text-xs text-muted">
              <Spinner size={14} />
              Carico il file…
            </span>
          ) : (
            <>
              <p className="text-sm text-ink">
                <span className="pointer-coarse:hidden">Trascina qui il cedolino o scegli il file</span>
                <span className="hidden pointer-coarse:inline">Scegli il cedolino</span>
              </p>
              <p className="text-xs text-muted mt-1">PDF o immagine</p>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-raised border border-line p-3 flex items-center gap-3">
          <span className="w-11 h-11 rounded-lg grid place-items-center text-lg shrink-0 overflow-hidden bg-raised border border-line">
            {anteprima?.mime?.startsWith("image/") ? (
              <img
                src={cedoliniStore.dataUrl(anteprima)}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : valore.tipo === "link" ? (
              <Link2 className="h-5 w-5 text-muted" aria-hidden="true" />
            ) : (
              <FileText className="h-5 w-5 text-muted" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink truncate">
              {valore.nome || "Cedolino"}
            </p>
            <p className="text-xs text-muted">
              {valore.tipo === "link"
                ? "collegamento esterno"
                : anteprima
                ? `${(anteprima.dimensione / 1024).toFixed(
                    0
                  )} KB, solo su questo dispositivo`
                : "in caricamento…"}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVisore(true)}
              className="px-3 py-2 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
            >
              Apri
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3 py-2 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
            >
              Sostituisci
            </button>
            <button
              type="button"
              onClick={rimuovi}
              aria-label="Togli il cedolino"
              className="grid h-9 w-9 place-items-center rounded-full text-muted hover:text-down"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        className="hidden"
        onChange={(e) => {
          gestisciFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {errore && <p className="text-xs text-warn mt-2">{errore}</p>}
      {!modoLink && vuoto && (
        <p className="text-xs text-muted mt-2">
          Il file resta in locale su questo dispositivo; in alternativa puoi collegare un URL esterno.
        </p>
      )}
      {visore && (
        <VisoreCedolino
          valore={valore}
          dati={anteprima}
          onClose={() => setVisore(false)}
        />
      )}
    </div>
  );
}

export function VisoreCedolino({ valore, dati, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const drag = useRef(null);

  const isImg =
    dati?.mime?.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(valore?.nome || "");
  const src =
    valore?.tipo === "link"
      ? valore.url
      : dati
      ? cedoliniStore.dataUrl(dati)
      : null;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const scarica = () => {
    if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = valore.nome || "cedolino";
    a.target = valore.tipo === "link" ? "_blank" : "";
    a.rel = "noreferrer";
    a.click();
  };

  const handleMouseDown = (e) => {
      if (isImg && zoom > 1) {
        drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
        setIsDragging(true);
      }
    };

    const handleMouseMove = (e) => {
      if (drag.current) {
        setPos({
          x: e.clientX - drag.current.x,
          y: e.clientY - drag.current.y,
        });
      }
    };

    const handleMouseUp = () => {
      drag.current = null;
      setIsDragging(false);
    };

    const handleMouseLeave = () => {
      drag.current = null;
      setIsDragging(false);
    };

  return createPortal(
    <div
      className="theme-dark-surface fixed inset-0 z-118 flex flex-col"
      style={{ background: "rgba(20,20,23,.98)", animation: "fadeIn .2s both" }}
    >
      <div
        className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line shrink-0"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <p className="text-sm text-ink truncate min-w-0">
          {valore?.nome || "Cedolino"}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {isImg && (
            <div className="hidden sm:flex items-center gap-2">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="w-9 h-9 rounded-full bg-raised border border-line text-ink hover:bg-field-muted transition-all"
              >
                −
              </button>
              <span className="text-xs text-muted w-12 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(5, z + 0.25))}
                className="w-9 h-9 rounded-full bg-raised border border-line text-ink hover:bg-field-muted transition-all"
              >
                +
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPos({ x: 0, y: 0 });
                }}
                className="px-3 h-9 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
              >
                Adatta
              </button>
            </div>
          )}
          <button
            onClick={scarica}
            className="hidden sm:block px-3 h-9 rounded-full bg-raised border border-line text-xs text-ink hover:bg-field-muted transition-all"
          >
            Scarica
          </button>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="grid h-11 w-11 place-items-center rounded-full border border-edge bg-field-muted text-ink sm:h-9 sm:w-9"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        className="flex-1 min-h-0 overflow-hidden grid place-items-center p-3"
        onWheel={(e) => {
          if (isImg) {
            e.preventDefault();
            setZoom((z) =>
              Math.max(0.5, Math.min(5, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
            );
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      >
        {!src ? (
          <p>Caricamento...</p>
        ) : isImg ? (
          <img
            src={src}
            alt="Cedolino"
            draggable={false}
            style={{
              transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom})`,
              cursor: zoom > 1 ? (isDragging ? "grabbing" : "grab") : "default",
              transition: isDragging ? "none" : "transform .18s ease", // <--- Usa lo stato
            }}
            className="max-w-full max-h-full object-contain select-none rounded-lg"
          />
        ) : (
          <iframe title="Cedolino" src={src} className="..." />
        )}
      </div>
      <div
        className="sm:hidden shrink-0 border-t border-line px-3 pt-3 flex items-center gap-2"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.625rem)",
        }}
      >
        {isImg && (
          <>
            <button
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="w-12 h-11 rounded-full bg-raised border border-line text-ink text-lg active:scale-95 transition-all"
            >
              −
            </button>
            <span className="text-xs text-muted w-12 text-center tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(5, z + 0.25))}
              className="w-12 h-11 rounded-full bg-raised border border-line text-ink text-lg active:scale-95 transition-all"
            >
              +
            </button>
          </>
        )}
        <button
          onClick={scarica}
          className="flex-1 h-11 rounded-full bg-raised border border-line text-sm text-ink active:scale-95 transition-all"
        >
          Scarica
        </button>
        <button
          onClick={onClose}
          className="h-11 flex-1 rounded-full bg-accent text-sm font-semibold text-on-accent"
        >
          Chiudi
        </button>
      </div>
      <p className="hidden sm:block text-xs text-muted text-center py-2 shrink-0">
        {isImg
          ? "Rotella per zoomare, trascina per spostare"
          : "Se il PDF non compare, usa Scarica per aprirlo"}
      </p>
    </div>,
    document.body
  );
}
