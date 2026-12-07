/* ProvenDrop · trend badge of a collection (2026-12-04).
   ONE implementation, the same for every member, shown on the Library, on the collection page and on the cards of
   the daily list. Classic script on purpose (no export statement), like titulo.js and evolucao.js: app.html loads
   it before app.js (window.pdSelo) and the tests import it for its side effect (globalThis.pdSelo).
   Tests: supabase/functions/_shared/selo.test.ts.

   Data (migration 0027): the collection's rows of colecao_historico (one per day the research routine measured it)
   and its day in colecao_terminada, when it has one.

   Rule:
     - in colecao_terminada                         → "No longer advertising" (stopped), whatever the measurements say;
     - otherwise, with anuncios_meta of the REAL measurements only (no day is interpolated or filled in) and, since
       2026-12-07, only of the ones made with the routine's current method (metodo = "dominio", migration 0040).
       Until 2026-12-05 the ads were counted another way (search by the collection URL, or a short scroll) and came
       out lower; a count by domain against one of those is not growth ("21 → 64 ads"). A row of another method, or
       of an unknown one (empty), is not there for the badge: it is never the last measurement and never the base.
         last = the most recent measurement;
         base = the measurement closest to 7 days before it, among those 5 to 9 days before it
                (a tie, 6 and 8 days, goes to the older one, like the trend of the chart);
         last measured more than 3 days before today → no badge (old data says nothing about now);
         fewer than 3 measurements, no base, or a base of 0 → no badge;
         change = (last − base) / base:  ≥ +30% "Growing", ≤ −30% "Slowing down", in between → no badge;
         a last measurement of 0 reads "0 active ads at last check" instead of "<base> → 0 ads in <N> days".
   The badge is the only trend sign of the member area (the ±15% arrow and chart label were removed on 2026-12-05;
   the routine keeps its own rule, mirrored in evolucao.js). */
(function (g) {
  "use strict";
  /* The thresholds and the window, in one place. */
  var LIMIAR = 0.30, JANELA = 7, MIN = 5, MAX = 9, MIN_MEDICOES = 3, MAX_IDADE = 3;
  /* The one method whose measurements are compared with each other. */
  var METODO = "dominio";
  var MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var TIPOS = {
    growing: { icone: "📈", rotulo: "Growing" },
    slowing: { icone: "📉", rotulo: "Slowing down" },
    stopped: { icone: "⏹", rotulo: "No longer advertising" },
  };

  /* A value that is really there: null, "" and anything that is not a finite number ≥ 0 are "no measurement". */
  function num(v) { if (v == null || v === "") return null; var n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; }
  function diaDe(v) { var s = String(v == null ? "" : v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ""; }
  /* Whole days since 1970 of an AAAA-MM-DD date, in UTC (no time zones, no summer time). */
  function nDia(d) { return Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5); }
  /* "2026-12-01" → "1 Dec" */
  function diaMes(d) { return Number(d.slice(8, 10)) + " " + MESES[Number(d.slice(5, 7)) - 1]; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function selo(tipo, texto, extra) {
    var s = { tipo: tipo, icone: TIPOS[tipo].icone, rotulo: TIPOS[tipo].rotulo, texto: texto };
    if (extra) { s.base = extra.base; s.ultima = extra.ultima; s.dias = extra.dias; }
    return s;
  }

  /* The measurements the badge compares: a real Meta count, made with the current method. → [{ dia, valor }], oldest first. */
  function comparaveis(medicoes) {
    return (Array.isArray(medicoes) ? medicoes : []).filter(function (x) { return x && x.metodo === METODO; })
      .map(function (x) { return { dia: diaDe(x.dia), valor: num(x.anuncios_meta) }; })
      .filter(function (x) { return x.dia && x.valor != null; })
      .sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0; });
  }

  /* janela(medicoes, hoje) → null or { base, ultima, dias, diaBase, diaUltima }: the two measurements the badge
     compares (the last one and the one about 7 days before it), whatever the change between them. null when there
     is nothing to compare: fewer than 3 measurements, a last one more than 3 days old (or no valid today), no
     measurement 5 to 9 days before it, or a base of 0. The Saved tab shows it as "<base> → <last> ads in <N> days"
     on a collection without a badge (2026-12-07). */
  function janela(medicoes, hoje) {
    var p = comparaveis(medicoes).map(function (x) { return { dia: x.dia, v: x.valor }; });
    if (p.length < MIN_MEDICOES) return null;
    var ult = p[p.length - 1], nu = nDia(ult.dia), base = null, dias = 0, h = diaDe(hoje);
    if (!h || nDia(h) - nu > MAX_IDADE) return null;
    for (var i = 0; i < p.length - 1; i++) {
      var d = nu - nDia(p[i].dia);
      if (d < MIN || d > MAX) continue;
      /* closest to JANELA; on a tie the older one (the bigger distance) */
      if (!base || Math.abs(d - JANELA) < Math.abs(dias - JANELA) || (Math.abs(d - JANELA) === Math.abs(dias - JANELA) && d > dias)) { base = p[i]; dias = d; }
    }
    if (!base || !(base.v > 0)) return null;
    return { base: base.v, ultima: ult.v, dias: dias, diaBase: base.dia, diaUltima: ult.dia };
  }
  /* "20 → 30 ads in 7 days"; a last measurement of 0 reads "0 active ads at last check". */
  function textoJanela(j) { return j.ultima === 0 ? "0 active ads at last check" : fmt(j.base) + " → " + fmt(j.ultima) + " ads in " + j.dias + (j.dias === 1 ? " day" : " days"); }

  /* tendencia(medicoes, terminada_em, hoje) → null (no badge) or
       { tipo: "growing" | "slowing" | "stopped", icone, rotulo, texto [, base, ultima, dias] }
     medicoes: rows with { dia, anuncios_meta, metodo } (other fields are ignored). terminada_em: "AAAA-MM-DD" or empty.
     hoje: today as "AAAA-MM-DD" (the member area gives the day in Lisbon). Without a valid day there is no way to
     know how old the data is, so only "stopped" can be shown. */
  function tendencia(medicoes, terminada_em, hoje) {
    if (terminada_em != null && terminada_em !== "") {
      var fim = diaDe(terminada_em);
      return selo("stopped", fim ? "Stopped advertising on " + diaMes(fim) : "");
    }
    var j = janela(medicoes, hoje);
    if (!j) return null;
    /* (last − base) / base against ±LIMIAR, in whole numbers so that exactly 30% is 30% (20 → 26, 20 → 14) */
    var dif = (j.ultima - j.base) * 100, lim = Math.round(LIMIAR * 100) * j.base;
    var tipo = dif >= lim ? "growing" : dif <= -lim ? "slowing" : "";
    if (!tipo) return null;
    return selo(tipo, textoJanela(j), { base: j.base, ultima: j.ultima, dias: j.dias });
  }

  g.pdSelo = { tendencia: tendencia, comparaveis: comparaveis, janela: janela, textoJanela: textoJanela, METODO: METODO, CONST: { LIMIAR: LIMIAR, JANELA: JANELA, MIN: MIN, MAX: MAX, MIN_MEDICOES: MIN_MEDICOES, MAX_IDADE: MAX_IDADE } };
})(typeof globalThis !== "undefined" ? globalThis : window);
