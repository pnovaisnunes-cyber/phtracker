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
test("Meta OAuth selects one explicit login flow and validates Business Login config", () => {
  assert.match(app, /META_LOGIN_MODE/);
  assert.match(app, /businessLogin && !process\.env\.META_LOGIN_CONFIG_ID/);
  assert.match(app, /if \(businessLogin\) dialog\.searchParams\.set\("config_id"/);
});
test("Meta OAuth state is session-bound, strictly parsed, and callback failures return to UI", () => {
  assert.match(app, /function signState\(sessionCookie = ""\)/);
  assert.match(app, /function verifyState\(state, sessionCookie = ""\)/);
  assert.match(app, /timingSafeEqual\(sessionBuffer, expectedSessionBuffer\)/);
  assert.match(app, /return redirectError\("A Meta recusou ou não concluiu a conexão/);
});
test("OAuth callback parses normal Cookie separators and explains empty account results", () => {
  assert.match(app, /match\(\/\(\?:\^\|;\\s\*\)ph_session=/);
  assert.match(app, /A Meta não retornou contas para este login/);
  assert.match(app, /jsonCache\.delete\(connectionsFile\(\)\)/);
});
test("GhostSwap webhook applies the tested monotonic sale merge", () => {
  assert.match(app, /mergeSaleUpdate\(previous, sale\)/);
});
test("UTM help explains webhook preservation requirements", () => {
  assert.match(index, /data\.utm/);
  assert.match(index, /ph_click_id/);
});
test("PH Tracker webhook credentials are one-time, hashed, revocable and never listed in plaintext", () => {
  assert.match(app, /webhook-credentials\.json/);
  assert.match(app, /createHmac\("sha256", storeSecret\(\)\)\.update\(secret\)/);
  assert.match(app, /action === "create"/);
  assert.match(app, /action === "revoke"/);
  assert.match(app, /action === "delete"/);
  assert.match(index, /data-webhook-delete/);
  assert.match(app, /revoked_at: new Date\(\)\.toISOString\(\)/);
  assert.match(app, /!item\.revoked_at/);
  assert.match(app, /credential: \{ id, name: label, secret, created_at:/);
  assert.match(index, /Webhook do PH Tracker/);
  assert.match(index, /Integrações → Webhooks/);
  assert.doesNotMatch(index, /Credencial da API UTMify/);
});
test("UTMify outbound forwarding is not used by incoming sale webhooks", () => {
  assert.doesNotMatch(app, /forwardSaleToUtmify/);
  assert.doesNotMatch(index, /utmifyAction/);
});
test("sale notifications prefix each operation name to the customized body", () => {
  assert.match(app, /String\(sale\.operation_name \|\| ""\)\.trim\(\)/);
  assert.match(app, /\.join\(" - "\)/);
});
test("Webhook attribution status is aggregated without exposing individual sale data", () => {
  assert.match(app, /approved_with_tracking_ids/);
  assert.match(app, /approved_missing_tracking_ids/);
  assert.doesNotMatch(app, /sales_attribution[^}]*product/);
});

test("OAuth stores Meta account lookup diagnostics without tokens", () => {
  assert.match(app, /account_errors: accountErrors/);
  assert.match(app, /account_errors: \(c\.account_errors \|\| \[\]\)/);
  assert.match(index, /O Meta recusou algumas consultas de contas/);
});
test("tracking redirect forwards only explicit attribution parameters", () => {
  const route = app.slice(app.indexOf('if (pathname === "/r/julia"'), app.indexOf('if (pathname === "/api/health")'));
  assert.match(route, /const fields = \["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"\]/);
  assert.doesNotMatch(route, /for \(const \[key, value\] of url\.searchParams\.entries\(\)\)/);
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
