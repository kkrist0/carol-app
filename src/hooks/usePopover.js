import { useCallback, useEffect, useRef, useState } from "react";

const LARGHEZZA = 288; // w-72

/** Pannello sotto un comando: segue la pagina e si chiude con Esc o toccando fuori. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const panelRef = useRef(null);

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: Math.min(r.bottom + 8, window.innerHeight - 340), left: Math.max(8, Math.min(r.left + r.width / 2 - LARGHEZZA / 2, window.innerWidth - LARGHEZZA - 8)) });
  }, []);

  const toggle = () => { if (!open) place(); setOpen((o) => !o); };

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!btnRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
    const onMove = () => place();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); window.removeEventListener("resize", onMove); window.removeEventListener("scroll", onMove, true); };
  }, [open, place]);

  return { open, pos, btnRef, panelRef, toggle, close: () => setOpen(false) };
}
