// Signals of a collection (/sinais.js, the same file the member area and the daily e-mail load): which rows count,
// the badges, the "Next market to test" line and the texts of the e-mail alerts. Invented data only.
import { assertEquals } from "jsr:@std/assert@1";
import "../../../sinais.js";

// deno-lint-ignore no-explicit-any
const S = (globalThis as any).pdSinais;
const A = "https://a.example/collections/a", B = "https://b.example/collections/b";
const l = (link: string, dia: string, tipo: string, detalhe: unknown) => ({ link_colecao: link, dia, tipo, detalhe });
const HOJE = "2026-12-12";

Deno.test("only the rows of the last day of the table; days are never mixed", () => {
  const d = S.doDia([
    l(A, "2026-12-11", "queda", { de: 28, para: 17, dias: 3 }),
    l(A, "2026-12-10", "concorrencia", { lojas: 6, nivel: "medium", variacao: 2, pais: "FR" }),
    l(B, "2026-12-10", "expansao", { paises: ["DE"], proximo: null }),
  ], HOJE);
  assertEquals(d.dia, "2026-12-11");
  assertEquals([...d.porLink.keys()], [A]);
  assertEquals(Object.keys(d.porLink.get(A)), ["queda"]);
});

Deno.test("a last day more than 2 days old shows nothing; 2 days old still shows", () => {
  const linhas = (dia: string) => [l(A, dia, "queda", { de: 28, para: 17, dias: 3 })];
  assertEquals(S.doDia(linhas("2026-12-12"), HOJE).porLink.size, 1);
  assertEquals(S.doDia(linhas("2026-12-10"), HOJE).porLink.size, 1);
  assertEquals(S.doDia(linhas("2026-12-09"), HOJE).porLink.size, 0);
  assertEquals(S.doDia(linhas("2026-12-09"), HOJE).dia, "");
  assertEquals(S.doDia([], HOJE).porLink.size, 0);
  assertEquals(S.doDia(null, HOJE).porLink.size, 0);
  assertEquals(S.doDia(linhas("2026-12-12"), "").porLink.size, 0);
  assertEquals(S.MAX_IDADE, 2);
});

Deno.test("badges: Dropping fast, Expanding, Competition — in that order, with their texts", () => {
  const s = S.selos({
    concorrencia: { lojas: 6, nivel: "medium", variacao: 2, pais: "FR" },
    expansao: { paises: ["DE", "IT"], proximo: "ES" },
    queda: { de: 28, para: 17, dias: 3 },
  });
  assertEquals(s.map((x: { tipo: string }) => x.tipo), ["queda", "expansao", "concorrencia"]);
  assertEquals([s[0].icone, s[0].rotulo, s[0].texto], ["🔻", "Dropping fast", "28 → 17 ads in 3 days"]);
  assertEquals([s[1].icone, s[1].rotulo], ["🌍", "Expanding: DE, IT"]);
  assertEquals([s[2].icone, s[2].rotulo, s[2].nivel, s[2].texto], ["🧭", "Competition: Medium", "medium", "Medium · 6 stores in FR · +2 this week"]);
});

Deno.test("competition: the change of the week — none, no change, up, down (with a real minus sign)", () => {
  const t = (d: unknown) => S.selos({ concorrencia: d })[0]?.texto;
  assertEquals(t({ lojas: 6, nivel: "medium", variacao: null, pais: "FR" }), "Medium · 6 stores in FR");
  assertEquals(t({ lojas: 6, nivel: "medium", pais: "FR" }), "Medium · 6 stores in FR");
  assertEquals(t({ lojas: 6, nivel: "low", variacao: 0, pais: "FR" }), "Low · 6 stores in FR · no change this week");
  assertEquals(t({ lojas: 11, nivel: "high", variacao: -1, pais: "DE" }), "High · 11 stores in DE · −1 this week");
  assertEquals(t({ lojas: 1, nivel: "low", variacao: 1, pais: "ES" }), "Low · 1 store in ES · +1 this week");
  assertEquals(S.selos({ concorrencia: { lojas: 11, nivel: "high", variacao: 4, pais: "FR" } })[0].rotulo, "Competition: High");
});

