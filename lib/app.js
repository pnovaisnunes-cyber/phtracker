import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHmac, createHash, createECDH, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeSale, mergeSaleUpdate, payloadStructure, normalizeCampaign, aggregate, dedupeSources, buildManageParams, mergeAccounts, mergeCampaigns, normalizeEntity, mergeEntities, dedupeSubscriptions, subscriptionDeviceKey } from "./core.js";
const ICON_PNG = Buffer.from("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", "base64");
const APPLE_ICON_PNG = Buffer.from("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", "base64");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataDir = () => process.env.DATA_DIR || (process.env.VERCEL ? "/tmp/utmify-data" : path.join(root, "data"));
const salesFile = () => process.env.SALES_FILE || path.join(dataDir(), "sales.json");
const connectionsFile = () => process.env.CONNECTIONS_FILE || path.join(dataDir(), "connections.json");
const subscriptionsFile = () => process.env.SUBSCRIPTIONS_FILE || path.join(dataDir(), "subscriptions.json");
const webhookDebugFile = () => process.env.WEBHOOK_DEBUG_FILE || path.join(dataDir(), "webhook-debug.json");
const clicksFile = () => process.env.CLICKS_FILE || path.join(dataDir(), "clicks.json");
const spendAlertsFile = () => process.env.SPEND_ALERTS_FILE || path.join(dataDir(), "spend-alerts.json");
const webhookCredentialsFile = () => path.join(dataDir(), "webhook-credentials.json");
const adCampaignCacheFile = () => path.join(dataDir(), "ad-campaign-cache.json");
const auditFile = () => path.join(dataDir(), "audit.json");
const PRESETS = new Set(["today", "yesterday", "last_7d", "last_14d", "last_30d", "maximum"]);
const apiVersion = () => process.env.META_API_VERSION || "v25.0";
function json(res, status, body, extraHeaders = {}) {
res.writeHead(status, { "content-type": "application/json; charset=utf-8", "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", ...extraHeaders });
res.end(JSON.stringify(body));
}
function sessionToken(password) {
const exp = Date.now() + 365 * 24 * 3600 * 1000;
const sig = createHmac("sha256", password).update("ph-session." + exp).digest("base64url");
return exp + "." + sig;
}
function authorized(req) {
const password = process.env.DASHBOARD_PASSWORD;
if (!password) return !process.env.VERCEL;
const cookie = String(req.headers.cookie || "");
const m = cookie.match(/(?:^|;\s*)ph_session=([^;]+)/);
if (m) {
const [exp, sig] = decodeURIComponent(m[1]).split(".");
if (Number(exp) > Date.now() && sig) {
const expect = createHmac("sha256", password).update("ph-session." + exp).digest("base64url");
const a = Buffer.from(sig), b = Buffer.from(expect);
if (a.length === b.length && timingSafeEqual(a, b)) return true;
}
}
const header = req.headers.authorization || "";
const [scheme, encoded] = header.split(" ");
if (scheme !== "Basic" || !encoded) return false;
const decoded = Buffer.from(encoded, "base64").toString("utf8");
const given = Buffer.from(decoded.slice(decoded.indexOf(":") + 1)); const want = Buffer.from(password); return given.length === want.length && timingSafeEqual(given, want);
}
function loginPage(error = "") {
return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b1220"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon-v3.png"><title>PH Tracker — Entrar</title><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:radial-gradient(900px 500px at 80% -10%,#1d3a5f 0,transparent 60%),radial-gradient(700px 420px at -10% 110%,#3a2410 0,transparent 55%),#0b1220;color:#e5edf7;font-family:system-ui,-apple-system,sans-serif;padding:20px}.card{width:min(380px,100%);background:rgba(17,28,46,.92);border:1px solid #22314d;border-radius:22px;padding:30px 26px;box-shadow:0 24px 60px rgba(0,0,0,.45)}.logo{display:flex;align-items:center;gap:12px;margin-bottom:20px}.mark{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#f97316,#ea580c);display:grid;place-items:center;font-weight:800;font-size:19px;color:#fff}.logo b{font-size:21px;display:block}.logo small{color:#93a4bb}h1{font-size:19px;margin:0 0 6px}p{color:#93a4bb;margin:0 0 18px;line-height:1.5;font-size:14px}label{font-size:13px;color:#b8c6da;display:block;margin-bottom:7px}.row{position:relative}input{width:100%;padding:15px 52px 15px 15px;border-radius:13px;border:1px solid #2b3d5c;background:#0b1220;color:#fff;font-size:17px;outline:none}input:focus{border-color:#f97316}.eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:0;color:#93a4bb;font-size:19px;padding:8px;cursor:pointer}button.go{width:100%;margin-top:16px;padding:15px;border:0;border-radius:13px;background:linear-gradient(135deg,#f97316,#ea580c);color:#fff;font-size:17px;font-weight:700;cursor:pointer}.err{color:#fca5a5;min-height:20px;margin-top:12px;font-size:14px}.foot{margin-top:16px;color:#7286a0;font-size:12.5px;line-height:1.5;text-align:center}</style></head><body><form class="card" method="post" action="/login"><div class="logo"><img src="/icons/icon-v3.png" alt="PH Tracker" style="width:52px;height:52px;border-radius:14px"><div><b>PH Tracker</b></div></div><h1>Entrar</h1><p>Digite a senha do painel.</p><label for="pw">Senha</label><div class="row"><input id="pw" type="password" name="password" autocomplete="current-password" placeholder="Sua senha" autofocus><button class="eye" type="button" onclick="var i=document.getElementById('pw');i.type=i.type==='password'?'text':'password';this.textContent=i.type==='password'?'👁':'🙈'">👁</button></div><button class="go">Entrar no painel</button><div class="err">${error}</div></form></body></html>`;
}
const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const blobPath = (file) => "ph-tracker/" + path.basename(file);
const storeSecret = () => process.env.WEBHOOK_SECRET || process.env.DASHBOARD_PASSWORD || process.env.META_APP_SECRET || "";
function encryptJson(data) {
const secret = storeSecret();
if (!secret) return JSON.stringify(data);
const key = createHash("sha256").update(secret + "ph-tracker-store").digest();
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const body = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
return JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: body.toString("base64") });
}
function decryptJson(text) {
const parsed = JSON.parse(text);
if (!parsed || parsed.v !== 1 || !parsed.data) return parsed;
const secret = storeSecret();
if (!secret) throw new Error("sem segredo para ler o armazenamento");
const key = createHash("sha256").update(secret + "ph-tracker-store").digest();
const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parsed.iv, "base64"));
decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
return JSON.parse(Buffer.concat([decipher.update(Buffer.from(parsed.data, "base64")), decipher.final()]).toString("utf8"));
}
const jsonCache = new Map();
const blobMergeTried = new Set();
const kvUrl = () => (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/$/, "");
const kvToken = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
const kvEnabled = () => Boolean(kvUrl() && kvToken());
const kvKey = (file) => "ph-tracker:" + path.basename(file);
async function kvGet(file) {
const r = await fetch(kvUrl() + "/get/" + encodeURIComponent(kvKey(file)), { headers: { authorization: "Bearer " + kvToken() } });
if (!r.ok) throw new Error("kv get " + r.status);
const data = await r.json();
return data && data.result != null ? decryptJson(String(data.result)) : null;
}
async function kvSet(file, data) {
const r = await fetch(kvUrl() + "/set/" + encodeURIComponent(kvKey(file)), { method: "POST", headers: { authorization: "Bearer " + kvToken(), "content-type": "text/plain" }, body: encryptJson(data) });
if (!r.ok) throw new Error("kv set " + r.status);
}
async function kvSetKey(key, data) {
const r = await fetch(kvUrl() + "/set/" + encodeURIComponent(key), { method: "POST", headers: { authorization: "Bearer " + kvToken(), "content-type": "text/plain" }, body: encryptJson(data) });
if (!r.ok) throw new Error("kv set " + r.status);
}

