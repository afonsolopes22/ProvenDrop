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
