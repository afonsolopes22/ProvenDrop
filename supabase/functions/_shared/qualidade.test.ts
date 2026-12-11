// Quality of a store of the "Stores" tab (/qualidade.js, the same file the member area loads): "proven" (scaling),
// "testing" (many new ads with low reach) or "unknown". 2026-12-07.
import { assertEquals } from "jsr:@std/assert@1";
import "../../../qualidade.js";

// deno-lint-ignore no-explicit-any
const Q = (globalThis as any).pdQualidade;
// deno-lint-ignore no-explicit-any
const q = (d: any) => Q.qualidade(d);

Deno.test("constants live in one place", () => {
  assertEquals(Q.CONST, { UE: ["DE", "FR", "IT", "ES", "DK"], ALCANCE_BAIXO: 10000, ANUNCIOS_MUITOS: 50, PCT_NOVOS: 70, MADUROS_MIN: 10, ALCANCE_ALTO: 50000 });
});

// ── the five cases of the request ──
Deno.test("200 active ads, top reach 2 000 (DE) → testing", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 200, alcance_top: 2000 }), "testing");
});
Deno.test("30 active ads, 80% new → testing", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 30, pct_novos_7d: 80 }), "testing");
  assertEquals(q({ pais: "US", anuncios_meta: 30, pct_novos_7d: 80 }), "testing");
  assertEquals(q({ anuncios_meta: 30, pct_novos_7d: 80 }), "testing", "the age rule needs no country");
});
Deno.test("25 mature ads + reach 120 000 → proven", () => {
  assertEquals(q({ pais: "DE", anuncios_maduros: 25, alcance_top: 120000 }), "proven");
  assertEquals(q({ anuncios_maduros: 25, alcance_top: 120000 }), "proven", "the reach is enough, whatever the country");
});
Deno.test("US with 15 mature ads → proven (no reach outside the EU)", () => {
  assertEquals(q({ pais: "US", anuncios_maduros: 15 }), "proven");
  assertEquals(q({ pais: "gb", anuncios_maduros: 10 }), "proven");
  assertEquals(q({ pais: "CA", anuncios_maduros: 10, anuncios_meta: 400 }), "proven");
});
Deno.test("no data → unknown", () => {
  assertEquals(q({}), "unknown");
  assertEquals(q(null), "unknown");
  assertEquals(q(undefined), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: null, anuncios_maduros: null, pct_novos_7d: null, alcance_top: null }), "unknown");
  assertEquals(q({ pais: "US", anuncios_meta: 300 }), "unknown", "many ads alone say nothing");
});

// ── what is not measured is never read as 0 ──
Deno.test("a reach that was not measured is not a low reach", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 200 }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: 200, alcance_top: null }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: 200, alcance_top: "" }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: 200, alcance_top: "abc" }), "unknown");
});
Deno.test("EU with 10+ mature ads and no reach measured → unknown", () => {
  assertEquals(q({ pais: "FR", anuncios_maduros: 40 }), "unknown");
  assertEquals(q({ pais: "FR", anuncios_maduros: 40, alcance_top: 49999 }), "unknown");
  assertEquals(q({ pais: "FR", anuncios_maduros: 40, alcance_top: 50000 }), "proven");
});
Deno.test("a country that is missing is not a country outside the EU", () => {
  assertEquals(q({ anuncios_maduros: 40 }), "unknown");
  assertEquals(q({ pais: "", anuncios_maduros: 40 }), "unknown");
  assertEquals(q({ anuncios_meta: 200, alcance_top: 2000 }), "unknown", "the low-reach rule is for an EU country");
});
Deno.test("measured zeros of the ads' age are measurements; a reach of 0 is not one", () => {
  assertEquals(q({ pais: "US", anuncios_maduros: 0, pct_novos_7d: 0 }), "unknown");
  assertEquals(q({ pais: "US", anuncios_maduros: 15, pct_novos_7d: 0 }), "proven");
  // as everywhere in the member area: Meta publishes no reach of 0, so a 0 is "not measured"
  assertEquals(q({ pais: "DE", anuncios_meta: 60, alcance_top: 0 }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_maduros: 25, alcance_top: 0 }), "unknown");
});

// ── thresholds ──
Deno.test("thresholds: 50 ads, 10 000 reach, 70% new, 10 mature ads", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 49, alcance_top: 2000 }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: 50, alcance_top: 9999 }), "testing");
  assertEquals(q({ pais: "DE", anuncios_meta: 50, alcance_top: 10000 }), "unknown");
  assertEquals(q({ pais: "US", pct_novos_7d: 69.9 }), "unknown");
  assertEquals(q({ pais: "US", pct_novos_7d: 70 }), "testing");
  assertEquals(q({ pais: "US", anuncios_maduros: 9 }), "unknown");
  assertEquals(q({ pais: "US", anuncios_maduros: 10 }), "proven");
});
Deno.test("the low-reach rule is only for EU countries", () => {
  // the reach was measured in an EU country; seen from the US only the age of the ads counts
  assertEquals(q({ pais: "US", anuncios_meta: 200, alcance_top: 2000 }), "unknown");
  assertEquals(q({ pais: "US", anuncios_meta: 200, alcance_top: 2000, anuncios_maduros: 30 }), "proven");
  for (const cc of ["DE", "FR", "IT", "ES", "DK"]) assertEquals(q({ pais: cc, anuncios_meta: 200, alcance_top: 2000 }), "testing", cc);
});

