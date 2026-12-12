// A secção "Alerts on your saved collections" do e-mail diário (2026-12-12, migração 0044), pelo fluxo inteiro de
// index.ts: a função corre tal como é publicada; só o que está fora dela é simulado (a base, o Resend e o relógio).
// Nenhum pedido sai para a rede; dados e e-mails inventados.
// Correr: deno test --no-lock --no-check --node-modules-dir=none -A supabase/functions/email-diario/alertas.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { funcao, rede } from "./fluxo_prep.ts";
import "./index.ts";

type Sinal = { link_colecao: string; dia: string; tipo: string; detalhe: unknown; alertar: boolean };
type Feed = { id_curto: string | null; colecao: string; loja: string; link_colecao: string; dia: string; retirada: boolean | null };
type Msg = { to: string[]; subject: string; html: string; text: string };
const HOJE = "2026-12-12", ONTEM = "2026-12-11", ANTEONTEM = "2026-12-10";
const lk = (n: string) => `https://loja-secreta.example/collections/${n}`;
const LOJA = "Loja Secreta LLC";

const base = {
  sinais: [] as Sinal[],
  sinaisFalha: false, // a tabela não existe (antes da 0044) ou a leitura falha
  guardadas: [] as { user_id: string; link_colecao: string }[],
  feedNomes: [] as Feed[],
  membros: ["a", "b", "c", "d"],
  enviadas: [] as Msg[],
  pedidos: [] as string[], // tabela + query de cada leitura
};
function limpar() { Object.assign(base, { sinais: [], sinaisFalha: false, guardadas: [], feedNomes: [], membros: ["a", "b", "c", "d"], enviadas: [], pedidos: [] }); }
const email = (m: string) => `${m}@example.test`;
const para = (m: string) => base.enviadas.find((x) => x.to[0] === email(m))!;
const SECCAO = "Alerts on your saved collections";

// ── relógio (dezembro: Lisboa = UTC) ─────────────────────────────────────
const DataReal = Date;
let agora = DataReal.parse(`${HOJE}T09:00:05Z`);
// deno-lint-ignore no-explicit-any
(globalThis as any).Date = class extends DataReal {
  // deno-lint-ignore no-explicit-any
  constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(agora); }
  static override now() { return agora; }
};

