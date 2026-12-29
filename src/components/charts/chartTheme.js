// Impostazioni comuni dei grafici: i colori seguono il tema.
export const AXIS = { tick: { fill: "var(--muted)", fontSize: 12 }, axisLine: false, tickLine: false };
export const GRID = "var(--line)";
export const CURSOR = { fill: "var(--line)" };

/** Nel tema chiaro (--tint sotto 100%) i pastello si scuriscono quanto basta per vedersi. */
export const tinted = (color) => `color-mix(in srgb, ${color} var(--tint), var(--ink))`;
