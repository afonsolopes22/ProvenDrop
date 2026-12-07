// Trend and series of a collection's ad history (/evolucao.js, the same file the member area loads).
// The five trend vectors are the routine's own (_dados/tests/test_evolucao.py): the two must give the same answer.
import { assert, assertEquals } from "jsr:@std/assert@1";
import "../../../evolucao.js";

// deno-lint-ignore no-explicit-any
const ev = (globalThis as any).pdEvolucao;
const p = (l: [string, number | null][]) => l.map(([dia, valor]) => ({ dia, valor }));

Deno.test("tendencia: the routine's five vectors", () => {
  assertEquals(ev.tendencia(p([["2026-11-26", 99], ["2026-11-28", 80], ["2026-12-03", 28]])), { estado: "falling", pct: -72 });
  assertEquals(ev.tendencia(p([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 25]])), { estado: "growing", pct: 25 });
  assertEquals(ev.tendencia(p([["2026-11-26", 20], ["2026-11-30", 21], ["2026-12-03", 22]])), { estado: "stable", pct: 10 });
  assertEquals(ev.tendencia(p([["2026-12-01", 20], ["2026-12-03", 25]])), { estado: "not_enough", pct: null });
  assertEquals(ev.tendencia(p([["2026-11-20", 20], ["2026-12-01", 22], ["2026-12-03", 25]])), { estado: "not_enough", pct: null });
});

Deno.test("tendencia: reference is the point closest to 7 days; a tie goes to the older one", () => {
  // 6 and 8 days before the last check: both 1 day away from 7 → the 8-day point (100) is the reference
  assertEquals(ev.tendencia(p([["2026-11-25", 100], ["2026-11-27", 50], ["2026-12-03", 60]])), { estado: "falling", pct: -40 });
  // 5 and 7 days before: the 7-day one wins
  assertEquals(ev.tendencia(p([["2026-11-26", 40], ["2026-11-28", 10], ["2026-12-03", 60]])), { estado: "growing", pct: 50 });
  // order of the input does not matter
  assertEquals(ev.tendencia(p([["2026-12-03", 28], ["2026-11-26", 99], ["2026-11-28", 80]])), { estado: "falling", pct: -72 });
});

Deno.test("tendencia: reference of 0, empty values and the ±15 line", () => {
  assertEquals(ev.tendencia(p([["2026-11-26", 0], ["2026-11-30", 3], ["2026-12-03", 5]])), { estado: "not_enough", pct: null });
  // a point without a value is not a point: two real points left
  assertEquals(ev.tendencia(p([["2026-11-26", null], ["2026-11-30", 22], ["2026-12-03", 25]])), { estado: "not_enough", pct: null });
  assertEquals(ev.tendencia(p([["2026-11-26", 20], ["2026-11-30", 1], ["2026-12-03", 23]])), { estado: "growing", pct: 15 });
  assertEquals(ev.tendencia(p([["2026-11-26", 20], ["2026-11-30", 1], ["2026-12-03", 17]])), { estado: "falling", pct: -15 });
  // a half rounds to the even neighbour, like the routine (Python round): 14.5 → 14 (stable), not 15 (growing)
  assertEquals(ev.tendencia(p([["2026-11-26", 200], ["2026-11-30", 1], ["2026-12-03", 229]])), { estado: "stable", pct: 14 });
  assertEquals(ev.tendencia(p([["2026-11-26", 200], ["2026-11-30", 1], ["2026-12-03", 171]])), { estado: "stable", pct: -14 });
});

Deno.test("serie: history first, feed_dia.anuncios_meta only for days the routine did not measure", () => {
  const hist = [
    { link_colecao: "L", dia: "2026-12-02", anuncios_meta: 30, anuncios_google: null, alcance_eu: 0 },
    { link_colecao: "L", dia: "2026-12-01", anuncios_meta: 40, anuncios_google: 3, alcance_eu: "210000" },
  ];
  const feed = [
    { dia: "2026-11-28", anuncios_meta: 64, anuncios_google: 9, alcance_eu: 5000 },
    { dia: "2026-12-01", anuncios_meta: 99 },          // measured that day: the history row wins
    { dia: "2026-11-27", anuncios_meta: null },        // no value: no point
  ];
  const s = ev.serie(hist, feed);
  assertEquals(s.map((x: { dia: string }) => x.dia), ["2026-11-28", "2026-12-01", "2026-12-02"]);
  assertEquals(s[0], { dia: "2026-11-28", meta: 64, google: null, alcance: null, metodo: null, doFeed: true });
  assertEquals(s[1], { dia: "2026-12-01", meta: 40, google: 3, alcance: 210000, metodo: null });
  assertEquals(s[2].alcance, null, "a reach of 0 is not a measurement");
  assertEquals(ev.alcance(s), [{ dia: "2026-12-01", valor: 210000 }]);
  assertEquals(ev.serie([], feed).length, 2, "without history: the two feed days that have a value");
  assertEquals(ev.serie(null, null), []);
});

