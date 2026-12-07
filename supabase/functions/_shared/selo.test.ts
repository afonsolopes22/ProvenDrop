// Trend badge of a collection (/selo.js, the same file the member area loads): Growing / Slowing down /
// No longer advertising, or no badge at all.
import { assert, assertEquals } from "jsr:@std/assert@1";
import "../../../selo.js";

// deno-lint-ignore no-explicit-any
const selo = (globalThis as any).pdSelo;
// a measurement is [day, Meta ads] or [day, Meta ads, method]; without a method it is the routine's current one
// ("dominio"), the only one the badge compares (2026-12-07)
type Med = [string, number | null] | [string, number | null, string | null];
const m = (l: Med[]) => l.map(([dia, anuncios_meta, metodo = "dominio"]) => ({ dia, anuncios_meta, metodo }));
// "today" of the tests: the day of the last measurement they use, unless a test says otherwise
const HOJE = "2026-12-03";
const t = (l: Med[], fim?: string | null, hoje: string | null = HOJE) => selo.tendencia(m(l), fim, hoje);

Deno.test("constants live in one place", () => {
  assertEquals(selo.CONST, { LIMIAR: 0.30, JANELA: 7, MIN: 5, MAX: 9, MIN_MEDICOES: 3, MAX_IDADE: 3 });
});

Deno.test("slowing down: 69 → 38 in 7 days", () => {
  const s = t([["2026-11-26", 69], ["2026-11-30", 50], ["2026-12-03", 38]]);
  assertEquals(s.tipo, "slowing");
  assertEquals(s.rotulo, "Slowing down");
  assertEquals(s.icone, "📉");
  assertEquals(s.texto, "69 → 38 ads in 7 days");
  assertEquals([s.base, s.ultima, s.dias], [69, 38, 7]);
});

Deno.test("growing: 20 → 30", () => {
  const s = t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]]);
  assertEquals([s.tipo, s.rotulo, s.icone, s.texto], ["growing", "Growing", "📈", "20 → 30 ads in 7 days"]);
});

Deno.test("between the two thresholds: no badge", () => {
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 24]]), null);
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 16]]), null);
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 20]]), null);
});

Deno.test("exactly ±30% counts (no rounding surprises)", () => {
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 1], ["2026-12-03", 26]]).tipo, "growing");
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 1], ["2026-12-03", 14]]).tipo, "slowing");
  assertEquals(t([["2026-11-26", 10], ["2026-11-30", 1], ["2026-12-03", 13]]).tipo, "growing");
  assertEquals(t([["2026-11-26", 10], ["2026-11-30", 1], ["2026-12-03", 7]]).tipo, "slowing");
  assertEquals(t([["2026-11-26", 100], ["2026-11-30", 1], ["2026-12-03", 129]]), null);
  assertEquals(t([["2026-11-26", 100], ["2026-11-30", 1], ["2026-12-03", 71]]), null);
});

Deno.test("fewer than 3 measurements: no badge", () => {
  assertEquals(t([["2026-11-26", 20], ["2026-12-03", 40]]), null);
  assertEquals(t([["2026-12-03", 40]]), null);
  assertEquals(t([]), null);
  assertEquals(selo.tendencia(null, null, HOJE), null);
  // a row without a Meta value is not a measurement: two real ones left
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", null], ["2026-12-03", 40]]), null);
});

Deno.test("base outside the 5 to 9 day window: no badge", () => {
  // 12 days and 2 days before the last one
  assertEquals(t([["2026-11-21", 20], ["2026-12-01", 22], ["2026-12-03", 40]]), null);
  // 4 and 10 days: both just outside
  assertEquals(t([["2026-11-23", 20], ["2026-11-29", 22], ["2026-12-03", 40]]), null);
  // 5 and 9 days are inside
  assertEquals(t([["2026-11-20", 1], ["2026-11-28", 20], ["2026-12-03", 40]]).texto, "20 → 40 ads in 5 days");
  assertEquals(t([["2026-11-24", 20], ["2026-12-02", 39], ["2026-12-03", 40]]).texto, "20 → 40 ads in 9 days");
});

