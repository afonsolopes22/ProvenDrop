// O fluxo inteiro de index.ts (não só as regras de estado.ts): a mesma lista nunca sai duas vezes.
// A função corre tal como é publicada; só o que está fora dela é simulado: a base (PostgREST, com a chave primária
// de envios_diarios.dia a recusar a segunda linha do dia), o Resend e o relógio. Nenhum pedido sai para a rede.
// Correr: deno test --no-lock --no-check --node-modules-dir=none -A supabase/functions/email-diario/fluxo.test.ts  (VER=1 mostra cada resposta)
import { assert, assertEquals } from "jsr:@std/assert@1";
import { funcao, rede } from "./fluxo_prep.ts";
import "./index.ts";

type Linha = { dia: string; feed_dia: string | null; enviados: number; enviado_em?: string };
const base = {
  envios: [] as Linha[],
  feed: [] as { dia: string }[], // dias com lista
  destinatarios: 3,
  resendFalha: (_lote: number) => false, // lote 1, 2… desta chamada ao Resend
  gravarFalha: false, // a escrita final (update com o número de enviados) falha
  lotes: [] as string[][], // cada lote aceite pelo Resend: os destinatários
  alertas: [] as string[],
  loteN: 0,
};
function limpar() {
  Object.assign(base, { envios: [], feed: [], destinatarios: 3, resendFalha: () => false, gravarFalha: false, lotes: [], alertas: [], loteN: 0 });
}

// ── relógio ──────────────────────────────────────────────────────────────
const DataReal = Date;
let agora = 0;
// deno-lint-ignore no-explicit-any
(globalThis as any).Date = class extends DataReal {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(agora); }
  static override now() { return agora; }
};
/** Dezembro: Lisboa = UTC. */
const as = (dia: string, hora: number) => { agora = DataReal.parse(`${dia}T${String(hora).padStart(2, "0")}:00:05Z`); };

// ── rede ─────────────────────────────────────────────────────────────────
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const filtra = (q: URLSearchParams) => (l: Linha) =>
  [...q].every(([k, v]) => {
    if (k === "select" || k === "limit" || k === "order" || k === "on_conflict" || k === "columns") return true;
    const [op, ...r] = v.split("."), x = r.join("."), y = (l as unknown as Record<string, unknown>)[k];
    return op === "eq" ? String(y) === x : op === "gte" ? Number(y) >= Number(x) : true;
  });
rede.fetch = (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init);
  return (async () => {
    const u = new URL(req.url), q = u.searchParams, corpo = req.method === "GET" ? null : await req.json().catch(() => null);
    if (u.host === "api.resend.com") {
      if (u.pathname === "/emails") { base.alertas.push(corpo.subject); return j({ id: "a" }); }
      base.loteN++;
      if (base.resendFalha(base.loteN)) return j({ message: "falha simulada" }, 500);
      base.lotes.push((corpo as { to: string[] }[]).map((m) => m.to[0]));
      return j({ data: [] });
    }
    const tabela = u.pathname.replace("/rest/v1/", "");
    if (tabela === "feed_dia") {
      if (q.get("select") === "dia") {
        const max = (q.get("dia") ?? "").replace("lte.", "");
        return j(base.feed.filter((f) => f.dia <= max).sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, 1));
      }
      return j([{ ordem: 1, nicho: "House Decor", colecao: "Test lamps", mercado_destaque: "FR", paises_ads: ["FR"], estado: "aprovada", alcance_eu: 50000,
        anuncios_ativos: 6, anuncios_meta: 6, anuncios_google: 0, dias_ativo: 12, data_inicio: null, zip_url: null, zip_path: "kits/T.zip", kit_pronto: true,
        veredito: "Aprovada", loja: "example.test", link_colecao: "https://example.test/c", porque_funciona: "Test" }]);
    }
    if (tabela === "subscritores") {
      return j(Array.from({ length: base.destinatarios }, (_, i) => ({ email: `m${i}@example.test`, origem: "direto", estado: "ativo", estado_click: null,
        bloqueado_em: null, is_test: false, periodo_fim: "2099-01-01T00:00:00Z", acesso_fim: null, stripe_subscription_id: null })));
    }
    if (tabela !== "envios_diarios") return j({ message: `tabela inesperada: ${tabela}` }, 500);
    const f = filtra(q);
    if (req.method === "GET") return j(base.envios.filter(f));
    if (req.method === "POST") {
      const l = corpo as Linha, i = base.envios.findIndex((x) => x.dia === l.dia);
      if (i >= 0 && !(req.headers.get("prefer") ?? "").includes("merge-duplicates")) return j({ code: "23505", message: "duplicate key value violates unique constraint" }, 409);
      if (i >= 0) base.envios[i] = l; else base.envios.push(l);
      return j(null, 201);
    }
    if (req.method === "PATCH") {
      if (base.gravarFalha && corpo.enviados >= 0) return j({ message: "falha simulada da base" }, 500);
      const tocadas = base.envios.filter(f);
      tocadas.forEach((l) => Object.assign(l, corpo));
      return j(tocadas);
    }
    if (req.method === "DELETE") { base.envios = base.envios.filter((l) => !f(l)); return j([]); }
    return j({ message: "método inesperado" }, 500);
  })();
};

// ── a função, tal como é publicada ───────────────────────────────────────
const tratar = funcao.tratar!;
const cron = async (extra = "") => {
  const r = await tratar(new Request(`http://f.test/email-diario${extra}`, { method: "POST", headers: { "x-cron-secret": "s" } }));
  const o = { status: r.status, ...(await r.json()) }; if (Deno.env.get("VER")) console.log(JSON.stringify(o)); return o;
};
const D1 = "2026-12-07", D2 = "2026-12-08", ONTEM = "2026-12-06";
const opcoes = { sanitizeOps: false, sanitizeResources: false };