Deno.test("anuncios: Meta series, Google as a second line; Google alone when there never were Meta ads", () => {
  const dois = ev.anuncios(ev.serie([
    { dia: "2026-11-26", anuncios_meta: 20, anuncios_google: 5 }, { dia: "2026-11-30", anuncios_meta: 22, anuncios_google: null },
    { dia: "2026-12-03", anuncios_meta: 25, anuncios_google: 50 }], []));
  assertEquals(dois.fonte, "meta");
  assertEquals(dois.pontos.map((x: { valor: number }) => x.valor), [20, 22, 25]);
  assertEquals(dois.segunda.map((x: { valor: number }) => x.valor), [5, 50]);
  const soGoogle = ev.serie([
    { dia: "2026-11-26", anuncios_meta: 0, anuncios_google: 10 }, { dia: "2026-11-30", anuncios_meta: null, anuncios_google: 11 },
    { dia: "2026-12-03", anuncios_meta: 0, anuncios_google: 14 }], []);
  assertEquals(ev.anuncios(soGoogle).fonte, "google");
  assertEquals(ev.anuncios(soGoogle).segunda, []);
  // the trend is on the series the tab shows: Google here (+40%), Meta above (+25%, Google's ×10 does not count)
  assertEquals(ev.tendenciaDaSerie(soGoogle), { estado: "growing", pct: 40 });
  assertEquals(ev.tendenciaDaSerie(ev.serie([
    { dia: "2026-11-26", anuncios_meta: 20, anuncios_google: 5 }, { dia: "2026-11-30", anuncios_meta: 22 },
    { dia: "2026-12-03", anuncios_meta: 25, anuncios_google: 50 }], [])), { estado: "growing", pct: 25 });
  // Meta at 0 on every check and no Google: the Meta series, zeros included (a real 0 is a point)
  assertEquals(ev.anuncios(ev.serie([{ dia: "2026-12-01", anuncios_meta: 0 }, { dia: "2026-12-02", anuncios_meta: 0 }], [])).pontos.length, 2);
});

Deno.test("razaoSemAlcance and labels", () => {
  assertEquals(ev.razaoSemAlcance({ plataformas: ["google"], mercado_destaque: "GB" }), "Google only — Google doesn’t publish reach.");
  assertEquals(ev.razaoSemAlcance({ plataformas: ["meta", "google"], mercado_destaque: "gb" }), "Outside the EU — Meta doesn’t publish reach there.");
  assertEquals(ev.razaoSemAlcance({ plataformas: ["meta"], mercado_destaque: "NO" }), "Outside the EU — Meta doesn’t publish reach there.");
  assertEquals(ev.razaoSemAlcance({ plataformas: ["meta"], mercado_destaque: "ES" }), "Reach is measured weekly — not enough checks yet.");
  assertEquals(ev.razaoSemAlcance({}), "Reach is measured weekly — not enough checks yet.");
  assertEquals(ev.etiqueta({ estado: "growing", pct: 25 }).texto, "↑ growing +25% (7d)");
  assertEquals(ev.etiqueta({ estado: "falling", pct: -72 }).texto, "↓ falling −72% (7d)");
  assertEquals(ev.etiqueta({ estado: "stable", pct: 10 }).texto, "→ stable");
  assertEquals(ev.etiqueta({ estado: "not_enough", pct: null }).texto, "Not enough data yet");
  assertEquals([ev.pctTexto(25), ev.pctTexto(-72), ev.pctTexto(0)], ["+25%", "−72%", "0%"]);
  assert(ev.etiqueta({ estado: "not_enough", pct: null }).cls === "none");
});

// ── 2026-12-07: the chart marks the measurements made with an older method ───────────────────────────────────────
Deno.test("method: the points of the Meta series say whether they were measured the current way", () => {
  const s = ev.serie([
    { dia: "2026-11-28", anuncios_meta: 21, metodo: "url" },
    { dia: "2026-12-02", anuncios_meta: 30, metodo: null },
    { dia: "2026-12-05", anuncios_meta: 33, metodo: "curto" },
    { dia: "2026-12-06", anuncios_meta: 64, anuncios_google: 3, metodo: "dominio" },
    { dia: "2026-12-07", anuncios_meta: 66, metodo: "dominio" },
  ], [{ dia: "2026-12-01", anuncios_meta: 25 }]);
  assertEquals(s.map((x: { dia: string; metodo: string | null }) => [x.dia, x.metodo]), [["2026-11-28", "url"], ["2026-12-01", null], ["2026-12-02", null], ["2026-12-05", "curto"], ["2026-12-06", "dominio"], ["2026-12-07", "dominio"]]);
  const a = ev.anuncios(s);
  // every point is still there (nothing is hidden), the older ones are flagged
  assertEquals(a.pontos.map((p: { dia: string; valor: number; antigo: boolean }) => [p.dia, p.valor, p.antigo]),
    [["2026-11-28", 21, true], ["2026-12-01", 25, true], ["2026-12-02", 30, true], ["2026-12-05", 33, true], ["2026-12-06", 64, false], ["2026-12-07", 66, false]]);
  assertEquals(ev.NOTA_ANTIGO, "Older measurement method — not comparable");
  // the Google line and the reach are not about the method: no flag
  assertEquals(a.segunda, [{ dia: "2026-12-06", valor: 3 }]);
  assertEquals(ev.alcance(ev.serie([{ dia: "2026-12-01", alcance_eu: 1000, metodo: "url" }], [])), [{ dia: "2026-12-01", valor: 1000 }]);
  // a collection shown by its Google series: no flags either
  const g = ev.anuncios(ev.serie([{ dia: "2026-12-01", anuncios_google: 4, metodo: "url" }], []));
  assertEquals(g.pontos, [{ dia: "2026-12-01", valor: 4 }]);
});

Deno.test("method: the trend of evolucao.js (mirror of the routine) is not changed by the flag", () => {
  const s = ev.serie([{ dia: "2026-11-26", anuncios_meta: 20, metodo: "url" }, { dia: "2026-11-30", anuncios_meta: 25 }, { dia: "2026-12-03", anuncios_meta: 30, metodo: "dominio" }], []);
  assertEquals(ev.tendenciaDaSerie(s), { estado: "growing", pct: 50 });
});
