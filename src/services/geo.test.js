import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRY_PATHS, MAP_W, photoService, avanzamentoContinente, raggruppaViaggi } from "./geo.js";

test("nessun contorno attraversa tutta la mappa", () => {
  for (const [nome, d] of Object.entries(COUNTRY_PATHS)) {
    for (const tratto of d.match(/M[^M]+/g)) {
      const xs = [...tratto.matchAll(/[ML](-?[\d.]+)/g)].map((m) => +m[1]);
      xs.forEach((x, i) => assert.ok(Math.abs(x - xs.at(i - 1)) < MAP_W / 2, nome));
    }
  }
});

test("la copertina è una fotografia, non lo stemma della città", async () => {
  const media = [
    ["File:Flag_of_Testopoli.svg", "bandiera.svg.png"],
    ["File:LocationTestopoli.jpg", "cartina.jpg"],
    ["File:Testopoli_bombing_(1938).jpg", "1938.jpg"],
    ["File:Testopoli_Panorama.jpg", "panorama.jpg"],
  ].map(([title, src]) => ({ type: "image", title, srcset: [{ src: `//upload.example/${src}` }] }));
  const vera = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: true, json: async () => (url.includes("/media-list/") ? { items: media } : { title: "Testopoli" }) });
  try {
    assert.equal(await photoService.best("Testopoli", "Italy"), "https://upload.example/panorama.jpg");
  } finally {
    globalThis.fetch = vera;
  }
});

test("un continente è completo solo con tutti i suoi Stati", () => {
  const totali = { Europa: 46, Asia: 48, Africa: 54, "Nord America": 23, "Sud America": 12, Oceania: 14 };
  for (const [nome, tot] of Object.entries(totali)) assert.equal(avanzamentoContinente(nome, new Set()).tot, tot, nome);
  const sud = ["Argentina", "Bolivia", "Brazil", "Chile", "Colombia", "Ecuador", "Guyana", "Paraguay", "Peru", "Suriname", "Uruguay"];
  // un territorio non prende il posto dello Stato che manca
  assert.equal(avanzamentoContinente("Sud America", new Set([...sud, "French Guiana"])).completo, false);
  assert.equal(avanzamentoContinente("Sud America", new Set([...sud, "Venezuela"])).completo, true);
});

test("i viaggi vicini finiscono nello stesso segnaposto, dal più recente", () => {
  const gruppi = raggruppaViaggi([
    { id: "vecchio", lat: -34.6, lon: -58.4, partenza: "2024-01-01" },
    { id: "lontano", lat: 48.8, lon: 2.3, partenza: "2025-01-01" },
    { id: "nuovo", lat: -34.9, lon: -56.2, partenza: "2025-06-01" },
    { id: "senzaPosto", partenza: "2025-07-01" },
  ]);
  assert.deepEqual(gruppi.map((g) => g.trips.map((t) => t.id)), [["nuovo", "vecchio"], ["lontano"]]);
});