// ── rede: PostgREST com os filtros que a função usa (eq, in, order, limit) e o Resend ─────────────────────────
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const valores = (v: string) => { // in.("a","b") ou in.(a,b)
  const fora: string[] = []; let s = v.slice(4, -1);
  while (s.length) {
    if (s[0] === '"') { const f = s.indexOf('"', 1); fora.push(s.slice(1, f)); s = s.slice(f + 2); }
    else { const f = s.indexOf(","); fora.push(f < 0 ? s : s.slice(0, f)); s = f < 0 ? "" : s.slice(f + 1); }
  }
  return fora;
};
function filtrar<T>(linhas: T[], q: URLSearchParams): T[] {
  let l = linhas.filter((x) => [...q].every(([k, v]) => {
    if (["select", "limit", "order", "offset"].includes(k)) return true;
    const y = (x as Record<string, unknown>)[k];
    if (v.startsWith("eq.")) return String(y) === v.slice(3);
    if (v.startsWith("is.")) return String(y) === v.slice(3);
    if (v.startsWith("in.(")) return valores(v).includes(String(y));
    if (v.startsWith("lte.")) return String(y) <= v.slice(4);
    if (v.startsWith("gte.")) return String(y) >= v.slice(4);
    throw new Error(`filtro por simular: ${k}=${v}`);
  }));
  for (const o of (q.get("order") ?? "").split(",").filter(Boolean).reverse()) {
    const [c, dir] = o.split(".");
    l = l.slice().sort((a, b) => String((a as Record<string, unknown>)[c]).localeCompare(String((b as Record<string, unknown>)[c])) * (dir === "desc" ? -1 : 1));
  }
  const lim = q.get("limit"); if (lim) l = l.slice(0, Number(lim));
  return l;
}
let envios: { dia: string }[] = [];
rede.fetch = (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init);
  return (async () => {
    const u = new URL(req.url), q = u.searchParams, corpo = req.method === "GET" ? null : await req.json().catch(() => null);
    if (u.host === "api.resend.com") {
      if (u.pathname === "/emails") return j({ id: "a" });
      base.enviadas.push(...(corpo as Msg[]));
      return j({ data: [] });
    }
    const tabela = u.pathname.replace("/rest/v1/", "");
    if (req.method === "GET") base.pedidos.push(`${tabela}?${decodeURIComponent(u.search.slice(1))}`);
    const um = (req.headers.get("accept") ?? "").includes("vnd.pgrst.object");
    const resp = (l: unknown[]) => um ? (l.length ? j(l[0]) : j({ code: "PGRST116", message: "0 rows" }, 406)) : j(l);
    if (tabela === "colecao_sinais") {
      if (req.method !== "GET") return j({ message: "a função não escreve em colecao_sinais" }, 500);
      if (base.sinaisFalha) return j({ code: "PGRST205", message: "Could not find the table 'public.colecao_sinais' in the schema cache" }, 404);
      return resp(filtrar(base.sinais, q));
    }
    if (tabela === "colecoes_guardadas") {
      if (req.method !== "GET") return j({ message: "a função não escreve em colecoes_guardadas" }, 500);
      return resp(filtrar(base.guardadas, q));
    }
    if (tabela === "feed_dia") {
      if (q.get("select") === "dia") return resp([{ dia: ONTEM }]);
      if ((q.get("select") ?? "").includes("id_curto")) return resp(filtrar(base.feedNomes, q));
      return j([{ ordem: 1, nicho: "House Decor", colecao: "Test lamps", mercado_destaque: "FR", paises_ads: ["FR"], estado: "aprovada", alcance_eu: 50000,
        anuncios_ativos: 6, anuncios_meta: 6, anuncios_google: 0, dias_ativo: 12, data_inicio: null, zip_url: null, zip_path: "kits/T.zip", kit_pronto: true,
        veredito: "Aprovada", loja: "example.test", link_colecao: "https://example.test/c", porque_funciona: "Test" }]);
    }
    if (tabela === "subscritores") {
      return j(base.membros.map((m) => ({ user_id: `u-${m}`, email: email(m), origem: m === "c" ? "click" : "direto", estado: "ativo",
        estado_click: m === "c" ? "validado" : null, bloqueado_em: null, is_test: false, periodo_fim: "2099-01-01T00:00:00Z", acesso_fim: null, stripe_subscription_id: null })));
    }
    if (tabela === "envios_diarios") {
      if (req.method === "GET") return resp(envios.filter((e) => !q.get("dia") || `eq.${e.dia}` === q.get("dia")).slice(0, q.get("feed_dia") ? 0 : undefined));
      if (req.method === "POST") { envios.push(corpo as { dia: string }); return j(null, 201); }
      return j([]);
    }
    return j({ message: `tabela inesperada: ${tabela}` }, 500);
  })();
};

const tratar = funcao.tratar!;
const cron = async (extra = "") => {
  envios = []; base.enviadas = []; base.pedidos = [];
  const r = await tratar(new Request(`http://f.test/email-diario${extra}`, { method: "POST", headers: { "x-cron-secret": "s" } }));
  const o = { status: r.status, ...(await r.json()) }; if (Deno.env.get("VER")) console.log(JSON.stringify(o)); return o;
};
const opcoes = { sanitizeOps: false, sanitizeResources: false };
const s = (n: string, tipo: string, detalhe: unknown, alertar = true, dia = ONTEM): Sinal => ({ link_colecao: lk(n), dia, tipo, detalhe, alertar });
const f = (n: string, id: string | null, colecao: string, dia = "2026-12-01", retirada: boolean | null = false): Feed => ({ id_curto: id, colecao, loja: LOJA, link_colecao: lk(n), dia, retirada });
const g = (m: string, n: string) => ({ user_id: `u-${m}`, link_colecao: lk(n) });

