import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSale, normalizeCampaign, aggregate, mergeAccounts, mergeCampaigns, dedupeSubscriptions, mergeSaleUpdate } from "../lib/core.js";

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
test("mantém nome da operação responsável e preserva o nome na atualização da cobrança", () => {
  const pending = normalizeSale({ id:"same-order", status:"pending", value:19.9, data:{ operation:{ name:"Bianca" } } });
  const paid = normalizeSale({ id:"same-order", status:"paid", value:19.9, data:{ operation:{ name:"Operação Norte" } } });
  assert.equal(pending.operation_name,"Bianca");
  assert.equal(mergeSaleUpdate(pending,paid).operation_name,"Operação Norte");
  assert.equal(mergeSaleUpdate(paid,normalizeSale({ id:"same-order", status:"paid", value:19.9 })).operation_name,"Operação Norte");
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
test("estrutura de diagnostico allow-listed nao expoe dados do cliente", () => {
  const st = payloadStructure({
    customer: { name: "Fulano", email: "f@exemplo.com", document: "12345678900", phone: "11999998888" },
    data: { amount_total: 27.9, status: "pending", items: [{ price: 27.9, name: "Kit" }] },
  });
  const text = JSON.stringify(st);
  assert.ok(!text.includes("Fulano") && !text.includes("exemplo.com") && !text.includes("12345678900") && !text.includes("11999998888"));
  assert.equal(st.data.amount_total.value, 27.9);
  assert.equal(st.data.items.items.price.value, 27.9);
  assert.equal(st.customer.name.type, "string");
  assert.equal(st.customer.email.type, "string");
  assert.ok(!text.includes("name\":\"Fulano"));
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

test("UTM nome|ID e nomes de campanha, conjunto e anúncio atribuem sem colisão", () => {
  const rows = [
    { entity_id: "ad-1", entity_name: "CRIATIVO A", ad_id: "ad-1", ad_name: "CRIATIVO A", adset_id: "set-1", adset_name: "CONJUNTO A", campaign_id: "camp-1", campaign_name: "CAMPANHA A", spend: 10, pixel_revenue: 0, pixel_purchases: 0 },
    { entity_id: "ad-2", entity_name: "CRIATIVO A", ad_id: "ad-2", ad_name: "CRIATIVO A", adset_id: "set-2", adset_name: "CONJUNTO B", campaign_id: "camp-2", campaign_name: "CAMPANHA B", spend: 10, pixel_revenue: 0, pixel_purchases: 0 },
  ];
  const sale = { paid: true, value: 29.9, utm_campaign: "CAMPANHA B|camp-2", utm_content: "CRIATIVO A|ad-2", utm_term: "CONJUNTO B|set-2" };
  const { campaigns, totals } = aggregate(rows, [sale]);
  assert.equal(campaigns.find((r) => r.entity_id === "ad-2").sales, 1);
  assert.equal(campaigns.find((r) => r.entity_id === "ad-1").sales, 0);
  assert.equal(totals.unmatched_sales, 0);
  assert.equal(totals.revenue, 29.9);
});
test("UTM names-only preset attributes campaign, adset and ad levels", () => {
  const rows = [
    { entity_id: "ad-1", entity_name: "CRIATIVO A", ad_id: "ad-1", ad_name: "CRIATIVO A", adset_id: "set-1", adset_name: "CONJUNTO A", campaign_id: "camp-1", campaign_name: "CAMPANHA A", spend: 10, pixel_revenue: 0, pixel_purchases: 0 },
  ];
  const { campaigns } = aggregate(rows, [{ paid: true, value: 18, utm_campaign: "CAMPANHA A", utm_content: "CRIATIVO A", utm_term: "CONJUNTO A" }]);
  assert.equal(campaigns[0].sales, 1);
  assert.equal(campaigns[0].revenue, 18);
});
test("webhook aceita ph_click_id para recuperar UTMs do clique", () => {
  const sale = normalizeSale({
    id: "CLICK-SALE-1", status: "approved", value: 19.9,
    ph_click_id: "abc123",
  });
  assert.equal(sale.click_id, "abc123");
});
test("GhostSwap charge.paid normaliza cobrança bruta e UTMs aninhadas", () => {
  const sale = normalizeSale({
    id: "evt-1",
    event: "charge.paid",
    data: {
      id: "charge-1",
      external_id: "order-1",
      status: "paid",
      amount: 49.9,
      fee: 3.99,
      net_amount: 45.91,
      currency: "BRL",
      source: "api",
      utm: {
        utm_source: "facebook",
        utm_medium: "paid_social",
        utm_campaign: "1234567890",
        utm_content: "9876543210",
        utm_term: "123123123",
      },
      payer: { email: "buyer@example.test", name: "Private Buyer" },
      pix: { copy_paste: "SECRET-PIX-CODE", qr_code: "SECRET-QR" },
    },
  });
  assert.equal(sale.id, "charge-1");
  assert.equal(sale.source, "GhostSwap");
  assert.equal(sale.status, "paid");
  assert.equal(sale.paid, true);
  assert.equal(sale.value, 49.9);
  assert.equal(sale.utm_source, "facebook");
  assert.equal(sale.utm_medium, "paid_social");
  assert.equal(sale.utm_campaign, "1234567890");
  assert.equal(sale.utm_content, "9876543210");
  assert.equal(sale.utm_term, "123123123");

  const structure = JSON.stringify(payloadStructure({
    payer: { email: "buyer@example.test", name: "Private Buyer" },
    pix: { copy_paste: "SECRET-PIX-CODE", qr_code: "SECRET-QR" },
    tracking: "utm_campaign=must-not-leak",
    arbitrary_secret: "must-not-leak-either",
  }));
  assert.ok(!structure.includes("buyer@example.test"));
  assert.ok(!structure.includes("Private Buyer"));
  assert.ok(!structure.includes("SECRET-PIX-CODE"));
  assert.ok(!structure.includes("SECRET-QR"));
  assert.ok(!structure.includes("utm_campaign=must-not-leak"));
  assert.ok(!structure.includes("must-not-leak-either"));
});
test("GhostSwap usa ID estável da cobrança para atualizar eventos distintos", () => {
  const created = normalizeSale({ event: "charge.created", id: "event-created", data: { id: "charge-stable", status: "pending", amount: 19.9 } });
  const paid = normalizeSale({ event: "charge.paid", id: "event-paid", data: { id: "charge-stable", status: "paid", amount: 19.9 } });
  assert.equal(created.id, "charge-stable");
  assert.equal(paid.id, created.id);
  assert.equal(created.paid, false);
  assert.equal(paid.paid, true);
});
test("GhostSwap charge.created out of order preserves paid UTMs and status", () => {
  const paid = normalizeSale({ event: "charge.paid", data: { id: "charge-order", status: "paid", amount: 29.9, utm: { utm_campaign: "campaign-1", utm_content: "ad-3", utm_term: "set-2" } } });
  const created = normalizeSale({ event: "charge.created", data: { id: "charge-order", status: "pending", amount: 29.9 } });
  const merged = mergeSaleUpdate(paid, created);
  assert.equal(merged.paid, true);
  assert.equal(merged.status, "paid");
  assert.equal(merged.utm_campaign, "campaign-1");
  assert.equal(merged.utm_content, "ad-3");
  assert.equal(merged.utm_term, "set-2");
});
test("GhostSwap created then paid upgrades status and fills later UTMs", () => {
  const created = normalizeSale({ event: "charge.created", data: { id: "charge-order-2", status: "pending", amount: 29.9 } });
  const paid = normalizeSale({ event: "charge.paid", data: { id: "charge-order-2", status: "paid", amount: 29.9, utm: { campaign: "campaign-2" } } });
  const merged = mergeSaleUpdate(created, paid);
  assert.equal(merged.paid, true);
  assert.equal(merged.utm_campaign, "campaign-2");
});
test("GhostSwap sem UTM não inventa atribuição e estorno não conta como venda paga", () => {
  const paid = normalizeSale({
    id: "evt-no-utm",
    event: "charge.paid",
    data: { id: "charge-no-utm", status: "paid", amount: 19.9, net_amount: 17.91, fee: 1.99, utm: {} },
  });
  assert.equal(paid.paid, true);
  assert.equal(paid.value, 19.9);
  assert.equal(paid.utm_campaign, "");
  assert.equal(paid.utm_content, "");
  assert.equal(paid.click_id, "");

  const refunded = normalizeSale({
    id: "evt-refund",
    event: "charge.refunded",
    data: { id: "charge-refund", status: "refunded", amount: 19.9 },
  });
  assert.equal(refunded.source, "GhostSwap");
  assert.equal(refunded.paid, false);
});
test("UTMs GhostSwap aceitam chaves aninhadas sem prefixo", () => {
  const sale = normalizeSale({
    event: "charge.paid",
    data: { id: "charge-short-utm", status: "paid", amount: 10, utm: { campaign: "campaign-42", content: "ad-5" } },
  });
  assert.equal(sale.utm_campaign, "campaign-42");
  assert.equal(sale.utm_content, "ad-5");
});
test("estrutura de diagnóstico não devolve valores livres nem nomes arbitrários", () => {
  const structure = payloadStructure({
    event: "charge.paid",
    data: {
      id: "charge-123",
      status: "paid",
      amount: 19.9,
      fee: 1.99,
      net_amount: 17.91,
      currency: "BRL",
      source: "api",
      external_id: "order-123",
      utm: { utm_campaign: "campaign-123" },
      payer: { name: "Private Buyer", email: "buyer@example.test" },
      pix: { copy_paste: "SECRET-PIX-CODE", qr_code: "SECRET-QR" },
      unexpected_secret: "must-not-leak",
    },
  });
  const serialized = JSON.stringify(structure);
  assert.ok(serialized.includes('"event":{"type":"string"}'));
  assert.ok(serialized.includes('"amount":{"type":"number","value":19.9}'));
  assert.ok(serialized.includes('"utm":{"utm_campaign":{"type":"string"}}'));
  for (const secret of ["Private Buyer", "buyer@example.test", "SECRET-PIX-CODE", "SECRET-QR", "must-not-leak", "charge-123", "campaign-123"]) {
    assert.ok(!serialized.includes(secret));
  }
  assert.ok(!Object.hasOwn(structure.data, "unexpected_secret"));
});
test("GhostSwap paid e pending usam estado explícito sobre o nome do evento", () => {
  const pending = normalizeSale({ event: "charge.paid", data: { id: "charge-pending", status: "pending", amount: 12 } });
  assert.equal(pending.paid, false);
  assert.equal(pending.status, "pending");
});
test("GhostSwap normaliza falha e estorno como não pagas", () => {
  for (const status of ["failed", "refunded"]) {
    const sale = normalizeSale({ event: `charge.${status}`, data: { id: `charge-${status}`, status, amount: 12 } });
    assert.equal(sale.paid, false);
  }
});
