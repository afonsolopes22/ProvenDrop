/* ProvenDrop · signals of a collection (2026-12-12, migration 0044).
   Badges NEXT TO the trend badge (selo.js, which stays as it is): "Dropping fast", "Expanding: DE, IT"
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
   Since migration 0045 (2026-12-12), five more types, next to the ones above and in the same style:
     pico             { paises: [{ pais: "DE", semanas: 3, semana_pico: "2027-W03" [, alerta: true] }, …] }
                      nearest peak first; semanas 1–8; `alerta` only on the countries that alerted that day
                      card "📅 Peak in DE in ~3 weeks" (1st country; 1 week: "next week"); page, up to 3 countries:
                      "Peak season in DE usually around mid-January · launch now"; e-mail (row with alertar = true):
                      "peak season in FR in ~5 weeks: launch now", from the countries with alerta = true
     kpi_colecao      { pais: "DE", alcance_7d: 310000, minimo: 250000, ok: true, fonte: "pais" | "ue" }
                      only when ok is true: card "✓ Collection KPI"; page "Collection KPI met · 310k reach / 7 days
                      in DE (min 250k)" (+ " (EU reach)" when fonte = "ue"). ok = false shows NOTHING.
     idade_anuncios   { pais: "US", dias: 12, fase: "cedo" | "ideal" | "saturacao" }
                      "Too early · ads 2 days old" | "✓ 4–30 day window · 12 days" | "Ads 30+ days · may be
                      saturating"; on the page, below: "Low-budget tests: up to 35 days"
     todo_ano         { paises: ["DE", "GB"] }
                      card "♾️ All-season demand in DE"; page "Search interest stays high all year in DE, GB · test
                      any time"
     cpc_categoria    { pais: "DE", cpc: 0.48, moeda: "USD", volume: 12100, fonte: "google" }
                      page only: "Google search CPC for this category in DE: $0.48 · 12.1k searches/month", always
                      with the note that it is the Google search cost, not the Meta CPC
   These four never go to the e-mail: kpi_colecao, idade_anuncios, todo_ano, cpc_categoria.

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
     second line. "parou" and "proximo_mercado" have no badge. After them, the badges of 0045 (novosCartao);
     "cpc_categoria" has no badge on a card. */
  function selos(s, soAntigos) {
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
    return soAntigos === true ? fora : fora.concat(novosCartao(s));
  }

  /* ── the five types of migration 0045 ───────────────────────────────────────────────────────── */
  var MESES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MOEDAS = { USD: "$", EUR: "€", GBP: "£" };
  var NOTA_CPC = "Google Ads search cost per click for the product category — not the Meta CPC you will pay.";
  var NOTA_IDADE = "Low-budget tests: up to 35 days";
  function positivo(v) { return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null; }
  /* 310k, 1.2M, 12.1k: one decimal for thousands below 100k and for millions (a ".0" is dropped), none in between. */
  function curto(n) {
    var um = function (x) { return x.toFixed(1).replace(/\.0$/, ""); };
    if (n >= 999500) return um(n / 1e6) + "M";
    if (n >= 99950) return Math.round(n / 1e3) + "k";
    if (n >= 1000) return um(n / 1e3) + "k";
    return String(Math.round(n));
  }
  /* "2027-W03" → "mid-January": the month of the Monday of that ISO week; day 1–10 early, 11–20 mid, 21+ late. */
  function epoca(semana) {
    var m = /^(\d{4})-W(\d{2})$/.exec(typeof semana === "string" ? semana.trim() : "");
    if (!m) return "";
    var w = Number(m[2]);
    if (w < 1 || w > 53) return "";
    var j4 = Date.UTC(Number(m[1]), 0, 4), seg = new Date(j4 - ((new Date(j4).getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5);
    var d = seg.getUTCDate();
    return (d <= 10 ? "early" : d <= 20 ? "mid" : "late") + "-" + MESES[seg.getUTCMonth()];
  }
  /* The countries of a peak row that can be shown: a country and 1–8 whole weeks. In the order of the row. */
  function picos(d) {
    var l = Array.isArray(obj(d).paises) ? obj(d).paises : [], fora = [];
    l.forEach(function (x) {
      x = obj(x);
      var cc = pais(x.pais), n = inteiro(x.semanas);
      if (cc && n != null && n >= 1 && n <= 8) fora.push({ pais: cc, semanas: n, epoca: epoca(x.semana_pico), alerta: x.alerta === true });
    });
    return fora;
  }
  function quando(p) { return p.pais + (p.semanas === 1 ? " next week" : " in ~" + p.semanas + " weeks"); }
  function fraseEpoca(p) { return p.epoca ? "usually around " + p.epoca + " · launch now" : ""; }
  function kpi(d) {
    d = obj(d);
    if (d.ok !== true) return null;
    var a = positivo(d.alcance_7d), min = positivo(d.minimo), cc = pais(d.pais), t = "";
    if (a != null) t = curto(a) + " reach / 7 days" + (cc ? " in " + cc : "") + (min != null ? " (min " + curto(min) + ")" : "") + (d.fonte === "ue" ? " (EU reach)" : "");
    return { texto: t };
  }
  function idade(d) {
    d = obj(d);
    var n = naoNeg(d.dias), f = typeof d.fase === "string" ? d.fase.trim().toLowerCase() : "";
    if (f === "cedo") return { fase: f, icone: "", rotulo: "Too early", resto: n != null ? "ads " + fmt(n) + (n === 1 ? " day" : " days") + " old" : "" };
    if (f === "ideal") return { fase: f, icone: "✓", rotulo: "4–30 day window", resto: n != null ? fmt(n) + (n === 1 ? " day" : " days") : "" };
    if (f === "saturacao") return { fase: f, icone: "", rotulo: "Ads 30+ days", resto: "may be saturating" };
    return null;
  }
  function ponto(t) { return t ? "· " + t : ""; }
  /* The new badges of a card, after the three older ones: pico, kpi_colecao, idade_anuncios, todo_ano.
     { tipo, icone, rotulo, resto, dica [, fase] }: `resto` is written after the label, `dica` is the tooltip. */
  function novosCartao(s) {
    var fora = [];
    if (s.pico) {
      var ps = picos(s.pico);
      if (ps.length) fora.push({ tipo: "pico", icone: "📅", rotulo: "Peak in " + quando(ps[0]), resto: "",
        dica: ps[0].epoca ? "Peak season in " + ps[0].pais + " " + fraseEpoca(ps[0]) : "" });
    }
    if (s.kpi_colecao) {
      var k = kpi(s.kpi_colecao);
      if (k) fora.push({ tipo: "kpi_colecao", icone: "✓", rotulo: "Collection KPI", resto: "", dica: k.texto });
    }
    if (s.idade_anuncios) {
      var i = idade(s.idade_anuncios);
      if (i) fora.push({ tipo: "idade_anuncios", icone: i.icone, rotulo: i.rotulo, resto: ponto(i.resto), dica: "", fase: i.fase });
    }
    if (s.todo_ano) {
      var ta = paisesDe(s.todo_ano);
      if (ta.length) fora.push({ tipo: "todo_ano", icone: "♾️", rotulo: "All-season demand in " + ta[0], resto: "",
        dica: "Search interest stays high all year in " + ta.join(", ") + " · test any time" });
    }
    return fora;
  }
  /* A card (Today, Collections, Saved) shows at most MAX_CARTAO signal badges, by this priority; the trend badge
     (selo.js) is not one of them and is always there. → { selos: the ones shown, mais: how many are left out }.
     The collection page shows them all (selosPagina). */
  var MAX_CARTAO = 3;
  var PRIORIDADE = ["queda", "pico", "kpi_colecao", "expansao", "concorrencia", "todo_ano", "idade_anuncios"];
  function selosCartao(s, max) {
    var n = inteiro(max) != null && max >= 0 ? max : MAX_CARTAO;
    var todos = selos(s).slice().sort(function (a, b) { return PRIORIDADE.indexOf(a.tipo) - PRIORIDADE.indexOf(b.tipo); });
    return { selos: todos.slice(0, n), mais: Math.max(0, todos.length - n) };
  }
  /* The same four on the collection page, written in full (the peak: up to 3 countries, one badge each). */
  function novosPagina(s) {
    var fora = [];
    if (s.pico) picos(s.pico).filter(function (p) { return p.epoca; }).slice(0, 3).forEach(function (p) {
      fora.push({ tipo: "pico", icone: "📅", rotulo: "Peak season in " + p.pais, resto: fraseEpoca(p), dica: "" });
    });
    if (s.kpi_colecao) {
      var k = kpi(s.kpi_colecao);
      if (k) fora.push({ tipo: "kpi_colecao", icone: "✓", rotulo: "Collection KPI met", resto: ponto(k.texto), dica: "" });
    }
    if (s.todo_ano) {
      var ta = paisesDe(s.todo_ano);
      if (ta.length) fora.push({ tipo: "todo_ano", icone: "♾️", rotulo: "Search interest stays high all year in " + ta.join(", "), resto: "· test any time", dica: "" });
    }
    /* last, so that "Low-budget tests: up to 35 days" (linhasPagina) sits right under it */
    if (s.idade_anuncios) {
      var i = idade(s.idade_anuncios);
      if (i) fora.push({ tipo: "idade_anuncios", icone: i.icone, rotulo: i.rotulo, resto: ponto(i.resto), dica: "", fase: i.fase });
    }
    return fora;
  }
  /* The badges of the collection page: the three older ones as on a card, then the new ones in full. */
  function selosPagina(s) { return s ? selos(s, true).concat(novosPagina(s)) : []; }
  /* The lines under the badges of the collection page: { tipo, texto [, nota] }. */
  function linhasPagina(s) {
    var fora = [];
    if (!s) return fora;
    if (s.idade_anuncios && idade(s.idade_anuncios)) fora.push({ tipo: "idade_anuncios", texto: NOTA_IDADE });
    if (s.cpc_categoria) {
      var d = obj(s.cpc_categoria), cc = pais(d.pais), v = positivo(d.cpc), vol = positivo(d.volume);
      var m = typeof d.moeda === "string" ? d.moeda.trim().toUpperCase() : "";
      if (cc && v != null && /^[A-Z]{3}$/.test(m)) fora.push({ tipo: "cpc_categoria", nota: NOTA_CPC,
        texto: "Google search CPC for this category in " + cc + ": " + (MOEDAS[m] ? MOEDAS[m] + v.toFixed(2) : m + " " + v.toFixed(2)) +
          (vol != null ? " · " + curto(vol) + " searches/month" : "") });
    }
    return fora;
  }
  /* "a", "a and b", "a, b and c" */
  function lista(l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; }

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
    if (tipo === "pico") {
      /* only the countries that alerted that day (never just the first of the list) */
      var al = picos(d).filter(function (p) { return p.alerta; }).map(quando);
      return al.length ? "peak season in " + lista(al) + ": launch now" : "";
    }
    return "";
  }

  g.pdSinais = { doDia: doDia, selos: selos, selosCartao: selosCartao, MAX_CARTAO: MAX_CARTAO, selosPagina: selosPagina, linhasPagina: linhasPagina, curto: curto, epoca: epoca, proximo: proximo, linhaProximo: linhaProximo, alerta: alerta, MAX_IDADE: MAX_IDADE,
    TIPOS: ["queda", "parou", "expansao", "proximo_mercado", "concorrencia", "pico", "kpi_colecao", "idade_anuncios", "todo_ano", "cpc_categoria"] };
})(typeof globalThis !== "undefined" ? globalThis : window);
