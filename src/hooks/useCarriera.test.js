import assert from "node:assert/strict";
import { test } from "node:test";
import { confrontoAnnuo } from "./useCarriera.js";

test("la crescita confronta solo i mesi presenti in entrambi gli anni", () => {
  const busta = (mese, lordo) => ({ mese, lordo });
  const payslips = [busta("2025-01", 1000), busta("2025-02", 1000), busta("2025-12", 5000), busta("2026-01", 1100), busta("2026-02", 1100), busta("2026-03", 1100)];
  const out = confrontoAnnuo(payslips, 2026);
  assert.equal(out.mesi, 2);
  assert.equal(out.precedente, 2000);
  assert.equal(Math.round(out.crescita), 10);
  assert.equal(confrontoAnnuo(payslips, 2025), null);
});
