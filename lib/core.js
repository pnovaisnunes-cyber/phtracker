import { createHash } from "node:crypto";
const PAID = new Set([
"paid", "approved", "aprovado", "aprovada", "pago", "completed",
"complete", "confirmed", "confirmado", "success", "succeeded",
"pagamento_confirmado", "pagamento_extra", "agendado", "scheduled",
]);
const PENDING_HINTS = ["pending", "pendente", "aguardando", "waiting", "created", "gerado", "boleto", "unpaid", "nao_pago", "não_pago", "processing", "processando", "iniciado", "started", "entregue", "delivered", "inadimplente", "postado", "transito", "trânsito", "retirada", "acordo"];
const PAID_HINTS = ["approved", "aprovad", "paid", "pago", "confirmed", "confirmad", "completed", "succeeded", "success", "pagamento_confirmado", "pagamento_extra", "agendado", "scheduled"];
const REFUNDED_HINTS = ["refunded", "refund", "estornado", "estornada", "reembolsado", "reembolsada", "chargeback"];
export function isPaidStatus(status) {
if (!status) return true;
const norm = String(status).trim().toLowerCase();
if (REFUNDED_HINTS.some((h) => norm.includes(h))) return false;
if (PAID.has(norm)) return true;
if (PENDING_HINTS.some((h) => norm.includes(h))) return false;
if (PAID_HINTS.some((h) => norm.includes(h))) return true;
return false;
}
function pick(obj, paths) {
for (const p of paths) {
let cur = obj;
for (const key of p.split(".")) {
if (cur == null || typeof cur !== "object") { cur = undefined; break; }
cur = cur[key];
}
if (cur !== undefined && cur !== null && cur !== "") return cur;
}
return undefined;
}
function pickString(obj, paths) {
const v = pick(obj, paths);
return typeof v === "string" || typeof v === "number" ? String(v) : "";
}
function toNumber(v) {
if (v == null) return 0;
if (typeof v === "object") return toNumber(pick(v, ["amount", "value", "total", "price", "valor"]));
if (typeof v === "number") return v;
const s = String(v).replace(/[^\d,.-]/g, "");
const n = s.includes(",")
? Number(s.replace(/\./g, "").replace(",", "."))
: Number(s);
return Number.isFinite(n) ? n : 0;
}
const VALUE_PATHS = [
"amount_total", "total_amount", "gross_amount", "amount", "total", "value", "valor", "price", "preco", "price_value",
"payment.amount", "payment.total", "payment.value", "payment.amount_total",
"transaction.amount", "transaction.total", "transaction.value",
"order.total", "order.amount", "order.value", "order.amount_total",
"checkout.amount", "checkout.total", "checkout.value",
"sale.amount", "sale.total", "sale.value", "venda.valor", "venda.total", "venda.amount",
"purchase.price.value", "purchase.price", "purchase.total", "purchase.amount", "purchase.value",
"data.amount_total", "data.total_amount", "data.gross_amount", "data.amount", "data.total", "data.value", "data.valor", "data.price", "data.price_value",
"data.order.total", "data.order.amount", "data.order.value",
"data.payment.amount", "data.payment.total", "data.transaction.amount", "data.transaction.total",
"data.checkout.amount", "data.checkout.total", "data.sale.amount", "data.sale.total", "data.venda.valor", "data.venda.total",
"data.purchase.price.value", "data.purchase.price", "data.purchase.total", "data.purchase.amount",
"product.price", "data.product.price", "offer.price", "data.offer.price", "commission.value",
"items.0.price", "items.0.amount", "items.0.value", "items.0.total",
"products.0.price", "products.0.amount", "products.0.value", "products.0.total",
"data.items.0.price", "data.items.0.amount", "data.products.0.price", "data.products.0.amount",
"order.items.0.price", "order.items.0.amount", "checkout.items.0.price", "checkout.items.0.amount",
];
const CENTS_PATHS = [
"value_cents", "amount_cents", "total_cents", "price_cents", "amount_total_cents",
"payment.amount_cents", "transaction.amount_cents", "order.total_cents", "checkout.amount_cents", "sale.amount_cents",
"data.value_cents", "data.amount_cents", "data.total_cents", "data.price_cents",
"data.payment.amount_cents", "data.order.total_cents", "data.checkout.amount_cents",
"items.0.price_cents", "items.0.amount_cents", "products.0.price_cents", "data.items.0.price_cents",
];
function parseTracking(value, depth = 0) {
if (!value || depth > 3) return {};
if (typeof value === "object" && !Array.isArray(value)) return value;
if (typeof value !== "string") return {};
let s = value.trim();
if (!s) return {};
try { return parseTracking(JSON.parse(s), depth + 1); } catch {}
try { const d = decodeURIComponent(s); if (d !== s) return parseTracking(d, depth + 1); } catch {}
const q = s.includes("?") ? s.slice(s.indexOf("?") + 1) : s;
try { return Object.fromEntries(new URLSearchParams(q)); } catch { return {}; }
}
export function mergeSaleUpdate(previous, incoming) {
if (!previous) return { ...incoming };
const merged = { ...previous, ...incoming };
for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "click_id", "ad_id", "operation_name", "product", "source"]) {
if (incoming[key] == null || incoming[key] === "") merged[key] = previous[key] || "";
}
merged.paid = Boolean(previous.paid || incoming.paid);
if (previous.paid && !isPaidStatus(incoming.status)) merged.status = previous.status;
return merged;
}
export function normalizeSale(payload, now = new Date()) {
const p = payload && typeof payload === "object" ? payload : {};
const eventName = pickString(p, ["event", "event_type", "data.event", "data.event_type"]);
const stableChargeId = /^charge\.(?:created|paid|failed|refunded)$/i.test(eventName)
? pick(p, ["data.charge.id", "data.id"])
: undefined;
const id = stableChargeId ?? pick(p, [
"id", "transaction_id", "transacao_id", "order_id", "pedido_id", "sale_id", "venda_id",
"checkout_id", "payment_id", "external_id", "reference", "order_code", "code",
"data.id", "data.transaction_id", "data.order_id", "data.sale_id",
"data.charge.id",
"order.id", "transaction.id", "payment.id", "sale.id", "venda.id", "checkout.id",
"data.order.id", "data.transaction.id", "data.payment.id", "data.sale.id", "data.checkout.id",
"purchase.transaction", "data.purchase.transaction",
]);
const status = pick(p, [
"status", "payment_status", "order_status", "transaction_status", "situacao",
"payment.status", "order.status", "transaction.status", "sale.status", "venda.status", "checkout.status",
"data.status", "data.payment_status", "data.order_status", "data.transaction_status",
"data.payment.status", "data.order.status", "data.transaction.status", "data.sale.status", "data.checkout.status",
"data.charge.status",
"purchase.status", "data.purchase.status", "event", "evento", "event_type", "data.event", "data.event_type",
]);
let value = toNumber(pick(p, VALUE_PATHS));
const fee = toNumber(pick(p, ["data.charge.fee"]));
const netAmount = toNumber(pick(p, ["data.charge.net_amount"]));
if (!value) value = toNumber(pick(p, ["data.charge.amount"]));
// GhostSwap's documented charge.amount is gross revenue; fee/net_amount are
// separate accounting fields. Reconstruct gross only when amount is absent.
if (!value && netAmount && fee) value = Math.round((netAmount + fee) * 100) / 100;
const isZuck = /zuck\s*pay/i.test(JSON.stringify([pickString(p, ["platform", "source", "gateway", "provider"]), pickString(p, ["event", "type"])]));
if (isZuck && value) {
const net = toNumber(pick(p, ["transaction.amount", "data.transaction.amount"]));
const tax = toNumber(pick(p, ["transaction.tax", "data.transaction.tax", "tax", "data.tax"]));
if (net && tax) {
value = Math.round((net + tax) * 100) / 100;
} else {
const estimate = (value + 1.39) / 0.9701;
const matches = [];
for (let cents = Math.floor(estimate * 100) - 5; cents <= Math.ceil(estimate * 100) + 5; cents += 1) {
const gross = cents / 100;
const fee = Math.round((gross * 0.0299 + 1.39) * 100) / 100;
if (Math.abs(gross - fee - value) < 0.005) matches.push(gross);
}
const best = matches.find((gross) => Math.round(gross * 100) % 100 === 90)
?? matches.sort((a, b) => Math.abs(a - estimate) - Math.abs(b - estimate))[0]
?? estimate;
value = Math.round(best * 100) / 100;
}
}
if (!value) {
const cents = toNumber(pick(p, CENTS_PATHS));
if (cents) value = cents / 100;
}
const rawTracking = pick(p, [
"tracking_params", "transaction.tracking_params", "data.tracking_params",
"data.transaction.tracking_params", "order.tracking_params", "checkout.tracking_params",
"tracking", "data.tracking", "utms", "data.utms", "data.utm",
]);
const trackingObj = Array.isArray(rawTracking)
	? Object.fromEntries(rawTracking.filter((x) => x && x.key).map((x) => [String(x.key).replace(/^utm_/, ""), x.value]))
	: parseTracking(rawTracking);
const utm = (name) => {
const short = name.replace(/^utm_/, "");
const v = trackingObj[name] ?? trackingObj[short] ?? pick(p, [
name, `utm.${name}`, `utms.${name}`, `tracking.${name}`, `metadata.${name}`,
`data.${name}`, `data.utm.${name}`, `data.utm.${short}`, `data.tracking.${name}`, `data.metadata.${name}`,
`order.${name}`, `checkout.${name}`, `src.${name}`,
`transaction.${name}`, `data.transaction.${name}`,
]);
return v != null && typeof v !== "object" ? String(v) : v;
};
const saleStatus = pickString(p, ["data.charge.status"]);
const operationName = pickString(p, [
"operation_name", "operation.name", "operacao", "operação", "operacao_nome", "nome_operacao", "nome_da_operacao", "nome_da_operação", "attendant_name", "attendant.name", "seller_name", "seller.name", "agent_name", "agent.name", "operator_name", "operator.name", "data.operation_name", "data.operation.name", "data.operacao", "data.operação", "data.operacao_nome", "data.nome_operacao", "data.nome_da_operacao", "data.nome_da_operação", "data.attendant_name", "data.attendant.name", "data.seller_name", "data.seller.name", "data.agent_name", "data.agent.name", "data.operator_name", "data.operator.name", "metadata.operation_name", "metadata.operation.name", "metadata.operacao", "metadata.nome_operacao",
]);
return {
id: id != null && typeof id !== "object" ? String(id) : `sale-${createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 24)}`,
operation_name: operationName,
product: pickString(p, [
"product_name", "produto_nome", "offer_name", "item_name", "product_title", "description", "descricao", "title",
"product.name", "product.title", "produto.nome", "produto.titulo",
"checkout.product_name", "checkout.product.name", "checkout.product.title", "checkout.offer_name",
"data.product_name", "data.offer_name", "data.item_name", "data.product.name", "data.product.title", "data.produto.nome",
"items.0.name", "items.0.title", "items.0.product_name", "products.0.name", "products.0.title", "products.0.product_name",
"data.items.0.name", "data.items.0.title", "data.products.0.name", "data.products.0.title",
"order.items.0.name", "order.items.0.title", "checkout.items.0.name", "checkout.items.0.title",
"offer.name", "offer.title", "data.offer.name", "data.offer.title", "plan.name", "data.plan.name",
"order.product_name", "order.product.name", "order.description", "checkout.description", "sale.product_name", "sale.description", "venda.produto", "venda.product_name", "data.description",
"transaction.descricao", "transaction.description", "product", "produto", "data.product",
]),
source: (() => {
const raw = pickString(p, ["source", "origem", "channel", "canal", "platform", "plataforma", "gateway", "provider", "processor", "company", "merchant", "data.source", "data.platform", "data.gateway", "data.provider", "data.charge.source"]);
const hint = [raw, pickString(p, ["event", "event_type", "type", "data.event", "data.type", "checkout.platform", "payment.gateway", "payment.provider"])].join(" ");
return /zuck\s*pay/i.test(hint) ? "ZuckPay" : /ghost\s*swap/i.test(hint) || /^charge\.(?:created|paid|failed|refunded)$/i.test(eventName) ? "GhostSwap" : /skale/i.test(hint) ? "SkaleTracking" : raw;
})(),
ad_id: pickString(p, ["ad_id", "source_id", "referral.source_id", "data.ad_id", "data.utm.ad_id"]),
click_id: pickString(p, ["ph_click_id", "click_id", "tracking.ph_click_id", "tracking.click_id", "data.ph_click_id", "data.click_id", "transaction.ph_click_id", "transaction.click_id", "data.transaction.ph_click_id", "data.ph_click_id"]),
value,
status: saleStatus || (status != null && typeof status !== "object" ? String(status) : eventName),
paid: isPaidStatus(saleStatus || status || eventName),
utm_campaign: String(utm("utm_campaign") ?? pickString(p, ["origem", "origin", "lead_code", "codigo_lead", "campaign_id", "data.origem", "order.origem", "data.lead_code"]) ?? ""),
utm_content: String(utm("utm_content") ?? ""),
utm_term: String(utm("utm_term") ?? ""),
utm_source: String(utm("utm_source") ?? ""),
utm_medium: String(utm("utm_medium") ?? ""),
created_at: pickString(p, ["created_at", "date", "data_criacao", "purchase.approved_date", "data.created_at", "order.created_at", "data.charge.paid_at", "data.charge.created_at"]) || now.toISOString(),
received_at: now.toISOString(),
};
}
const MONEY_KEY = /(valor|amount|price|total|preco|preço|value|cents|quantity|quantidade|tax|fee|commission|balance|descricao|tracking)/i;
export function payloadStructure(value, key = "", depth = 0) {
if (value === null || value === undefined) return { type: "null" };
if (Array.isArray(value)) {
return { type: "array", length: value.length, items: value.length && depth < 8 ? payloadStructure(value[0], key, depth + 1) : null };
}
if (typeof value === "object") {
if (depth >= 8) return { type: "object", truncated: true };
const out = {};
const allowed = new Set([
"event", "event_type", "type", "id", "status", "currency", "source", "created_at", "paid_at", "refunded_at",
"amount", "amount_total", "total", "value", "price", "fee", "net_amount", "tax", "commission", "balance",
"utm", "utms", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "sck",
"external_id", "checkout_link_id", "tracking", "tracking_params", "items", "products", "product", "name", "title", "data",
"customer", "payer", "email", "phone", "document", "address", "pix", "copy_paste", "qr_code",
]);
const safeKey = (key) => allowed.has(key) ? key : "other";
for (const k of Object.keys(value).slice(0, 100)) {
const outKey = safeKey(k);
const childValue = value[k];
if (outKey === "other" && childValue && typeof childValue === "object") continue;
if (outKey === "other" && typeof childValue === "string" && childValue.length > 100) continue;
const item = payloadStructure(childValue, outKey, depth + 1);
out[outKey] = item;
}
return out;
}
if (typeof value === "number") {
return MONEY_KEY.test(key) && Number.isFinite(value) ? { type: "number", value } : { type: "number" };
}
// Diagnostics report presence and type, never free-text values (which may
// include PII, Pix payloads, tokens, URLs, or arbitrary provider metadata).
return { type: typeof value };
}
function purchaseCount(actions = []) {
const types = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
for (const t of types) {
const found = actions.find((a) => a.action_type === t);
if (found) return Number(found.value) || 0;
}
return 0;
}
function purchaseValue(values = []) {
const types = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"];
for (const t of types) {
const found = values.find((a) => a.action_type === t);
if (found) return Number(found.value) || 0;
}
return 0;
}
export function normalizeCampaign(row, accountId) {
const spend = Number(row.spend) || 0;
const clicks = Number(row.clicks) || 0;
const impressions = Number(row.impressions) || 0;
return {
account_id: accountId,
campaign_id: String(row.campaign_id ?? ""),
campaign_name: String(row.campaign_name ?? "(sem nome)"),
spend,
impressions,
clicks,
reach: Number(row.reach) || 0,
ctr: Number(row.ctr) || (impressions ? (clicks / impressions) * 100 : 0),
cpc: Number(row.cpc) || (clicks ? spend / clicks : 0),
cpm: Number(row.cpm) || (impressions ? (spend / impressions) * 1000 : 0),
pixel_purchases: purchaseCount(row.actions),
pixel_revenue: purchaseValue(row.action_values),
};
}
export function aggregate(campaigns, sales) {
const paidSales = sales.filter((s) => s.paid);
// Casa cada venda na linha mais especifica possivel: anuncio (utm_content)
// > conjunto (utm_term) > campanha (utm_campaign). Sem chave fina, so
// credita conjunto/anuncio se houver uma unica linha daquela campanha,
// para nao jogar a venda numa linha qualquer.
const matchedByRow = campaigns.map(() => ({ count: 0, revenue: 0 }));
const matchedSales = new Set();
const tokens = (value) => String(value || "").split("|").map((part) => part.trim()).filter(Boolean);
const hasToken = (value, expected) => tokens(value).includes(String(expected || "").trim());
const uniqueCandidate = (pred) => {
const idxs = campaigns.map((c, i) => (pred(c) ? i : -1)).filter((i) => i >= 0);
return idxs.length === 1 ? idxs[0] : -1;
};
for (const s of paidSales) {
const content = tokens(s.utm_content), term = tokens(s.utm_term), campaign = tokens(s.utm_campaign);
let idx = -1;
// Prefer all supplied identifiers together so a duplicated ad/set name can be
// disambiguated by its campaign. Name|ID presets are treated as alternatives.
const constraints = [];
if (content.length) constraints.push((c) => content.some((v) => v === String(c.entity_id || "") || v === String(c.ad_id || "") || v === String(c.entity_name || "") || v === String(c.ad_name || "")));
if (term.length) constraints.push((c) => term.some((v) => v === String(c.adset_id || "") || v === String(c.adset_name || "") || (c.adset_id && !c.ad_id && v === String(c.entity_id || ""))));
if (campaign.length) constraints.push((c) => campaign.some((v) => v === String(c.campaign_id || "") || v === String(c.campaign_name || "") || (!c.adset_id && !c.ad_id && (v === String(c.entity_id || "") || v === String(c.entity_name || "")))));
for (let size = constraints.length; size > 0 && idx < 0; size--) {
const subsets = [];
const collect = (start, chosen) => {
if (chosen.length === size) { subsets.push(chosen); return; }
for (let i = start; i <= constraints.length - (size - chosen.length); i++) collect(i + 1, [...chosen, constraints[i]]);
};
collect(0, []);
for (const subset of subsets) {
const candidate = uniqueCandidate((c) => subset.every((match) => match(c)));
if (candidate >= 0) { idx = candidate; break; }
}
}
if (idx >= 0) {
matchedByRow[idx].count += 1;
matchedByRow[idx].revenue += s.value;
matchedSales.add(s);
}
}
const rows = campaigns.map((c, i) => {
const matched = matchedByRow[i];
const revenue = matched.revenue || (paidSales.length ? 0 : c.pixel_revenue || 0);
const salesCount = matched.count || (paidSales.length ? 0 : c.pixel_purchases || 0);
return {
...c,
sales: salesCount,
revenue,
profit: revenue - c.spend,
roas: c.spend > 0 ? revenue / c.spend : 0,
cpa: salesCount > 0 ? c.spend / salesCount : 0,
sales_source: matched.count ? "webhook" : c.pixel_purchases ? "pixel" : "nenhuma",
};
});
const totals = rows.reduce(
(acc, r) => ({
spend: acc.spend + r.spend,
impressions: acc.impressions + r.impressions,
clicks: acc.clicks + r.clicks,
sales: acc.sales + r.sales,
revenue: acc.revenue + r.revenue,
reach: acc.reach + (r.reach||0),
link_clicks: acc.link_clicks + (r.link_clicks||0),
landing_page_views: acc.landing_page_views + (r.landing_page_views||0),
add_to_cart: acc.add_to_cart + (r.add_to_cart||0),
initiate_checkout: acc.initiate_checkout + (r.initiate_checkout||0),
leads: acc.leads + (r.leads||0),
conversations: acc.conversations + (r.conversations||0),
}),
{ spend: 0, impressions: 0, clicks: 0, sales: 0, revenue: 0, reach:0, link_clicks:0, landing_page_views:0, add_to_cart:0, initiate_checkout:0, leads:0, conversations:0 }
);
const matchedRevenue = rows.reduce((a, r) => a + (r.sales_source === "webhook" ? r.revenue : 0), 0);
const webhookRevenue = paidSales.reduce((a, s) => a + s.value, 0);
const unmatchedRevenue = Math.max(0, webhookRevenue - matchedRevenue);
const unmatchedSales = paidSales.filter((s) => !matchedSales.has(s)).length;
const revenue = totals.revenue + unmatchedRevenue;
const salesCount = totals.sales + unmatchedSales;
return {
campaigns: rows.sort((a, b) => b.spend - a.spend),
totals: {
...totals,
revenue,
sales: salesCount,
profit: revenue - totals.spend,
roas: totals.spend > 0 ? revenue / totals.spend : 0,
cpa: salesCount > 0 ? totals.spend / salesCount : 0,
ctr: totals.impressions ? (totals.clicks / totals.impressions) * 100 : 0,
cpc: totals.clicks ? totals.spend / totals.clicks : 0,
cpm: totals.impressions ? (totals.spend / totals.impressions) * 1000 : 0,
x1_sales: paidSales.filter((x) => x.source === "whatsapp_x1").length,
x1_revenue: paidSales.filter((x) => x.source === "whatsapp_x1").reduce((a, x) => a + x.value, 0),
orders_generated: Math.max(sales.length, salesCount),
pending_orders: sales.filter((x) => !x.paid).length,
unmatched_sales: unmatchedSales,
unmatched_revenue: unmatchedRevenue,
},
};
}
export function dedupeSources(sources) {
const seen = new Set();
return sources
.map((s) => ({
...s,
accounts: s.accounts.filter((a) => {
if (seen.has(a.id)) return false;
seen.add(a.id);
return true;
}),
}))
.filter((s) => s.accounts.length > 0);
}
export function mergeAccounts(lists) {
const byId = new Map();
for (const list of lists || []) {
for (const a of list || []) {
if (!a || !a.id) continue;
const prev = byId.get(a.id);
if (!prev) {
byId.set(a.id, { business_id: "", business_name: "", ...a, name: a.name || a.id });
continue;
}
byId.set(a.id, {
...prev, ...a,
name: a.name || prev.name || a.id,
business_name: a.business_name || prev.business_name || "",
business_id: a.business_id || prev.business_id || "",
});
}
}
return [...byId.values()];
}
export function mergeCampaigns(insightRows, objects, account) {
const byId = new Map();
for (const o of objects || []) {
if (!o || !o.id) continue;
byId.set(String(o.id), {
account_id: account.id,
account_name: account.name || account.id,
business_name: account.business_name || "",
campaign_id: String(o.id),
campaign_name: String(o.name ?? "(sem nome)"),
spend: 0, impressions: 0, clicks: 0, reach: 0,
ctr: 0, cpc: 0, cpm: 0, pixel_purchases: 0, pixel_revenue: 0,
status: o.status || "",
effective_status: o.effective_status || "",
daily_budget: o.daily_budget ? Number(o.daily_budget) / 100 : 0,
lifetime_budget: o.lifetime_budget ? Number(o.lifetime_budget) / 100 : 0,
has_delivery: false,
});
}
for (const row of insightRows || []) {
const prev = byId.get(row.campaign_id);
byId.set(row.campaign_id, {
...(prev || {}),
...row,
account_name: account.name || account.id,
business_name: account.business_name || "",
campaign_name: row.campaign_name && row.campaign_name !== "(sem nome)"
? row.campaign_name : (prev?.campaign_name || row.campaign_name),
status: prev?.status || "",
effective_status: prev?.effective_status || "",
daily_budget: prev?.daily_budget || 0,
lifetime_budget: prev?.lifetime_budget || 0,
has_delivery: row.spend > 0 || row.impressions > 0 || row.clicks > 0,
});
}
return [...byId.values()];
}
export function buildManageParams(action, dailyBudget) {
if (action === "pause") return { status: "PAUSED" };
if (action === "activate") return { status: "ACTIVE" };
if (action === "set_daily_budget") {
const value = Number(dailyBudget);
if (!Number.isFinite(value) || value <= 0) {
throw new Error("orcamento diario invalido");
}
return { daily_budget: String(Math.round(value * 100)) };
}
throw new Error("acao desconhecida");
}
function actionCount(actions = [], types) {
for (const t of types) {
const f = actions.find((a) => a.action_type === t);
if (f) return Number(f.value) || 0;
}
return 0;
}
export function funnelMetrics(row) {
const a = row.actions || [];
return {
link_clicks: Number(row.inline_link_clicks) || actionCount(a, ["link_click"]),
landing_page_views: actionCount(a, ["landing_page_view", "omni_landing_page_view"]),
add_to_cart: actionCount(a, ["omni_add_to_cart", "add_to_cart", "offsite_conversion.fb_pixel_add_to_cart"]),
initiate_checkout: actionCount(a, ["omni_initiated_checkout", "initiate_checkout", "offsite_conversion.fb_pixel_initiate_checkout"]),
leads: actionCount(a, ["lead", "omni_lead", "offsite_conversion.fb_pixel_lead"]),
conversations: actionCount(a, ["onsite_conversion.messaging_conversation_started_7d", "onsite_conversion.messaging_first_reply"]),
video_views: actionCount(a, ["video_view"]),
};
}
export function normalizeEntity(row, accountId, level) {
const base = normalizeCampaign(row, accountId);
const idKey = level === "adset" ? "adset_id" : level === "ad" ? "ad_id" : "campaign_id";
const nameKey = level === "adset" ? "adset_name" : level === "ad" ? "ad_name" : "campaign_name";
return {
...base, ...funnelMetrics(row),
entity_id: String(row[idKey] ?? row.campaign_id ?? ""),
entity_name: String(row[nameKey] ?? row.campaign_name ?? "(sem nome)"),
campaign_id: String(row.campaign_id ?? ""),
campaign_name: String(row.campaign_name ?? ""),
adset_id: String(row.adset_id ?? ""), adset_name: String(row.adset_name ?? ""),
frequency: Number(row.frequency) || 0,
unique_clicks: Number(row.unique_clicks) || 0,
};
}
export function mergeEntities(insightRows, objects, account, level) {
const byId = new Map();
for (const o of objects || []) {
if (!o?.id) continue;
byId.set(String(o.id), {
account_id: account.id, account_name: account.name || account.id,
business_name: account.business_name || "",
entity_id: String(o.id), entity_name: String(o.name ?? "(sem nome)"),
campaign_id: String(o.campaign_id ?? (level === "campaign" ? o.id : "")),
campaign_name: "", adset_id: String(o.adset_id ?? ""), adset_name: "",
spend:0, impressions:0, clicks:0, reach:0, ctr:0, cpc:0, cpm:0,
pixel_purchases:0, pixel_revenue:0, link_clicks:0, landing_page_views:0,
add_to_cart:0, initiate_checkout:0, leads:0, conversations:0, video_views:0,
frequency:0, unique_clicks:0,
status:o.status||"", effective_status:o.effective_status||"",
daily_budget:o.daily_budget?Number(o.daily_budget)/100:0,
lifetime_budget:o.lifetime_budget?Number(o.lifetime_budget)/100:0,
has_delivery:false,
});
}
for (const row of insightRows || []) {
const prev = byId.get(row.entity_id);
byId.set(row.entity_id, {
...(prev||{}), ...row,
account_name: account.name || account.id,
business_name: account.business_name || "",
entity_name: row.entity_name && row.entity_name !== "(sem nome)" ? row.entity_name : (prev?.entity_name || row.entity_name),
campaign_name: row.campaign_name || prev?.campaign_name || "",
status: prev?.status||"", effective_status: prev?.effective_status||"",
daily_budget: prev?.daily_budget||0, lifetime_budget: prev?.lifetime_budget||0,
has_delivery: row.spend>0||row.impressions>0||row.clicks>0,
});
}
return [...byId.values()];
}
export function subscriptionDeviceKey(sub) {
const ua = String(sub?.user_agent || "");
if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
const android = ua.match(/Android[^;]*;\s*([^;)]+)/i);
if (android) return `android:${android[1].trim().toLowerCase()}`;
if (sub?.device_id) return `device:${sub.device_id}`;
if (ua) return `ua:${ua.replace(/\d+(?:[._]\d+)*/g, "#").toLowerCase()}`;
return `endpoint:${sub?.endpoint || ""}`;
}
export function dedupeSubscriptions(subs) {
const byDevice = new Map();
for (const sub of subs || []) {
if (!sub?.endpoint) continue;
const key = subscriptionDeviceKey(sub);
const prev = byDevice.get(key);
const when = Date.parse(sub.updated_at || sub.subscribed_at || "") || 0;
const prevWhen = Date.parse(prev?.updated_at || prev?.subscribed_at || "") || 0;
if (!prev || when >= prevWhen) byDevice.set(key, sub);
}
return [...byDevice.values()];
}
