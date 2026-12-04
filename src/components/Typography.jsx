import { useCountUp } from "../hooks/useCountUp";
import { eur } from "../utils/helpers";

export const CountEur = ({ value, cls }) => {
  const v = useCountUp(value);
  return <span className={cls}>{eur(v)}</span>;
};

export const Chip = ({ children, tone = "muted" }) => {
  const tones = {
    up: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20",
    down: "text-rose-300 bg-rose-400/10 border-rose-400/20",
    muted: "text-slate-300 bg-white/5 border-white/10",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full border ${tones[tone]}`}>{children}</span>;
};

export const EmptyState = ({ text }) => <p className="text-sm text-slate-500 py-6 text-center">{text}</p>;

export function StyleTag() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap');
      .font-display { font-family: 'Sora', system-ui, sans-serif; font-weight: 600; letter-spacing: -0.02em; }
      .font-body { font-family: 'Inter', system-ui, sans-serif; }
      .glass { position: relative; background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.08); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
      .glass::before { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0) 28%); opacity: .7; }
      .glass-strong { background: rgba(16,19,28,0.88); border: 1px solid rgba(255,255,255,0.1); backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); }
      .card-hover { transition: transform .35s cubic-bezier(.22,1,.36,1), box-shadow .35s, border-color .35s; }
      .card-hover:hover { transform: translateY(-3px); border-color: rgba(165,180,252,0.25); box-shadow: 0 20px 44px -20px rgba(99,102,241,0.4), 0 0 0 1px rgba(139,157,249,0.08); }
      @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
      @keyframes pageIn { from { opacity: 0; transform: translateY(10px) scale(.995); } to { opacity: 1; transform: none; } }
      @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes sheetIn { from { opacity: 0; transform: translateY(100%); } to { opacity: 1; transform: translateY(0); } }
      @media (min-width: 640px) { @keyframes sheetIn { from { opacity: 0; transform: scale(.96) translateY(8px); } to { opacity: 1; transform: translateY(0) scale(1); } } }
      /* i pulsanti restano sempre a portata, anche a modale scorrevole */
      @media (max-width: 639px) {
        .modal-viewport { overflow-x: clip; touch-action: pan-y pinch-zoom; }
        .modal-sheet { min-width: 0; overflow-x: clip; touch-action: pan-y pinch-zoom; background: rgba(16,19,28,.98); border: 0; margin-bottom: 0; padding-bottom: env(safe-area-inset-bottom, 0px); box-shadow: 0 -12px 40px rgba(0,0,0,.32); }
        .modal-sheet-content { min-width: 0; overflow-x: hidden; }
        .modal-sheet-content > * { min-width: 0; max-width: 100%; }
        .modal-sheet-content :is(.grid, .flex) > * { min-width: 0; max-width: 100%; }
        .modal-sheet :is(input, select, textarea) { box-sizing: border-box; min-width: 0; max-width: 100%; }
        .modal-sheet :is(input[type="date"], input[type="datetime-local"]) { display: block; width: 100%; min-width: 0; max-width: 100%; }
        .modal-sheet :is(input:not([type]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]):not([type="color"]):not([type="range"]):not([type="submit"]):not([type="reset"]):not([type="button"]):not([type="image"]), select, textarea) {
          width: 100%;
          min-height: 44px;
          font-size: 16px;
          scroll-margin-block: 1rem;
        }
        .modal-sheet .modal-close-button { min-width: 44px; min-height: 44px; }
        .modal-sheet .modal-actions { flex-direction: column-reverse; align-items: stretch; }
        .modal-sheet .modal-actions > :is(button, div:not(.flex-1)) { width: 100%; }
        .modal-sheet .modal-actions > div:not(.flex-1) { display: flex; flex-direction: column-reverse; align-items: stretch; }
        .modal-sheet .modal-actions button { width: 100%; min-height: 48px; padding-top: .7rem; padding-bottom: .7rem; }
        .modal-sheet .modal-actions > .flex-1 { display: none; }
      }
      .modal-sheet .modal-actions { position: sticky; bottom: -1rem; z-index: 2; padding: .75rem 0 1rem;
        margin-bottom: -1rem; background: linear-gradient(to top, rgba(16,19,28,.98) 62%, rgba(16,19,28,0)); }
      .modal-sheet-content { padding-bottom: 1rem; }
      .modal-drag-handle { min-height: 24px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; cursor: grab; }
      .modal-validation-message { position: sticky; top: -1rem; z-index: 4; flex: 0 0 auto; background: rgba(244,63,94,.18); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); box-shadow: 0 8px 24px rgba(0,0,0,.28); }
      .modal-sheet :is(input, select, textarea)[aria-invalid="true"] { border-color: rgba(251,113,133,.75) !important; box-shadow: 0 0 0 2px rgba(251,113,133,.15); }
      /* spazio sotto: la barra di navigazione mobile non deve coprire i contenuti */
      .main-pad { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 7.5rem); }
      @media (min-width: 768px) { .main-pad { padding-bottom: 2rem; } .fab-bottom { bottom: 2rem !important; } }
      @keyframes drawerIn { from { opacity: .4; transform: translateX(-18px); } to { opacity: 1; transform: none; } }
      @keyframes popIn { from { opacity: 0; transform: scale(.96) translateY(8px); } to { opacity: 1; transform: none; } }
      @keyframes slideDown { from { opacity: 0; transform: translate(-50%,-12px); } to { opacity: 1; transform: translate(-50%,0); } }
      @keyframes breath { 0%,100% { transform: scale(1); opacity:.9 } 50% { transform: scale(1.12); opacity:1 } }
      @keyframes drift { 0%,100% { transform: translate(0,0); } 50% { transform: translate(40px,30px); } }
      @keyframes shimmer { from { transform: translateX(-100%); } to { transform: translateX(200%); } }
      @keyframes spin { to { transform: rotate(360deg); } }
      @keyframes gmPulse { 0%,100% { transform: translate(-50%,-50%) scale(1); opacity:.45 } 50% { transform: translate(-50%,-50%) scale(2.1); opacity:0 } }
      .gm { position:absolute; left:0; top:0; }
      .gm-halo { position:absolute; left:0; top:0; width:26px; height:26px; margin:-13px 0 0 -13px; border-radius:50%;
        background: radial-gradient(circle, var(--c) 0%, transparent 68%); animation: gmPulse 2.8s ease-out infinite; pointer-events:none; }
      .gm-dot { position:absolute; left:0; top:0; transform: translate(-50%,-50%); display:grid; place-items:center;
        width:20px; height:20px; border-radius:50%; font-size:10px; line-height:1; font-weight:700; color:#fff;
        background: rgba(8,12,20,.92); border:2px solid var(--c); box-shadow: 0 0 12px var(--c), 0 2px 6px rgba(0,0,0,.6);
        transition: transform .28s cubic-bezier(.22,1,.36,1), box-shadow .28s; }
      .gm:hover .gm-dot { transform: translate(-50%,-50%) scale(1.45); box-shadow: 0 0 22px var(--c), 0 0 44px var(--c); }
      .gm-sel .gm-dot { transform: translate(-50%,-50%) scale(1.35); box-shadow: 0 0 20px var(--c), 0 0 40px var(--c); }
      .gm-plane { position:absolute; left:0; top:0; transform: translate(-50%,-50%); font-size:13px; color:#E2E8F0;
        filter: drop-shadow(0 0 6px rgba(226,232,240,.8)); pointer-events:none; }
      .skeleton { position: relative; overflow: hidden; background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.06); animation: fadeUp .5s both; }
      .skeleton::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,0.06), transparent); animation: shimmer 1.6s ease-in-out infinite; }
      .card-hover, .glass-strong { will-change: transform; }
      .btn-shine::after { content: ""; position: absolute; inset: 0; transform: translateX(-110%) skewX(-18deg); background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); transition: transform .55s ease; }
      .btn-shine:hover::after { transform: translateX(110%) skewX(-18deg); }
      @media (max-width: 767px) {
        .mobile-liquid-nav {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          background:
            radial-gradient(120% var(--liquid-base-distance) at 50% 0%, rgba(255,255,255,calc(var(--liquid-base-intensity) + var(--liquid-rim-intensity))) 0%, transparent 100%),
            linear-gradient(145deg, rgba(255,255,255,var(--liquid-tint-opacity)) 0%, rgba(255,255,255,var(--liquid-base-intensity)) var(--liquid-edge-distance), rgba(15,23,42,.68) var(--liquid-rim-distance));
          border-color: rgba(255,255,255,calc(.12 + var(--liquid-edge-intensity) + var(--liquid-corner-boost)));
          backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          -webkit-backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(.12 + var(--liquid-rim-intensity))), 0 12px 30px rgba(0,0,0,.3);
        }
        .mobile-liquid-nav::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          background: linear-gradient(180deg, rgba(255,255,255,calc(var(--liquid-rim-intensity) + var(--liquid-corner-boost))) 0%, transparent var(--liquid-rim-distance));
        }
        .mobile-liquid-nav > button { position: relative; z-index: 1; }
        .mobile-liquid-nav > button[aria-current="page"] {
          background: rgba(255,255,255,calc(.1 + var(--liquid-tint-opacity)));
          border-color: rgba(255,255,255,calc(.14 + var(--liquid-edge-intensity)));
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(.1 + var(--liquid-rim-intensity)));
        }
        .mobile-liquid-fab {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          border-width: 1px;
          backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          -webkit-backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(var(--liquid-rim-intensity) + .12)), 0 14px 28px rgba(15,23,42,.34);
        }
        .mobile-liquid-fab::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          background: linear-gradient(145deg, rgba(255,255,255,calc(var(--liquid-rim-intensity) + .12)), transparent var(--liquid-edge-distance));
        }
        .mobile-liquid-fab > svg { position: relative; z-index: 1; }
        .mobile-liquid-fab--violet {
          background: linear-gradient(140deg, rgba(129,140,248,var(--liquid-tint-opacity)), rgba(99,102,241,calc(var(--liquid-tint-opacity) - .04)));
          border-color: rgba(165,180,252,calc(.25 + var(--liquid-edge-intensity) + var(--liquid-corner-boost)));
          color: #c7d2fe;
        }
        .mobile-liquid-fab--teal {
          background: linear-gradient(140deg, rgba(45,212,191,var(--liquid-tint-opacity)), rgba(20,184,166,calc(var(--liquid-tint-opacity) - .04)));
          border-color: rgba(94,234,212,calc(.25 + var(--liquid-edge-intensity) + var(--liquid-corner-boost)));
          color: #99f6e4;
        }
        .modal-sheet .modal-actions { background: linear-gradient(to top, rgba(16,19,28,.78) 62%, rgba(16,19,28,0)); }
        .modal-sheet .modal-actions button:not(.btn-shine) {
          background: linear-gradient(140deg, rgba(255,255,255,.12), rgba(255,255,255,.045));
          border: 1px solid rgba(255,255,255,calc(.14 + var(--liquid-edge-intensity)));
          color: #e2e8f0;
          backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          -webkit-backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(.1 + var(--liquid-rim-intensity))), 0 6px 16px rgba(0,0,0,.16);
        }
        .modal-sheet .modal-actions .btn-shine {
          background: linear-gradient(140deg, rgba(129,140,248,var(--liquid-tint-opacity)), rgba(99,102,241,calc(var(--liquid-tint-opacity) - .04))) !important;
          border: 1px solid rgba(199,210,254,calc(.3 + var(--liquid-edge-intensity) + var(--liquid-corner-boost)));
          color: #fff;
          backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          -webkit-backdrop-filter: blur(var(--liquid-blur-radius)) saturate(calc(1 + var(--liquid-ripple-effect)));
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(.18 + var(--liquid-rim-intensity))), 0 8px 18px rgba(99,102,241,.2);
        }
        .modal-sheet .modal-validation-message {
          background: linear-gradient(135deg, rgba(244,63,94,.24), rgba(136,19,55,.16));
          border-color: rgba(253,164,175,.5);
          box-shadow: inset 0 1px 0 rgba(255,255,255,calc(var(--liquid-rim-intensity) + .08)), 0 8px 24px rgba(0,0,0,.28);
        }
        html.light-theme .modal-sheet .modal-validation-message {
          background: linear-gradient(135deg, rgba(254,205,211,.78), rgba(255,241,242,.58)) !important;
          border-color: rgba(190,18,60,.45) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 8px 24px rgba(190,18,60,.12);
        }
        html.light-theme .mobile-liquid-nav {
          background:
            radial-gradient(120% var(--liquid-base-distance) at 50% 0%, rgba(255,255,255,.72) 0%, transparent 100%),
            linear-gradient(145deg, rgba(255,255,255,.94) 0%, rgba(248,250,252,.78) var(--liquid-edge-distance), rgba(226,232,240,.72) var(--liquid-rim-distance));
          border-color: rgba(100,116,139,.24);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 12px 30px rgba(15,23,42,.14);
        }
        html.light-theme .mobile-liquid-nav > button { color: #64748b; }
        html.light-theme .mobile-liquid-nav > button[aria-current="page"] {
          background: rgba(20,184,166,.12);
          border-color: rgba(13,148,136,.24);
          color: #0f766e;
        }
        html.light-theme .mobile-liquid-fab--violet {
          background: linear-gradient(140deg, rgba(129,140,248,.22), rgba(99,102,241,.16));
          border-color: rgba(79,70,229,.28);
          color: #4338ca;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.88), 0 12px 24px rgba(79,70,229,.16);
        }
        html.light-theme .mobile-liquid-fab--teal {
          background: linear-gradient(140deg, rgba(45,212,191,.22), rgba(20,184,166,.16));
          border-color: rgba(13,148,136,.28);
          color: #0f766e;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.88), 0 12px 24px rgba(13,148,136,.14);
        }
        html.light-theme .modal-sheet .modal-actions button:not(.btn-shine) {
          background: linear-gradient(140deg, rgba(255,255,255,.88), rgba(241,245,249,.72));
          border-color: rgba(100,116,139,.24);
          color: #334155;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 6px 16px rgba(15,23,42,.08);
        }
        html.light-theme .modal-sheet .modal-actions .btn-shine {
          background: linear-gradient(140deg, rgba(129,140,248,var(--liquid-tint-opacity)), rgba(99,102,241,calc(var(--liquid-tint-opacity) - .04))) !important;
          border-color: rgba(79,70,229,.36);
          color: #4338ca;
        }
      }
      :focus-visible { outline: 2px solid rgba(139,157,249,.65); outline-offset: 2px; border-radius: 10px; }
      ::selection { background: rgba(139,157,249,.35); color: #fff; }
      tbody tr { transition: background .18s ease; }
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 8px; }
      ::-webkit-scrollbar-track { background: transparent; }
      @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .001s !important; transition-duration: .001s !important; } }
    `}</style>
  );
}
