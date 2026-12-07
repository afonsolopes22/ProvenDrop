// Pagamento em atraso: 3 dias para regularizar (atraso.ts). Base, Stripe e Resend em memória.
import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  correrAtrasos, dataCurta, diasQueFaltam, entrouEmAtraso, moldeFalhou, moldeRegularizado, moldeUltimoDia, prazoDe, saiuDeAtraso,
  type DepsAtraso, type LinhaAtraso,
} from "./atraso.ts";
import { temAcesso } from "./acesso.ts";

const DIA = 864e5, HORA = 36e5;
const T0 = Date.parse("2026-12-04T10:00:00Z"); // momento da falha
const iso = (ms: number) => new Date(ms).toISOString();

function mundo(inicial: Partial<LinhaAtraso> = {}, opcoes: { origem?: string; is_test?: boolean; bloqueado?: boolean; estadoStripe?: string; falhaResend?: number; falhaCancelar?: number } = {}) {
  const linha: LinhaAtraso = {
    stripe_subscription_id: "sub_1", email: "membro@example.com", origem: opcoes.origem ?? "direto", estado: "em_atraso",
    em_atraso_desde: iso(T0), prazo_pagamento: null, aviso_atraso_em: null, aviso_ultimo_dia_em: null, corte_em: null, ...inicial,
  };
  const m = {
    linha, agora: T0, enviados: [] as Array<{ to: string; subject: string; text: string; html: string }>, alertas: [] as Array<{ assunto: string; linhas: string[] }>,
    cancelamentos: 0, sincronizacoes: 0, falhaResend: opcoes.falhaResend ?? 0, falhaCancelar: opcoes.falhaCancelar ?? 0, estadoStripe: opcoes.estadoStripe ?? "past_due",
  };
  const deps: DepsAtraso = {
    agora: () => m.agora,
    fixarPrazo: (_id, prazo) => { if (!m.linha.prazo_pagamento) m.linha.prazo_pagamento = prazo; return Promise.resolve(m.linha.prazo_pagamento); },
    reclamar: (_id, campo) => { if (m.linha[campo]) return Promise.resolve(false); m.linha[campo] = iso(m.agora); return Promise.resolve(true); },
    libertar: (_id, campo) => { m.linha[campo] = null; return Promise.resolve(); },
    limpar: () => {
      if (!m.linha.prazo_pagamento) return Promise.resolve({ limpou: false, avisado: false });
      const avisado = !!m.linha.aviso_atraso_em;
      Object.assign(m.linha, { prazo_pagamento: null, aviso_atraso_em: null, aviso_ultimo_dia_em: null, corte_em: null });
      return Promise.resolve({ limpou: true, avisado });
    },
    membro: () => Promise.resolve({ is_test: !!opcoes.is_test, bloqueado: !!opcoes.bloqueado, com_porta: true }),
    enviar: (to, msg) => { if (m.falhaResend > 0) { m.falhaResend--; return Promise.reject(new Error("Resend 500")); } m.enviados.push({ to, ...msg }); return Promise.resolve(); },
    estadoStripe: () => Promise.resolve(m.estadoStripe),
    cancelarStripe: () => { if (m.falhaCancelar > 0) { m.falhaCancelar--; return Promise.reject(new Error("Stripe 500")); } m.cancelamentos++; m.estadoStripe = "canceled"; return Promise.resolve(); },
    marcarCortada: (_id, prazo) => { Object.assign(m.linha, { estado: "cancelado", cancel_at: prazo, em_atraso_desde: null }); return Promise.resolve(); },
    sincronizar: () => { m.sincronizacoes++; m.linha.estado = "ativo"; return Promise.resolve(); },
    dadosClick: () => Promise.resolve({ nome: "Ana", telefone: "+351900000000", loja: "loja.example", codigo_compra: "PD-ABCDEF" }),
    alertar: (assunto, linhas) => { m.alertas.push({ assunto, linhas }); return Promise.resolve(true); },
    urlPagamento: "https://billing.example/p/login/x", appUrl: "https://provendrop.com/app.html",
  };
  return { m, deps };
}
const emAtraso = (m: { linha: LinhaAtraso }) => (m.linha.estado === "em_atraso" ? [m.linha] : []);

Deno.test("payment_failed → prazo = falha + 3 dias e 1 e-mail 'payment failed'", async () => {
  const { m, deps } = mundo();
  const r = await entrouEmAtraso(deps, m.linha, iso(T0));
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 3 * DIA));
  assertEquals(r.prazo, iso(T0 + 3 * DIA));
  assertEquals(m.enviados.length, 1);
  assertEquals(m.enviados[0].subject, "Your ProvenDrop payment failed — 3 days to update it");
  assertEquals(m.enviados[0].to, "membro@example.com");
  assert(m.enviados[0].text.includes("7 Dec"), m.enviados[0].text);
  assert(m.enviados[0].html.includes("https://billing.example/p/login/x"));
});

