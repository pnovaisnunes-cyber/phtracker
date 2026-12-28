import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";

const appSource = await readFile(new URL("../lib/app.js", import.meta.url), "utf8");
const coreSource = await readFile(new URL("../lib/core.js", import.meta.url), "utf8");
const moduleUrl = new URL("../lib/app.js", import.meta.url);
const { handle } = await import(moduleUrl);

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "phtracker-own-webhook-"));
  const keys = ["DATA_DIR", "VERCEL", "DASHBOARD_PASSWORD", "WEBHOOK_SECRET", "META_APP_SECRET", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.DATA_DIR = dir; process.env.WEBHOOK_SECRET = "test-storage-secret";
  for (const key of keys.filter((value) => !["DATA_DIR", "WEBHOOK_SECRET"].includes(value))) delete process.env[key];
  const server = http.createServer((req, res) => handle(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => setTimeout(resolve, 25));
    for (const key of keys) if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  });
  return { dir, origin: `http://127.0.0.1:${server.address().port}` };
}

async function jsonRequest(url, options = {}) {
  const response = await fetch(url, options);
  return { response, data: await response.json() };
}

test("legacy GhostSwap secret query remains accepted after credential rollout", async (t) => {
  const { origin } = await fixture(t);
  const response = await fetch(origin + "/api/webhook/vendas?secret=test-storage-secret", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ event: "charge.paid", data: { id: "legacy-secret-sale", amount: 900, status: "paid" } }),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test("PH Tracker credential is generated, shown once, stored hashed, and listed masked", async (t) => {
  const { dir, origin } = await fixture(t);
  const { response, data } = await jsonRequest(origin + "/api/integrations/webhook-credentials", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({action:"create",name:"GhostSwap teste"}) });
  assert.equal(response.status, 201); assert.equal(data.ok, true);
  assert.match(data.endpoint, /^http:\/\/127\.0\.0\.1:\d+\/api\/webhook\/vendas\?credential_id=/);
  assert.match(data.endpoint, /&secret=/);
  assert.equal(data.credential.secret.length, 43);
  const file = await readFile(path.join(dir,"webhook-credentials.json"),"utf8");
  assert.equal(file.includes(data.credential.secret),false);
  const listed = await (await fetch(origin+"/api/integrations/webhook-credentials")).json();
  assert.equal(listed.credentials.length,1); assert.equal(JSON.stringify(listed).includes(data.credential.secret),false);
});

test("GhostSwap endpoint accepts own credential, stores paid sale, and rejects revoked credential", async (t) => {
  const { origin } = await fixture(t);
  const created = await (await fetch(origin+"/api/integrations/webhook-credentials",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"create",name:"GhostSwap integration"})})).json();
  const payload = {event:"charge.paid",data:{id:"charge-owned-1",amount:2350,status:"paid",product:{id:"product-1",name:"Produto teste"},utm:[{key:"utm_campaign",value:"campaign-77"},{key:"utm_source",value:"facebook"}]}};
  const accepted = await jsonRequest(created.endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
  assert.equal(accepted.response.status,200); assert.equal(accepted.data.ok,true); assert.equal(accepted.data.paid,true);
  const sales = await (await fetch(origin+"/api/sales")).json(); assert.ok(sales.sales.some((sale)=>sale.id==="charge-owned-1"&&sale.utm_campaign==="campaign-77"));
  const revoked = await jsonRequest(origin+"/api/integrations/webhook-credentials",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"revoke",id:created.credential.id})});
  assert.equal(revoked.response.status,200); assert.equal(revoked.data.revoked,true);
  const rejected = await jsonRequest(created.endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...payload,data:{...payload.data,id:"charge-owned-2"}})});
  assert.equal(rejected.response.status,401); assert.equal(rejected.data.ok,false);
  const deleted = await jsonRequest(origin+"/api/integrations/webhook-credentials",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"delete",id:created.credential.id})});
  assert.equal(deleted.response.status,200); assert.equal(deleted.data.deleted,true);
  const listed = await (await fetch(origin+"/api/integrations/webhook-credentials")).json();
  assert.equal(listed.credentials.length,0);
});

test("active webhook credentials cannot be deleted before revocation", async (t) => {
  const { origin } = await fixture(t);
  const created = await (await fetch(origin+"/api/integrations/webhook-credentials",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"create",name:"Proteção ativa"})})).json();
  const result = await jsonRequest(origin+"/api/integrations/webhook-credentials",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"delete",id:created.credential.id})});
  assert.equal(result.response.status,404);
  assert.match(result.data.error,/revogadas/);
});

test("PH Tracker webhook credentials do not depend on UTMify outbound API", () => {
  assert.doesNotMatch(appSource,/utmifyRequest|forwardSaleToUtmify|utmifyEndpoint/i);
  assert.match(appSource,/api\/integrations\/webhook-credentials/);
  assert.match(appSource,/credential_id/);
  assert.match(coreSource,/export function normalizeSale/);
});
