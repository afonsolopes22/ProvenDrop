/* ProvenDrop · history of a collection's ads (2026-12-03).
   ONE implementation of the trend and of the series it is computed on, used by the collection page (chart).
   Since 2026-12-05 the member area shows no ±15% trend (no arrow in the Library, no label on the chart): its only
   trend sign is the badge of selo.js. tendencia() stays here as the mirror of the routine's rule. Classic script on purpose (no export statement), like titulo.js: app.html loads
   it before app.js (window.pdEvolucao) and the tests import it for its side effect (globalThis.pdEvolucao).

   Data (migration 0027): colecao_historico has one row per collection and day measured by the research routine
   (anuncios_meta, anuncios_google, alcance_eu; any of them may be empty); colecao_terminada says since when a
   collection stopped advertising. Both are joined to feed_dia by link_colecao, exactly equal.

   The trend is the same rule as the routine's (_dados/evolucao.py, tendencia): keep the two in step. */
(function (g) {
  "use strict";
  var JANELA = [5, 9], ALVO = 7, LIMIAR = 15;
  var FORA_UE = ["GB", "US", "CA", "CH", "AU", "NO"];
  /* 2026-12-07 (migration 0040): how the Meta ads of a day were counted. Only "dominio" (the routine's method since
     2026-12-06) is comparable with today's counts; the chart still shows every point and marks the others. */
  var METODO = "dominio", NOTA_ANTIGO = "Older measurement method — not comparable";

  /* A value that is really there: null, "" and anything that is not a finite number are "no measurement". */
  function num(v) { if (v == null || v === "") return null; var n = Number(v); return Number.isFinite(n) ? n : null; }
  function diaDe(v) { var s = String(v == null ? "" : v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ""; }
  /* Whole days since 1970 of an AAAA-MM-DD date, in UTC (no time zones, no summer time). */
  function nDia(d) { return Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5); }
  /* Rounds like Python's round(): a half goes to the even neighbour, so a result on the ±15 line is the routine's. */
  function arredondar(x) { var f = Math.floor(x), r = x - f; if (Math.abs(r - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1; return Math.round(x); }

  /* tendencia([{dia, valor}]) → { estado: "growing" | "falling" | "stable" | "not_enough", pct: number | null }
     Fewer than 3 points: not enough. Reference: the point 5 to 9 days before the last one, the closest to 7 (a tie
     goes to the older one); none, or a reference of 0: not enough. pct = round(100 × (last − ref) / ref);
     ≥ 15 growing, ≤ −15 falling, otherwise stable. */
  function tendencia(pontos) {
    var p = (pontos || []).map(function (x) { return { dia: diaDe(x && x.dia), valor: num(x && x.valor) }; })
      .filter(function (x) { return x.dia && x.valor != null; })
      .sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.valor - b.valor; });
    var nada = { estado: "not_enough", pct: null };
    if (p.length < 3) return nada;
    var ult = p[p.length - 1], nu = nDia(ult.dia), ref = null, melhor = null;
    for (var i = 0; i < p.length - 1; i++) {
      var dist = nu - nDia(p[i].dia);
      if (dist < JANELA[0] || dist > JANELA[1]) continue;
      var k = [Math.abs(dist - ALVO), -dist, p[i].valor];
      if (!melhor || k[0] < melhor[0] || (k[0] === melhor[0] && (k[1] < melhor[1] || (k[1] === melhor[1] && k[2] < melhor[2])))) { melhor = k; ref = p[i].valor; }
    }
    if (!melhor || !ref) return nada;
    var pct = arredondar(100 * (ult.valor - ref) / ref);
    return { estado: pct >= LIMIAR ? "growing" : pct <= -LIMIAR ? "falling" : "stable", pct: pct };
  }

  /* serie(historico, feed) → [{ dia, meta, google, alcance, metodo }] by day, oldest first.
     historico: the collection's rows of colecao_historico. feed: its rows of feed_dia. A day measured by the
     routine is used as it is; a day with no history row but with a feed_dia row gives a point with that row's
     anuncios_meta (nothing else is taken from the feed). Days never measured have no point: nothing is invented.
     Reach of 0 is "not published", never a value. metodo: the row's method, or null (unknown; a feed day too). */
  function serie(historico, feed) {
    var porDia = {};
    (historico || []).forEach(function (h) {
      var d = diaDe(h && h.dia); if (!d) return;
      var a = num(h.alcance_eu);
      porDia[d] = { dia: d, meta: num(h.anuncios_meta), google: num(h.anuncios_google), alcance: a != null && a > 0 ? a : null,
        metodo: typeof h.metodo === "string" && h.metodo ? h.metodo : null };
    });
    (feed || []).forEach(function (f) {
      var d = diaDe(f && f.dia); if (!d || porDia[d]) return;
      var m = num(f.anuncios_meta); if (m == null) return;
      porDia[d] = { dia: d, meta: m, google: null, alcance: null, metodo: null, doFeed: true };
    });
    return Object.keys(porDia).sort().map(function (d) { return porDia[d]; })
      .filter(function (x) { return x.meta != null || x.google != null || x.alcance != null; });
  }

  /* Which series the "Ads" tab shows. A collection that never had Meta ads and has Google measurements shows the
     Google series (weekly check); with both, Meta is the series and Google a second, lighter line that does not
     count for the trend. → { fonte: "meta" | "google", pontos: [{dia, valor}], segunda: [{dia, valor}] }
     A Meta point of a series that knows its methods (serie() above) also says antigo: true when it was not counted
     the current way. The Google line, the reach and the store charts (no method) carry no flag. */
  function anuncios(s) {
    var meta = [], google = [], teveMeta = false;
    (s || []).forEach(function (x) {
      if (x.meta != null) {
        var pt = { dia: x.dia, valor: x.meta };
        if ("metodo" in x) pt.antigo = x.metodo !== METODO;
        meta.push(pt); if (x.meta > 0) teveMeta = true;
      }
      if (x.google != null) google.push({ dia: x.dia, valor: x.google });
    });
    if (!teveMeta && google.length) return { fonte: "google", pontos: google, segunda: [] };
    return { fonte: "meta", pontos: meta, segunda: google };
  }
  function alcance(s) {
    return (s || []).filter(function (x) { return x.alcance != null && x.alcance > 0; }).map(function (x) { return { dia: x.dia, valor: x.alcance }; });
  }
  /* The trend of a collection: always on the series the "Ads" tab shows. */
  function tendenciaDaSerie(s) { return tendencia(anuncios(s).pontos); }

  /* Why there is no reach chart (fewer than 2 reach measurements). r: the collection's feed_dia row. */
  function razaoSemAlcance(r) {
    var p = (Array.isArray(r && r.plataformas) ? r.plataformas : []).map(function (x) { return String(x).toLowerCase(); });
    if (p.length && p.every(function (x) { return x === "google"; })) return "Google only — Google doesn’t publish reach.";
    if (FORA_UE.indexOf(String((r && r.mercado_destaque) || "").toUpperCase()) >= 0) return "Outside the EU — Meta doesn’t publish reach there.";
    return "Reach is measured weekly — not enough checks yet.";
  }

  /* "+25%", "−72%", "0%" (a real minus sign, as in the rest of the platform). */
  function pctTexto(pct) { return (pct > 0 ? "+" : pct < 0 ? "−" : "") + Math.abs(pct) + "%"; }
  /* Label next to the chart's last value. → { cls: "up" | "flat" | "down" | "none", seta, texto } */
  function etiqueta(t) {
    if (!t || t.estado === "not_enough") return { cls: "none", seta: "", texto: "Not enough data yet" };
    if (t.estado === "growing") return { cls: "up", seta: "↑", texto: "↑ growing " + pctTexto(t.pct) + " (7d)" };
    if (t.estado === "falling") return { cls: "down", seta: "↓", texto: "↓ falling " + pctTexto(t.pct) + " (7d)" };
    return { cls: "flat", seta: "→", texto: "→ stable" };
  }

  g.pdEvolucao = { tendencia: tendencia, serie: serie, anuncios: anuncios, alcance: alcance, tendenciaDaSerie: tendenciaDaSerie,
    razaoSemAlcance: razaoSemAlcance, etiqueta: etiqueta, pctTexto: pctTexto, nDia: nDia, METODO: METODO, NOTA_ANTIGO: NOTA_ANTIGO };
})(typeof globalThis !== "undefined" ? globalThis : window);