Deno.test("segundo payment_failed do mesmo atraso → sem novo e-mail, mesmo prazo", async () => {
  const { m, deps } = mundo();
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + DIA;
  await entrouEmAtraso(deps, m.linha, iso(m.agora));
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 3 * DIA));
  assertEquals(m.enviados.length, 1);
});

Deno.test("e-mail que o Resend recusa não fica marcado: a tarefa horária repete-o", async () => {
  const { m, deps } = mundo({}, { falhaResend: 1 });
  await entrouEmAtraso(deps, m.linha, iso(T0));
  assertEquals(m.enviados.length, 0);
  assertEquals(m.linha.aviso_atraso_em, null);
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(m.enviados.length, 1);
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(m.enviados.length, 1);
});

Deno.test("tarefa: a 24 h do prazo envia '1 day left' uma vez; correr duas vezes não duplica", async () => {
  const { m, deps } = mundo();
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + 2 * DIA - HORA; // faltam 25 h
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(m.enviados.length, 1);
  m.agora = T0 + 2 * DIA + HORA; // faltam 23 h
  const r = await correrAtrasos(deps, emAtraso(m));
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(r.ultimo_dia, 1);
  assertEquals(m.enviados.map((e) => e.subject), ["Your ProvenDrop payment failed — 3 days to update it", "1 day left to keep your ProvenDrop access"]);
  assertEquals(m.cancelamentos, 0);
});

Deno.test("prazo passado → cancelado, acesso_fim = prazo, subscriptions.cancel uma vez, sem alerta no plano Platform", async () => {
  const { m, deps } = mundo();
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + 3 * DIA + 60e3;
  const r = await correrAtrasos(deps, emAtraso(m));
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(r.cortes, 1);
  assertEquals(m.cancelamentos, 1);
  assertEquals(m.linha.estado, "cancelado");
  assertEquals((m.linha as LinhaAtraso & { cancel_at?: string }).cancel_at, iso(T0 + 3 * DIA));
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 3 * DIA)); // fica: a área mostra "Your subscription has ended"
  assertEquals(m.alertas.length, 0);
  assertEquals(m.enviados.length, 1); // nenhum e-mail ao cliente no corte
});

Deno.test("prazo passado no plano Click → um só alerta ao ALERT_EMAIL, com os dados para a Click", async () => {
  const { m, deps } = mundo({}, { origem: "click" });
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + 3 * DIA + 60e3;
  await correrAtrasos(deps, emAtraso(m));
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(m.alertas.length, 1);
  assertEquals(m.alertas[0].assunto, "Click subscription ended (payment) · PD-ABCDEF");
  assertEquals(m.alertas[0].linhas, ["Name: Ana", "Phone: +351900000000", "Store: loja.example", "E-mail: membro@example.com", "Tell Click to remove them from the WhatsApp group."]);
});

Deno.test("corte: se o Stripe falha ao cancelar, nada fica marcado nem alertado e a hora seguinte repete", async () => {
  const { m, deps } = mundo({}, { origem: "click", falhaCancelar: 1 });
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + 3 * DIA + 60e3;
  const r1 = await correrAtrasos(deps, emAtraso(m));
  assertEquals([r1.cortes, r1.erros, m.linha.estado, m.linha.corte_em, m.alertas.length], [0, 1, "em_atraso", null, 0]);
  await correrAtrasos(deps, emAtraso(m));
  assertEquals([m.linha.estado, m.cancelamentos, m.alertas.length], ["cancelado", 1, 1]);
});

Deno.test("corte: se o Stripe já diz 'active' (webhook atrasado), não cancela: sincroniza", async () => {
  const { m, deps } = mundo({}, { estadoStripe: "active" });
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + 3 * DIA + 60e3;
  const r = await correrAtrasos(deps, emAtraso(m));
  assertEquals([r.cortes, m.cancelamentos, m.sincronizacoes, m.linha.estado], [0, 0, 1, "ativo"]);
});

