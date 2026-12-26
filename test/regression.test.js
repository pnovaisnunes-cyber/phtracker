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
test("diagnóstico webhook não grava conteúdo de produto", () => {
  assert.match(app, /normalized: \{ value: sale\.value, paid: sale\.paid, status: sale\.status, has_source:/);
  assert.doesNotMatch(app, /normalized: \{[^}]*product: sale\.product/);
});
test("Meta OAuth errors are forwarded to the connection view", () => {
  assert.match(app, /error_description/);
  assert.match(app, /meta_error=/);
  assert.match(index, /function showMetaError/);
});
test("OAuth stores Meta account lookup diagnostics without tokens", () => {
  assert.match(app, /account_errors: accountErrors/);
  assert.match(app, /account_errors: \(c\.account_errors \|\| \[\]\)/);
  assert.match(index, /O Meta recusou algumas consultas de contas/);
});
test("notificacao normal sem som personalizado", () => {
  assert.doesNotMatch(index, /Som da venda/);
  assert.doesNotMatch(sw, /silent/);
  assert.doesNotMatch(index, /playSaleSound|saleSounds/);
  assert.doesNotMatch(app, /test-silent/);
});
import { normalizeSale } from "../lib/core.js";
test("valor cheio antes do liquido", () => {
  const sale = normalizeSale({ data: { amount: 29.8, fee: 1.79, net_amount: 28.01, status: "paid" } });
  assert.equal(sale.value, 29.8);
});
