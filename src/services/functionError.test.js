import test from "node:test";
import assert from "node:assert/strict";
import { errorBody } from "./functionError.js";

test("reads the function's own message, or nothing when there is no JSON body", async () => {
  const reply = new Response(JSON.stringify({ error: "Sessione non valida." }), { status: 401 });
  assert.deepEqual(await errorBody({ context: reply }), { error: "Sessione non valida." });
  assert.equal(await errorBody({ context: new Response("<html>") }), null);
  assert.equal(await errorBody(new Error("rete")), null);
});