/** x: queda (alerta) · y: expansão sem alertar · z: concorrência (alerta) · w: parou (alerta) */
function cenario() {
  limpar();
  base.sinais = [
    s("x", "queda", { de: 28, para: 17, dias: 3 }), s("x", "concorrencia", { lojas: 6, nivel: "medium", variacao: 2, pais: "FR" }, false),
    s("y", "expansao", { paises: ["DE", "IT"], proximo: "ES" }, false),
    s("z", "concorrencia", { lojas: 11, nivel: "high", variacao: 4, pais: "FR" }),
    s("w", "parou", { desde: "2026-12-10" }),
    s("x", "expansao", { paises: ["SE"], proximo: null }, true, ANTEONTEM), // de um dia anterior: já foi no e-mail de ontem
  ];
  base.feedNomes = [f("x", "XXX111", "Linen summer dresses"), f("x", "XXX000", "Linen summer dresses", "2026-11-20"), f("y", "YYY222", "Ceramic table lamps"),
    f("z", "ZZZ333", "Quilted jackets"), f("w", "WWW444", "Wool scarves")];
  base.guardadas = [g("a", "x"), g("a", "y"), g("c", "z"), g("c", "w"), g("d", "y")];
}

Deno.test("alertas: quem guardou uma coleção com alerta recebe a secção, com a linha certa e o link da página", opcoes, async () => {
  cenario();
  const r = await cron();
  assertEquals(r.enviados, 4); assertEquals(r.com_alertas, 2);
  const a = para("a");
  assert(a.text.includes(`${SECCAO}\n• Linen summer dresses — dropping fast: 28 → 17 ads in 3 days\n  https://provendrop.com/app.html?c=XXX111`), a.text);
  assert(a.html.includes(SECCAO));
  assert(a.html.includes('<a href="https://provendrop.com/app.html?c=XXX111"'), "a linha liga à página da coleção");
  assert(a.html.includes("Linen summer dresses</a> — dropping fast: 28 → 17 ads in 3 days"), a.html);
  // depois do conteúdo principal, antes do rodapé
  assert(a.text.indexOf(SECCAO) > a.text.indexOf("Test lamps") && a.text.indexOf(SECCAO) < a.text.indexOf("List of "));
  assert(a.html.indexOf(SECCAO) > a.html.indexOf("Test lamps") && a.html.indexOf(SECCAO) < a.html.indexOf("List of "));
  assertEquals((a.text.match(/^• /gm) ?? []).length, 1, "uma só linha de alerta");
});

Deno.test("alertas: membro sem alertas não recebe a secção (nem \"No alerts\"), e o e-mail dele é o de sempre", opcoes, async () => {
  cenario();
  await cron();
  const b = para("b"), d = para("d");
  for (const m of [b, d]) assertEquals(/Alerts|alerts|Saved/.test(m.text + m.html), false);
  assertEquals(b.text, d.text); assertEquals(b.html, d.html);
  assert(b.text.includes("Test lamps") && b.subject === para("a").subject);
  // d guardou y, que só tem um sinal com alertar = false
  assertEquals(d.text.includes("Ceramic table lamps"), false);
});

Deno.test("alertas: o alerta de uma coleção que não está nas Saved do membro não aparece; alertar = false não aparece", opcoes, async () => {
  cenario();
  await cron();
  const a = para("a");
  assertEquals(/Quilted jackets|Wool scarves|competition rose|stopped advertising/.test(a.text + a.html), false, "z e w não são de a");
  assertEquals(/Ceramic table lamps|expanding to|competition/.test(a.text + a.html), false, "y e a concorrência de x têm alertar = false");
  assertEquals(/expanding to SE|XXX000/.test(a.text + a.html), false, "só o último dia e a página mais recente");
});

Deno.test("alertas: concorrência e \"stopped advertising\", no e-mail de um Click, com a linha do WhatsApp antes", opcoes, async () => {
  cenario();
  await cron();
  const c = para("c");
  assert(c.text.includes("• Quilted jackets — competition rose to High (11 stores in FR, +4)\n  https://provendrop.com/app.html?c=ZZZ333"), c.text);
  assert(c.text.includes("• Wool scarves — stopped advertising\n  https://provendrop.com/app.html?c=WWW444"), c.text);
  assertEquals((c.text.match(/^• /gm) ?? []).length, 2);
  assert(c.text.indexOf("Click WhatsApp group") > 0 && c.text.indexOf("Click WhatsApp group") < c.text.indexOf(SECCAO));
});

Deno.test("alertas: nunca o nome da loja, o link da loja nem \"LLC\"", opcoes, async () => {
  cenario();
  await cron();
  for (const m of base.enviadas) assertEquals(/loja-secreta|Loja Secreta|LLC/i.test(m.subject + m.text + m.html), false);
});

