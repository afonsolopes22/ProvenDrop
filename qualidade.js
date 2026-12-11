/* ProvenDrop · quality of a store of the "Stores" tab (2026-12-07; migration 0042).
   ONE implementation of the rule, with its thresholds in one place. Classic script on purpose (no export statement),
   like selo.js and evolucao.js: app.html loads it before app.js (window.pdQualidade) and the tests import it for its
   side effect (globalThis.pdQualidade). Tests: supabase/functions/_shared/qualidade.test.ts.

   Why: ranking stores by active Meta ads puts on top the ones that test hundreds of ads on tiny budgets (a main ad
   with about 2 000 views). The research routine now measures, per store:
     - per day and country (loja_historico): anuncios_meta (active ads), anuncios_maduros (active ads that started 14
       or more days ago) and pct_novos_7d (% of the active ads that started less than 7 days ago);
     - per store (lojas): alcance_top, the added EU reach of its 2-3 main ads, measured in one EU country.
   The routine also saves the result (lojas.qualidade). The member area reads that value; this rule only fills in when
   it is missing: de(saved, data).

   Rule, for a store seen in one country (testing is checked first):
     testing  if (the country is in the EU and alcance_top < 10 000 with anuncios_meta ≥ 50) or (pct_novos_7d ≥ 70
              and alcance_top < 50 000 or not measured yet). Since 2026-12-11: many new ads with a high reach is a
              store that is scaling, not testing;
     proven   if anuncios_maduros ≥ 10 and (alcance_top ≥ 50 000 or the country is outside the EU, where Meta
              publishes no reach);
     unknown  otherwise.
   What was not measured is never read as 0: an empty value makes its condition false. A measured 0 of mature ads or
   of new ads is a measurement; a reach of 0 is not one (Meta publishes no reach of 0), as everywhere in the member
   area. A country that is missing is neither in the EU nor outside it. */
(function (g) {
  "use strict";
  /* The thresholds, in one place (first values, to be calibrated). */
  var UE = ["DE", "FR", "IT", "ES", "DK"];   /* the EU markets of the routine: the only ones with a public reach */
  var ALCANCE_BAIXO = 10000, ANUNCIOS_MUITOS = 50, PCT_NOVOS = 70, MADUROS_MIN = 10, ALCANCE_ALTO = 50000;
  var VALORES = ["proven", "testing", "unknown"];

  /* A value that is really there: null, "" and anything that is not a finite number ≥ 0 are "not measured". */
  function num(v) { if (v == null || v === "" || typeof v === "boolean") return null; var n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; }
  function cc(v) { return String(v == null ? "" : v).trim().toUpperCase(); }
  function eUE(pais) { return UE.indexOf(cc(pais)) >= 0; }

  /* d: { pais, anuncios_meta, anuncios_maduros, pct_novos_7d, alcance_top } → "proven" | "testing" | "unknown". */
  function qualidade(d) {
    d = d || {};
    var pais = cc(d.pais), ue = eUE(pais), fora = /^[A-Z]{2}$/.test(pais) && !ue;
    var ativos = num(d.anuncios_meta), maduros = num(d.anuncios_maduros), novos = num(d.pct_novos_7d);
    var alcance = num(d.alcance_top); if (alcance === 0) alcance = null;
    if ((ue && alcance != null && alcance < ALCANCE_BAIXO && ativos != null && ativos >= ANUNCIOS_MUITOS) || (novos != null && novos >= PCT_NOVOS && (alcance == null || alcance < ALCANCE_ALTO))) return "testing";
    if (maduros != null && maduros >= MADUROS_MIN && ((alcance != null && alcance >= ALCANCE_ALTO) || fora)) return "proven";
    return "unknown";
  }

  /* The quality to show: the one the routine saved, when it is one of the three; otherwise the rule. */
  function de(gravada, d) {
    var v = String(gravada == null ? "" : gravada).trim().toLowerCase();
    return VALORES.indexOf(v) >= 0 ? v : qualidade(d);
  }

  /* alcance_top_n as the routine writes it, "N de M" (N ads measured out of M) → { n, m }; anything else → null. */
  function partes(v) {
    var m = String(v == null ? "" : v).trim().match(/^(\d{1,4})\s*(?:de|of|\/)\s*(\d{1,5})$/i);
    if (!m) return null;
    var n = Number(m[1]), t = Number(m[2]);
    return n >= 1 && n <= t ? { n: n, m: t } : null;
  }

  g.pdQualidade = { qualidade: qualidade, de: de, eUE: eUE, partes: partes, VALORES: VALORES,
    CONST: { UE: UE, ALCANCE_BAIXO: ALCANCE_BAIXO, ANUNCIOS_MUITOS: ANUNCIOS_MUITOS, PCT_NOVOS: PCT_NOVOS, MADUROS_MIN: MADUROS_MIN, ALCANCE_ALTO: ALCANCE_ALTO } };
})(typeof globalThis !== "undefined" ? globalThis : window);
