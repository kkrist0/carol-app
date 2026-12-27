import assert from "node:assert/strict";
import { test } from "node:test";
import { wordStartRegex } from "./helpers.js";

test("la ricerca trova l'inizio di parola anche con lettere accentate", () => {
  assert.ok(wordStartRegex("è").test("È domenica"));
  assert.ok(wordStartRegex("caff").test("Bar · Caffè"));
  assert.ok(!wordStartRegex("s").test("perciòs"));
  assert.ok(!wordStartRegex("omenica").test("domenica"));
  assert.ok(wordStartRegex("(a+").test("x (a+b)"));
});
