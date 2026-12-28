import assert from "node:assert/strict";
import test from "node:test";
import { reloadOnStaleBuild } from "./staleBuild.js";

function fakeWindow({ online = true } = {}) {
  const win = new EventTarget();
  const store = new Map();
  win.reloads = 0;
  win.navigator = { onLine: online };
  win.sessionStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
  };
  win.location = { reload: () => win.reloads++ };
  return win;
}

const fail = (win) => win.dispatchEvent(new Event("vite:preloadError"));

test("a section that fails to load reloads the app", () => {
  const win = fakeWindow();
  reloadOnStaleBuild(win);
  fail(win);
  assert.equal(win.reloads, 1);
});

test("a second failure right after does not loop", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const win = fakeWindow();
  reloadOnStaleBuild(win);
  fail(win);
  fail(win);
  assert.equal(win.reloads, 1);
  t.mock.timers.tick(60_001);
  fail(win);
  assert.equal(win.reloads, 2);
});

test("offline it does not reload", () => {
  const win = fakeWindow({ online: false });
  reloadOnStaleBuild(win);
  fail(win);
  assert.equal(win.reloads, 0);
});
