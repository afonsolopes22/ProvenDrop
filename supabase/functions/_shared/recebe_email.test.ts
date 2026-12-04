// deno test supabase/functions/_shared/recebe_email.test.ts
// Quem recebe o e-mail diário (decisão de 2026-12-04): só quem pagou, enquanto o período pago não acabou.
import { assertEquals } from "jsr:@std/assert@1";
import { destinatariosDoEmailDiario, type LinhaEmail, recebeEmailDiario } from "./recebe_email.ts";

const AGORA = Date.parse("2026-12-04T09:00:00Z");
const amanha = "2026-12-05T09:00:00Z", ontem = "2026-12-03T09:00:00Z", futuro = "2026-12-20T10:00:00Z";
const base: LinhaEmail = {
  email: "a@example.com", origem: "direto", estado: "ativo", estado_click: null, bloqueado_em: null, is_test: false,
  periodo_fim: futuro, acesso_fim: null, stripe_subscription_id: "sub_1",
};
const s = (m: Partial<LinhaEmail>): LinhaEmail => ({ ...base, ...m });
const click = (m: Partial<LinhaEmail> = {}) => s({ origem: "click", estado_click: "validado", ...m });

Deno.test("recebe: direto ativo e Click validado ativo, com o período pago no futuro", () => {
  assertEquals(recebeEmailDiario(s({}), AGORA), "sim");
  assertEquals(recebeEmailDiario(click(), AGORA), "sim");
});

Deno.test("não recebe: em atraso, mesmo com o período pago ainda no futuro", () => {
  assertEquals(recebeEmailDiario(s({ estado: "em_atraso", em_atraso_desde: ontem }), AGORA), "nao");
  assertEquals(recebeEmailDiario(click({ estado: "em_atraso", em_atraso_desde: ontem }), AGORA), "nao");
});

Deno.test("cancelado: recebe até ao fim do mês pago (acesso_fim), depois pára", () => {
  assertEquals(recebeEmailDiario(s({ estado: "cancelado", acesso_fim: amanha, periodo_fim: null }), AGORA), "sim");
  assertEquals(recebeEmailDiario(click({ estado: "cancelado", acesso_fim: amanha }), AGORA), "sim");
  assertEquals(recebeEmailDiario(s({ estado: "cancelado", acesso_fim: ontem }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ estado: "cancelado", acesso_fim: null }), AGORA), "nao");
  // um período no futuro não salva um cancelado sem acesso_fim
  assertEquals(recebeEmailDiario(s({ estado: "cancelado", acesso_fim: null, periodo_fim: futuro }), AGORA), "nao");
});

Deno.test("ativo com o período pago já passado não recebe; sem período guardado pede confirmação ao Stripe", () => {
  assertEquals(recebeEmailDiario(s({ periodo_fim: ontem }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ periodo_fim: null }), AGORA), "confirmar");
  assertEquals(recebeEmailDiario(s({ periodo_fim: null, stripe_subscription_id: null }), AGORA), "nao");
});

Deno.test("não recebe: Click pendente, recusado ou sem estado; bloqueado; conta de teste; teste grátis; incompleto", () => {
  assertEquals(recebeEmailDiario(click({ estado_click: "pendente" }), AGORA), "nao");
  assertEquals(recebeEmailDiario(click({ estado_click: "recusado" }), AGORA), "nao");
  assertEquals(recebeEmailDiario(click({ estado_click: null }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ bloqueado_em: ontem }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ is_test: true }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ estado: "teste" }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ estado: "incompleto" }), AGORA), "nao");
  assertEquals(recebeEmailDiario(s({ origem: "outra" }), AGORA), "nao");
  assertEquals(recebeEmailDiario(null, AGORA), "nao");
});

Deno.test("seleção: os dados de 03/12 dão 2 diretos + 3 Click; a confirmação no Stripe nunca trava o envio", async () => {
  const linhas: LinhaEmail[] = [
    s({ email: "d1@example.com" }), s({ email: "d2@example.com" }),
    click({ email: "c1@example.com", acesso_fim: futuro }), click({ email: "c2@example.com" }), click({ email: "c3@example.com" }),
    click({ email: "atraso@example.com", estado: "em_atraso" }),
    click({ email: "t1@example.com", is_test: true, periodo_fim: null }), click({ email: "t2@example.com", is_test: true, periodo_fim: null }),
    click({ email: "cancelado@example.com", estado: "cancelado", acesso_fim: "2026-11-23T10:00:00Z", periodo_fim: null }),
    click({ email: "cancelado2@example.com", estado: "cancelado", periodo_fim: null }),
  ];
  const pedidos: string[] = [];
  const r = await destinatariosDoEmailDiario(linhas, AGORA, (id) => { pedidos.push(id); return Promise.resolve(true); });
  assertEquals(r.map((x) => x.email), ["d1@example.com", "d2@example.com", "c1@example.com", "c2@example.com", "c3@example.com"]);
  assertEquals(pedidos, [], "ninguém com período guardado vai ao Stripe; contas de teste nunca");

  // sem período guardado: recebe só se o Stripe confirmar; um erro conta como "não" e os outros seguem
  const semPeriodo = [s({ email: "ok@example.com", periodo_fim: null, stripe_subscription_id: "sub_ok" }),
    s({ email: "nao@example.com", periodo_fim: null, stripe_subscription_id: "sub_nao" }),
    s({ email: "erro@example.com", periodo_fim: null, stripe_subscription_id: "sub_erro" }), s({ email: "d1@example.com" })];
  const r2 = await destinatariosDoEmailDiario(semPeriodo, AGORA, (id) => {
    if (id === "sub_erro") return Promise.reject(new Error("Stripe em baixo"));
    return Promise.resolve(id === "sub_ok");
  });
  assertEquals(r2.map((x) => x.email), ["ok@example.com", "d1@example.com"]);
  // sem forma de confirmar (chave em falta): não recebe
  assertEquals((await destinatariosDoEmailDiario(semPeriodo, AGORA, null)).map((x) => x.email), ["d1@example.com"]);
});