Deno.test("old data: no badge when the last measurement is more than 3 days old", () => {
  const sobe: [string, number][] = [["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]];
  const desce: [string, number][] = [["2026-11-26", 69], ["2026-11-30", 50], ["2026-12-03", 38]];
  // 0 to 3 days old: the badge is there
  for (const hoje of ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]) {
    assertEquals(t(sobe, null, hoje).tipo, "growing", hoje);
    assertEquals(t(desce, null, hoje).tipo, "slowing", hoje);
  }
  // 4 days and more: nothing
  for (const hoje of ["2026-12-07", "2026-12-20", "2027-01-03"]) {
    assertEquals(t(sobe, null, hoje), null, hoje);
    assertEquals(t(desce, null, hoje), null, hoje);
  }
  // the text still counts the days between the two measurements, not the days until today
  assertEquals(t(sobe, null, "2026-12-06").texto, "20 → 30 ads in 7 days");
  // today may come with a time
  assertEquals(t(sobe, null, "2026-12-06T23:59:00").tipo, "growing");
  // without a valid "today" the age cannot be known: no badge
  assertEquals(t(sobe, null, null), null);
  assertEquals(t(sobe, null, "soon"), null);
  assertEquals(selo.tendencia(m(sobe), null), null);
  // "No longer advertising" does not depend on the age of the measurements, nor on "today"
  assertEquals(t(sobe, "2026-12-01", "2027-01-03").tipo, "stopped");
  assertEquals(selo.tendencia(m(sobe), "2026-12-01").texto, "Stopped advertising on 1 Dec");
});

Deno.test("last measurement of 0: Slowing down says \"0 active ads at last check\"", () => {
  const s = t([["2026-11-26", 30], ["2026-11-30", 12], ["2026-12-03", 0]]);
  assertEquals([s.tipo, s.rotulo, s.icone, s.texto], ["slowing", "Slowing down", "📉", "0 active ads at last check"]);
  assertEquals([s.base, s.ultima, s.dias], [30, 0, 7]);
  // 1 ad left is still written the usual way
  assertEquals(t([["2026-11-26", 30], ["2026-11-30", 12], ["2026-12-03", 1]]).texto, "30 → 1 ads in 7 days");
  // 0 → 0 has no base: no badge
  assertEquals(t([["2026-11-26", 0], ["2026-11-30", 0], ["2026-12-03", 0]]), null);
});

Deno.test("base of 0: no badge", () => {
  assertEquals(t([["2026-11-26", 0], ["2026-11-30", 3], ["2026-12-03", 5]]), null);
});

Deno.test("stopped: No longer advertising, even with measurements going up", () => {
  const s = t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]], "2026-12-01");
  assertEquals([s.tipo, s.rotulo, s.icone, s.texto], ["stopped", "No longer advertising", "⏹", "Stopped advertising on 1 Dec"]);
  // without any measurement too
  assertEquals(t([], "2026-11-09").texto, "Stopped advertising on 9 Nov");
  assertEquals(selo.tendencia(null, "2026-01-31T00:00:00+00:00").texto, "Stopped advertising on 31 Jan");
  // an empty "stopped" day is "not stopped"
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]], "").tipo, "growing");
  assertEquals(t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]], null).tipo, "growing");
});

Deno.test("missing days are never invented: the base is the real measurement closest to 7 days", () => {
  // nothing measured 7 days before: the real point 6 days before is the base, and the text says 6 days
  const a = t([["2026-11-20", 99], ["2026-11-26", null], ["2026-11-27", 20], ["2026-12-03", 30]]);
  assertEquals([a.tipo, a.texto], ["growing", "20 → 30 ads in 6 days"]);
  // 5 and 8 days before: the 8-day one is closer to 7
  const b = t([["2026-11-25", 40], ["2026-11-28", 100], ["2026-12-03", 20]]);
  assertEquals([b.tipo, b.texto], ["slowing", "40 → 20 ads in 8 days"]);
  // 6 and 8 days before (a tie): the older one, like the chart's trend
  assertEquals(t([["2026-11-25", 100], ["2026-11-27", 50], ["2026-12-03", 60]]).texto, "100 → 60 ads in 8 days");
  // a gap right where the base would be, and only far points left: no badge (nothing is interpolated)
  assertEquals(t([["2026-11-10", 10], ["2026-11-20", 20], ["2026-12-03", 40]]), null);
});