Deno.test("alertas: mais de 10 → 10 linhas e \"+N more in your Saved\"", opcoes, async () => {
  limpar();
  for (let i = 1; i <= 12; i++) {
    const n = `c${String(i).padStart(2, "0")}`;
    base.sinais.push(s(n, "queda", { de: 30 + i, para: 10, dias: 3 }));
    base.feedNomes.push(f(n, `ID${String(i).padStart(4, "0")}`, `Collection ${String(i).padStart(2, "0")}`));
    base.guardadas.push(g("a", n));
  }
  await cron();
  const a = para("a");
  assertEquals((a.text.match(/^• /gm) ?? []).length, 10);
  assert(a.text.includes("+2 more in your Saved") && a.html.includes("+2 more in your Saved"));
  assert(a.text.includes("Collection 10") && !a.text.includes("Collection 11"));
});

Deno.test("alertas: o último dia da tabela não é ontem (a rotina da noite falhou) → ninguém recebe a secção", opcoes, async () => {
  cenario();
  base.sinais = base.sinais.map((x) => ({ ...x, dia: x.dia === ONTEM ? ANTEONTEM : "2026-12-09" }));
  const r = await cron();
  assertEquals(r.enviados, 4); assertEquals(r.com_alertas, 0);
  for (const m of base.enviadas) assertEquals(m.text.includes(SECCAO) || m.html.includes(SECCAO), false);
  // e linhas com o dia de hoje (a rotina correu antes das 09h?) também não: só ontem
  cenario(); base.sinais = base.sinais.map((x) => ({ ...x, dia: HOJE }));
  assertEquals((await cron()).com_alertas, 0);
});

Deno.test("alertas: sem a tabela (antes da 0044) ou com a leitura a falhar, o e-mail sai igual, sem a secção", opcoes, async () => {
  cenario(); base.sinaisFalha = true;
  const r = await cron();
  assertEquals(r.status, 200); assertEquals(r.enviados, 4); assertEquals(r.com_alertas, 0);
  for (const m of base.enviadas) assertEquals(m.text.includes(SECCAO), false);
});

Deno.test("alertas: coleção retirada, sem página (id) ou sem linha em feed_dia → sem linha (nunca o link nem a loja no lugar do nome)", opcoes, async () => {
  cenario();
  base.feedNomes = [f("x", "XXX111", "Linen summer dresses", "2026-12-01", true), f("z", null, "Quilted jackets")]; // w: sem linha nenhuma
  const r = await cron();
  assertEquals(r.com_alertas, 0);
  for (const m of base.enviadas) assertEquals(m.text.includes(SECCAO), false);
});

Deno.test("alertas: sem nenhuma linha com alertar no último dia, não se lê Saved nem feed_dia por link", opcoes, async () => {
  cenario(); base.sinais = base.sinais.map((x) => ({ ...x, alertar: false }));
  assertEquals((await cron()).com_alertas, 0);
  assertEquals(base.pedidos.filter((p) => p.startsWith("colecoes_guardadas") || p.includes("id_curto")).length, 0);
});

Deno.test("alertas: o envio de teste (?teste=1, só para ALERT_EMAIL) não leva a secção", opcoes, async () => {
  cenario();
  const r = await cron("?teste=1");
  assertEquals(r.enviados, 1);
  assertEquals(base.enviadas[0].text.includes(SECCAO), false);
});

// ── migração 0045: o pico vai ao e-mail (só com alertar = true); os outros quatro tipos novos nunca ──────────
const PICO = { paises: [{ pais: "DE", semanas: 3, semana_pico: "2027-W03" }, { pais: "FR", semanas: 5, semana_pico: "2027-W05", alerta: true }] };
const QUATRO: [string, unknown][] = [["kpi_colecao", { pais: "DE", alcance_7d: 310000, minimo: 250000, ok: true, fonte: "pais" }], ["idade_anuncios", { pais: "US", dias: 12, fase: "ideal" }],
  ["todo_ano", { paises: ["DE", "GB"] }], ["cpc_categoria", { pais: "DE", cpc: 0.48, moeda: "USD", volume: 12100, fonte: "google" }]];
