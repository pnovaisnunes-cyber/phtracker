import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSale, normalizeCampaign, aggregate, mergeAccounts, mergeCampaigns, dedupeSubscriptions } from "../lib/core.js";

test("normaliza venda generica com UTM", () => {
  const s = normalizeSale({
    transaction_id: "abc123", status: "approved", value: "R$ 37,90",
    product: "Ingles de Bolso", utm_campaign: "CBO - Ingles",
  });
  assert.equal(s.id, "abc123");
  assert.equal(s.value, 37.9);
  assert.equal(s.paid, true);
  assert.equal(s.utm_campaign, "CBO - Ingles");
});

test("venda nao paga nao entra no faturamento", () => {
  const s = normalizeSale({ id: "1", status: "pending", value: 10 });
  assert.equal(s.paid, false);
});

test("agrega gasto, vendas, lucro e ROAS por campanha", () => {
  const campaigns = [normalizeCampaign({
    campaign_id: "111", campaign_name: "CBO - Ingles", spend: "20",
    impressions: "2000", clicks: "50", actions: [], action_values: [],
  }, "act_1")];
  const sales = [
    normalizeSale({ id: "a", status: "paid", value: 37.9, utm_campaign: "CBO - Ingles" }),
    normalizeSale({ id: "b", status: "paid", value: 37.9, utm_campaign: "CBO - Ingles" }),
    normalizeSale({ id: "c", status: "paid", value: 9.9, utm_campaign: "outra" }),
  ];
  const { campaigns: rows, totals } = aggregate(campaigns, sales);
  assert.equal(rows[0].sales, 2);
  assert.equal(rows[0].revenue, 75.8);
  assert.equal(Math.round(rows[0].profit * 100) / 100, 55.8);
  assert.equal(totals.spend, 20);
  assert.equal(totals.sales, 3);
  assert.equal(Math.round(totals.revenue * 100) / 100, 85.7);
  assert.equal(totals.unmatched_sales, 1);
});

import { dedupeSources } from "../lib/core.js";

test("conta conectada duas vezes nao duplica o gasto", () => {
  const sources = dedupeSources([
    { label: "login 1", token: "a", accounts: [{ id: "act_1" }, { id: "act_2" }] },
    { label: "login 2", token: "b", accounts: [{ id: "act_2" }, { id: "act_3" }] },
  ]);
  assert.deepEqual(sources.map((s) => s.accounts.map((a) => a.id)), [["act_1", "act_2"], ["act_3"]]);
});

import { buildManageParams } from "../lib/core.js";

test("gestao: pausar, ativar e orcamento em centavos", () => {
  assert.deepEqual(buildManageParams("pause"), { status: "PAUSED" });
  assert.deepEqual(buildManageParams("activate"), { status: "ACTIVE" });
  assert.deepEqual(buildManageParams("set_daily_budget", 24), { daily_budget: "2400" });
  assert.throws(() => buildManageParams("set_daily_budget", 0));
  assert.throws(() => buildManageParams("apagar"));
});

test("venda do X1 no WhatsApp entra como paga e soma no X1", () => {
  const sale = normalizeSale({
    evento: "pagamento_confirmado", source: "whatsapp_x1",
    transaction_id: "X123", valor: 9.9,
    produto: "30 Dias de Leitura e Caligrafia", ad_id: "120200300",
  });
  assert.equal(sale.paid, true);
  assert.equal(sale.source, "whatsapp_x1");
  assert.equal(sale.ad_id, "120200300");
  const { totals } = aggregate([], [sale]);
  assert.equal(totals.x1_sales, 1);
  assert.equal(totals.x1_revenue, 9.9);
  assert.equal(totals.revenue, 9.9);
});

test("contas pessoais + BM deduplicam e guardam nome da BM", () => {
  const accounts = mergeAccounts([
    [{ id: "act_1", name: "CONTA 01" }, { id: "act_2", name: "Pessoal" }],
    [{ id: "act_1", name: "CONTA 01", business_id: "9", business_name: "Raquel Kids" },
     { id: "act_3", name: "Loja", business_id: "9", business_name: "Raquel Kids" }],
    [],
  ]);
  assert.equal(accounts.length, 3);
  assert.equal(accounts.find((a) => a.id === "act_1").business_name, "Raquel Kids");
  assert.equal(accounts.find((a) => a.id === "act_2").business_name, "");
});