// ── testing is checked before proven ──
Deno.test("testing wins over proven", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 200, alcance_top: 2000, anuncios_maduros: 25 }), "testing");
  assertEquals(q({ pais: "US", anuncios_maduros: 15, pct_novos_7d: 80 }), "testing");
  assertEquals(q({ pais: "DE", anuncios_maduros: 25, alcance_top: 49999, anuncios_meta: 20, pct_novos_7d: 75 }), "testing");
});

Deno.test("numbers that arrive as text (PostgREST numeric) count", () => {
  assertEquals(q({ pais: "de", anuncios_meta: "200", alcance_top: "2000" }), "testing");
  assertEquals(q({ pais: "US", pct_novos_7d: "80.0" }), "testing");
  assertEquals(q({ pais: "US", anuncios_maduros: "15" }), "proven");
});

// ── the value the routine saved wins; the rule only fills in when it is missing ──
Deno.test("de(): the saved quality is read as it is; the rule runs when it is missing or not one of the three", () => {
  const proven = { pais: "US", anuncios_maduros: 15 };
  assertEquals(Q.de("testing", proven), "testing");
  assertEquals(Q.de("unknown", proven), "unknown");
  assertEquals(Q.de("proven", {}), "proven");
  assertEquals(Q.de(null, proven), "proven");
  assertEquals(Q.de("", proven), "proven");
  assertEquals(Q.de("PROVEN ", {}), "proven");
  assertEquals(Q.de("a testar", proven), "proven");
  assertEquals(Q.de(undefined, {}), "unknown");
});

Deno.test("eUE()", () => {
  assertEquals(["DE", "fr", " IT", "ES", "DK"].map(Q.eUE), [true, true, true, true, true]);
  assertEquals(["US", "CA", "GB", "", null, undefined, "PT"].map(Q.eUE), [false, false, false, false, false, false, false]);
});

// "N de M" is how the routine writes it (alcance_top_n); the member area shows "N of M ads".
Deno.test("partes(): the routine's \"N de M\" → { n, m }", () => {
  assertEquals(Q.partes("2 de 3"), { n: 2, m: 3 });
  assertEquals(Q.partes(" 3 de 120 "), { n: 3, m: 120 });
  assertEquals(Q.partes("3 of 3"), { n: 3, m: 3 });
  assertEquals(Q.partes("2/3"), { n: 2, m: 3 });
  assertEquals(Q.partes("4 de 3"), null, "more measured than there are");
  assertEquals(Q.partes("0 de 3"), null);
  assertEquals(Q.partes("dois de três"), null);
  assertEquals(Q.partes(""), null);
  assertEquals(Q.partes(null), null);
});

// 2026-12-11: many new ads with a high reach is a store that is SCALING, not testing.
Deno.test("70% new ads only means testing with a top reach under 50 000, or not measured yet", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 30, pct_novos_7d: 80, alcance_top: 49999 }), "testing");
  assertEquals(q({ pais: "DE", anuncios_meta: 30, pct_novos_7d: 80, alcance_top: 50000 }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_meta: 30, pct_novos_7d: 80 }), "testing", "reach not measured yet");
  assertEquals(q({ pais: "DE", anuncios_meta: 30, pct_novos_7d: 80, alcance_top: 0 }), "testing", "a reach of 0 is not measured");
  assertEquals(q({ pais: "US", anuncios_meta: 30, pct_novos_7d: 80 }), "testing", "outside the EU there is no reach");
  assertEquals(q({ pais: "US", anuncios_meta: 30, pct_novos_7d: 80, alcance_top: 543073 }), "unknown", "the reach is the store's, measured in the EU");
});
Deno.test("many new ads with a high reach: proven or unknown by the rest of the rule", () => {
  assertEquals(q({ pais: "DE", anuncios_meta: 57, anuncios_maduros: 13, pct_novos_7d: 70, alcance_top: 543073 }), "proven");
  assertEquals(q({ pais: "FR", anuncios_meta: 69, anuncios_maduros: null, pct_novos_7d: 71, alcance_top: 144724 }), "unknown");
  assertEquals(q({ pais: "DE", anuncios_maduros: 25, alcance_top: 120000, pct_novos_7d: 75 }), "proven");
  assertEquals(q({ pais: "US", anuncios_maduros: 15, alcance_top: 120000, pct_novos_7d: 75 }), "proven");
});