/** p: pico com alertar · q: pico sem alertar · n: os outros quatro tipos (com alertar = true, que a rotina nunca envia) */
function cenarioPico() {
  limpar();
  base.sinais = [s("p", "pico", PICO), s("q", "pico", PICO, false), ...QUATRO.map(([t, d]) => s("n", t, d)), ...QUATRO.map(([t, d]) => s("p", t, d, false))];
  base.feedNomes = [f("p", "PPP111", "Linen summer dresses"), f("q", "QQQ222", "Ceramic table lamps"), f("n", "NNN333", "Quilted jackets")];
  base.guardadas = [g("a", "p"), g("a", "q"), g("a", "n"), g("d", "q"), g("d", "n")];
}

Deno.test("pico: com alertar = true, a linha sai com o 1.º país com \"alerta\": true (não o 1.º da lista)", opcoes, async () => {
  cenarioPico();
  const r = await cron();
  assertEquals(r.enviados, 4); assertEquals(r.com_alertas, 1);
  const a = para("a");
  assert(a.text.includes(`${SECCAO}\n• Linen summer dresses — peak season in FR in ~5 weeks: launch now\n  https://provendrop.com/app.html?c=PPP111`), a.text);
  assert(a.html.includes("Linen summer dresses</a> — peak season in FR in ~5 weeks: launch now"), a.html);
  assertEquals((a.text.match(/^• /gm) ?? []).length, 1, "uma só linha de alerta");
  assertEquals(/in DE/.test(a.text.slice(a.text.indexOf(SECCAO))), false, "DE não alertou nesse dia");
});

Deno.test("pico: vários países com alerta → \"FR in ~6 weeks and IT in ~5 weeks\"; depois dos outros alertas da mesma coleção", opcoes, async () => {
  cenarioPico();
  base.sinais = [s("p", "pico", { paises: [{ pais: "FR", semanas: 6, semana_pico: "2027-W06", alerta: true }, { pais: "IT", semanas: 5, semana_pico: "2027-W05", alerta: true }] }),
    s("p", "queda", { de: 28, para: 17, dias: 3 })];
  await cron();
  const t = para("a").text;
  assert(t.includes("• Linen summer dresses — peak season in FR in ~6 weeks and IT in ~5 weeks: launch now"), t);
  assert(t.indexOf("dropping fast") > 0 && t.indexOf("dropping fast") < t.indexOf("peak season"), t);
});

Deno.test("pico: com alertar = false não aparece; não aparece a quem não guardou a coleção", opcoes, async () => {
  cenarioPico();
  await cron();
  assertEquals(/Ceramic table lamps|QQQ222/.test(para("a").text + para("a").html), false, "q tem alertar = false");
  // b não guardou nada; d guardou q (sem alertar) e n (só tipos que não vão ao e-mail): e-mail de sempre, igual
  const b = para("b"), d = para("d");
  for (const m of [b, d]) assertEquals(/Alerts|alerts|Saved|peak season/.test(m.text + m.html), false);
  assertEquals(b.text, d.text); assertEquals(b.html, d.html);
});

Deno.test("pico: alertar = true mas nenhum país com \"alerta\": true → sem linha", opcoes, async () => {
  cenarioPico();
  base.sinais = [s("p", "pico", { paises: [{ pais: "DE", semanas: 3, semana_pico: "2027-W03" }] })];
  assertEquals((await cron()).com_alertas, 0);
});

Deno.test("kpi_colecao, idade_anuncios, todo_ano e cpc_categoria nunca vão ao e-mail (nem com alertar = true)", opcoes, async () => {
  cenarioPico();
  const r = await cron();
  assertEquals(r.com_alertas, 1);
  for (const m of base.enviadas) assertEquals(/Quilted jackets|NNN333|Collection KPI|KPI|day window|All-season|all year|CPC|searches|reach \//i.test(m.text + m.html), false);
  // só com esses quatro tipos: ninguém recebe a secção
  base.sinais = QUATRO.map(([t, d]) => s("n", t, d));
  assertEquals((await cron()).com_alertas, 0);
  for (const m of base.enviadas) assertEquals(m.text.includes(SECCAO) || m.html.includes(SECCAO), false);
});

Deno.test("pico: se o último dia da tabela não for ontem, não sai", opcoes, async () => {
  cenarioPico();
  base.sinais = base.sinais.map((x) => ({ ...x, dia: ANTEONTEM }));
  assertEquals((await cron()).com_alertas, 0);
});
