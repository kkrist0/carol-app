import { useEffect, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { useBottomSheetDrag } from "../../hooks/useBottomSheetDrag";
import { Logo } from "./Logo";
import { AccountPanel } from "./AccountPanel";

/** Il menu a foglio del telefono: esiste solo mentre è aperto. */
export function MobileMenu({ page, setPage, orderedNav, draggedNavId, mobile, gridRef, onClose, triggerRef, user, onSignOut, signOutError, status }) {
  const menuSheetRef = useRef(null);
  const menuCloseRef = useRef(null);
  const dragHandleProps = useBottomSheetDrag(menuSheetRef, onClose);

  useEffect(() => {
    const h = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  useLayoutEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const trigger = triggerRef.current;
    document.body.style.overflow = "hidden";
    menuCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [triggerRef]);

  return (
    <div className="md:hidden fixed inset-0 z-[85] flex items-end justify-center">
      <button
        type="button"
        aria-label="Chiudi menu"
        className="absolute inset-0 w-full border-0 bg-black/60 p-0"
        style={{ animation: "fadeIn .2s both" }}
        onClick={onClose}
      />
      <section
        ref={menuSheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-menu-title"
        className="relative z-10 flex max-h-[88svh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-line bg-card "
        style={{
          animation: "sheetIn .3s cubic-bezier(.22,1,.36,1) both",
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
        }}
      >
        <div className="shrink-0 px-4 pb-3 pt-3">
          <button
            type="button"
            className="modal-drag-handle mx-auto mb-4 flex w-full shrink-0 items-center justify-center border-0 bg-transparent p-0"
            style={{ height: 24 }}
            aria-label="Trascina verso il basso per chiudere il menu"
            {...dragHandleProps}
          >
            <span className="h-1 w-10 rounded-full bg-edge" aria-hidden="true" />
          </button>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Logo size={28} />
              <h2 id="mobile-menu-title" className="font-display text-xl text-ink">
                Sezioni
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                ref={menuCloseRef}
                type="button"
                onClick={onClose}
                aria-label="Chiudi menu"
                className="grid min-h-11 min-w-11 place-items-center rounded-full border border-edge text-ink hover:bg-field-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <nav
          aria-label="Sezioni dell'app"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4"
        >
          <div ref={gridRef} className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            {orderedNav.map((n) => (
              <div key={n.id} className="min-w-0">
                <button
                  type="button"
                  data-mobile-nav-id={n.id}
                  data-dragging={draggedNavId === n.id ? "true" : undefined}
                  data-drop-position={mobile.dropTarget?.navId === n.id ? mobile.dropTarget.position : undefined}
                  onClick={(event) => {
                    if (mobile.swallowClick(event)) return;
                    setPage(n.id);
                    onClose();
                  }}
                  aria-current={page === n.id ? "page" : undefined}
                  aria-description="Tieni premuto e trascina per riordinare; tocca per aprire la sezione."
                  className={`mobile-nav-sort-item flex min-h-14 w-full items-center gap-3 rounded-full border px-4 text-left transition-colors active:scale-[0.98] ${
                    page === n.id
                      ? "border-transparent bg-accent-soft font-semibold text-accent-ink"
                      : "border-line text-ink active:bg-field-muted"
                  }`}
                >
                  <span className="shrink-0">{n.icon}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px]">{n.label}</span>
                </button>
              </div>
            ))}
            {/* con voci dispari la seconda colonna resterebbe monca; a una colonna non serve */}
            {orderedNav.length % 2 === 1 && (
              <div aria-hidden="true" className="hidden min-h-14 items-center justify-center rounded-full border border-dashed border-edge text-[15px] text-muted min-[360px]:flex">
                In arrivo
              </div>
            )}
          </div>
        </nav>

        <div className="shrink-0 px-4 pt-1">
          <AccountPanel
            {...{ user, onSignOut, signOutError, status }}
            touch
            settingsActive={page === "impostazioni"}
            onSettings={() => {
              setPage("impostazioni");
              onClose();
            }}
          />
        </div>
      </section>
    </div>
  );
}
