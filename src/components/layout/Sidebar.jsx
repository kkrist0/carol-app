import { AccountPanel } from "./AccountPanel";
import { Logo } from "./Logo";

export function Sidebar({ page, setPage, orderedNav, draggedNavId, desktop, user, onSignOut, signOutError, status }) {
  return (
    <aside className="relative z-10 hidden md:flex flex-col w-[calc(14rem+env(safe-area-inset-left,0px))] shrink-0 p-5 pl-[max(1.25rem,env(safe-area-inset-left,0px))] pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] gap-1 border-r border-line bg-card shadow-card h-full overflow-y-auto overflow-x-hidden">
      <div className="flex items-center gap-3 mb-4 px-1">
        <Logo size={32} />
        <span className="font-display text-xl text-ink leading-none">Carol</span>
      </div>
      <div className="flex shrink-0 flex-col gap-1 [@media(min-height:640px)]:min-h-0 [@media(min-height:640px)]:shrink [@media(min-height:640px)]:overflow-y-auto">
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
      </div>
      <div className="mt-auto shrink-0 pt-3">
        <AccountPanel {...{ user, onSignOut, signOutError, status }} settingsActive={page === "impostazioni"} onSettings={() => setPage("impostazioni")} />
      </div>
    </aside>
  );
}