Deno.test("no row = no badge; a detail that is not usable = no badge or that part left out; never 0 or unknown", () => {
  assertEquals(S.selos(undefined), []);
  assertEquals(S.selos({}), []);
  assertEquals(S.selos({ parou: { desde: "2026-12-10" }, proximo_mercado: { pais: "ES" } }), []);
  assertEquals(S.selos({ queda: {} }), []);
  assertEquals(S.selos({ queda: { de: "28", para: 17, dias: 3 } }), []);
  assertEquals(S.selos({ queda: { de: 28, para: 17 } })[0].texto, "28 → 17 ads");
  assertEquals(S.selos({ expansao: { paises: [] } }), []);
  assertEquals(S.selos({ expansao: { paises: ["Germany", 3, "de", "DE"] } })[0].rotulo, "Expanding: DE");
  assertEquals(S.selos({ concorrencia: { lojas: 6, nivel: "unknown", pais: "FR" } }), []);
  assertEquals(S.selos({ concorrencia: { lojas: 6, pais: "FR" } }), []);
  assertEquals(S.selos({ concorrencia: { nivel: "high" } })[0].texto, "High");
  assertEquals(S.selos({ concorrencia: { nivel: "high", lojas: 3 } })[0].texto, "High · 3 stores");
  const tudo = JSON.stringify([S.selos({ concorrencia: { nivel: "high" } }), S.selos({ queda: { de: 28, para: 17 } })]);
  assertEquals(/unknown|\b0 stores|undefined|null|NaN/i.test(tudo), false);
});

Deno.test("Next market to test: from the expansion when expanding, else from proximo_mercado", () => {
  assertEquals(S.proximo({ expansao: { paises: ["DE", "IT"], proximo: "ES" } }), "ES");
  assertEquals(S.proximo({ expansao: { paises: ["DE", "IT"], proximo: null } }), "");
  assertEquals(S.proximo({ expansao: { paises: ["DE"], proximo: null }, proximo_mercado: { pais: "ES" } }), "");
  assertEquals(S.proximo({ proximo_mercado: { pais: "ES" } }), "ES");
  assertEquals(S.proximo({ proximo_mercado: { pais: "Spain" } }), "");
  assertEquals(S.proximo(undefined), "");
  assertEquals(S.linhaProximo("ES"), "Next market to test: ES (no reach measured there yet)");
  assertEquals(S.linhaProximo(""), "");
});

Deno.test("e-mail alerts: one text per type", () => {
  assertEquals(S.alerta("queda", { de: 28, para: 17, dias: 3 }), "dropping fast: 28 → 17 ads in 3 days");
  assertEquals(S.alerta("expansao", { paises: ["DE", "IT"], proximo: "ES" }), "expanding to DE, IT (reach appeared this week)");
  assertEquals(S.alerta("concorrencia", { lojas: 11, nivel: "high", variacao: 4, pais: "FR" }), "competition rose to High (11 stores in FR, +4)");
  assertEquals(S.alerta("concorrencia", { lojas: 11, nivel: "high", variacao: null, pais: "FR" }), "competition rose to High (11 stores in FR)");
  assertEquals(S.alerta("concorrencia", { lojas: 11, nivel: "high", variacao: 0, pais: "FR" }), "competition rose to High (11 stores in FR)");
  assertEquals(S.alerta("concorrencia", { lojas: 11, nivel: "high", variacao: -2, pais: "FR" }), "competition rose to High (11 stores in FR)");
  assertEquals(S.alerta("parou", { desde: "2026-12-10" }), "stopped advertising");
  assertEquals(S.alerta("parou", null), "stopped advertising");
});

Deno.test("e-mail alerts: a detail that is not usable gives no line", () => {
  assertEquals(S.alerta("queda", {}), "");
  assertEquals(S.alerta("expansao", { paises: [] }), "");
  assertEquals(S.alerta("concorrencia", { lojas: 11, pais: "FR" }), "");
  assertEquals(S.alerta("proximo_mercado", { pais: "ES" }), "");
  assertEquals(S.alerta("outra", {}), "");
});

