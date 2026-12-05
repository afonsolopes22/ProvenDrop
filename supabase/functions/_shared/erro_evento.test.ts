// A causa de um evento falhado fica em stripe_eventos.erro (erro_evento.ts): sem segredos, sem dados pessoais, máx. 300.
import { assertEquals } from "jsr:@std/assert@1";
import { MAX_ERRO, mensagemDeErro } from "./erro_evento.ts";
import { lerPorProcessar, linhaAlerta } from "./eventos_presos.ts";

Deno.test("erro normal → a mensagem, numa linha", () => {
  assertEquals(mensagemDeErro(new Error("recalcular_subscritor\n  sem linha")), "recalcular_subscritor sem linha");
});

Deno.test("erro do Stripe → tipo e código à frente da mensagem", () => {
  const e = Object.assign(new Error("No such customer: 'cus_123'"), { type: "StripeInvalidRequestError", code: "resource_missing" });
  assertEquals(mensagemDeErro(e), "[StripeInvalidRequestError/resource_missing] No such customer: 'cus_123'");
});

Deno.test("erro da base (objeto sem ser Error) → código e mensagem; o valor da chave duplicada não fica", () => {
  const e = { code: "23505", message: "duplicate key value violates unique constraint \"x\"", details: "Key (email)=(Maria Silva) already exists." };
  const m = mensagemDeErro(e);
  assertEquals(m, "[23505] duplicate key value violates unique constraint \"x\" Key (email)=(…) already exists.");
});

Deno.test("erro da base com a linha inteira no detalhe ou na mensagem → nomes e lojas nunca ficam", () => {
  const linha = "Failing row contains (7, Maria Silva, Loja da Maria, null).";
  const m1 = mensagemDeErro({ code: "23502", message: "null value in column \"plano\" violates not-null constraint", details: linha });
  assertEquals(m1, "[23502] null value in column \"plano\" violates not-null constraint");
  const m2 = mensagemDeErro(new Error("insert falhou: " + linha + " mais texto com Maria"));
  assertEquals(m2, "insert falhou: Failing row contains (…)");
});

Deno.test("segredos, e-mails e números longos (telefone, cartão) nunca ficam", () => {
  const m = mensagemDeErro(new Error("falhou para ana.costa@example.com com sk_live_abc123DEF e whsec_zzz999, tel +351 912 345 678, cartão 4242424242424242"));
  for (const proibido of ["ana.costa", "example.com", "abc123DEF", "zzz999", "912", "4242"]) assertEquals(m.includes(proibido), false, proibido);
  assertEquals(m.includes("<e-mail>"), true);
});

Deno.test("ids do Stripe e datas ficam legíveis (não são números soltos)", () => {
  const m = mensagemDeErro(new Error("sub_1UX9ThJMAlqVy4dK sem fatura em 2026-12-05T10:00:00Z"));
  assertEquals(m, "sub_1UX9ThJMAlqVy4dK sem fatura em 2026-12-05T10:00:00Z");
});

Deno.test("nunca mais de 300 caracteres; um e-mail a meio do corte é mascarado antes de cortar", () => {
  const m = mensagemDeErro(new Error("x".repeat(290) + " joao.pereira@example.com " + "y".repeat(200)));
  assertEquals(m.length <= MAX_ERRO, true);
  assertEquals(MAX_ERRO, 300);
  assertEquals(/joao|pereira|example/.test(m), false);
});

Deno.test("o que não é Error (texto, null, objeto vazio) → nunca vazio", () => {
  assertEquals(mensagemDeErro("rebentou"), "rebentou");
  assertEquals(mensagemDeErro(null), "erro sem mensagem");
  assertEquals(mensagemDeErro({}), "erro sem mensagem");
  assertEquals(mensagemDeErro(new TypeError("")), "TypeError");
});

Deno.test("linha do alerta: com erro mostra-o ao lado do id; sem erro fica como era", () => {
  const base = { id: "evt_a", tipo: "invoice.paid", recebido_em: "2026-12-05T08:00:00Z" };
  assertEquals(linhaAlerta(base), "• evt_a (invoice.paid), recebido 2026-12-05T08:00:00Z");
  assertEquals(linhaAlerta({ ...base, erro: null }), "• evt_a (invoice.paid), recebido 2026-12-05T08:00:00Z");
  assertEquals(linhaAlerta({ ...base, erro: "[23505] duplicate key" }), "• evt_a — erro: [23505] duplicate key — (invoice.paid), recebido 2026-12-05T08:00:00Z");
});

Deno.test("ler os eventos por processar: com a coluna erro traz-a; sem a coluna (migração por aplicar) lê sem ela", async () => {
  const linha = { id: "evt_a", tipo: "invoice.paid", recebido_em: "2026-12-05T08:00:00Z" };
  const pedidos: string[] = [];
  const com = await lerPorProcessar((c) => { pedidos.push(c); return Promise.resolve({ data: [{ ...linha, erro: "x" }], error: null }); });
  assertEquals(com[0].erro, "x");
  assertEquals(pedidos, ["id,tipo,recebido_em,erro"]);
  const sem = await lerPorProcessar((c) => Promise.resolve(c.includes("erro") ? { data: null, error: { code: "42703", message: "column stripe_eventos.erro does not exist" } } : { data: [linha], error: null }));
  assertEquals(sem, [linha]);
});

Deno.test("ler os eventos por processar: se a leitura falha mesmo sem a coluna → erro (nunca '0 presos' por engano)", async () => {
  let lancou = false;
  try { await lerPorProcessar(() => Promise.resolve({ data: null, error: { message: "timeout" } })); } catch { lancou = true; }
  assertEquals(lancou, true);
});
