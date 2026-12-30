import { Menu as MenuIcon } from "lucide-react";
import { AddButton } from "./AddButton";
import { useDragScroll } from "../../hooks/useDragScroll";

/** Barra in basso sul telefono, tasto + in basso a destra sul computer. */
export function BottomBar({ page, setPage, orderedNav, onOpenMenu, menuTriggerRef, scrollerRef, add }) {
  const dragRef = useDragScroll(scrollerRef);
  return (
    <div ref={dragRef}>
      {/* Barra in basso (telefono) */}
      <div
        className="md:hidden fixed left-0 right-0 w-full px-5 z-40 flex gap-2 items-stretch"
        style={{ bottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <nav className="mobile-nav flex h-14 flex-1 items-center justify-around gap-1 rounded-full border border-edge bg-card px-2 shadow-raised">
          {orderedNav.slice(0, 4).map((n) => (
            <button
              key={n.id}
              onClick={() => setPage(n.id)}
              aria-label={n.label}
              aria-current={page === n.id ? "page" : undefined}
              className={`grid h-10 flex-1 place-items-center rounded-full transition-colors [&_svg]:h-5 [&_svg]:w-5 ${
                page === n.id ? "bg-accent-soft text-accent-ink" : "text-muted active:bg-field-muted"
              }`}
            >
              {n.icon}
            </button>
          ))}
          <button
            onClick={onOpenMenu}
            ref={menuTriggerRef}
            aria-label="Apri menu"
            className="grid h-10 flex-1 place-items-center rounded-full text-muted active:bg-field-muted"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
        </nav>

        <AddButton {...add} />
      </div>

      {/* Tasto + su computer */}
      <div className="hidden md:block fixed right-[max(2rem,env(safe-area-inset-right,0px))] bottom-[max(2rem,env(safe-area-inset-bottom,0px))] z-40">
        <AddButton {...add} />
      </div>
    </div>
  );
}