// ── the five types of migration 0045 ──────────────────────────────────────────────────────────────────────────
const PICO = { paises: [{ pais: "DE", semanas: 3, semana_pico: "2027-W03" }, { pais: "FR", semanas: 5, semana_pico: "2027-W05", alerta: true }] };
const KPI = { pais: "DE", alcance_7d: 310000, minimo: 250000, ok: true, fonte: "pais" };
const IDADE = { pais: "US", dias: 12, fase: "ideal" };
const CPC = { pais: "DE", cpc: 0.48, moeda: "USD", volume: 12100, fonte: "google" };
// deno-lint-ignore no-explicit-any
const frase = (b: any) => [b.icone, b.rotulo, b.resto].filter(Boolean).join(" ");
// deno-lint-ignore no-explicit-any
const cartao = (s: any) => S.selos(s).map(frase), pagina = (s: any) => S.selosPagina(s).map(frase);

Deno.test("numbers: 310k, 1.2M, 12.1k", () => {
  assertEquals([310000, 1200000, 12100, 250000, 1000, 999, 99960, 999600, 2000000].map(S.curto), ["310k", "1.2M", "12.1k", "250k", "1k", "999", "100k", "1M", "2M"]);
});

Deno.test("peak: the month of the Monday of the ISO week; 1–10 early, 11–20 mid, 21+ late", () => {
  assertEquals(S.epoca("2027-W03"), "mid-January");    // Monday 18 January 2027
  assertEquals(S.epoca("2027-W05"), "early-February"); // Monday 1 February 2027
  assertEquals(S.epoca("2027-W04"), "late-January");   // Monday 25 January 2027
  assertEquals(S.epoca("2026-W53"), "late-December");  // Monday 28 December 2026
  assertEquals(S.epoca("2027-W01"), "early-January");  // Monday 4 January 2027
  assertEquals(S.epoca("2026-W01"), "late-December");  // Monday 29 December 2025
  for (const x of ["", "2027-W00", "2027-W54", "2027-03", "W03", null, 202703]) assertEquals(S.epoca(x), "");
});

Deno.test("peak: card = the first country; \"next week\" for 1 week; page = up to 3 countries", () => {
  assertEquals(cartao({ pico: PICO }), ["📅 Peak in DE in ~3 weeks"]);
  assertEquals(cartao({ pico: { paises: [{ pais: "DE", semanas: 1, semana_pico: "2026-W52" }] } }), ["📅 Peak in DE next week"]);
  assertEquals(pagina({ pico: PICO }), ["📅 Peak season in DE usually around mid-January · launch now", "📅 Peak season in FR usually around early-February · launch now"]);
  const quatro = { paises: ["DE", "FR", "IT", "ES"].map((pais, i) => ({ pais, semanas: i + 2, semana_pico: "2027-W0" + (i + 3) })) };
  assertEquals(pagina({ pico: quatro }).length, 3);
  assertEquals(pagina({ pico: quatro })[2].startsWith("📅 Peak season in IT "), true);
  // weeks outside 1–8, no country, no list: no badge (never "no peak")
  for (const d of [{ paises: [] }, {}, null, { paises: [{ pais: "DE", semanas: 0, semana_pico: "2027-W03" }] }, { paises: [{ pais: "DE", semanas: 9, semana_pico: "2027-W03" }] },
    { paises: [{ pais: "Germany", semanas: 3, semana_pico: "2027-W03" }] }, { paises: [{ pais: "DE", semanas: "3", semana_pico: "2027-W03" }] }]) {
    assertEquals(S.selos({ pico: d }), []); assertEquals(S.selosPagina({ pico: d }), []);
  }
  // a week that cannot be read: the card still says in how many weeks; the page has no sentence for that country
  assertEquals(cartao({ pico: { paises: [{ pais: "DE", semanas: 3 }] } }), ["📅 Peak in DE in ~3 weeks"]);
  assertEquals(pagina({ pico: { paises: [{ pais: "DE", semanas: 3 }] } }), []);
});

