import test from "node:test";
import assert from "node:assert/strict";
import { authErrorMessage } from "./authErrors.js";

test("gli errori di accesso si leggono in italiano, mai quelli del servizio", () => {
  assert.equal(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" }), "Email o password non corretti.");
  assert.match(authErrorMessage({ message: "Failed to fetch" }), /^Nessuna connessione/);
  assert.equal(authErrorMessage({ code: "boh", message: "Something odd" }), "Operazione non riuscita. Riprova tra poco.");
});