Deno.test("only anuncios_meta counts, the order of the rows does not matter, dates may carry a time", () => {
  const linhas = [
    { dia: "2026-12-03T00:00:00", anuncios_meta: 30, anuncios_google: 1, alcance_eu: 5, metodo: "dominio" },
    { dia: "2026-11-26", anuncios_meta: "20", anuncios_google: 900, alcance_eu: 9e6, metodo: "dominio" },
    { dia: "2026-11-30", anuncios_meta: 25, anuncios_google: null, alcance_eu: null, metodo: "dominio" },
    { dia: "not a day", anuncios_meta: 500, metodo: "dominio" },
    { dia: "2026-11-27", anuncios_meta: "", metodo: "dominio" },
  ];
  assertEquals(selo.tendencia(linhas, null, HOJE).texto, "20 → 30 ads in 7 days");
  // Google going up alone gives nothing
  assertEquals(selo.tendencia([{ dia: "2026-11-26", anuncios_meta: 0, anuncios_google: 5, metodo: "dominio" }, { dia: "2026-11-30", anuncios_meta: 0, anuncios_google: 9, metodo: "dominio" }, { dia: "2026-12-03", anuncios_meta: 0, anuncios_google: 50, metodo: "dominio" }], null, HOJE), null);
});

Deno.test("numbers are written like the rest of the platform; no Portuguese in any text", () => {
  assertEquals(t([["2026-11-26", 1000], ["2026-11-30", 1], ["2026-12-03", 2500]]).texto, "1,000 → 2,500 ads in 7 days");
  const textos = [t([["2026-11-26", 69], ["2026-11-30", 50], ["2026-12-03", 38]]), t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]]), t([], "2026-12-01")]
    .map((s) => `${s.rotulo} ${s.texto}`).join(" ");
  assert(!/[áàâãéêíóôõúç]|\b(dias|anúncios|anuncios|crescer|parou|em)\b/i.test(textos), textos);
});

// ── 2026-12-07: only measurements made with the same method are compared ─────────────────────────────────────────
// Until 2026-12-05 the routine counted the ads another way (search by the collection URL, or a short scroll) and saw
// fewer of them; since 2026-12-06 it counts by domain. One against the other is not growth.
Deno.test("method: 21 (url, 28 Nov) → 64 (dominio, 6 Dec) is not growth: no badge", () => {
  const h = "2026-12-06";
  assertEquals(t([["2026-11-28", 21, "url"], ["2026-12-06", 64]], null, h), null);
  // with more measurements around it too, old method or unknown (null) alike
  assertEquals(t([["2026-11-28", 21, "url"], ["2026-12-02", 30, "url"], ["2026-12-06", 64]], null, h), null);
  assertEquals(t([["2026-11-28", 21, null], ["2026-12-02", 30, null], ["2026-12-06", 64]], null, h), null);
  assertEquals(t([["2026-11-28", 21, "curto"], ["2026-12-02", 30, "curto"], ["2026-12-06", 64]], null, h), null);
  // three measurements by domain, but the one 5 to 9 days before is of the old method: still no badge
  assertEquals(t([["2026-11-29", 21, "url"], ["2026-12-04", 60], ["2026-12-05", 62], ["2026-12-06", 64]], null, h), null);
  // rows without the column at all (before migration 0040): no Growing / Slowing down
  assertEquals(selo.tendencia([{ dia: "2026-11-29", anuncios_meta: 20 }, { dia: "2026-12-03", anuncios_meta: 25 }, { dia: "2026-12-06", anuncios_meta: 30 }], null, h), null);
});

