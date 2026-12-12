/* ProvenDrop · signals of a collection (2026-12-12, migration 0044).
   Up to three badges NEXT TO the trend badge (selo.js, which stays as it is): "Dropping fast", "Expanding: DE, IT"
   and "Competition: Medium", plus the line "Next market to test: ES (no reach measured there yet)". The same texts
   serve the alerts of the daily e-mail. Classic script on purpose (no export statement), like selo.js and titulo.js:
   app.html loads it before app.js (window.pdSinais) and the e-mail function and the tests import it for its side
   effect (globalThis.pdSinais). Tests: supabase/functions/_shared/sinais.test.ts.

   Data: the rows of colecao_sinais, written every night by the research routine. One row per collection, day and
   type; `detalhe` by type:
     queda            { de: 28, para: 17, dias: 3 }
     parou            { desde: "2026-12-10" }             (e-mail only: the badge "No longer advertising" already exists)
     expansao         { paises: ["DE","IT"], proximo: "ES" | null }
     proximo_mercado  { pais: "ES" }
     concorrencia     { lojas: 6, nivel: "low" | "medium" | "high", variacao: 2 | null, pais: "FR" }

   Rules:
     - only the rows of the LAST day there is in the table are shown; days are never mixed;
     - when that day is more than 2 days before today (the routine did not run), nothing is shown;
     - no row, or a detail that is not what is described above → no badge, or that part of the text is left out.
       Nothing is ever filled in: no "0", no "unknown". */
