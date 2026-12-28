const RELOADED_AT = "carol_stale_reload";

// ogni deploy sostituisce i file con hash: un'app rimasta aperta non trova più le sezioni non ancora caricate
export function reloadOnStaleBuild(win) {
  win.addEventListener("vite:preloadError", () => {
    // offline un ricaricamento lascerebbe l'app vuota (non c'è service worker)
    if (!win.navigator.onLine) return;
    if (Date.now() - Number(win.sessionStorage.getItem(RELOADED_AT)) < 60_000) return;
    win.sessionStorage.setItem(RELOADED_AT, Date.now());
    win.location.reload();
  });
}