test("campanha sem entrega aparece zerada com status e orcamento", () => {
  const account = { id: "act_3", name: "Loja", business_name: "Raquel Kids" };
  const insights = [normalizeCampaign({
    campaign_id: "111", campaign_name: "Com entrega", spend: "10",
    impressions: "1000", clicks: "20", actions: [], action_values: [],
  }, "act_3")];
  const objects = [
    { id: "111", name: "Com entrega", status: "ACTIVE", effective_status: "ACTIVE", daily_budget: "2000" },
    { id: "222", name: "Pausada sem entrega", status: "PAUSED", effective_status: "PAUSED", daily_budget: "1500" },
  ];
  const rows = mergeCampaigns(insights, objects, account);
  assert.equal(rows.length, 2);
  const paused = rows.find((r) => r.campaign_id === "222");
  assert.equal(paused.spend, 0);
  assert.equal(paused.has_delivery, false);
  assert.equal(paused.daily_budget, 15);
  assert.equal(paused.business_name, "Raquel Kids");
  const active = rows.find((r) => r.campaign_id === "111");
  assert.equal(active.has_delivery, true);
  assert.equal(active.daily_budget, 20);
  // E a zerada nao quebra o aggregate nem some da tabela.
  const { campaigns, totals } = aggregate(rows, []);
  assert.equal(campaigns.length, 2);
  assert.equal(totals.spend, 10);
});

import { payloadStructure } from "../lib/core.js";

test("webhook Braip-like: valor e status aninhados", () => {
  const s = normalizeSale({
    event: "sale_pending",
    data: { id: "BRP1", payment_status: "pending", amount_total: "27.90",
      product: { name: "Kit Natal Criativo" }, utm_campaign: "CAMP NATAL" },
  });
  assert.equal(s.id, "BRP1");
  assert.equal(s.value, 27.9);
  assert.equal(s.paid, false);
  assert.equal(s.product, "Kit Natal Criativo");
  assert.equal(s.utm_campaign, "CAMP NATAL");
});

test("webhook Kiwify-like: order/payment aninhados", () => {
  const s = normalizeSale({
    order_id: "KW1", order: { status: "paid", total: 37.9 },
    payment: { amount: 37.9, status: "approved" },
    products: [{ name: "Ingles de Bolso", price: 37.9 }],
  });
  assert.equal(s.value, 37.9);
  assert.equal(s.paid, true);
  assert.equal(s.product, "Ingles de Bolso");
});

test("webhook Hotmart-like: purchase.price e status", () => {
  const s = normalizeSale({
    event: "PURCHASE_APPROVED",
    data: { purchase: { transaction: "HP1", status: "APPROVED", price: { value: 19.9 } },
      product: { name: "Produto H" } },
  });
  assert.equal(s.id, "HP1");
  assert.equal(s.value, 19.9);
  assert.equal(s.paid, true);
  assert.equal(s.product, "Produto H");
});

test("webhook generico: centavos e itens", () => {
  const cents = normalizeSale({ id: "C1", status: "pending", amount_cents: 2790, venda: { valor: undefined } });
  assert.equal(cents.value, 27.9);
  assert.equal(cents.paid, false);
  const items = normalizeSale({ checkout: { id: "CK1", status: "waiting_payment" },
    items: [{ name: "Item A", price_cents: 990 }] });
  assert.equal(items.id, "CK1");
  assert.equal(items.value, 9.9);
  assert.equal(items.product, "Item A");
  // Campo sem "cents" nao e dividido: 2790 continua 2790.
  assert.equal(normalizeSale({ id: "C2", amount: 2790 }).value, 2790);
});

test("estrutura de diagnostico nao expoe dados do cliente", () => {
  const st = payloadStructure({
    customer: { name: "Fulano", email: "f@exemplo.com", document: "12345678900", phone: "11999998888" },
    data: { amount_total: 27.9, status: "pending", items: [{ price: 27.9, name: "Kit" }] },
  });
  const text = JSON.stringify(st);
  assert.ok(!text.includes("Fulano") && !text.includes("exemplo.com") && !text.includes("12345678900") && !text.includes("11999998888"));
  assert.equal(st.data.amount_total.value, 27.9);
  assert.equal(st.data.items.items.price.value, 27.9);
  assert.equal(st.customer.email.type, "string");
});