async function loadJson(file, fallback) {
if (kvEnabled()) {
const hit = jsonCache.get(file);
if (hit && Date.now() - hit.at < 5000) return structuredClone(hit.value);
try {
const value = await kvGet(file);
if (value !== null) {
if (Array.isArray(value) && blobEnabled() && !blobMergeTried.has(file)) {
blobMergeTried.add(file);
try {
const { get } = await import("@vercel/blob");
const result = await get(blobPath(file), { access: "private", useCache: false });
if (result && result.statusCode === 200 && result.stream) {
const old = decryptJson(await new Response(result.stream).text());
if (Array.isArray(old) && old.length) {
const keyOf = (x) => String((x && (x.id || x.endpoint)) || JSON.stringify(x));
const seen = new Set(value.map(keyOf));
const merged = [...value, ...old.filter((x) => !seen.has(keyOf(x)))];
if (merged.length > value.length) { await kvSet(file, merged); jsonCache.set(file, { at: Date.now(), value: structuredClone(merged) }); return merged; }
}
}
} catch (e) { console.error("blob merge", path.basename(file), e && e.message); }
}
jsonCache.set(file, { at: Date.now(), value: structuredClone(value) }); return value; }
return fallback;
} catch (err) { console.error("kv load", path.basename(file), err && err.message); return fallback; }
}
if (blobEnabled()) {
const hit = jsonCache.get(file);
if (hit && Date.now() - hit.at < 5000) return structuredClone(hit.value);
try {
const { get } = await import("@vercel/blob");
const result = await get(blobPath(file), { access: "private", useCache: false });
if (!result || result.statusCode !== 200 || !result.stream) return fallback;
const value = decryptJson(await new Response(result.stream).text());
jsonCache.set(file, { at: Date.now(), value: structuredClone(value) });
return value;
} catch (err) {
if (err && err.name === "BlobNotFoundError") return fallback;
console.error("blob load", path.basename(file), err && err.message);
}
}
try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; }
}
async function saveJson(file, data) {
jsonCache.set(file, { at: Date.now(), value: structuredClone(data) });
if (kvEnabled()) {
try {
await kvSet(file, data);
const base = path.basename(file);
if (["sales.json","connections.json","subscriptions.json"].includes(base)) {
const day = new Date().toISOString().slice(0,10);
kvSetKey("ph-tracker:backup:" + base + ":" + day, data).catch(() => {});
}
return;
} catch (err) { console.error("kv save", path.basename(file), err && err.message); throw err; }
}
if (blobEnabled()) {
try {
const { put } = await import("@vercel/blob");
await put(blobPath(file), encryptJson(data), { access: "private", allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 });
return;
} catch (err) {
console.error("blob save", path.basename(file), err && err.message);
}
}
await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, JSON.stringify(data, null, 2), { mode: 0o600 });
}
const loadSales = async () => (await loadJson(salesFile(), [])).filter((sale) => !(Number(sale.value) === 10 && (!sale.product || sale.product === "Venda")));
const loadConnections = () => loadJson(connectionsFile(), []);
async function saveSale(sale) {
for (let attempt = 0; attempt < 3; attempt++) {
jsonCache.delete(salesFile());
const sales = await loadSales();
const idx = sales.findIndex((s) => s.id === sale.id);
if (idx >= 0) sales[idx] = sale; else sales.push(sale);
await saveJson(salesFile(), sales);
jsonCache.delete(salesFile());
const check = await loadSales();
if (check.some((s) => s.id === sale.id)) return check.length;
}
throw new Error("venda nao persistiu no armazenamento");
}
const P256_ORDER = BigInt("0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551");
const pushSecret = () =>
process.env.WEBHOOK_SECRET || process.env.DASHBOARD_PASSWORD || process.env.META_APP_SECRET || "";
let vapidCache = { secret: "", keys: null };
function vapidKeys() {
const secret = pushSecret();
if (!secret) return null;
if (vapidCache.secret === secret && vapidCache.keys) return vapidCache.keys;
const hash = createHash("sha256").update(secret + "ph-tracker-vapid").digest();
const scalar = (BigInt("0x" + hash.toString("hex")) % (P256_ORDER - 1n)) + 1n;
const privateKey = Buffer.from(scalar.toString(16).padStart(64, "0"), "hex");
const ecdh = createECDH("prime256v1");
ecdh.setPrivateKey(privateKey);
const publicKey = ecdh.getPublicKey(null, "uncompressed");
const keys = {
publicKey: publicKey.toString("base64url"),
privateKey: privateKey.toString("base64url"),
};
vapidCache = { secret, keys };
return keys;
}
const loadSubscriptions = () => loadJson(subscriptionsFile(), []);
const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DEFAULT_PREFS = {
approved: true, pending: true, resumo: true, spend_alert: true, spend_alert_limit: 20,
horarios: { oito: true, manha: true, "meio-dia": true, quatro: true, noite: true, fechamento: true },
msg_approved_title: "💰 Venda aprovada", msg_approved_body: "{valor} · {produto} · {origem}",
msg_pending_title: "⏳ Venda pendente", msg_pending_body: "{valor} · {produto} · {origem}",
};
function normalizePrefs(input, base) {
const src = input && typeof input === "object" ? input : {};
const prev = base && typeof base === "object" ? base : {};
const bool = (v, fallback) => typeof v === "boolean" ? v : fallback;
const horarios = {};
for (const key of Object.keys(DEFAULT_PREFS.horarios)) {
horarios[key] = bool(src.horarios?.[key], bool(prev.horarios?.[key], true));
}
const limitRaw = Number(src.spend_alert_limit ?? prev.spend_alert_limit ?? 20);
return {
approved: bool(src.approved, bool(prev.approved, true)),
pending: bool(src.pending, bool(prev.pending, true)),
resumo: bool(src.resumo, bool(prev.resumo, true)),
spend_alert: bool(src.spend_alert, bool(prev.spend_alert, true)),
spend_alert_limit: Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100000, Math.round(limitRaw * 100) / 100) : 20,
horarios,
msg_approved_title: String(src.msg_approved_title ?? prev.msg_approved_title ?? DEFAULT_PREFS.msg_approved_title).slice(0,120),
msg_approved_body: String(src.msg_approved_body ?? prev.msg_approved_body ?? DEFAULT_PREFS.msg_approved_body).slice(0,200),
msg_pending_title: String(src.msg_pending_title ?? prev.msg_pending_title ?? DEFAULT_PREFS.msg_pending_title).slice(0,120),
msg_pending_body: String(src.msg_pending_body ?? prev.msg_pending_body ?? DEFAULT_PREFS.msg_pending_body).slice(0,200),
};
}
const prefsOf = (sub) => normalizePrefs(sub?.prefs);
async function sendPushToAll(payload, filter) {
const keys = vapidKeys();
if (!keys) return { sent: 0, failed: 0, removed: 0, skipped: 0, error: "sem segredo do servidor para VAPID" };
const allSubs = dedupeSubscriptions(await loadSubscriptions());
const subs = typeof filter === "function" ? allSubs.filter((sub) => filter(prefsOf(sub), sub)) : allSubs;
const skipped = allSubs.length - subs.length;
if (!subs.length) return { sent: 0, failed: 0, removed: 0, skipped };
try {
setVapidDetails(
process.env.VAPID_SUBJECT || "mailto:pnovaisnunes@gmail.com",
keys.publicKey,
keys.privateKey
);
} catch (e) {
return { sent: 0, failed: subs.length, removed: 0, skipped, error: String(e.message || e) };
}
const bodyFor = (sub) => JSON.stringify(typeof payload === "function" ? payload(prefsOf(sub)) : payload);
const results = await Promise.allSettled(
subs.map((sub) => sendNotification({ endpoint: sub.endpoint, expirationTime: sub.expirationTime ?? null, keys: sub.keys }, bodyFor(sub), { TTL: 3600, urgency: "high" }))
);
let sent = 0, failed = 0;
const dead = new Set();
results.forEach((r, i) => {
if (r.status === "fulfilled") sent += 1;
else {
failed += 1;
const code = r.reason?.statusCode || r.reason?.status;
if (code === 404 || code === 410) dead.add(subs[i].endpoint);
}
});
if (dead.size) {
try {
const remaining = (await loadSubscriptions()).filter((x) => !dead.has(x.endpoint));
await saveJson(subscriptionsFile(), remaining);
} catch {  }
}
return { sent, failed, removed: dead.size, skipped };
}
function salePushPayload(sale) {
return (prefs) => {
const fill = (t) => String(t || "").replaceAll("{valor}", brlFmt.format(Number(sale.value) || 0)).replaceAll("{produto}", String(sale.product || "")).replaceAll("{origem}", String(sale.source || "")).replace(/\s*·\s*·\s*/g, " · ").replace(/^\s*·\s*|\s*·\s*$/g, "").trim();
return {
title: fill(sale.paid ? prefs.msg_approved_title : prefs.msg_pending_title) || (sale.paid ? "💰 Venda aprovada" : "⏳ Venda pendente"),
body: [String(sale.operation_name || "").trim(), fill(sale.paid ? prefs.msg_approved_body : prefs.msg_pending_body)].filter(Boolean).join(" - "),
icon: "/icons/icon-v3.png",
badge: "/icons/icon-v3.png",
tag: `venda-${sale.id}`,
data: { url: "/" },
};
};
}
function spDateString(date = new Date()) {
return new Intl.DateTimeFormat("en-CA", {
timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(date);
}
function spHour(date = new Date()) {
return Number(new Intl.DateTimeFormat("en-US", {
timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23",
}).format(date));
}
function saleDateSP(sale) {
const when = new Date(sale.received_at || sale.created_at || "");
return Number.isNaN(when.getTime()) ? null : spDateString(when);
}
function addDaysSP(dateStr, days) {
const d = new Date(dateStr + "T12:00:00Z");
d.setUTCDate(d.getUTCDate() + days);
return d.toISOString().slice(0, 10);
}
function salesForPeriod(sales, preset, range) {
if (range) return sales.filter((sale) => { const d = saleDateSP(sale); return d && d >= range.since && d <= range.until; });
const today = spDateString();
const days = { today: 1, yesterday: 1, last_7d: 7, last_14d: 14, last_30d: 30 }[preset];
if (!days) return sales;
const end = preset === "yesterday" ? addDaysSP(today, -1) : today;
const start = addDaysSP(end, -(days - 1));
return sales.filter((sale) => { const d = saleDateSP(sale); return d && d >= start && d <= end; });
}
function hourlyWithWebhook(hourly, sales) {
const rows = Array.from({ length: 24 }, (_, hour) => {
const base = (hourly || []).find((h) => h.hour === hour) || {};
return { hour, spend: Number(base.spend) || 0, revenue: Number(base.revenue) || 0, sales: Number(base.sales) || 0, impressions: Number(base.impressions) || 0, clicks: Number(base.clicks) || 0 };
});
const today = spDateString();
for (const sale of sales || []) {
if (!sale.paid || saleDateSP(sale) !== today) continue;
const when = new Date(sale.received_at || sale.created_at || "");
if (Number.isNaN(when.getTime())) continue;
const row = rows[spHour(when)];
row.revenue += Number(sale.value) || 0;
row.sales += 1;
}
return rows;
}
async function checkSpendAlerts(campaignRows) {
try {
const subs = dedupeSubscriptions(await loadSubscriptions());
const eligible = subs.map((sub) => ({ sub, prefs: prefsOf(sub) })).filter((x) => x.prefs.spend_alert);
if (!eligible.length) return { sent: 0, campaigns: 0, skipped: 0 };
const minLimit = Math.min(...eligible.map((x) => x.prefs.spend_alert_limit));
const today = spDateString();
const record = await loadJson(spendAlertsFile(), { date: today, sent: {} });
const sentMap = record && record.date === today && record.sent && typeof record.sent === "object" ? record.sent : {};
let sent = 0, campaigns = 0, changed = false;
for (const c of campaignRows || []) {
if (c.effective_status !== "ACTIVE" || Number(c.spend) < minLimit || Number(c.sales) > 0) continue;
campaigns += 1;
const targets = eligible.filter((x) => Number(c.spend) >= x.prefs.spend_alert_limit);
const fresh = targets.filter((x) => !sentMap[`${c.account_id}:${c.entity_id}:${createHash("sha256").update(x.sub.endpoint).digest("hex").slice(0, 16)}`]);
if (!fresh.length) continue;
const endpoints = new Set(fresh.map((x) => x.sub.endpoint));
const push = await sendPushToAll({
title: "⚠️ Gastando sem venda",
body: `${c.entity_name} já gastou ${brlFmt.format(Number(c.spend) || 0)} hoje e ainda não vendeu.`,
icon: "/icons/icon-v3.png", badge: "/icons/icon-v3.png",
tag: `gasto-sem-venda-${today}-${c.entity_id}`, data: { url: "/" },
}, (prefs, sub) => endpoints.has(sub.endpoint));
if ((push.sent || 0) > 0) for (const x of fresh) {
sentMap[`${c.account_id}:${c.entity_id}:${createHash("sha256").update(x.sub.endpoint).digest("hex").slice(0, 16)}`] = new Date().toISOString();
changed = true;
}
sent += push.sent || 0;
}
if (changed) await saveJson(spendAlertsFile(), { date: today, sent: sentMap });
return { sent, campaigns, min_limit: minLimit };
} catch (e) {
return { sent: 0, campaigns: 0, error: String(e.message || e) };
}
}
let envDiscovery = { token: "", at: 0, accounts: [] };
async function envTokenAccounts(envToken, envAccounts) {
const listed = envAccounts.map((id) => ({ id }));
const freshMs = envDiscovery.accounts.length ? 10 * 60 * 1000 : 60 * 1000;
if (envDiscovery.token === envToken && Date.now() - envDiscovery.at < freshMs) {
return mergeAccounts([envDiscovery.accounts, listed]);
}
let discovered = [];
try { discovered = await fetchAllAccounts(envToken); } catch { discovered = []; }
envDiscovery = { token: envToken, at: Date.now(), accounts: discovered };
return mergeAccounts([discovered, listed]);
}
async function metaSources() {
const sources = [];
const envToken = process.env.META_ACCESS_TOKEN;
const envAccounts = (process.env.META_AD_ACCOUNT_IDS || "")
.split(",").map((a) => a.trim()).filter(Boolean)
.map((a) => (a.startsWith("act_") ? a : `act_${a}`));
if (envToken) {
const accounts = await envTokenAccounts(envToken, envAccounts);
if (accounts.length) sources.push({ label: "token permanente", token: envToken, accounts });
}
for (const conn of (sources.length ? [] : await loadConnections())) {
if (conn.token && conn.accounts?.length) {
sources.push({ label: conn.name || conn.user_id, token: conn.token, accounts: conn.accounts });
}
}
return dedupeSources(sources);
}
async function fetchMetaEntitiesUncached(preset, level = "campaign", range = null) {
const sources = await metaSources();
const accounts = sources.flatMap((src) => src.accounts.map((a) => a.id));
if (!sources.length) return { configured: false, campaigns: [], accounts: [], series: [], hourly: [] };
const fields = "campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,unique_clicks,inline_link_clicks,reach,frequency,ctr,cpc,cpm,actions,action_values";
const edge = level === "adset" ? "adsets" : level === "ad" ? "ads" : "campaigns";
const entities = [], errors = [], seriesMap = new Map(), hourlyMap = new Map(); let hourlyError = "";
const dateParams = range ? { time_range: JSON.stringify(range) } : { date_preset: preset };
await Promise.all(sources.flatMap((source) => source.accounts.map(async (account) => {
let rows = [];
try {
rows = await graphPaged(`/${account.id}/insights`, {
level, fields, ...dateParams, limit: "500", access_token: source.token,
});
} catch (e) {
errors.push({ account: account.id, account_name: account.name || account.id, error: e.message });
}
let objects = [];
try {
objects = await graphPaged(`/${account.id}/${edge}`, {
fields: "id,name,status,effective_status,daily_budget,lifetime_budget,campaign_id,adset_id",
limit: "500", access_token: source.token,
});
} catch (e) {
errors.push({ account: account.id, account_name: account.name || account.id, error: `${edge}: ${e.message}` });
}
const merged = mergeEntities(rows.map((r) => normalizeEntity(r, account.id, level)), objects, account, level);
if (level !== "ad") {
try {
const ads = await graphPaged(`/${account.id}/ads`, { fields: "id,status,effective_status,campaign_id,adset_id,issues_info", limit: "500", access_token: source.token });
const rank = { DISAPPROVED: 5, WITH_ISSUES: 4, PENDING_REVIEW: 3, IN_PROCESS: 2, PREAPPROVED: 1 };
for (const e of merged) {
const child = ads.filter((a) => level === "campaign" ? a.campaign_id === e.entity_id : a.adset_id === e.entity_id);
const worst = child.map((a) => a.effective_status || ((a.issues_info||[]).length ? "IN_PROCESS" : "")).filter((x) => rank[x]).sort((x, y) => rank[y] - rank[x])[0];
if (worst && !["ARCHIVED","DELETED"].includes(e.effective_status)) e.effective_status = worst;
}
} catch {}
}
entities.push(...merged);
if (level !== "campaign") return;
try {
const daily = await graphPaged(`/${account.id}/insights`, {
level: "account", fields: "spend,impressions,clicks,actions,action_values",
time_increment: "1", ...dateParams, limit: "500", access_token: source.token,
});
for (const d of daily) {
const key = d.date_start;
const cur = seriesMap.get(key) || { date: key, spend: 0, revenue: 0, sales: 0, impressions: 0, clicks: 0 };
const norm = normalizeEntity(d, account.id, "campaign");
cur.spend += norm.spend; cur.revenue += norm.pixel_revenue;
cur.sales += norm.pixel_purchases; cur.impressions += norm.impressions; cur.clicks += norm.clicks;
seriesMap.set(key, cur);
}
} catch {  }
if (preset === "today" && !range) {
try {
const hourlyRows = await graphPaged(`/${account.id}/insights`, {
level: "account", fields: "spend,impressions,clicks,actions,action_values",
date_preset: "today", breakdowns: "hourly_stats_aggregated_by_advertiser_time_zone",
limit: "500", access_token: source.token,
});
for (const d of hourlyRows) {
const rawHour = String(d.hourly_stats_aggregated_by_advertiser_time_zone || "");
const hour = Number.parseInt(rawHour.slice(0, 2), 10);
if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
const cur = hourlyMap.get(hour) || { hour, spend: 0, revenue: 0, sales: 0, impressions: 0, clicks: 0 };
const norm = normalizeEntity(d, account.id, "campaign");
cur.spend += norm.spend; cur.revenue += norm.pixel_revenue;
cur.sales += norm.pixel_purchases; cur.impressions += norm.impressions; cur.clicks += norm.clicks;
hourlyMap.set(hour, cur);
}
} catch (e) { hourlyError = e.message; }
}
})));
const series = [...seriesMap.values()].sort((a, b) => a.date.localeCompare(b.date));
const hourly = preset === "today" && !range
? Array.from({ length: 24 }, (_, hour) => hourlyMap.get(hour) || { hour, spend: 0, revenue: 0, sales: 0, impressions: 0, clicks: 0 })
: [];
return { configured: true, campaigns: entities, accounts, errors, series, hourly, hourly_error: hourlyError || undefined };
}
const entitiesCache = new Map();
const ENTITIES_CACHE_TTL = 60 * 1000;
async function fetchMetaEntities(preset, level = "campaign", range = null, fresh = false) {
const key = [preset, level, range ? range.since + ".." + range.until : ""].join("|");
const hit = entitiesCache.get(key);
if (!fresh && hit && Date.now() - hit.at < ENTITIES_CACHE_TTL) return hit.value;
const value = await fetchMetaEntitiesUncached(preset, level, range);
entitiesCache.set(key, { at: Date.now(), value });
if (entitiesCache.size > 40) entitiesCache.delete(entitiesCache.keys().next().value);
return value;
}
function clearEntitiesCache() { entitiesCache.clear(); }
const oauthConfigured = () => Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
function baseUrl(req) {
if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, "");
const proto = req.headers["x-forwarded-proto"] || "http";
return `${proto}://${req.headers.host}`;
}
const stateSecret = () => process.env.META_APP_SECRET || process.env.WEBHOOK_SECRET || process.env.DASHBOARD_PASSWORD || "";
function signState(sessionCookie = "") {
const secret = stateSecret();
if (!secret) throw new Error("segredo ausente para OAuth state");
const payload = `${Date.now()}.${randomBytes(24).toString("hex")}.${createHash("sha256").update(sessionCookie).digest("hex")}`;
const sig = createHmac("sha256", secret).update(payload).digest("hex");
return `${payload}.${sig}`;
}
function verifyState(state, sessionCookie = "") {
if (typeof state !== "string" || state.length > 512) return false;
const parts = state.split(".");
if (parts.length !== 4) return false;
const [ts, nonce, sessionHash, sig] = parts;
if (!/^\d{10,16}$/.test(ts) || !/^[a-f0-9]{48}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(sessionHash) || !/^[a-f0-9]{64}$/i.test(sig)) return false;
const issuedAt = Number(ts);
if (!Number.isSafeInteger(issuedAt) || issuedAt > Date.now() + 60_000 || Date.now() - issuedAt > 10 * 60 * 1000) return false;
const expectedSession = createHash("sha256").update(sessionCookie).digest("hex");
const expected = createHmac("sha256", stateSecret()).update(`${ts}.${nonce}.${sessionHash}`).digest("hex");
const actualBuffer = Buffer.from(sig, "hex"), expectedBuffer = Buffer.from(expected, "hex");
const sessionBuffer = Buffer.from(sessionHash, "hex"), expectedSessionBuffer = Buffer.from(expectedSession, "hex");
return actualBuffer.length === expectedBuffer.length && sessionBuffer.length === expectedSessionBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer) && timingSafeEqual(sessionBuffer, expectedSessionBuffer);
}
async function graph(pathname, params) {
const url = new URL(`https://graph.facebook.com/${apiVersion()}${pathname}`);
for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
const data = await r.json();
if (!r.ok || data.error) throw new Error(data.error?.message || `HTTP ${r.status}`);
return data;
}
async function graphPaged(pathname, params) {
const out = [];
let page = await graph(pathname, params);
for (;;) {
out.push(...(page.data || []));
if (!page.paging?.next) break;
const r = await fetch(page.paging.next, { signal: AbortSignal.timeout(15000) });
page = await r.json();
if (page.error) throw new Error(page.error.message || "erro de paginacao");
}
return out;
}
async function fetchAllAccounts(token, diagnostics = null) {
const lists = [];
const fields = "id,name,account_status,currency";
const errors = [];
const toAccount = (a, business) => ({
id: a.id, name: a.name || a.id, status: a.account_status, currency: a.currency,
business_id: business?.id || "", business_name: business?.name || "",
});
try {
const personal = await graphPaged("/me/adaccounts", { fields, limit: "200", access_token: token });
lists.push(personal.map((a) => toAccount(a)));
} catch (e) { errors.push({ source: "contas pessoais", error: String(e.message || e).slice(0, 240) }); }
let businesses = [];
try {
businesses = await graphPaged("/me/businesses", { fields: "id,name", limit: "200", access_token: token });
} catch (e) { errors.push({ source: "portfólios empresariais", error: String(e.message || e).slice(0, 240) }); }
for (const biz of businesses) {
for (const edge of ["owned_ad_accounts", "client_ad_accounts"]) {
try {
const accs = await graphPaged(`/${biz.id}/${edge}`, { fields, limit: "200", access_token: token });
lists.push(accs.map((a) => toAccount(a, biz)));
} catch (e) { errors.push({ source: edge === "owned_ad_accounts" ? "contas próprias da empresa" : "contas de clientes da empresa", error: String(e.message || e).slice(0, 240) }); }
}
}
const accounts = mergeAccounts(lists);
if (diagnostics) diagnostics.push(...errors);
return accounts;
}
async function handleMetaCallback(req, res, url) {
const redirectError = (message) => {
const safe = String(message || "falha na conexão Meta").replace(/[\r\n<>]/g, " ").slice(0, 240);
res.writeHead(302, { location: `/?meta_error=${encodeURIComponent(safe)}#conectar`, "cache-control": "no-store" });
return res.end();
};
const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error_reason") || url.searchParams.get("error");
if (oauthError) return redirectError(oauthError);
const code = url.searchParams.get("code");
const state = url.searchParams.get("state") || "";
const sessionMatch = String(req.headers.cookie || "").match(/(?:^|;\s*)ph_session=([^;]+)/);
const sessionCookie = sessionMatch ? decodeURIComponent(sessionMatch[1]) : "";
if (!code || code.length > 2048 || state.length > 512 || !verifyState(state, sessionCookie)) {
return redirectError("conexao_cancelada_ou_expirada");
}
const redirectUri = `${baseUrl(req)}/auth/meta/callback`;
try {
const short = await graph("/oauth/access_token", {
client_id: process.env.META_APP_ID,
client_secret: process.env.META_APP_SECRET,
redirect_uri: redirectUri,
code,
});
const long = await graph("/oauth/access_token", {
grant_type: "fb_exchange_token",
client_id: process.env.META_APP_ID,
client_secret: process.env.META_APP_SECRET,
fb_exchange_token: short.access_token,
});
const token = long.access_token;
const me = await graph("/me", { fields: "id,name", access_token: token });
const accountErrors = [];
const accounts = await fetchAllAccounts(token, accountErrors);
if (!accounts.length && !accountErrors.length) {
accountErrors.push({ source: "contas de anúncios", error: "A Meta não retornou contas para este login. Confirme que a pessoa tem acesso aos ativos de anúncios e que a configuração do Login para Empresas solicita esses ativos." });
}
const connections = await loadConnections();
jsonCache.delete(connectionsFile()); // read-after-write so the callback doesn't overwrite an older serverless cache snapshot.
const conn = {
user_id: me.id, name: me.name || "", token,
accounts, connected_at: new Date().toISOString(),
expires_in_seconds: long.expires_in || null,
account_errors: accountErrors,
};
const idx = connections.findIndex((c) => c.user_id === me.id);
if (idx >= 0) connections[idx] = conn; else connections.push(conn);
await saveJson(connectionsFile(), connections);
clearEntitiesCache();
res.writeHead(302, { location: "/?conectado=1#conectar", "cache-control": "no-store" });
return res.end();
} catch (e) {
console.error("meta oauth callback", String(e?.message || e).slice(0, 300));
return redirectError("A Meta recusou ou não concluiu a conexão. Confira a configuração de Login para Empresas, as permissões e a URI de retorno no Meta for Developers.");
}
}
function readBody(req) {
return new Promise((resolve, reject) => {
let body = "";
req.on("data", (chunk) => { body += chunk; if (body.length > 1_000_000) req.destroy(); });
req.on("end", () => resolve(body));
req.on("error", reject);
});
}
export async function handle(req, res) {
const url = new URL(req.url, "http://localhost");
const pathname = url.pathname;
if (pathname === "/r/julia" && req.method === "GET") {
const target = new URL("https://callhot.online/c/vip1/julia");
const fields = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];
const params = {};
for (const key of fields) {
const value = String(url.searchParams.get(key) || "").slice(0, 500);
if (value) {
params[key] = value;
target.searchParams.set(key, value);
}
}
const clickId = randomBytes(16).toString("hex");
target.searchParams.set("ph_click_id", clickId);
const clicks = await loadJson(clicksFile(), []);
clicks.push({ click_id: clickId, ...params, clicked_at: new Date().toISOString() });
if (clicks.length > 5000) clicks.splice(0, clicks.length - 5000);
await saveJson(clicksFile(), clicks);
res.writeHead(302, { location: target.toString(), "cache-control": "no-store" });
return res.end();
}
if (pathname === "/api/health") return json(res, 200, { ok: true });
if (pathname === "/privacidade" || pathname === "/termos" || pathname === "/exclusao-de-dados") {
const page = pathname === "/termos" ? "termos.html" : "privacidade.html";
const file = path.join(root, "views", page);
if (existsSync(file)) {
res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
return res.end(readFileSync(file));
}
}
if (pathname === "/manifest.webmanifest" || pathname === "/sw.js" ||
/^\/icons\/[a-z0-9-]+\.png$/i.test(pathname)) {
const rel = pathname === "/manifest.webmanifest" ? "manifest.webmanifest"
: pathname === "/sw.js" ? "sw.js"
: path.join("icons", path.basename(pathname));
const file = path.join(root, "views", rel);
if (existsSync(file)) {
const type = pathname.endsWith(".png") ? "image/png"
: pathname.endsWith(".js") ? "text/javascript; charset=utf-8"
: "application/manifest+json; charset=utf-8";
res.writeHead(200, {
"content-type": type,
"cache-control": pathname === "/sw.js" ? "no-cache" : "public, max-age=86400",
...(pathname === "/sw.js" ? { "service-worker-allowed": "/" } : {}),
});
return res.end(readFileSync(file));
}
if (pathname.endsWith(".png")) {
res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" });
return res.end(pathname.includes("apple") ? APPLE_ICON_PNG : ICON_PNG);
}
return json(res, 404, { ok: false, error: "nao encontrado" });
}
if (pathname === "/favicon.ico") {
res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" });
return res.end(ICON_PNG);
}
if (pathname === "/api/cron/resumo" && req.method === "GET") {
const cronSecret = process.env.CRON_SECRET || process.env.WEBHOOK_SECRET || "";
const auth = String(req.headers.authorization || "");
const bearerOk = Boolean(cronSecret) && auth === `Bearer ${cronSecret}`;
const cronUaOk = !process.env.CRON_SECRET && String(req.headers["user-agent"] || "").includes("vercel-cron");
if (!bearerOk && !cronUaOk) {
return json(res, 401, { ok: false, error: "nao autorizado" });
}
const tipoParam = url.searchParams.get("tipo");
const tipo = ["oito","manha", "meio-dia", "tres","quatro","noite", "fechamento"].includes(tipoParam)
? tipoParam
: (spHour() < 11 ? "manha" : spHour() < 18 ? "meio-dia" : spHour() < 22 ? "noite" : "fechamento");
const [meta, allSales] = await Promise.all([
fetchMetaEntities("today", "campaign"), loadSales(),
]);
const today = spDateString();
const salesToday = allSales.filter((sale) => {
const when = new Date(sale.received_at || sale.created_at || "");
return Number.isNaN(when.getTime()) ? false : spDateString(when) === today;
});
const aggregated = aggregate(meta.campaigns, salesToday);
const { totals } = aggregated;
const spendAlerts = await checkSpendAlerts(aggregated.campaigns);
const roi = totals.spend > 0 ? (totals.profit / totals.spend) * 100 : 0;
const roasTxt = totals.roas ? totals.roas.toFixed(2).replace(".", ",") + "x" : "—";
const body = [
`Gasto ${brlFmt.format(totals.spend)}`,
`Faturamento ${brlFmt.format(totals.revenue)}`,
`Lucro ${brlFmt.format(totals.profit)}`,
`ROAS ${roasTxt} (ROI ${roi.toFixed(0)}%)`,
`${totals.sales} venda(s)`,
totals.cpa ? `CPA ${brlFmt.format(totals.cpa)}` : "CPA —",
].join(" · ");
const push = await sendPushToAll({
title: tipo === "oito" ? "🌅 Resumo das 8h"
: tipo === "manha" ? "☀️ Resumo das 10h"
: tipo === "meio-dia" ? "📊 Resumo do meio-dia"
: tipo === "tres" ? "📈 Resumo das 15h"
: tipo === "quatro" ? "📈 Resumo das 16h"
: tipo === "noite" ? "🌙 Resumo das 21h"
: "🏁 Fechamento do dia",
body,
icon: "/icons/icon-v3.png",
badge: "/icons/icon-v3.png",
tag: `resumo-${today}-${tipo}`,
data: { url: "/" },
}, (prefs) => prefs.resumo && prefs.horarios[tipo] !== false)
.catch((e) => ({ sent: 0, failed: 0, removed: 0, error: String(e.message || e) }));
return json(res, 200, {
ok: true, tipo, date: today,
totals: {
spend: totals.spend, revenue: totals.revenue, profit: totals.profit,
roas: totals.roas, roi_percent: roi, sales: totals.sales, cpa: totals.cpa,
},
meta_configured: meta.configured,
errors: meta.errors || [],
spend_alerts: spendAlerts,
push,
});
}
if (pathname === "/auth/meta/callback") return handleMetaCallback(req, res, url);
if (pathname === "/api/webhook/vendas" && req.method === "POST") {
const given = String(req.headers["x-phtracker-key"] || req.headers["x-webhook-secret"] || req.headers.authorization?.replace(/^Bearer\s+/i, "") || url.searchParams.get("secret") || "");
const credentialId = String(req.headers["x-phtracker-key-id"] || url.searchParams.get("credential_id") || "");
let credential = null;
if (given && credentialId) {
const credentials = await loadJson(webhookCredentialsFile(), []);
credential = (Array.isArray(credentials) ? credentials : []).find((item) => item.id === credentialId && !item.revoked_at) || null;
if (credential) {
const actual = createHmac("sha256", storeSecret()).update(given).digest();
const expected = Buffer.from(credential.digest || "", "hex");
if (!storeSecret() || actual.length !== expected.length || !timingSafeEqual(actual, expected)) credential = null;
}
}
const legacySecret = process.env.WEBHOOK_SECRET || "";
const legacyGiven = String(req.headers["x-webhook-secret"] || url.searchParams.get("secret") || "");
let legacyValid = false;
if (legacySecret && legacyGiven) { const a = Buffer.from(legacyGiven), b = Buffer.from(legacySecret); legacyValid = a.length === b.length && timingSafeEqual(a, b); }
if (!credential && !legacyValid) return json(res, 401, { ok: false, error: "Credencial do PH Tracker inválida ou revogada. Envie X-PHTracker-Key-ID e X-PHTracker-Key (ou Authorization: Bearer)." });
if (credential) {
const credentials = await loadJson(webhookCredentialsFile(), []);
await saveJson(webhookCredentialsFile(), (Array.isArray(credentials) ? credentials : []).map((item) => item.id === credential.id ? { ...item, last_used_at: new Date().toISOString() } : item));
}
let payload;
try { payload = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
const sale = normalizeSale(payload);
const isTest = payload && (payload.test === true || payload.teste === true || payload.is_test === true || String(payload.event || "").toLowerCase().includes("test"));
if (isTest) return json(res, 200, { ok: true, test: true, ignored: true });
if (sale.click_id && (!sale.utm_campaign || !sale.utm_content || !sale.utm_term)) {
const clickRows = await loadJson(clicksFile(), []);
const matchedClick = clickRows.find((click) => click.click_id === sale.click_id);
if (matchedClick) {
sale.utm_source = sale.utm_source || matchedClick.utm_source || "";
sale.utm_medium = sale.utm_medium || matchedClick.utm_medium || "";
sale.utm_campaign = sale.utm_campaign || matchedClick.utm_campaign || "";
sale.utm_content = sale.utm_content || matchedClick.utm_content || "";
sale.utm_term = sale.utm_term || matchedClick.utm_term || "";
}
}
try {
await saveJson(webhookDebugFile(), {
received_at: sale.received_at,
normalized: { value: sale.value, paid: sale.paid, status: sale.status, has_source: Boolean(sale.source), has_utm_campaign: Boolean(sale.utm_campaign), has_utm_content: Boolean(sale.utm_content), has_utm_term: Boolean(sale.utm_term), has_click_id: Boolean(sale.click_id), has_ad_id: Boolean(sale.ad_id) },
structure: payloadStructure(payload),
});
} catch (err) { console.error("webhook debug", err && err.message); }
const previous = (await loadSales()).find((x) => x.id === sale.id);
const mergedSale = mergeSaleUpdate(previous, sale);
const total = await saveSale(mergedSale);
let push = { sent: 0, failed: 0, removed: 0 };
if (!previous || previous.paid !== mergedSale.paid) {
push = await sendPushToAll(salePushPayload(mergedSale), (prefs) => mergedSale.paid ? prefs.approved : prefs.pending)
.catch((e) => ({ sent: 0, failed: 0, removed: 0, error: String(e.message || e) }));
}
return json(res, 200, { ok: true, sale_id: mergedSale.id, paid: mergedSale.paid, total_sales_stored: total, push });
}
if (pathname === "/login" && req.method === "GET") {
if (authorized(req)) { res.writeHead(302, { location: "/" }); return res.end(); }
res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
return res.end(loginPage());
}
if (pathname === "/login" && req.method === "POST") {
const body = await readBody(req);
const given = new URLSearchParams(body).get("password") || "";
const password = process.env.DASHBOARD_PASSWORD || "";
if (password && given === password) {
res.writeHead(302, { location: "/", "set-cookie": `ph_session=${encodeURIComponent(sessionToken(password))}; Path=/; Max-Age=${365 * 24 * 3600}; HttpOnly; Secure; SameSite=Lax` });
return res.end();
}
res.writeHead(401, { "content-type": "text/html; charset=utf-8" });
return res.end(loginPage("Senha incorreta."));
}
if (!authorized(req)) {
if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) return json(res, 401, { ok: false, error: "senha necessaria" });
res.writeHead(302, { location: "/login" });
return res.end();
}
if (pathname === "/auth/meta/start") {
if (!oauthConfigured()) {
return json(res, 400, { ok: false, error: "cadastre META_APP_ID e META_APP_SECRET no servidor primeiro" });
}
const businessLogin = String(process.env.META_LOGIN_MODE || "").toLowerCase() === "business";
if (businessLogin && !process.env.META_LOGIN_CONFIG_ID) {
return json(res, 503, { ok: false, error: "Login do Facebook para Empresas está selecionado, mas META_LOGIN_CONFIG_ID não está configurado. Cadastre uma configuração completa do Login para Empresas no Meta for Developers." });
}
let redirectBase;
try { redirectBase = new URL(baseUrl(req)); }
catch { return json(res, 500, { ok: false, error: "APP_BASE_URL inválida; informe a URL pública HTTPS do tracker" }); }
if (process.env.VERCEL && redirectBase.protocol !== "https:") {
return json(res, 500, { ok: false, error: "APP_BASE_URL precisa usar HTTPS em produção" });
}
const secret = stateSecret();
if (!secret) return json(res, 503, { ok: false, error: "OAuth state não pode ser assinado: falta segredo do servidor" });
const sessionMatch = String(req.headers.cookie || "").match(/(?:^|;\s*)ph_session=([^;]+)/);
const sessionCookie = sessionMatch ? decodeURIComponent(sessionMatch[1]) : "";
const dialog = new URL("https://www.facebook.com/dialog/oauth");
dialog.searchParams.set("client_id", process.env.META_APP_ID);
dialog.searchParams.set("redirect_uri", `${redirectBase.toString().replace(/\/$/, "")}/auth/meta/callback`);
dialog.searchParams.set("scope", "ads_management,ads_read,business_management");
if (businessLogin) dialog.searchParams.set("config_id", process.env.META_LOGIN_CONFIG_ID);
dialog.searchParams.set("state", signState(sessionCookie));
res.writeHead(302, { location: dialog.toString(), "cache-control": "no-store" });
return res.end();
}
if (pathname === "/api/tracking/clicks" && req.method === "GET") {
const clicks = await loadJson(clicksFile(), []);
const byCampaign = new Map();
for (const click of clicks) {
const key = click.utm_campaign || "(sem campanha)";
const row = byCampaign.get(key) || { campaign: key, clicks: 0, last_click_at: null };
row.clicks += 1;
if (!row.last_click_at || String(click.clicked_at) > row.last_click_at) row.last_click_at = click.clicked_at;
byCampaign.set(key, row);
}
return json(res, 200, {
ok: true,
total_clicks: clicks.length,
campaigns: [...byCampaign.values()].sort((a,b) => b.clicks-a.clicks),
recent: clicks.slice(-100).reverse(),
storage: kvEnabled() ? "kv" : blobEnabled() ? "blob" : "temporary",
}, { "cache-control": "no-store" });
}
if (pathname === "/api/webhook/debug" && req.method === "GET") {
if (!process.env.DASHBOARD_PASSWORD) {
return json(res, 503, { ok: false, error: "DASHBOARD_PASSWORD nao definida no servidor" }, { "cache-control": "no-store" });
}
const debug = await loadJson(webhookDebugFile(), null);
return json(res, 200, { ok: true, debug }, { "cache-control": "no-store" });
}
if (pathname === "/api/webhook/info" && req.method === "GET") {
const sales = await loadSales();
const byReceived = [...sales].sort((x, y) => String(x.received_at || x.created_at || "").localeCompare(String(y.received_at || y.created_at || "")));
const last = byReceived[byReceived.length - 1] || null;
const paid = sales.filter((s) => s.paid);
const attributed = paid.filter((s) => Boolean(s.utm_campaign || s.utm_content || s.utm_term || s.click_id));
const credentials = await loadJson(webhookCredentialsFile(), []);
const active = (Array.isArray(credentials) ? credentials : []).filter((item) => !item.revoked_at).map(({ id, name, created_at, revoked_at, last_used_at }) => ({ id, name, created_at, revoked_at, last_used_at, active: true }));
return json(res, 200, {
ok: true, configured: active.length > 0,
endpoint: `${baseUrl(req)}/api/webhook/vendas`, credentials: active,
sales_attribution: { approved_total: paid.length, approved_with_tracking_ids: attributed.length, approved_missing_tracking_ids: paid.length - attributed.length },
sales_received: sales.length, approved_received: paid.length, pending_received: sales.filter((s) => !s.paid).length,
last_received_at: last ? (last.received_at || last.created_at || null) : null,
last_sale: last ? { paid: Boolean(last.paid), status: last.status || "", product: last.product || "", value: Number(last.value) || 0, source: last.source || "", received_at: last.received_at || last.created_at || null } : null,
}, { "cache-control": "no-store" });
}
if (pathname === "/api/webhook/test" && req.method === "POST") {
if (!process.env.DASHBOARD_PASSWORD) {
return json(res, 503, { ok: false, error: "DASHBOARD_PASSWORD nao definida no servidor" });
}
if (!vapidKeys()) {
return json(res, 503, { ok: false, error: "push nao configurado: defina WEBHOOK_SECRET, DASHBOARD_PASSWORD ou META_APP_SECRET no servidor" });
}
const subscriptions = (await loadSubscriptions()).length;
const push = await sendPushToAll({
title: "🧪 Venda de teste",
body: "Teste do PH Tracker: é assim que a venda aprovada/pendente vai notificar. Não é venda real e não entra nas métricas.",
icon: "/icons/icon-v3.png",
badge: "/icons/icon-v3.png",
tag: "venda-teste",
data: { url: "/#conectar" },
}).catch((e) => ({ sent: 0, failed: 0, removed: 0, error: String(e.message || e) }));
return json(res, 200, { ok: true, test: true, subscriptions, push });
}
if (pathname === "/api/push/public-key" && req.method === "GET") {
const keys = vapidKeys();
if (!keys) {
return json(res, 503, { ok: false, error: "push nao configurado: defina WEBHOOK_SECRET, DASHBOARD_PASSWORD ou META_APP_SECRET no servidor" });
}
return json(res, 200, { ok: true, publicKey: keys.publicKey });
}
if (pathname === "/api/push/subscribe" && req.method === "POST") {
if (!vapidKeys()) {
return json(res, 503, { ok: false, error: "push nao configurado: defina WEBHOOK_SECRET, DASHBOARD_PASSWORD ou META_APP_SECRET no servidor" });
}
let body;
try { body = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
const sub = body.subscription || body;
if (!sub || typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://") ||
!sub.keys || typeof sub.keys.p256dh !== "string" || typeof sub.keys.auth !== "string") {
return json(res, 400, { ok: false, error: "subscription invalida" });
}
const subs = await loadSubscriptions();
const idx = subs.findIndex((x) => x.endpoint === sub.endpoint);
const deviceId = String(body.device_id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
const userAgent = String(req.headers["user-agent"] || "").slice(0, 300);
const clean = {
endpoint: sub.endpoint,
expirationTime: sub.expirationTime ?? null,
keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
device_id: deviceId,
user_agent: userAgent,
origin: String(body.origin || "").slice(0, 120),
standalone: body.standalone === true,
prefs: normalizePrefs(body.prefs || sub.prefs, idx >= 0 ? subs[idx].prefs : undefined),
subscribed_at: idx >= 0 ? (subs[idx].subscribed_at || new Date().toISOString()) : new Date().toISOString(),
updated_at: new Date().toISOString(),
};
const kept = subs.filter((x) => x.endpoint !== clean.endpoint &&
subscriptionDeviceKey(x) !== subscriptionDeviceKey(clean) &&
(x.device_id || x.user_agent));
const removedDuplicates = subs.length - kept.length - (idx >= 0 ? 1 : 0);
kept.push(clean);
await saveJson(subscriptionsFile(), kept);
return json(res, 200, { ok: true, subscriptions: kept.length, removed_duplicates: Math.max(0, removedDuplicates), prefs: clean.prefs });
}
if (pathname === "/api/push/preferences" && req.method === "POST") {
let body;
try { body = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
if (!body || typeof body.endpoint !== "string" || !body.endpoint) {
return json(res, 400, { ok: false, error: "endpoint obrigatorio" });
}
const subs = await loadSubscriptions();
const idx = subs.findIndex((x) => x.endpoint === body.endpoint);
if (idx < 0) return json(res, 404, { ok: false, error: "aparelho nao inscrito; ative as notificacoes de novo" });
subs[idx] = { ...subs[idx], prefs: normalizePrefs(body.prefs, subs[idx].prefs), updated_at: new Date().toISOString() };
await saveJson(subscriptionsFile(), subs);
return json(res, 200, { ok: true, prefs: subs[idx].prefs });
}
if (pathname === "/api/push/unsubscribe" && req.method === "POST") {
let body;
try { body = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
if (!body || typeof body.endpoint !== "string" || !body.endpoint) {
return json(res, 400, { ok: false, error: "endpoint obrigatorio" });
}
const subs = await loadSubscriptions();
const remaining = subs.filter((x) => x.endpoint !== body.endpoint);
await saveJson(subscriptionsFile(), remaining);
return json(res, 200, { ok: true, removed: subs.length - remaining.length, subscriptions: remaining.length });
}
if (pathname === "/api/push/test" && req.method === "POST") {
if (!vapidKeys()) {
return json(res, 503, { ok: false, error: "push nao configurado: defina WEBHOOK_SECRET, DASHBOARD_PASSWORD ou META_APP_SECRET no servidor" });
}
let testBody = {};
try { testBody = JSON.parse(await readBody(req) || "{}"); } catch { testBody = {}; }
const onlyEndpoint = typeof testBody.endpoint === "string" && testBody.endpoint ? testBody.endpoint : null;
const push = await sendPushToAll({
title: "🔔 PH Tracker",
body: "Notificação de teste: está tudo funcionando neste aparelho.",
icon: "/icons/icon-v3.png",
badge: "/icons/icon-v3.png",
tag: "ph-tracker-teste",
data: { url: "/#notificacoes" },
}, onlyEndpoint ? (prefs, sub) => sub.endpoint === onlyEndpoint : undefined)
.catch((e) => ({ sent: 0, failed: 0, removed: 0, error: String(e.message || e) }));
return json(res, 200, { ok: true, push });
}
if (pathname === "/api/connections") {
const connections = await loadConnections();
return json(res, 200, {
oauth_configured: oauthConfigured(),
connections: connections.map((c) => ({
user_id: String(c.user_id || ""), name: c.name, connected_at: c.connected_at,
accounts: (c.accounts || []).map((a) => ({ id: a.id, name: a.name, business_id: a.business_id || "", business_name: a.business_name || "" })),
account_errors: (c.account_errors || []).map((e) => ({ source: String(e.source || "Meta").slice(0, 80), error: String(e.error || "").slice(0, 240) })),
})),
});
}
if (pathname === "/api/pixels" && req.method === "GET") {
const sources = await metaSources();
if (!sources.length) {
return json(res, 200, { ok: true, connected: false, pixels: [], errors: [], aviso: "Nenhum Facebook conectado ainda. Conecte na aba Conectar para listar os pixels das contas." });
}
const byId = new Map(), errors = [];
await Promise.all(sources.flatMap((source) => source.accounts.map(async (account) => {
try {
const rows = await graphPaged(`/${account.id}/adspixels`, {
fields: "id,name,creation_time,last_fired_time", limit: "200", access_token: source.token,
});
for (const px of rows) {
if (!px.id) continue;
const cur = byId.get(String(px.id));
const entry = {
id: String(px.id), name: px.name || "Pixel " + px.id,
creation_time: px.creation_time || null, last_fired_time: px.last_fired_time || null,
account_id: account.id, account_name: account.name || account.id,
business_name: account.business_name || "",
accounts: [{ id: account.id, name: account.name || account.id }],
};
if (!cur) byId.set(entry.id, entry);
else {
if (!cur.accounts.some((a) => a.id === account.id)) cur.accounts.push({ id: account.id, name: account.name || account.id });
if (!cur.last_fired_time && entry.last_fired_time) cur.last_fired_time = entry.last_fired_time;
}
}
} catch (e) {
errors.push({ account: account.id, account_name: account.name || account.id, error: e.message });
}
})));
const pixels = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
return json(res, 200, { ok: true, connected: true, pixels, errors });
}
if (pathname === "/api/integrations/webhook-credentials" && req.method === "GET") {
const credentials = await loadJson(webhookCredentialsFile(), []);
const rows = Array.isArray(credentials) ? credentials : [];
return json(res, 200, { ok: true, credentials: rows.map(({ id, name, created_at, revoked_at, last_used_at }) => ({ id, name, created_at, revoked_at, last_used_at, active: !revoked_at })), endpoint: `${baseUrl(req)}/api/webhook/vendas` }, { "cache-control": "no-store" });
}
if (pathname === "/api/integrations/webhook-credentials" && req.method === "POST") {
let body;
try { body = JSON.parse(await readBody(req) || "{}"); } catch { return json(res, 400, { ok: false, error: "JSON inválido" }); }
const action = String(body.action || "");
const credentialsFile = webhookCredentialsFile();
let credentials = await loadJson(credentialsFile, []);
if (!Array.isArray(credentials)) credentials = [];
if (action === "create") {
if (!storeSecret()) return json(res, 503, { ok: false, error: "Armazenamento criptografado não está configurado; a chave não foi criada." });
const label = String(body.name || "Gateway principal").trim().slice(0, 60) || "Gateway principal";
if (credentials.length >= 10) return json(res, 409, { ok: false, error: "Limite de 10 credenciais atingido. Revogue uma credencial antiga primeiro." });
const secret = randomBytes(32).toString("base64url");
const id = randomBytes(9).toString("base64url");
const digest = createHmac("sha256", storeSecret()).update(secret).digest("hex");
const credential = { id, name: label, digest, created_at: new Date().toISOString(), revoked_at: null, last_used_at: null };
credentials.push(credential);
await saveJson(credentialsFile, credentials);
const endpoint = new URL(`${baseUrl(req)}/api/webhook/vendas`);
endpoint.searchParams.set("credential_id", id);
endpoint.searchParams.set("secret", secret);
return json(res, 201, { ok: true, credential: { id, name: label, secret, created_at: credential.created_at }, endpoint: endpoint.toString() }, { "cache-control": "no-store" });
}
if (action === "delete") {
const id = String(body.id || "");
const index = credentials.findIndex((item) => item.id === id && Boolean(item.revoked_at));
if (index < 0) return json(res, 404, { ok: false, error: "Apenas credenciais revogadas podem ser excluídas." });
credentials.splice(index, 1);
await saveJson(credentialsFile, credentials);
return json(res, 200, { ok: true, deleted: true });
}
if (action === "revoke") {
const id = String(body.id || "");
let removed = false;
credentials = credentials.map((item) => {
if (item.id !== id || item.revoked_at) return item;
removed = true;
return { ...item, revoked_at: new Date().toISOString() };
});
if (!removed) return json(res, 404, { ok: false, error: "Credencial não encontrada ou já revogada." });
await saveJson(credentialsFile, credentials);
return json(res, 200, { ok: true, revoked: true });
}
if (action !== "list") return json(res, 400, { ok: false, error: "Ação inválida." });
return json(res, 200, { ok: true, credentials: credentials.map(({ id, name, created_at, revoked_at, last_used_at }) => ({ id, name, created_at, revoked_at, last_used_at, active: !revoked_at })), endpoint: `${baseUrl(req)}/api/webhook/vendas` }, { "cache-control": "no-store" });
}
if (pathname === "/api/connections/disconnect" && req.method === "POST") {
let body;
try { body = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
const userId = String(body.user_id || "");
if (!userId) return json(res, 400, { ok: false, error: "user_id obrigatorio" });
const connections = await loadConnections();
const remaining = connections.filter((c) => String(c.user_id || "") !== userId);
if (remaining.length === connections.length) {
return json(res, 404, { ok: false, error: "login nao encontrado" });
}
await saveJson(connectionsFile(), remaining);
clearEntitiesCache();
return json(res, 200, { ok: true, removed: connections.length - remaining.length, connections: remaining.length });
}
if (pathname === "/api/metrics") {
const preset = PRESETS.has(url.searchParams.get("preset")) ? url.searchParams.get("preset") : "today";
const level = ["campaign", "adset", "ad"].includes(url.searchParams.get("level")) ? url.searchParams.get("level") : "campaign";
const since = url.searchParams.get("since"), until = url.searchParams.get("until");
const range = /^\d{4}-\d{2}-\d{2}$/.test(since || "") && /^\d{4}-\d{2}-\d{2}$/.test(until || "")
? { since, until } : null;
const [meta, sales, connections] = await Promise.all([
fetchMetaEntities(preset, level, range, url.searchParams.get("fresh") === "1"), loadSales(), loadConnections(),
]);
const sources = await metaSources();
const cacheFile = adCampaignCacheFile();
const cache = await loadJson(cacheFile, {});
let cacheChanged = false;
for (const sale of sales) {
if (!sale.ad_id || sale.utm_campaign) continue;
if (!cache[sale.ad_id] && sources.length) {
try {
const ad = await graph(`/${sale.ad_id}`, {
fields: "campaign_id", access_token: sources[0].token,
});
if (ad.campaign_id) { cache[sale.ad_id] = ad.campaign_id; cacheChanged = true; }
} catch {  }
}
if (cache[sale.ad_id]) sale.utm_campaign = cache[sale.ad_id];
}
if (cacheChanged) await saveJson(cacheFile, cache);
const periodSales = salesForPeriod(sales, preset, range);
const { campaigns, totals } = aggregate(meta.campaigns, periodSales);
let spendAlerts = null;
if (preset === "today" && !range) {
const campaignRows = level === "campaign" ? campaigns
: aggregate((await fetchMetaEntities("today", "campaign")).campaigns, periodSales).campaigns;
spendAlerts = await checkSpendAlerts(campaignRows);
}
return json(res, 200, {
preset,
meta_configured: meta.configured,
oauth_configured: oauthConfigured(),
connected_accounts: connections.flatMap((c) => c.accounts.map((a) => a.name || a.id)),
accounts_detail: mergeAccounts(connections.map((c) =>
c.accounts.map((a) => ({ id: a.id, name: a.name || a.id, business_name: a.business_name || "" })))),
accounts: meta.accounts,
errors: meta.errors || [],
campaigns,
level,
series: meta.series || [],
hourly: preset === "today" && !range ? hourlyWithWebhook(meta.hourly || [], sales) : [],
hourly_error: meta.hourly_error || null,
spend_alerts: spendAlerts,
recent_sales: sales.slice(-30).reverse(),
totals,
sales_stored: sales.length,
generated_at: new Date().toISOString(),
});
}
if (pathname === "/api/manage" && req.method === "POST") {
let body;
try { body = JSON.parse(await readBody(req) || "{}"); }
catch { return json(res, 400, { ok: false, error: "JSON invalido" }); }
const { account_id, entity_id, action, daily_budget } = body;
if (!/^act_\d+$/.test(account_id || "") || !/^\d+$/.test(entity_id || "")) {
return json(res, 400, { ok: false, error: "conta ou entidade invalida" });
}
let params;
try { params = buildManageParams(action, daily_budget); }
catch (e) { return json(res, 400, { ok: false, error: e.message }); }
const source = (await metaSources()).find((src) => src.accounts.some((a) => a.id === account_id));
if (!source) return json(res, 404, { ok: false, error: "conta nao conectada neste painel" });
const form = new URLSearchParams({ ...params, access_token: source.token });
try {
const r = await fetch(`https://graph.facebook.com/${apiVersion()}/${entity_id}`, {
method: "POST", body: form,
});
const data = await r.json();
if (!r.ok || data.error) {
return json(res, 502, { ok: false, error: data.error?.message || `HTTP ${r.status}` });
}
const auditFile = auditFile();
const audit = await loadJson(auditFile, []);
audit.push({ at: new Date().toISOString(), account_id, entity_id, action, daily_budget: daily_budget ?? null });
await saveJson(auditFile, audit.slice(-500));
return json(res, 200, { ok: true, action, entity_id });
} catch (e) {
return json(res, 502, { ok: false, error: String(e.message || e) });
}
}
if (pathname === "/api/sales/cleanup" && req.method === "POST") {
const sales = await loadSales();
const remaining = sales.filter((sale) => (sale.paid || Number(sale.value) > 0) && !(Number(sale.value) === 10 && (!sale.product || sale.product === "Venda")) && !/^TESTE-/i.test(String(sale.id || "")));
const removed = sales.length - remaining.length;
if (removed) await saveJson(salesFile(), remaining);
return json(res, 200, { ok: true, removed, sales: remaining.length });
}
if (pathname === "/api/sales") {
const sales = await loadSales();
return json(res, 200, { sales: sales.slice(-300).reverse() });
}
if (pathname === "/" || pathname === "/index.html") {
const gz = path.join(root, "views", "index.html.gz");
const file = path.join(root, "views", "index.html");
if (existsSync(file)) {
res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
return res.end(readFileSync(file));
}
if (existsSync(gz)) {
res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
return res.end(gunzipSync(readFileSync(gz)));
}
}
return json(res, 404, { ok: false, error: "nao encontrado" });
}
