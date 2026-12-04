import assert from "node:assert/strict";
import test from "node:test";
import { creditPersonKey } from "./contacts.js";

test("credit person identity includes email and normalizes name and email", () => {
  const withEmail = creditPersonKey(" Simone  Rossi ", "Simone@Example.com");
  assert.equal(creditPersonKey("simone rossi", "simone@example.com"), withEmail);
  assert.notEqual(creditPersonKey("Simone Rossi", ""), withEmail);
  assert.notEqual(creditPersonKey("Simone Rossi", "altra@example.com"), withEmail);
});
