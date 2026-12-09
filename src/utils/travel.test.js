import test from "node:test";
import assert from "node:assert/strict";
import { ensureTravelCategory } from "./helpers.js";

test("creates an empty travel category only when none exists", () => {
  const data = { categories: [], groups: ["Needs", "Wants"] };
  const category = ensureTravelCategory(data);

  assert.equal(category.nome, "Viaggi");
  assert.deepEqual(category.sottocategorie, []);
  assert.equal(category.gruppo, "Wants");
  assert.equal(data.categories.length, 1);
});

test("reuses the user's travel category and its configured subcategories", () => {
  const configured = { id: "travel", nome: "Viaggi", sottocategorie: ["Trekking"] };
  const data = { categories: [configured] };

  assert.equal(ensureTravelCategory(data), configured);
  assert.deepEqual(data.categories, [configured]);
});