(function (g) {
  "use strict";
  var MAX_IDADE = 2;
  var NIVEIS = { low: "Low", medium: "Medium", high: "High" };
  var MENOS = "−";

  function diaDe(v) { var s = String(v == null ? "" : v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ""; }
  function nDia(d) { return Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 864e5); }
  /* A whole number that is really there (a number, never a text or a boolean). */
  function inteiro(v) { return typeof v === "number" && Number.isFinite(v) && Math.round(v) === v ? v : null; }
  function naoNeg(v) { var n = inteiro(v); return n != null && n >= 0 ? n : null; }
  function pais(v) { var s = typeof v === "string" ? v.trim().toUpperCase() : ""; return /^[A-Z]{2}$/.test(s) ? s : ""; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function obj(d) { return d && typeof d === "object" && !Array.isArray(d) ? d : {}; }

  /* doDia(linhas, hoje) → { dia, porLink }: the rows of the last day among `linhas`, by collection link:
     porLink.get(link) = { queda: detalhe, expansao: detalhe, … }. Empty when there are no rows, when `hoje` is not a
     day, or when that last day is more than MAX_IDADE days before `hoje`. */
  function doDia(linhas, hoje) {
    var vazio = { dia: "", porLink: new Map() }, h = diaDe(hoje), max = "", l = Array.isArray(linhas) ? linhas : [];
    l.forEach(function (x) { var d = x ? diaDe(x.dia) : ""; if (d > max) max = d; });
    if (!max || !h || nDia(h) - nDia(max) > MAX_IDADE) return vazio;
    var m = new Map();
    l.forEach(function (x) {
      if (!x || diaDe(x.dia) !== max || !x.link_colecao || typeof x.tipo !== "string") return;
      var k = String(x.link_colecao);
      if (!m.has(k)) m.set(k, {});
      m.get(k)[x.tipo] = obj(x.detalhe);
    });
    return { dia: max, porLink: m };
  }

  /* "28 → 17 ads in 3 days" ("" when the two counts are not there; without the days: "28 → 17 ads"). */
  function textoQueda(d) {
    d = obj(d);
    var de = naoNeg(d.de), para = naoNeg(d.para), dias = naoNeg(d.dias);
    if (de == null || para == null) return "";
    return fmt(de) + " → " + fmt(para) + " ads" + (dias ? " in " + dias + (dias === 1 ? " day" : " days") : "");
  }
  function paisesDe(d) {
    var l = Array.isArray(obj(d).paises) ? obj(d).paises : [], fora = [];
    l.forEach(function (p) { var c = pais(p); if (c && fora.indexOf(c) < 0) fora.push(c); });
    return fora;
  }
  /* "6 stores in FR" · "+2 this week" — each part only when it is there. */
  function partesConcorrencia(d) {
    d = obj(d);
    var lojas = naoNeg(d.lojas), cc = pais(d.pais), v = d.variacao == null ? null : inteiro(d.variacao), p = [];
    if (lojas != null) p.push(fmt(lojas) + (lojas === 1 ? " store" : " stores") + (cc ? " in " + cc : ""));
    if (v != null) p.push(v === 0 ? "no change this week" : (v > 0 ? "+" : MENOS) + fmt(Math.abs(v)) + " this week");
    return p;
  }

  /* The badges of one collection (s = porLink.get(link)), in this order: queda, expansao, concorrencia.
     Each: { tipo, icone, rotulo, texto [, nivel] }. `rotulo` is what a card shows; `texto` is the tooltip / the
     second line. "parou" and "proximo_mercado" have no badge. */
  function selos(s) {
    var fora = [];
    if (!s) return fora;
    if (s.queda) {
      var tq = textoQueda(s.queda);
      if (tq) fora.push({ tipo: "queda", icone: "🔻", rotulo: "Dropping fast", texto: tq });
    }
    if (s.expansao) {
      var ps = paisesDe(s.expansao);
      if (ps.length) fora.push({ tipo: "expansao", icone: "🌍", rotulo: "Expanding: " + ps.join(", "), texto: "" });
    }
    if (s.concorrencia) {
      var nv = typeof s.concorrencia.nivel === "string" ? s.concorrencia.nivel.trim().toLowerCase() : "";
      if (NIVEIS[nv]) fora.push({ tipo: "concorrencia", icone: "🧭", rotulo: "Competition: " + NIVEIS[nv], nivel: nv,
        nome: NIVEIS[nv], texto: [NIVEIS[nv]].concat(partesConcorrencia(s.concorrencia)).join(" · ") });
    }
    return fora;
  }

  /* The country of "Next market to test": the one of the expansion when the collection is expanding, else the one
     of its proximo_mercado row. "" when there is none. */
  function proximo(s) {
    if (!s) return "";
    if (s.expansao && paisesDe(s.expansao).length) return pais(s.expansao.proximo);
    return s.proximo_mercado ? pais(s.proximo_mercado.pais) : "";
  }
  function linhaProximo(cc) { cc = pais(cc); return cc ? "Next market to test: " + cc + " (no reach measured there yet)" : ""; }

  /* The text of one alert of the daily e-mail, after "<name> — ". "" when the detail is not usable (no line). */
  function alerta(tipo, detalhe) {
    var d = obj(detalhe);
    if (tipo === "parou") return "stopped advertising";
    if (tipo === "queda") { var t = textoQueda(d); return t ? "dropping fast: " + t : ""; }
    if (tipo === "expansao") { var ps = paisesDe(d); return ps.length ? "expanding to " + ps.join(", ") + " (reach appeared this week)" : ""; }
    if (tipo === "concorrencia") {
      var nv = typeof d.nivel === "string" ? d.nivel.trim().toLowerCase() : "";
      if (!NIVEIS[nv]) return "";
      var lojas = naoNeg(d.lojas), cc = pais(d.pais), v = d.variacao == null ? null : inteiro(d.variacao), p = [];
      if (lojas != null) { p.push(fmt(lojas) + (lojas === 1 ? " store" : " stores") + (cc ? " in " + cc : "")); if (v != null && v > 0) p.push("+" + fmt(v)); }
      return "competition rose to " + NIVEIS[nv] + (p.length ? " (" + p.join(", ") + ")" : "");
    }
    return "";
  }

  g.pdSinais = { doDia: doDia, selos: selos, proximo: proximo, linhaProximo: linhaProximo, alerta: alerta, MAX_IDADE: MAX_IDADE,
    TIPOS: ["queda", "parou", "expansao", "proximo_mercado", "concorrencia"] };
})(typeof globalThis !== "undefined" ? globalThis : window);
