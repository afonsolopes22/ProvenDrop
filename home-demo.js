/* Home page (index.html and pt/index.html), 2026-12-19, after the analysis of click-dynamics.com:
   1) an interactive demo of the member area (Today → collection page → Trending), with INVENTED example data only,
      always labelled "Example data"; nothing is fetched and no real store, collection or link appears;
   2) a calculator "Is a collection worth testing?" with the visitor's own numbers (a simulation, not a promise).
   Texts in English or Portuguese from <html lang>. No dependencies; works without the rest of the page's scripts. */
(function () {
  "use strict";
  var PT = /^pt/i.test(document.documentElement.lang || "");
  var T = PT ? {
    tabs: ["Hoje", "Coleção", "Trending"], ads: "anúncios", days: "dias", reached: "pessoas", approved: "Aprovada", observing: "Em observação",
    best: "Melhor mercado", score: "Score", byMarket: "Score por mercado", kit: "Descarregar kit", store: "Ver anúncios", open: "Abrir coleção",
    back: "← Hoje", growing: "A crescer", competition: "Concorrência", peak: "Pico", why: "Porque está a funcionar",
    week: "Semana de", google: "Google", meta: "anúncios Meta", inPD: "Na ProvenDrop", searches: "pesquisas", in30: "em 30 dias",
    legG: "Google Trends, últimos 12 meses", legM: "Anúncios Meta, últimas 12 semanas", searched: "Pesquisado como",
    mk: { FR: "França", DE: "Alemanha", IT: "Itália", ES: "Espanha", GB: "Reino Unido", US: "EUA", CA: "Canadá", DK: "Dinamarca" },
    nichos: ["Moda mulher", "Moda homem", "Casa"], months: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    hintChart: "Passa o rato ou usa as setas para ler cada semana."
  } : {
    tabs: ["Today", "Collection", "Trending"], ads: "ads", days: "days", reached: "people reached", approved: "Approved", observing: "Observing",
    best: "Best market", score: "Score", byMarket: "Score by market", kit: "Download kit", store: "See their ads", open: "Open collection",
    back: "← Today", growing: "Growing", competition: "Competition", peak: "Peak", why: "Why it’s working",
    week: "Week of", google: "Google", meta: "Meta ads", inPD: "In ProvenDrop", searches: "searches", in30: "in 30 days",
    legG: "Google Trends, last 12 months", legM: "Meta ads, last 12 weeks", searched: "Searched as",
    mk: { FR: "France", DE: "Germany", IT: "Italy", ES: "Spain", GB: "UK", US: "US", CA: "Canada", DK: "Denmark" },
    nichos: ["Women’s fashion", "Men’s fashion", "Home decor"], months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    hintChart: "Hover, or use the arrow keys, to read each week."
  };
  var FLAG = { FR: "🇫🇷", DE: "🇩🇪", IT: "🇮🇹", ES: "🇪🇸", GB: "🇬🇧", US: "🇺🇸", CA: "🇨🇦", DK: "🇩🇰" };
  /* invented example data (no real store, collection or advertiser) */
  var COLS = [
    { t: PT ? "Camisolas nórdicas de inverno" : "Nordic winter jumpers", n: 0, img: "/assets/home/s0.webp", mk: "FR", sc: 7.3, ads: 18, days: 11, reach: "58k", ok: true,
      badges: [["growing", (PT ? "A crescer" : "Growing") + " · 9 → 18"], ["comp", T.competition + ": " + (PT ? "baixa" : "Low")]],
      m: { FR: 7.3, DE: 6.4, IT: 6.2, ES: 6.2, GB: 6.2, US: 6.2, CA: 6.1, DK: 6.1 },
      why: PT ? "Camisolas nórdicas a ~50 €; 18 anúncios Meta em França há 11 dias; pesquisas +53 % em França." : "Nordic jumpers around €50; 18 Meta ads in France for 11 days; searches up 53% in France." },
    { t: PT ? "Casacos de lã de homem" : "Men’s wool coats", n: 1, img: "/assets/home/s1.webp", mk: "ES", sc: 7.4, ads: 42, days: 25, reach: "219k", ok: true,
      badges: [["growing", (PT ? "A crescer" : "Growing") + " · 18 → 42"], ["peak", T.peak + (PT ? " em ES daqui a ~3 sem." : " in ES in ~3 weeks")]],
      m: { ES: 7.4, IT: 6.9, FR: 6.6, DE: 6.3, GB: 5.9, US: 5.6, CA: 5.4, DK: 5.2 },
      why: PT ? "Casacos a 60–80 €; 42 anúncios Meta em Espanha há 25 dias; procura a subir em Espanha." : "Coats at €60–80; 42 Meta ads in Spain for 25 days; demand rising in Spain." },
    { t: PT ? "Pufes de malha" : "Chunky knit poufs", n: 2, img: "/assets/home/s6.webp", mk: "US", sc: 6.8, ads: 27, days: 30, reach: null, ok: false,
      badges: [["comp", T.competition + ": " + (PT ? "média" : "Mid")]],
      m: { US: 6.8, CA: 6.4, GB: 6.3, DE: 5.6, FR: 5.4, IT: 5.2, ES: 5.1, DK: 4.9 },
      why: PT ? "Pufes de malha nos EUA; 27 anúncios Meta há 30 dias; procura a confirmar fora dos EUA." : "Knit poufs in the US; 27 Meta ads for 30 days; demand still to confirm outside the US." }
  ];
  var KWS = [["pull femme", 53], ["manteau femme", 19], ["gilet femme", 21], ["pull col roulé", 12]];
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); };

  function serie(seed, pico) {   /* 52 invented weeks: seasonal curve peaking in December, small noise */
    var out = [], r = seed;
    for (var i = 0; i < 52; i++) { r = (r * 9301 + 49297) % 233280; var k = (i + 2) / 52 * 2 * Math.PI;
      out.push(Math.max(4, Math.min(100, Math.round(50 + pico * Math.cos(k) + (r / 233280 - 0.5) * 8)))); }
    return out;
  }

  function demo(root) {
    var vista = 0, col = 0, kw = 0;
    var tabs = root.querySelector(".dm-tabs"), body = root.querySelector(".dm-body");
    tabs.innerHTML = T.tabs.map(function (t, i) { return '<button type="button" role="tab" aria-selected="' + (i === 0) + '" data-v="' + i + '">' + esc(t) + "</button>"; }).join("");
    function chip(c) { return '<span class="dm-mk">' + FLAG[c.mk] + " " + esc(T.mk[c.mk]) + " <b>" + c.sc.toFixed(1) + "</b></span>"; }
    function estado(c) { return '<span class="dm-st ' + (c.ok ? "ok" : "obs") + '">● ' + esc(c.ok ? T.approved : T.observing) + "</span>"; }
    function hoje() {
      return '<div class="dm-cards">' + COLS.map(function (c, i) {
        return '<button type="button" class="dm-card" data-col="' + i + '"><span class="dm-ph"><img src="' + c.img + '" alt="" width="480" height="480" loading="lazy" decoding="async"></span>' +
          '<span class="dm-cb"><span class="dm-ni">' + esc(T.nichos[c.n]) + "</span><b>" + esc(c.t) + "</b>" + chip(c) +
          '<span class="dm-nums"><b>' + c.ads + "</b> " + T.ads + " · <b>" + c.days + "</b> " + T.days + (c.reach ? " · <b>" + c.reach + "</b> " + T.reached : "") + "</span>" +
          '<span class="dm-badges">' + c.badges.map(function (b) { return '<span class="dm-b ' + b[0] + '">' + esc(b[1]) + "</span>"; }).join("") + "</span>" + estado(c) + "</span></button>";
      }).join("") + "</div>";
    }
    function colecao() {
      var c = COLS[col], ms = Object.keys(c.m).sort(function (a, b) { return c.m[b] - c.m[a]; });
      return '<div class="dm-col"><button type="button" class="dm-back" data-v="0">' + esc(T.back) + '</button><div class="dm-colh"><span class="dm-ph big"><img src="' + c.img + '" alt="" width="480" height="480" loading="lazy" decoding="async"></span><div><span class="dm-ni">' + esc(T.nichos[c.n]) + "</span><h3>" + esc(c.t) + "</h3>" + estado(c) +
        '<p class="dm-why"><b>' + esc(T.why) + ":</b> " + esc(c.why) + '</p><p class="dm-act"><span class="dm-btn">' + esc(T.kit) + '</span><span class="dm-btn ghost">' + esc(T.store) + "</span></p></div></div>" +
        '<p class="dm-h4">' + esc(T.byMarket) + '</p><ul class="dm-bars">' + ms.map(function (k) {
          return '<li class="' + (k === c.mk ? "best" : "") + '"><span>' + FLAG[k] + " " + esc(T.mk[k]) + '</span><i style="--w:' + ((c.m[k] - 3) / 5 * 100).toFixed(0) + '%"></i><b>' + c.m[k].toFixed(1) + "</b></li>";
        }).join("") + "</ul></div>";
    }
    function trending() {
      var s = serie(17 + kw * 31, 46 - kw * 6), m = [5, 6, 6, 8, 9, 9, 11, 12, 13, 15, 16, 18].map(function (v) { return v - kw * 2; }), W = 600, H = 200;
      var X = function (i) { return i / 51 * W; }, Y = function (g) { return 6 + (1 - g / 100) * (H - 12); };
      var bw = W / 52 * 0.6, mMax = Math.max.apply(null, m);
      var bars = m.map(function (v, j) { var i = 40 + j, h = Math.max(2, v / mMax * H * 0.24); return '<rect class="dm-bar" x="' + (X(i) - bw / 2).toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2"/>'; }).join("");
      var pts = s.map(function (g, i) { return X(i).toFixed(1) + "," + Y(g).toFixed(1); }).join(" ");
      var hoje = new Date(), d0 = new Date(hoje.getTime() - 51 * 7 * 864e5);
      var meses = []; for (var i = 0; i < 52; i += 9) { var d = new Date(d0.getTime() + i * 7 * 864e5); meses.push('<span style="left:' + (i / 51 * 100).toFixed(1) + '%">' + T.months[d.getMonth()] + "</span>"); }
      var pontos = s.map(function (g, i) { var d = new Date(d0.getTime() + i * 7 * 864e5); return { x: i / 51 * 100, y: Y(g), d: d.getDate() + " " + T.months[d.getMonth()], g: g, m: i >= 40 ? m[i - 40] : null }; });
      root._pts = pontos;
      var c = COLS[0];
      return '<div class="dm-tr"><ul class="dm-kws">' + KWS.map(function (k, i) { return '<li><button type="button" data-kw="' + i + '" aria-current="' + (i === kw) + '"><span>' + esc(k[0]) + '</span><span class="up">▲ +' + k[1] + "%</span></button></li>"; }).join("") +
        '</ul><div class="dm-det"><h3>' + esc(KWS[kw][0]) + '</h3><p class="dm-facts">' + esc(T.searches) + " <b>+" + KWS[kw][1] + "%</b> " + esc(T.in30) + " · 🇫🇷 " + esc(T.mk.FR) + "</p>" +
        '<div class="dm-fig" tabindex="0" aria-label="' + esc(T.hintChart) + '"><div class="dm-cross" hidden><i class="vl"></i><i class="dot"></i><div class="tip" role="status"></div></div><svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><line class="dm-base" x1="0" y1="' + H + '" x2="' + W + '" y2="' + H + '"/>' + bars + '<polyline class="dm-line" points="' + pts + '"/></svg><div class="dm-x">' + meses.join("") + "</div></div>" +
        '<p class="dm-leg"><span><i class="l"></i>' + esc(T.legG) + '</span><span><i class="b"></i>' + esc(T.legM) + "</span></p>" +
        '<p class="dm-h4">' + esc(T.inPD) + '</p><button type="button" class="dm-card row" data-col="0"><span class="dm-ph"><img src="' + c.img + '" alt="" width="480" height="480" loading="lazy" decoding="async"></span><span class="dm-cb"><b>' + esc(c.t) + "</b>" + chip(c) + '<span class="dm-nums"><b>' + c.ads + "</b> " + T.ads + " · <b>" + c.days + "</b> " + T.days + "</span>" + estado(c) + "</span></button></div></div>";
    }
    function pintar() {
      [].forEach.call(tabs.children, function (b, i) { b.setAttribute("aria-selected", String(i === vista)); });
      body.innerHTML = vista === 0 ? hoje() : vista === 1 ? colecao() : trending();
    }
    function marcar(i) {
      var f = root.querySelector(".dm-fig"), ps = root._pts; if (!f || !ps) return;
      i = Math.max(0, Math.min(ps.length - 1, i)); root._i = i; var p = ps[i], c = f.querySelector(".dm-cross"), tip = c.querySelector(".tip");
      c.hidden = false; c.style.setProperty("--x", p.x + "%"); c.style.setProperty("--y", p.y + "px");
      tip.innerHTML = "<b>" + esc(T.week) + " " + esc(p.d) + '</b><span><i class="l"></i>' + T.google + " <b>" + p.g + "</b>/100</span>" + (p.m != null ? '<span><i class="b"></i><b>' + p.m + "</b> " + esc(T.meta) + "</span>" : "");
      var W = f.clientWidth, tw = tip.offsetWidth, px = p.x / 100 * W, l = px + 12 + tw <= W ? px + 12 : px - 12 - tw;
      tip.style.left = Math.max(0, Math.min(W - tw, l)) + "px";
    }
    root.addEventListener("click", function (e) {
      var v = e.target.closest("[data-v]"); if (v) { vista = +v.dataset.v; pintar(); return; }
      var c = e.target.closest("[data-col]"); if (c) { col = +c.dataset.col; vista = 1; pintar(); return; }
      var k = e.target.closest("[data-kw]"); if (k) { kw = +k.dataset.kw; pintar(); }
    });
    root.addEventListener("pointermove", function (e) {
      var f = e.target.closest(".dm-fig"); if (!f || !root._pts) return;
      var b = f.querySelector("svg").getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 100, k = 0;
      root._pts.forEach(function (p, j) { if (Math.abs(p.x - x) < Math.abs(root._pts[k].x - x)) k = j; }); marcar(k);
    });
    root.addEventListener("pointerdown", function (e) { if (e.target.closest(".dm-fig")) { root._toque = Date.now(); } });
    root.addEventListener("keydown", function (e) {
      if (!e.target.closest(".dm-fig") || ["ArrowLeft", "ArrowRight", "Home", "End"].indexOf(e.key) < 0) return;
      e.preventDefault(); var n = root._pts.length, i = root._i == null ? n - 1 : root._i;
      marcar(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : i + (e.key === "ArrowRight" ? 1 : -1));
    });
    root.addEventListener("focusin", function (e) { if (e.target.classList && e.target.classList.contains("dm-fig") && !(root._toque && Date.now() - root._toque < 800)) marcar(root._i == null ? root._pts.length - 1 : root._i); });
    root.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { var c = root.querySelector(".dm-cross"); if (c) c.hidden = true; } });
    pintar();
  }

  function calc(root) {
    var f = function (n) { return new Intl.NumberFormat(PT ? "pt-PT" : "en-GB", { maximumFractionDigits: n == null ? 0 : n }); };
    var eur = function (v) { return PT ? f().format(v) + " €" : "€" + f().format(v); };
    function atualizar() {
      var g = function (k) { return +root.querySelector('[name="' + k + '"]').value; };
      var preco = g("preco"), custo = g("custo"), orc = g("orc"), dias = g("dias"), margem = preco - custo, total = orc * dias;
      root.querySelectorAll("[data-v]").forEach(function (el) {
        var k = el.dataset.v; el.textContent = k === "preco" || k === "custo" || k === "orc" ? eur(g(k)) : g(k);
      });
      var ok = margem > 0, roas = ok ? preco / margem : null, vendas = ok ? Math.ceil(total / margem) : null;
      root.querySelector("[data-o=roas]").textContent = ok ? f(2).format(roas) : "—";
      root.querySelector("[data-o=cpa]").textContent = ok ? eur(margem) : "—";
      root.querySelector("[data-o=total]").textContent = eur(total);
      root.querySelector("[data-o=vendas]").textContent = ok ? f().format(vendas) : "—";
      root.querySelector("[data-o=porDia]").textContent = ok ? f(1).format(vendas / dias) : "—";
      root.querySelector("[data-o=margem]").textContent = ok ? f().format(margem / preco * 100) + "%" : "—";
      var aviso = root.querySelector(".calc-warn"); if (aviso) aviso.hidden = ok;
      var pos = ok ? Math.min(100, roas / 6 * 100) : 100; root.style.setProperty("--be", pos + "%");
      root.querySelectorAll('input[type="range"]').forEach(function (r) { r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min) * 100) + "%"); });
    }
    root.addEventListener("input", atualizar); atualizar();
  }

  /* example of the 09:00 message: E-mail / WhatsApp tabs */
  function mensagem(root) {
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ms]"); if (!b) return;
      root.querySelectorAll("[data-ms]").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      root.querySelectorAll("[data-ms-p]").forEach(function (x) { x.hidden = x.dataset.msP !== b.dataset.ms; });
    });
  }
  /* the header becomes a fixed bar after the first screen (2026-12-19), so the anchors are always at hand */
  function cabecalho() {
    var h = document.querySelector(".site-head"); if (!h) return;
    var f = function () { h.classList.toggle("fixa", window.scrollY > 120); };
    window.addEventListener("scroll", f, { passive: true }); f();
  }
  function iniciar() {
    var d = document.getElementById("demoApp"); if (d) demo(d);
    var c = document.getElementById("calcApp"); if (c) calc(c);
    var m = document.getElementById("msgApp"); if (m) mensagem(m);
    cabecalho();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
