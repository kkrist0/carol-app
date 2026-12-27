import { LogOut } from "lucide-react";
import { AccountIdentity } from "../auth/AccountIdentity";
import { Logo } from "./Logo";
import { PersistenceStatus } from "./PersistenceStatus";

export function Sidebar({ page, setPage, orderedNav, draggedNavId, desktop, user, onSignOut, signOutError, status }) {
  return (
    <aside className="hidden md:flex flex-col w-[calc(14rem+env(safe-area-inset-left,0px))] shrink-0 p-5 pl-[max(1.25rem,env(safe-area-inset-left,0px))] pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] gap-1 border-r border-line bg-card h-full overflow-y-auto overflow-x-hidden">
      <div className="flex items-center gap-2.5 mb-4 px-1">
        <Logo size={32} />
        <span className="font-display text-xl text-ink leading-none">Carol</span>
      </div>
      {orderedNav.map((n) => (
        <button
          key={n.id}
          data-desktop-nav-id={n.id}
          onClick={(event) => {
            if (!desktop.swallowClick(event)) setPage(n.id);
          }}
          onPointerDown={(event) => desktop.start(event, n.id)}
          onPointerMove={desktop.move}
          onPointerUp={desktop.finish}
          onPointerCancel={(event) => desktop.finish(event, true)}
          aria-description="Tieni premuto e trascina sopra un'altra voce per invertirle; fai clic per aprire la sezione."
          aria-current={page === n.id ? "page" : undefined}
          className={`flex min-h-10 shrink-0 items-center gap-3 rounded-full px-3 text-[15px] transition-colors ${
            page === n.id
              ? "bg-accent-soft font-semibold text-accent-ink"
              : "text-muted hover:bg-field-muted hover:text-ink"
          } ${draggedNavId === n.id ? "cursor-grabbing opacity-50" : "cursor-grab"} ${
            desktop.dropTarget === n.id ? "ring-1 ring-accent" : ""
          } select-none`}
        >
          {n.icon}
          {n.label}
        </button>
      ))}
      <div className="mt-auto px-2">
        {user && onSignOut && (
          <div className="border-t border-line pt-3">
            <div className="flex items-center gap-2">
              <AccountIdentity user={user} />
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Esci dall’account"
                title="Esci dall’account"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-field-muted hover:text-down"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {signOutError && (
              <p role="alert" className="mt-2 text-xs text-down">
                {signOutError}
              </p>
            )}
          </div>
        )}
        <div className="mt-3">
          <PersistenceStatus {...status} />
        </div>
      </div>
    </aside>
  );
}