Deno.test("method: 40 (dominio) → 60 (dominio) in 7 days is Growing", () => {
  const s = t([["2026-12-06", 40], ["2026-12-10", 50], ["2026-12-13", 60]], null, "2026-12-13");
  assertEquals([s.tipo, s.rotulo, s.texto], ["growing", "Growing", "40 → 60 ads in 7 days"]);
  assertEquals([s.base, s.ultima, s.dias], [40, 60, 7]);
  // the old measurements around them change nothing: they are not there for the badge
  const c = t([["2026-11-28", 5, "url"], ["2026-12-05", 900, "curto"], ["2026-12-06", 40], ["2026-12-07", 1, null], ["2026-12-10", 50], ["2026-12-13", 60]], null, "2026-12-13");
  assertEquals(c.texto, "40 → 60 ads in 7 days");
  // and the same down
  assertEquals(t([["2026-12-06", 60], ["2026-12-10", 50], ["2026-12-13", 40]], null, "2026-12-13").texto, "60 → 40 ads in 7 days");
});

Deno.test("method: a base by domain only 4 days before: no badge", () => {
  assertEquals(t([["2026-12-06", 40], ["2026-12-08", 50], ["2026-12-10", 60]], null, "2026-12-10"), null);
  // the old-method row inside the window does not stand in for it
  assertEquals(t([["2026-12-03", 40, "url"], ["2026-12-06", 40], ["2026-12-08", 50], ["2026-12-10", 60]], null, "2026-12-10"), null);
});

Deno.test("method: the last measurement is the last one by domain; an old-method row after it is not compared", () => {
  // 13 Dec measured the old way (a partial count): the badge still reads the 12 Dec count by domain
  const s = t([["2026-12-05", 40], ["2026-12-09", 50], ["2026-12-12", 60], ["2026-12-13", 9, "curto"]], null, "2026-12-13");
  assertEquals(s.texto, "40 → 60 ads in 7 days");
});

Deno.test("method: No longer advertising does not depend on the method", () => {
  assertEquals(t([["2026-11-28", 21, "url"], ["2026-12-06", 64]], "2026-12-06").tipo, "stopped");
});

Deno.test("serie(): the measurements the badge compares, oldest first (for the small chart next to it)", () => {
  assertEquals(selo.comparaveis([{ dia: "2026-12-07", anuncios_meta: 50, metodo: "dominio" }, { dia: "2026-12-01", anuncios_meta: 21, metodo: "url" },
    { dia: "2026-12-06", anuncios_meta: 40, metodo: "dominio" }, { dia: "2026-12-08", anuncios_meta: null, metodo: "dominio" }]),
    [{ dia: "2026-12-06", valor: 40 }, { dia: "2026-12-07", valor: 50 }]);
  assertEquals(selo.comparaveis(null), []);
  assertEquals(selo.METODO, "dominio");
});

Deno.test("janela(): the two measurements the badge compares, whatever the change (Saved tab)", () => {
  const j = (l: Med[], hoje: string | null = HOJE) => selo.janela(m(l), hoje);
  // +20%: no badge, but there is a comparison to show
  assertEquals(j([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 24]]), { base: 20, ultima: 24, dias: 7, diaBase: "2026-11-26", diaUltima: "2026-12-03" });
  assertEquals(selo.textoJanela(j([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 24]])), "20 → 24 ads in 7 days");
  assertEquals(selo.textoJanela({ base: 30, ultima: 0, dias: 7 }), "0 active ads at last check");
  // the same rules as the badge: 3 measurements, a base 5 to 9 days before, fresh data, the current method only
  assertEquals(j([["2026-11-26", 20], ["2026-12-03", 24]]), null);
  assertEquals(j([["2026-11-30", 20], ["2026-12-01", 22], ["2026-12-03", 24]]), null);
  assertEquals(j([["2026-11-26", 20], ["2026-11-30", 22], ["2026-12-03", 24]], "2026-12-07"), null);
  assertEquals(j([["2026-11-26", 20, "url"], ["2026-11-30", 22], ["2026-12-03", 24]]), null);
  assertEquals(j([["2026-11-26", 0], ["2026-11-30", 22], ["2026-12-03", 24]]), null);
  // and the badge is still built on it
  const s = t([["2026-11-26", 20], ["2026-11-30", 25], ["2026-12-03", 30]]);
  assertEquals([s.base, s.ultima, s.dias, s.texto], [20, 30, 7, "20 → 30 ads in 7 days"]);
});
