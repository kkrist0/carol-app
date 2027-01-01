import { axisNumber } from "../../utils/helpers.js";

// Impostazioni comuni dei grafici: i colori seguono il tema.
export const AXIS = { tick: { fill: "var(--muted)", fontSize: 12 }, axisLine: false, tickLine: false };
export const GRID = "var(--line)";
export const CURSOR = { fill: "var(--line)" };
// snap125: tacche a passi di 1, 2 o 5, così non escono numeri come "22,75k"
export const AXIS_Y = { ...AXIS, tickFormatter: axisNumber, niceTicks: "snap125" };

/** Nel tema chiaro (--tint sotto 100%) i pastello si scuriscono quanto basta per vedersi. */
// questi cambiano già col tema: mescolati all'inchiostro diventano marroni o quasi neri
const STATO = { "var(--up)": "var(--up)", "var(--muted)": "var(--muted)", "var(--down)": "var(--down)", "var(--warn)": "var(--warn-fill)" };
export const tinted = (color) => STATO[color] || `color-mix(in srgb, ${color} var(--tint), var(--ink))`;
