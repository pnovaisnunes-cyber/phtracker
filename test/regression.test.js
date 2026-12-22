import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../lib/app.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../views/index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../views/sw.js", import.meta.url), "utf8");
test("KV e armazenamento principal com backup", () => {
  assert.match(app, /kvEnabled\(\)/);
  assert.match(app, /ph-tracker:backup:/);
  assert.match(app, /blobMergeTried/);
});
test("notificacao normal sem som personalizado", () => {
  assert.doesNotMatch(index, /Som da venda/);
  assert.doesNotMatch(sw, /silent/);
  assert.doesNotMatch(index, /playSaleSound|saleSounds/);
  assert.doesNotMatch(app, /test-silent/);
});