Deno.test("invoice.paid dentro do prazo → campos limpos e e-mail 'You're all set', uma vez", async () => {
  const { m, deps } = mundo();
  await entrouEmAtraso(deps, m.linha, iso(T0));
  m.agora = T0 + DIA; m.linha.estado = "ativo"; m.linha.em_atraso_desde = null;
  await saiuDeAtraso(deps, m.linha);
  await saiuDeAtraso(deps, m.linha); // evento repetido
  assertEquals([m.linha.prazo_pagamento, m.linha.aviso_atraso_em, m.linha.aviso_ultimo_dia_em], [null, null, null]);
  assertEquals(m.enviados.map((e) => e.subject), ["Your ProvenDrop payment failed — 3 days to update it", "You're all set"]);
  assert(m.enviados[1].text.includes("Your payment went through and your access is back."));
  // acesso de volta, e um novo atraso mais tarde é um atraso novo (prazo e e-mail novos)
  assert(temAcesso({ origem: "direto", estado: "ativo", estado_click: null, bloqueado_em: null, em_atraso_desde: null }));
  m.agora = T0 + 40 * DIA; m.linha.estado = "em_atraso";
  await entrouEmAtraso(deps, m.linha, iso(m.agora));
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 43 * DIA));
  assertEquals(m.enviados.length, 3);
});

Deno.test("transição: em_atraso antigo sem prazo → prazo = agora + 3 dias e 1 e-mail", async () => {
  const { m, deps } = mundo({ em_atraso_desde: iso(T0 - 12 * DIA) }, { origem: "click" });
  const r = await correrAtrasos(deps, emAtraso(m));
  await correrAtrasos(deps, emAtraso(m));
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 3 * DIA));
  assertEquals([r.falhou, m.enviados.length, m.cancelamentos], [1, 1, 0]);
  assertEquals(m.enviados[0].subject, "Your ProvenDrop payment failed — 3 days to update it");
});

Deno.test("contas de teste e bloqueadas: sem e-mails; conta de teste nem toca no Stripe", async () => {
  const t = mundo({}, { is_test: true });
  await entrouEmAtraso(t.deps, t.m.linha, iso(T0));
  t.m.agora = T0 + 4 * DIA;
  await correrAtrasos(t.deps, emAtraso(t.m));
  assertEquals([t.m.enviados.length, t.m.cancelamentos, t.m.linha.estado], [0, 0, "em_atraso"]);
  const b = mundo({}, { bloqueado: true });
  await entrouEmAtraso(b.deps, b.m.linha, iso(T0));
  assertEquals(b.m.enviados.length, 0);
});

Deno.test("em_atraso nunca tem acesso (nem no primeiro dia); ativo e teste têm", () => {
  const base = { origem: "direto", estado_click: null, bloqueado_em: null };
  assertEquals(temAcesso({ ...base, estado: "em_atraso", em_atraso_desde: iso(Date.now() - HORA) }), false);
  assertEquals(temAcesso({ origem: "click", estado_click: "validado", bloqueado_em: null, estado: "em_atraso", em_atraso_desde: iso(Date.now()) }), false);
  assertEquals(temAcesso({ ...base, estado: "ativo", em_atraso_desde: null }), true);
  assertEquals(temAcesso({ ...base, estado: "teste", em_atraso_desde: null }), true);
});

Deno.test("dias que faltam (arredondados para cima) e data do prazo em Lisboa", () => {
  const prazo = iso(T0 + 3 * DIA);
  assertEquals(prazoDe(iso(T0)), prazo);
  assertEquals(diasQueFaltam(prazo, T0), 3);
  assertEquals(diasQueFaltam(prazo, T0 + 60e3), 3);
  assertEquals(diasQueFaltam(prazo, T0 + DIA + 60e3), 2);
  assertEquals(diasQueFaltam(prazo, T0 + 2 * DIA + 60e3), 1);
  assertEquals(diasQueFaltam(prazo, T0 + 3 * DIA - 1), 1);
  assertEquals(dataCurta(prazo), "7 Dec");
  assertEquals(dataCurta("2026-07-01T23:30:00Z"), "2 Jul"); // 00:30 de dia 2 em Lisboa (hora de verão)
});

Deno.test("nenhum texto em português nos e-mails do cliente", () => {
  const prazo = iso(T0 + 3 * DIA);
  for (const e of [moldeFalhou(prazo, "https://x.example/p"), moldeUltimoDia(prazo, "https://x.example/p"), moldeRegularizado("https://provendrop.com/app.html")]) {
    assert(!/[ãõçáéíóúâêô]/i.test(e.subject + e.text + e.html.replace(/<[^>]+>/g, " ")), e.subject);
    assert(!/\b(pagamento|subscri[cç][aã]o|acesso|dias?\b.*\bpara)\b/i.test(e.subject + e.text), e.subject);
  }
  assertEquals(moldeUltimoDia(prazo, "u").subject, "1 day left to keep your ProvenDrop access");
  assertEquals(moldeRegularizado("u").subject, "You're all set");
});