Deno.test("collection KPI: only when ok is true; \"(EU reach)\" when the reach is the EU one", () => {
  assertEquals(cartao({ kpi_colecao: KPI }), ["✓ Collection KPI"]);
  assertEquals(pagina({ kpi_colecao: KPI }), ["✓ Collection KPI met · 310k reach / 7 days in DE (min 250k)"]);
  assertEquals(pagina({ kpi_colecao: { ...KPI, fonte: "ue" } }), ["✓ Collection KPI met · 310k reach / 7 days in DE (min 250k) (EU reach)"]);
  for (const ok of [false, null, undefined, "true", 1]) { assertEquals(S.selos({ kpi_colecao: { ...KPI, ok } }), []); assertEquals(S.selosPagina({ kpi_colecao: { ...KPI, ok } }), []); }
  assertEquals(pagina({ kpi_colecao: { ok: true } }), ["✓ Collection KPI met"]);
});

Deno.test("ad age: too early, the 4–30 day window, 30+ days; the low-budget line under it on the page", () => {
  assertEquals(cartao({ idade_anuncios: { pais: "US", dias: 2, fase: "cedo" } }), ["Too early · ads 2 days old"]);
  assertEquals(cartao({ idade_anuncios: { pais: "US", dias: 1, fase: "cedo" } }), ["Too early · ads 1 day old"]);
  assertEquals(cartao({ idade_anuncios: IDADE }), ["✓ 4–30 day window · 12 days"]);
  assertEquals(cartao({ idade_anuncios: { pais: "US", dias: 41, fase: "saturacao" } }), ["Ads 30+ days · may be saturating"]);
  assertEquals(pagina({ idade_anuncios: IDADE }), cartao({ idade_anuncios: IDADE }));
  assertEquals(S.linhasPagina({ idade_anuncios: IDADE }), [{ tipo: "idade_anuncios", texto: "Low-budget tests: up to 35 days" }]);
  for (const d of [{ dias: 12 }, { dias: 12, fase: "outra" }, {}, null]) { assertEquals(S.selos({ idade_anuncios: d }), []); assertEquals(S.linhasPagina({ idade_anuncios: d }), []); }
});

Deno.test("all-season demand: card = the first country; page = all of them", () => {
  assertEquals(cartao({ todo_ano: { paises: ["DE", "GB"] } }), ["♾️ All-season demand in DE"]);
  assertEquals(pagina({ todo_ano: { paises: ["DE", "GB"] } }), ["♾️ Search interest stays high all year in DE, GB · test any time"]);
  assertEquals(S.selos({ todo_ano: { paises: [] } }), []); assertEquals(S.selosPagina({ todo_ano: {} }), []);
});

Deno.test("Google CPC of the category: on the page only, always with the note", () => {
  assertEquals(S.selos({ cpc_categoria: CPC }), []); assertEquals(S.selosPagina({ cpc_categoria: CPC }), []);
  assertEquals(S.linhasPagina({ cpc_categoria: CPC }), [{ tipo: "cpc_categoria", texto: "Google search CPC for this category in DE: $0.48 · 12.1k searches/month",
    nota: "Google Ads search cost per click for the product category — not the Meta CPC you will pay." }]);
  assertEquals(S.linhasPagina({ cpc_categoria: { ...CPC, cpc: 1.5, moeda: "EUR", volume: 1200000 } })[0].texto, "Google search CPC for this category in DE: €1.50 · 1.2M searches/month");
  assertEquals(S.linhasPagina({ cpc_categoria: { ...CPC, volume: null } })[0].texto, "Google search CPC for this category in DE: $0.48");
  for (const d of [{ ...CPC, cpc: 0 }, { ...CPC, cpc: null }, { ...CPC, cpc: "0.48" }, { ...CPC, pais: "" }, { ...CPC, moeda: null }, {}]) assertEquals(S.linhasPagina({ cpc_categoria: d }), []);
});

Deno.test("the new badges come after the older ones, in a fixed order; the older ones are what they were", () => {
  const s = { queda: { de: 28, para: 17, dias: 3 }, concorrencia: { lojas: 6, nivel: "medium", variacao: 2, pais: "FR" }, todo_ano: { paises: ["DE"] }, idade_anuncios: IDADE, kpi_colecao: KPI, pico: PICO, cpc_categoria: CPC };
  // deno-lint-ignore no-explicit-any
  assertEquals(S.selos(s).map((b: any) => b.tipo), ["queda", "concorrencia", "pico", "kpi_colecao", "idade_anuncios", "todo_ano"]);
  // deno-lint-ignore no-explicit-any
  assertEquals(S.selosPagina(s).map((b: any) => b.tipo), ["queda", "concorrencia", "pico", "pico", "kpi_colecao", "todo_ano", "idade_anuncios"]);
  assertEquals(S.selos(s).slice(0, 2), S.selos({ queda: s.queda, concorrencia: s.concorrencia }));
  assertEquals(S.selosPagina(s).slice(0, 2), S.selos({ queda: s.queda, concorrencia: s.concorrencia }));
});