Deno.test("fluxo: às 09h sai uma vez; as chamadas seguintes do mesmo dia não enviam", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }];
  as(D1, 9); assertEquals((await cron()).enviados, 3);
  assertEquals((await cron()).saltado, "já enviado hoje");
  for (const h of [10, 11, 12, 13]) { as(D1, h); await cron(); }
  assertEquals(base.lotes.length, 1);
  assertEquals(base.envios, [{ dia: D1, feed_dia: ONTEM, enviados: 3, enviado_em: base.envios[0].enviado_em }]);
});

Deno.test("fluxo: quatro chamadas ao mesmo tempo → um envio (a chave primária do dia recusa as outras)", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; as(D1, 9);
  const rs = await Promise.all([cron(), cron(), cron(), cron()]);
  assertEquals(base.lotes.length, 1);
  assertEquals(rs.filter((r) => r.enviados === 3).length, 1);
  assertEquals(rs.filter((r) => r.saltado).length, 3);
});

Deno.test("fluxo: o Resend falha às 09h → alerta, sai às 10h, e às 11h e 12h já não sai", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; base.resendFalha = () => true;
  as(D1, 9); assertEquals((await cron()).status, 502);
  assertEquals(base.envios.length, 0); assertEquals(base.alertas, ["[ProvenDrop] E-mail diário não saiu"]);
  base.resendFalha = () => false;
  as(D1, 10); assertEquals((await cron()).enviados, 3);
  as(D1, 11); assertEquals((await cron()).saltado, "já enviado hoje");
  as(D1, 12); assertEquals((await cron()).saltado, "já enviado hoje");
  assertEquals(base.lotes.length, 1);
});

Deno.test("fluxo: o Resend falha nas quatro horas → nenhum envio, quatro alertas, às 13h está fora da hora", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; base.resendFalha = () => true;
  for (const h of [9, 10, 11, 12]) { as(D1, h); assertEquals((await cron()).status, 502); }
  as(D1, 13); assertEquals((await cron()).saltado, "fora da hora");
  assertEquals(base.lotes.length, 0); assertEquals(base.alertas.length, 4);
});

Deno.test("fluxo: os e-mails saem mas a base falha ao gravar → não reenvia nesse dia nem no seguinte; um alerta", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; base.gravarFalha = true;
  as(D1, 9); assertEquals((await cron()).status, 500);
  assertEquals(base.lotes.length, 1); assertEquals(base.envios[0].enviados, -1);
  base.gravarFalha = false;
  as(D1, 10); assertEquals((await cron()).saltado, "envio anterior ficou a meio");
  as(D1, 11); assertEquals((await cron()).saltado, "já enviado hoje");
  assertEquals(base.alertas, ["[ProvenDrop] E-mail diário ficou a meio"]);
  as(D2, 9); assertEquals((await cron()).saltado, "lista já enviada"); // sem lista nova: a de ontem não volta a sair
  assertEquals(base.lotes.length, 1);
});

Deno.test("fluxo: a lista de hoje chega depois das 09h → não sai nas horas de repetição (sai amanhã, uma vez)", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; base.envios = [{ dia: ONTEM, feed_dia: ONTEM, enviados: 3 }];
  as(D1, 9); assertEquals((await cron()).saltado, "lista já enviada");
  base.feed.push({ dia: D1 });
  for (const h of [10, 11, 12]) { as(D1, h); assertEquals((await cron()).saltado, "lista de hoje: sai amanhã"); }
  as(D2, 9); assertEquals((await cron()).enviados, 3);
  as(D2, 10); await cron();
  assertEquals(base.lotes.length, 1);
});

Deno.test("fluxo: 150 destinatários e o segundo lote falha → ninguém recebe duas vezes (não repete sozinho)", opcoes, async () => {
  limpar(); base.feed = [{ dia: ONTEM }]; base.destinatarios = 150; base.resendFalha = (n) => n === 2;
  as(D1, 9); const r = await cron();
  assertEquals(r.status, 502); assertEquals(r.enviados, 100);
  base.resendFalha = () => false;
  for (const h of [10, 11, 12]) { as(D1, h); await cron(); }
  as(D2, 9); await cron();
  const todos = base.lotes.flat();
  assertEquals(todos.length, 100); assertEquals(new Set(todos).size, 100);
  assertEquals(base.alertas, ["[ProvenDrop] E-mail diário saiu só para parte"]);
});

Deno.test("fluxo: em qualquer sequência de falhas, cada destinatário recebe a lista no máximo uma vez", opcoes, async () => {
  // 200 dias simulados com falhas ao acaso (Resend e base), chamadas repetidas e em paralelo.
  let s = 12345; const acaso = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let d = 0; d < 200; d++) {
    limpar(); base.feed = [{ dia: ONTEM }]; base.destinatarios = acaso() < 0.3 ? 150 : 5;
    for (const h of [8, 9, 10, 11, 12, 13]) {
      as(D1, h);
      const pf = acaso(); base.resendFalha = (n) => pf < 0.4 ? true : pf < 0.6 ? n === 2 : false;
      base.gravarFalha = acaso() < 0.25; base.loteN = 0;
      await Promise.all(Array.from({ length: 1 + Math.floor(acaso() * 3) }, () => cron()));
    }
    const todos = base.lotes.flat();
    assert(new Set(todos).size === todos.length, `dia simulado ${d}: ${todos.length - new Set(todos).size} e-mail(s) repetido(s)`);
  }
});