test("webhook ZuckPay: produto e origem", () => {
  const s = normalizeSale({ id: "ZP1", status: "pending", amount: 17.91,
    gateway: "zuckpay", offer_name: "Kit Natal Criativo" });
  assert.equal(s.source, "ZuckPay");
  assert.equal(s.product, "Kit Natal Criativo");
  assert.equal(s.value, 19.9);
  const t = normalizeSale({ id: "ZP2", status: "approved", total: 27.52,
    checkout: { product: { title: "Ingles de Bolso" } }, platform: "Zuck Pay" });
  assert.equal(t.source, "ZuckPay");
  assert.equal(t.product, "Ingles de Bolso");
  assert.equal(t.value, 29.8);
  const exact = normalizeSale({ status: "PAID", platform: "ZuckPay",
    transaction: { id: "ZP3", amount: 6.27, tax: "1.630000", descricao: "Produto" } });
  assert.equal(exact.value, 7.9);
});
test("aggregate nao replica venda sem utm em todas campanhas", () => {
  const campaigns = Array.from({length: 25}, (_, i) => ({ entity_id: String(i), entity_name: "C" + i, campaign_id: "", campaign_name: "", spend: 0, impressions: 0, clicks: 0, pixel_revenue: 0, pixel_purchases: 0 }));
  const sales = [{ paid: true, value: 27.52, utm_campaign: "" }, { paid: true, value: 17.91, utm_campaign: "" }, { paid: false, value: 17.91, utm_campaign: "" }];
  const { campaigns: rows, totals } = aggregate(campaigns, sales);
  assert.equal(rows.reduce((a, r) => a + r.revenue, 0), 0);
  assert.equal(totals.revenue, 45.43);
  assert.equal(totals.sales, 2);
});
test("tracking_params em string/objeto guarda utm_term e casa anuncio e conjunto certos", () => {
  const s = normalizeSale({ id: "T1", status: "approved", value: 19.9, platform: "ZuckPay",
    transaction: { tracking_params: "utm_source=facebook&utm_campaign=111&utm_content=333&utm_term=222" } });
  assert.equal(s.utm_campaign, "111");
  assert.equal(s.utm_term, "222");
  assert.equal(s.utm_content, "333");
  const s2 = normalizeSale({ id: "T2", status: "approved", value: 19.9,
    tracking_params: { utm_campaign: "111", utm_term: "222", utm_content: "333" } });
  assert.equal(s2.utm_term, "222");
  const base = { spend: 10, impressions: 0, clicks: 0, pixel_revenue: 0, pixel_purchases: 0, campaign_id: "111", campaign_name: "CAMP" };
  const ads = [
    { ...base, entity_id: "999", entity_name: "AD ERRADO", adset_id: "888" },
    { ...base, entity_id: "333", entity_name: "AD CERTO", adset_id: "222" },
  ];
  const { campaigns: adRows, totals } = aggregate(ads, [{ paid: true, value: 19.9, utm_campaign: "111", utm_term: "222", utm_content: "333" }]);
  assert.equal(adRows.find((r) => r.entity_id === "333").sales, 1);
  assert.equal(adRows.find((r) => r.entity_id === "999").sales, 0);
  assert.equal(totals.sales, 1);
  const adsets = [
    { ...base, entity_id: "888", entity_name: "CONJ ERRADO", adset_id: "888" },
    { ...base, entity_id: "222", entity_name: "CONJ CERTO", adset_id: "222" },
  ];
  const { campaigns: adsetRows } = aggregate(adsets, [{ paid: true, value: 19.9, utm_campaign: "111", utm_term: "222", utm_content: "333" }]);
  assert.equal(adsetRows.find((r) => r.entity_id === "222").sales, 1);
  assert.equal(adsetRows.find((r) => r.entity_id === "888").sales, 0);
});


test("webhook aceita ph_click_id para recuperar UTMs do clique", () => {
  const sale = normalizeSale({
    id: "CLICK-SALE-1", status: "approved", value: 19.9,
    ph_click_id: "abc123",
  });
  assert.equal(sale.click_id, "abc123");
});

test("push nao duplica inscricoes do mesmo aparelho", () => {
  const subs = dedupeSubscriptions([
    { endpoint: "https://push.example/old", user_agent: "iPhone", updated_at: "2026-12-20T10:00:00Z" },
    { endpoint: "https://push.example/new", user_agent: "iPhone", updated_at: "2026-12-21T10:00:00Z" },
    { endpoint: "https://push.example/pc", user_agent: "Windows", updated_at: "2026-12-21T10:00:00Z" },
  ]);
  assert.deepEqual(subs.map((x) => x.endpoint), ["https://push.example/new", "https://push.example/pc"]);
  const ios = dedupeSubscriptions([
    { endpoint: "https://push.example/ios-old", device_id: "old-origin", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1", updated_at: "2026-12-20T10:00:00Z" },
    { endpoint: "https://push.example/ios-pwa", device_id: "new-origin", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15", updated_at: "2026-12-21T10:00:00Z" },
    { endpoint: "https://push.example/ios-third", device_id: "third", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 CriOS/140.0", updated_at: "2026-12-21T09:00:00Z" },
  ]);
  assert.deepEqual(ios.map((x) => x.endpoint), ["https://push.example/ios-pwa"]);
});