Deno.test("a card shows at most 3 signal badges, by priority, and how many are left out", () => {
  const todos = { queda: { de: 28, para: 17, dias: 3 }, expansao: { paises: ["DE"], proximo: null }, concorrencia: { lojas: 6, nivel: "medium", variacao: 2, pais: "FR" },
    todo_ano: { paises: ["DE"] }, idade_anuncios: IDADE, kpi_colecao: KPI, pico: PICO, cpc_categoria: CPC, parou: { desde: "2026-12-10" }, proximo_mercado: { pais: "ES" } };
  // deno-lint-ignore no-explicit-any
  const t = (s: any, max?: number) => { const c = S.selosCartao(s, max); return [c.selos.map((b: any) => b.tipo).join(","), c.mais]; };
  assertEquals(t(todos), ["queda,pico,kpi_colecao", 4]);
  assertEquals(t({ ...todos, queda: null }), ["pico,kpi_colecao,expansao", 3]);
  assertEquals(t({ ...todos, queda: null, pico: null, kpi_colecao: { ...KPI, ok: false } }), ["expansao,concorrencia,todo_ano", 1]);
  assertEquals(t({ concorrencia: todos.concorrencia, todo_ano: todos.todo_ano, idade_anuncios: IDADE }), ["concorrencia,todo_ano,idade_anuncios", 0]);
  assertEquals(t({ idade_anuncios: IDADE, queda: todos.queda }), ["queda,idade_anuncios", 0]);
  assertEquals(t({}), ["", 0]); assertEquals(t(null), ["", 0]); assertEquals(t({ cpc_categoria: CPC }), ["", 0]);
  assertEquals(t(todos, 7), ["queda,pico,kpi_colecao,expansao,concorrencia,todo_ano,idade_anuncios", 0]);
  // the badges themselves are the ones of selos(), and the page still has them all
  assertEquals(S.selosCartao(todos).selos[1], S.selos(todos).find((b: { tipo: string }) => b.tipo === "pico"));
  assertEquals(S.selosPagina(todos).length, 8);
});

Deno.test("e-mail: the peak line comes from the countries with alerta = true, not from the first of the list", () => {
  assertEquals(S.alerta("pico", PICO), "peak season in FR in ~5 weeks: launch now");
  assertEquals(S.alerta("pico", { paises: [{ pais: "FR", semanas: 6, semana_pico: "2027-W06", alerta: true }, { pais: "IT", semanas: 5, semana_pico: "2027-W05", alerta: true }] }),
    "peak season in FR in ~6 weeks and IT in ~5 weeks: launch now");
  assertEquals(S.alerta("pico", { paises: ["DE", "FR", "IT"].map((pais, i) => ({ pais, semanas: i + 4, semana_pico: "2027-W10", alerta: true })) }),
    "peak season in DE in ~4 weeks, FR in ~5 weeks and IT in ~6 weeks: launch now");
  assertEquals(S.alerta("pico", { paises: [{ pais: "DE", semanas: 1, semana_pico: "2026-W52", alerta: true }] }), "peak season in DE next week: launch now");
  // no country alerted (or alerta is not exactly true): no line
  assertEquals(S.alerta("pico", { paises: [{ pais: "DE", semanas: 3, semana_pico: "2027-W03" }, { pais: "FR", semanas: 5, semana_pico: "2027-W05", alerta: "true" }] }), "");
  assertEquals(S.alerta("pico", {}), "");
});

Deno.test("e-mail: the other four new types never give a line", () => {
  assertEquals(S.alerta("kpi_colecao", KPI), ""); assertEquals(S.alerta("idade_anuncios", IDADE), "");
  assertEquals(S.alerta("todo_ano", { paises: ["DE", "GB"] }), ""); assertEquals(S.alerta("cpc_categoria", CPC), "");
});
