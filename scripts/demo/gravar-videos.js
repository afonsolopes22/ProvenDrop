/* ProvenDrop · demo videos of the member area (assets/home/video/).
 *
 * Opens the real app.html + app.js in "demo mode": every request to *.supabase.co is answered here, by Playwright
 * route handlers, with the invented data of colecoes-exemplo.json (collections, products, stores, keywords, signals,
 * winning ads; the generic photos of assets/home/). Nothing reaches the real project, no key is read, no real
 * collection, store, product or metric is shown. The home page (index.html, pt/index.html) shows these videos in its
 * showcase: after a change to the member area, run this again so the showcase keeps showing the app as it is.
 *
 * How to run (from anywhere; needs Google Chrome, playwright-core and an ffmpeg binary):
 *
 *   npm install playwright-core ffmpeg-static        (in any folder OUTSIDE the repository, e.g. %TEMP%\pdvid)
 *   PLAYWRIGHT_CORE="<folder>/node_modules/playwright-core" FFMPEG_PATH="<folder>/node_modules/ffmpeg-static/ffmpeg.exe" node scripts/demo/gravar-videos.js
 *   (Git Bash, one line. In PowerShell: $env:PLAYWRIGHT_CORE = "..."; $env:FFMPEG_PATH = "..."; node scripts/demo/gravar-videos.js)
 *
 * Options (arguments win over the environment variables):
 *   --ffmpeg <path>     ffmpeg binary                         (env FFMPEG_PATH; default "ffmpeg" from PATH)
 *   --base <url>        site already being served, e.g. http://127.0.0.1:8791   (env PD_DEMO_BASE)
 *                       Without it the script serves the repository itself on 127.0.0.1 (a free port) and stops at the end.
 *   --out <dir>         where the videos go                   (default assets/home/video)
 *   --tmp <dir>         raw frames, deleted at the end        (env PD_DEMO_TMP; default <system temp>/pd-demo-video)
 *   --only hero,today   only these scenes (hero, today, colecao, produtos, lojas)
 *   --size d|m          only the desktop (d) or the phone (m) recording
 *   --keep              keep the raw frames (to debug)
 *   --width <px>        with --shots --size m: the width of the phone (default 390)
 *   --shots <dir>       no recording: full-page pictures of every screen (Today, Collections, a collection, Products,
 *                       Stores, a store, Trending, Saved), light and dark; with --size m at 390 px wide
 *
 * Output, per scene <n>: <n>.mp4 (H.264), <n>.webm (VP9), <n>.webp (poster: first frame) at 960 px wide, and
 * <n>-m.* (square phone viewport 420×420 with a mobile user agent and touch, recorded at 2× and saved 640×640). No sound, 30 fps.
 *
 * How it records: Playwright's own recordVideo needs Playwright's ffmpeg download, so the frames come from Chrome's
 * screencast (CDP Page.startScreencast) and are put together by ffmpeg at a constant 30 fps. The cursor is a DOM
 * element that follows mousemove (the real pointer is not part of a screencast), moved with page.mouse.move.
 * Dates: the JSON is written for a fixed "hoje"; every date in it is shifted so that "hoje" becomes today in Lisbon,
 * and the top of the page says "Today's collections".
 */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const { spawnSync } = require("child_process");

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes("--" + n);
const RAIZ = path.resolve(__dirname, "..", "..");
const FFMPEG = arg("ffmpeg", process.env.FFMPEG_PATH || "ffmpeg");
const OUT = path.resolve(arg("out", path.join(RAIZ, "assets", "home", "video")));
const TMP = path.resolve(arg("tmp", process.env.PD_DEMO_TMP || path.join(os.tmpdir(), "pd-demo-video")));
const SO = (arg("only", "") || "").split(",").map(s => s.trim()).filter(Boolean);
const TAMANHO = arg("size", "");
const REF = "maljrfgnnhtrjunnwlre", SB_HOST = REF + ".supabase.co";
const FOTOS = "/storage/v1/object/public/fotos/demo/";
const ESTRELA = "CAMEL2";   // "Camel wool coats"
const FPS = 30;
const UA_TELEMOVEL = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

let chromium;
try { ({ chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core")); }
catch { console.error("playwright-core not found: set PLAYWRIGHT_CORE to its folder (see the top of this file)."); process.exit(2); }

/* ── data: every "YYYY-MM-DD" is shifted so that dados.hoje becomes today in Lisbon ─────────────────────── */
const hojeLisboa = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
function carregarDados(){
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, "colecoes-exemplo.json"), "utf8"));
  const dias = Math.round((Date.parse(hojeLisboa() + "T12:00:00Z") - Date.parse(d.hoje + "T12:00:00Z")) / 864e5);
  const mover = v => { const t = new Date(Date.parse(v + "T12:00:00Z") + dias * 864e5); return t.toISOString().slice(0, 10); };
  const andar = o => { for(const k of Object.keys(o)){ const v = o[k]; if(typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) o[k] = mover(v); else if(v && typeof v === "object") andar(v); } };
  andar(d);
  /* "Days live" is counted from data_inicio: as a midnight timestamp the count does not depend on the time of the recording. */
  for(const r of d.feed) if(r.data_inicio) r.data_inicio += "T00:00:00";
  d.feed.sort((a, b) => b.dia.localeCompare(a.dia) || a.ordem - b.ordem);
  /* The tables of the newer tabs are kept short in the JSON and opened here into the rows the app reads. */
  d.historico = (d.historico || []).flatMap(h => h.medicoes.map(([dia, n]) => ({ link_colecao: h.link_colecao, dia, anuncios_meta: n, anuncios_google: null, alcance_eu: null, metodo: "dominio" })))
    .sort((a, b) => a.link_colecao.localeCompare(b.link_colecao) || a.dia.localeCompare(b.dia));
  for(const g of d.guardadas || []) g.guardada_em += "T10:00:00Z";
  for(const p of d.produtos || []) p.atualizado_em += "T02:00:00Z";
  const semanas = s => s.google.map((g, i) => ({ pais: s.pais, keyword: s.keyword, semana: new Date(Date.parse(s.inicio + "T12:00:00Z") + i * 7 * 864e5).toISOString().slice(0, 10), google: g, anuncios_meta: s.anuncios_meta[i] }));
  if(d.trending) d.trending.series = d.trending.series.flatMap(semanas);
  return d;
}

/* ── tiny static server for the repository (only when --base is not given) ──────────────────────────────── */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function servir(){
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p; try { p = decodeURIComponent(new URL(q.url, "http://x").pathname); } catch { r.writeHead(400); return r.end(); }
      const f = path.join(RAIZ, p === "/" ? "index.html" : p);
      if(!f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()){ r.writeHead(404); return r.end("not found"); }
      r.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, "127.0.0.1", () => res({ base: "http://127.0.0.1:" + s.address().port, fechar: () => new Promise(f => s.close(f)) }));
  });
}

/* ── demo mode: Supabase answered locally ───────────────────────────────────────────────────────────────── */
const problemas = [];
async function modoDemo(ctx, base, dados){
  const origem = new URL(base).origin;
  const kitDe = id => dados.kit.find(k => k.id_curto === id) || null;
  await ctx.route("**/*", async r => {
    const req = r.request(); let u; try { u = new URL(req.url()); } catch { return r.abort(); }
    if(u.origin === origem) return r.continue();
    if(u.hostname === "cdn.jsdelivr.net") return r.continue();           // supabase-js (pinned, with SRI, in app.html)
    if(u.hostname !== SB_HOST) return r.abort();                          // analytics, pixels, anything else
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "content-range" };
    const j = (body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: Object.assign({ "content-range": "0-0/*" }, cors), body: JSON.stringify(body) });
    const m = req.method(), p = u.pathname;
    if(m === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if(p.startsWith(FOTOS)){                                              // photos: the generic pictures of assets/home/
      const nome = p.slice(FOTOS.length);
      if(!/^s\d(-120)?\.webp$/.test(nome)) return r.fulfill({ status: 404, headers: cors, body: "" });
      return r.fulfill({ status: 200, contentType: "image/webp", headers: cors, body: fs.readFileSync(path.join(RAIZ, "assets", "home", nome)) });
    }
    const umSo = /pgrst\.object/.test(req.headers()["accept"] || "");
    if(p.endsWith("/rest/v1/subscritores")) return m === "GET" ? j(umSo ? dados.sub : [dados.sub]) : j([]);
    if(p.endsWith("/rest/v1/feed_dia")) return j(dados.feed);
    if(p.endsWith("/rest/v1/verdes")) return j(dados.verdes);
    if(p.endsWith("/rest/v1/colecao_kit")){ const k = kitDe((u.searchParams.get("id_curto") || "").replace(/^eq\./, "")); const o = k ? { fotos: k.fotos, prompt_criativos: k.prompt_criativos, prompt_video: k.prompt_video } : null; return j(umSo ? o : (o ? [o] : [])); }
    /* The tabs added since the first recording. The filters the app sends are honoured (PostgREST style), so a page
       never shows the rows of another country, store or product. Writes (save, note, theme) are accepted and dropped. */
    const q = u.searchParams, eq = k => { const v = q.get(k); return v && v.startsWith("eq.") ? v.slice(3) : null; };
    const emLista = k => { const v = q.get(k) || "", x = v.match(/^in\.\((.*)\)$/); return x ? x[1].split(",").map(y => y.replace(/^"|"$/g, "")) : null; };
    const um = l => umSo ? (l[0] || null) : l;
    if(p.endsWith("/rest/v1/colecao_historico")) return j(dados.historico);
    if(p.endsWith("/rest/v1/colecao_terminada")) return j(dados.terminadas);
    if(p.endsWith("/rest/v1/colecao_sinais")){ const d0 = (q.get("dia") || "").replace(/^gte\./, ""); return j(dados.sinais.filter(x => !d0 || x.dia >= d0)); }
    if(p.endsWith("/rest/v1/colecao_winning_ads")){ const ls = emLista("link_colecao"); return j(dados.winning.filter(x => !ls || ls.includes(x.link_colecao))); }
    if(p.endsWith("/rest/v1/colecoes_guardadas")) return m === "GET" ? j(dados.guardadas) : m === "DELETE" ? r.fulfill({ status: 204, headers: cors }) : j(um([{ id: 99, link_colecao: (req.postDataJSON() || {}).link_colecao || eq("link_colecao"), guardada_em: new Date().toISOString(), nota: null }]));
    if(p.endsWith("/rest/v1/produtos")){ const id = eq("id_grupo"); return j(um(dados.produtos.filter(x => id == null || x.id_grupo === id))); }
    if(p.endsWith("/rest/v1/rpc/ranking_lojas")) return j(dados.lojas.ranking[(req.postDataJSON() || {}).p_pais] || []);
    if(p.endsWith("/rest/v1/lojas")){ const l = dados.lojas.paginas[eq("dominio")]; return j(um(l ? [l] : [])); }
    if(p.endsWith("/rest/v1/loja_top_colecoes")) return j(dados.lojas.top_colecoes[eq("dominio")] || []);
    if(p.endsWith("/rest/v1/loja_historico")) return j(dados.lojas.historico[eq("dominio")] || []);
    if(p.endsWith("/rest/v1/trending_keywords")){ const cc = eq("pais"); return j(dados.trending.keywords.filter(x => !cc || x.pais === cc)); }
    if(p.endsWith("/rest/v1/trending_series")){ const cc = eq("pais"), k = eq("keyword"); return j(dados.trending.series.filter(x => x.pais === cc && x.keyword === k).map(({ semana, google, anuncios_meta }) => ({ semana, google, anuncios_meta }))); }
    if(p.includes("/rest/v1/rpc/")) return j(null);                       // ultimo_envio, colecao_publica: not used in the demo
    if(p.startsWith("/storage/v1/object/sign/kits/")){
      if(m !== "POST") return r.fulfill({ status: 204, headers: cors });  // the "download": an empty answer, nothing is saved
      await new Promise(f => setTimeout(f, 800));                        // long enough to read "Preparing…"
      return j({ signedURL: "/object/sign/kits/" + p.split("/sign/kits/")[1] + "?token=demo" });
    }
    problemas.push("Supabase request without a demo answer: " + m + " " + p);
    return j({});
  });
  ctx.on("page", pg => { if(ctx.pages()[0] !== pg) pg.close().catch(() => {}); });   // the kit link opens a new tab: closed at once
  await ctx.addInitScript(({ REF, email, id }) => {
    try {
      localStorage.setItem("pd_consent_marketing", "denied");             // no cookie banner
      localStorage.setItem("pd_dica_nichos_fechada", "1");                // no "choose your niches" tip
      localStorage.removeItem("pd_lib_ordem");
      const now = Math.floor(Date.now() / 1000);
      localStorage.setItem(`sb-${REF}-auth-token`, JSON.stringify({ access_token: "demo.e30.demo", refresh_token: "demo", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} } }));
    } catch { /* storage blocked */ }
  }, { REF, email: dados.sub.email, id: dados.sub.user_id });
}

/* ── visible cursor (the real pointer is not in a screencast) ───────────────────────────────────────────── */
function cursorNaPagina(telemovel){
  const criar = () => {
    if(document.getElementById("pdCur")) return;
    const st = document.createElement("style");
    st.textContent = `#pdCur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;will-change:transform;opacity:0}
      #pdCur.dedo{width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(18,48,31,.2);border:2px solid rgba(255,255,255,.95);box-shadow:0 0 0 1.5px rgba(18,48,31,.35),0 3px 10px rgba(0,0,0,.22);transition:scale .12s}
      #pdCur.dedo.baixo{scale:.82}
      .pdOnda{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid rgba(31,107,66,.75);background:rgba(63,176,106,.22);animation:pdOnda .5s ease-out forwards}
      @keyframes pdOnda{to{transform:scale(4.2);opacity:0}}
      html.pdSemBarra::-webkit-scrollbar{display:none}`;
    document.head.appendChild(st);
    const c = document.createElement("div"); c.id = "pdCur"; c.setAttribute("aria-hidden", "true");
    if(telemovel){ c.className = "dedo"; document.documentElement.classList.add("pdSemBarra"); }
    else c.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))"><path d="M4.5 2.5v17l4.6-4.3 2.9 6.6 2.8-1.2-2.9-6.5h6.3z" fill="#0B1F1E" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    let x = 0, y = 0;
    const onda = () => { const o = document.createElement("div"); o.className = "pdOnda"; o.style.left = x + "px"; o.style.top = y + "px"; document.documentElement.appendChild(o); setTimeout(() => o.remove(), 600); };
    addEventListener("mousemove", e => { x = e.clientX; y = e.clientY; c.style.transform = `translate(${x}px,${y}px)`; c.style.opacity = "1"; }, true);
    addEventListener("mousedown", () => { c.classList.add("baixo"); onda(); }, true);
    addEventListener("mouseup", () => c.classList.remove("baixo"), true);
    window.__pdOnda = onda;   // for a native <select>: the click itself is not made (its list is not in the recording)
  };
  if(document.documentElement && document.head) criar(); else addEventListener("DOMContentLoaded", criar);
}

/* ── helpers used by the scenes ─────────────────────────────────────────────────────────────────────────── */
const espera = (p, ms) => p.waitForTimeout(ms);
const suave = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function ajudas(p, vp){
  let mx = vp.width * .62, my = vp.height * .55;
  const a = {
    async por(x, y){ mx = x; my = y; await p.mouse.move(x, y); },
    async tremer(){ await p.mouse.move(mx + 1, my); await p.mouse.move(mx, my); },
    /* the cursor glides: many small page.mouse.move steps on an ease-in-out curve */
    async deslizar(x, y, ms = 800){
      const x0 = mx, y0 = my, n = Math.max(2, Math.round(ms / 16)), t0 = Date.now();
      for(let i = 1; i <= n; i++){ const k = suave(i / n); await p.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k); const falta = t0 + (ms * i) / n - Date.now(); if(falta > 0) await espera(p, falta); }
      mx = x; my = y;
    },
    async centro(sel, dx = 0, dy = 0){ const b = await p.locator(sel).first().boundingBox(); if(!b) throw new Error("not on the page: " + sel); return [b.x + b.width / 2 + dx, b.y + b.height / 2 + dy]; },
    async ate(sel, ms, dx = 0, dy = 0){ const [x, y] = await a.centro(sel, dx, dy); await a.deslizar(x, y, ms); },
    async clicar(){ await p.mouse.down(); await espera(p, 70); await p.mouse.up(); },
    /* gentle scroll of the page to "top" (px) */
    rolar: (top, ms = 1000) => p.evaluate(({ top, ms }) => new Promise(res => {
      const y0 = scrollY, y1 = Math.max(0, Math.min(top, document.documentElement.scrollHeight - innerHeight)), t0 = performance.now(), e = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      if(Math.abs(y1 - y0) < 2) return res();
      const f = t => { const k = Math.min(1, (t - t0) / ms); scrollTo({ left: 0, top: y0 + (y1 - y0) * e(k), behavior: "instant" }); k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f);
    }), { top, ms }),
    /* page position that puts the top of "sel" at "margem" px from the top of the window */
    topo: (sel, margem) => p.locator(sel).first().evaluate((el, margem) => el.getBoundingClientRect().top + scrollY - margem, margem),
    saltar: top => p.evaluate(t => scrollTo({ left: 0, top: t, behavior: "instant" }), top),   // the site has scroll-behavior:smooth
    parado: () => p.waitForFunction(() => { const y = scrollY; return new Promise(r => setTimeout(() => r(scrollY === y), 120)); }),
    /* a native <select>: cursor on it, a click ripple, then the value changes on screen */
    async escolher(sel, valor, ms = 750){
      await a.ate(sel, ms); await espera(p, 120);
      await p.evaluate(s => { window.__pdOnda && window.__pdOnda(); document.querySelector(s).focus({ preventScroll: true }); }, sel);
      await espera(p, 330); await p.selectOption(sel, valor);
    },
    pronto: () => p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.race([Promise.all([...document.images].filter(i => i.getBoundingClientRect().top < innerHeight * 3).map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 4000))]);
    }),
  };
  return a;
}
const CARTAO = `#feed .cc[data-c="${ESTRELA}"]`;

async function abrirHoje(p, base, a){
  await p.goto(base + "/app.html", { waitUntil: "networkidle" });
  await p.waitForSelector(CARTAO);
  await p.waitForFunction(() => /\d/.test(document.getElementById("semanaTodos")?.textContent || ""));   // the Library is in too ("Still active" on the cards)
  await a.pronto();
}
/* the collection panel is complete: photos, prompts, "Still active" and the chart */
const painelPronto = p => p.waitForFunction(() => { const b = document.getElementById("colBox"); return !!b && !!b.querySelector("h1") && b.querySelectorAll("[data-thumb]").length > 1; });
async function abrirColecao(p, base, a){
  await p.goto(base + "/app.html?c=" + ESTRELA, { waitUntil: "networkidle" });
  await painelPronto(p); await a.pronto(); await a.parado();
}
/* points on the screen along the line of "Active ads over time" */
const pontosDoGrafico = (p, n) => p.evaluate(n => {
  const linha = document.querySelector('#colBox .cp-chart svg path[fill="none"]'), m = linha.getScreenCTM(), t = linha.getTotalLength();
  return Array.from({ length: n }, (_, i) => { const q = linha.getPointAtLength(t * (0.04 + 0.92 * i / (n - 1))); return [m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f]; });
}, n);

/* Each scene: preparar() runs before the recording starts (loading, first position); cena() is what is seen.
   m = the square phone recording: the window is small (420×420, with the top bar and the tab bar inside it), so each
   scene is composed again for it and scrolls more. */
const PAG = "#colBox .cp-page", KIT_D = "#colBox .cp-kit-top", KIT_M = "#colBox .cp-mobkit .cp-kit";
const cartao = id => `#feed .cc[data-c="${id}"]`;
const visivel = (p, sel) => p.waitForFunction(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
const CENAS = {
  /* Today → the "Camel wool coats" card → its page: badges ("Growing", "Expanding: DE, FR", "Competition: Low"),
     "Next market to test" and the row of numbers (7.4, 16 ads, 38 days) */
  hero: {
    async preparar(p, base, a, vp, m){
      await abrirHoje(p, base, a);
      if(m){ await a.saltar(await a.topo(CARTAO, 76)); await a.parado(); await a.por(vp.width * .9, vp.height * .34); }   // on empty space: the poster is this first frame, the cursor must not cover a number
      else await a.por(vp.width * .72, vp.height * .42);
    },
    async cena(p, a, vp, m){
      await espera(p, m ? 700 : 450);
      if(m) await Promise.all([a.rolar(await a.topo(CARTAO + " .cc-title", 190), 900), a.deslizar(vp.width * .66, vp.height * .62, 800)]);
      else await Promise.all([a.rolar(await a.topo(CARTAO, 150), 1000), a.deslizar(vp.width * .5, vp.height * .5, 900)]);
      await a.ate(CARTAO + " .cc-title h3", m ? 600 : 750, m ? 30 : 10, 4); await espera(p, 260);
      await a.clicar();
      await painelPronto(p); await a.parado();
      await espera(p, m ? 900 : 700);
      if(m){
        await Promise.all([a.rolar(await a.topo(PAG + " .cp-sinais", 96), 1200), a.deslizar(vp.width * .74, vp.height * .62, 1000)]);
        await espera(p, 1300);
      } else {
        await a.ate(PAG + " .cp-sinais", 900, -40, 10); await espera(p, 700);
        await a.ate(PAG + " .cp-nums", 800, -330, 8);
        await espera(p, 1500);
      }
    },
  },
  /* Today (2026-12-24: one collection + one product): the collection card with its trend badge, signal and budget
     label, then the product of the day with its "Product" label, budget label and "Product page" button */
  today: {
    async preparar(p, base, a, vp, m){
      await abrirHoje(p, base, a);
      /* the first frame is the poster of the tab: it already shows the collection card with its badges */
      await a.saltar(await a.topo(m ? CARTAO + " .cc-body" : CARTAO, m ? 250 : 84)); await a.parado();
      await a.por(vp.width * (m ? .7 : .6), vp.height * (m ? .75 : .3));
    },
    async cena(p, a, vp, m){
      const PROD = cartao("BCLPF2");
      await espera(p, m ? 500 : 700);
      if(m){
        await Promise.all([a.rolar(await a.topo(CARTAO + " .cc-body", 84), 900), a.deslizar(vp.width * .7, vp.height * .6, 800)]);
        await espera(p, 1100);
        await Promise.all([a.rolar(await a.topo(PROD, 96), 1300), a.deslizar(vp.width * .66, vp.height * .66, 1100)]);
        await espera(p, 900);
        await Promise.all([a.rolar(await a.topo(PROD + " .cc-body", 96), 1300), a.deslizar(vp.width * .7, vp.height * .6, 1100)]);
        await a.ate(PROD + " .orc", 500, 20, 4);
        await espera(p, 1300);
      } else {
        await a.ate(CARTAO + ' [data-selo="growing"]', 900, 10, 4); await espera(p, 650);
        await a.ate(CARTAO + ' [data-sinal="expansao"]', 450, 10, 4); await espera(p, 550);
        await a.ate(CARTAO + " .orc", 550, 0, 4); await espera(p, 550);
        await Promise.all([a.rolar(await a.topo(PROD, 150), 1100), a.deslizar(vp.width * .5, vp.height * .5, 1000)]);
        await a.ate(PROD + " .tipo-p", 700, 10, 4); await espera(p, 650);
        await a.ate(PROD + " .orc", 650, 0, 4); await espera(p, 550);
        await a.ate(PROD + " .cc-acts .bl", 550, 10, 4);
        await espera(p, 1200);
      }
    },
  },
  /* The collection page: signals and "Next market to test" → "Download kit" (→ "Preparing…") → the markets table →
     the "Winning ads" tab */
  colecao: {
    async preparar(p, base, a, vp, m){
      await abrirColecao(p, base, a);
      await a.por(vp.width * (m ? .7 : .55), vp.height * (m ? .6 : .62));
    },
    async cena(p, a, vp, m){
      const KIT = m ? KIT_M : KIT_D;
      await espera(p, m ? 500 : 500);
      if(m) await Promise.all([a.rolar(await a.topo(PAG + " .cp-meta", 84), 800), a.deslizar(vp.width * .6, vp.height * .5, 700)]);
      else { await a.ate(PAG + " .cp-sinais", 700, -60, 8); await espera(p, 500); await a.ate(PAG + " .cp-prox", 350, -90, 4); }
      await espera(p, m ? 1000 : 600);
      await a.ate(KIT, m ? 500 : 650, m ? 96 : 46, m ? 2 : 6); await espera(p, 180);   // beside the words, which change to "Preparing…"
      await a.clicar();
      await p.waitForFunction(s => /Preparing/.test(document.querySelector(s).textContent), KIT, { timeout: 3000 });
      await p.waitForFunction(s => /Download kit/.test(document.querySelector(s).textContent), KIT, { timeout: 6000 });
      await espera(p, 300);
      await Promise.all([a.rolar(await a.topo(PAG + " .cp-o-mk", m ? 76 : 150), 1000), a.deslizar(vp.width * (m ? .6 : .72), vp.height * (m ? .45 : .4), 900)]);
      await a.ate(PAG + " .cp-o-mk .cp-best", m ? 450 : 500, 30, 2); await espera(p, m ? 900 : 1000);
      await Promise.all([a.rolar(await a.topo(PAG + " .cp-tabsbar", m ? 76 : 120), 900), a.deslizar(vp.width * .5, vp.height * .4, 800)]);
      await a.ate(PAG + ' [data-ctab="ads"]', 450); await espera(p, 160);
      await a.clicar();
      await visivel(p, PAG + ' [data-cpainel="ads"] .wa li');
      await espera(p, 300);
      if(m) await Promise.all([a.rolar(await a.topo(PAG + ' [data-cpainel="ads"] .wa', 120), 800), a.deslizar(vp.width * .7, vp.height * .7, 700)]);
      else await a.ate(PAG + ' [data-cpainel="ads"] .wa li', 600, 0, 0);
      await espera(p, m ? 1300 : 1500);
    },
  },
  /* Products: the grid with the budget labels → "Budget: High" → a product → its page (the stores selling it) */
  produtos: {
    async preparar(p, base, a, vp, m){
      await p.goto(base + "/app.html?tab=products", { waitUntil: "networkidle" });
      await p.waitForSelector("#pdBox .pc[data-produto]"); await a.pronto(); await a.parado();
      await a.por(vp.width * .62, vp.height * .6);
    },
    async cena(p, a, vp, m){
      const UM = '#pdBox .pc[data-produto^="north-harbour.example"]';
      await espera(p, m ? 500 : 600);
      if(m){ await Promise.all([a.rolar(await a.topo("#pdBox .pc .pc-body", 250), 1000), a.deslizar(vp.width * .6, vp.height * .7, 900)]); await espera(p, 900); await a.rolar(await a.topo("#pdOrc", 84), 800); }
      else { await a.ate("#pdBox .pc .orc", 800, 0, 4); await espera(p, 600); }
      await a.escolher("#pdOrc", "high", m ? 500 : 700);
      await p.waitForFunction(() => document.querySelectorAll("#pdBox .pc[data-produto]").length === 2);
      await espera(p, m ? 700 : 900);
      if(m) await Promise.all([a.rolar(await a.topo(UM + " .pc-body", 200), 800), a.deslizar(vp.width * .6, vp.height * .6, 700)]);
      await a.ate(UM + " .pc-title", m ? 450 : 650, 10, 2); await espera(p, 220);
      await a.clicar();
      await visivel(p, "#prodBox h1"); await a.parado();
      await espera(p, m ? 800 : 900);
      if(m){ await Promise.all([a.rolar(await a.topo("#prodBox h2", 84), 1000), a.deslizar(vp.width * .7, vp.height * .6, 900)]); await espera(p, 1200); }
      else { await a.deslizar(vp.width * .55, vp.height * .42, 800); await espera(p, 1400); }
    },
  },
  /* Stores → Italy → the first store → its page ("Is it really scaling?", top collections) → Trending ("Coming up") */
  lojas: {
    async preparar(p, base, a, vp, m){
      await p.goto(base + "/app.html?tab=stores", { waitUntil: "networkidle" });
      await p.waitForSelector("#ljBox tr[data-loja]"); await a.pronto(); await a.parado();
      await a.por(vp.width * .6, vp.height * .6);
    },
    async cena(p, a, vp, m){
      const LOJA = '#ljBox tr[data-loja="atelier-nord.example"]';
      await espera(p, m ? 500 : 600);
      await a.escolher("#ljPais", "IT", m ? 550 : 750);
      await p.waitForSelector(LOJA); await a.parado();
      await espera(p, m ? 700 : 900);
      await a.ate(LOJA + " .lj-nome, " + LOJA + " td:nth-child(2)", m ? 500 : 650, 10, 0); await espera(p, 220);
      await a.clicar();
      await visivel(p, "#lojaBox .lj-tops"); await a.parado();
      await espera(p, m ? 800 : 700);
      if(m){ await Promise.all([a.rolar(await a.topo("#lojaBox .lj-desc", 84), 1000), a.deslizar(vp.width * .7, vp.height * .55, 900)]); await espera(p, 1100); }
      else { await a.ate("#lojaBox .lj-tag", 600, 60, 30); await espera(p, 600); await a.ate("#lojaBox .lj-tops", 500, 0, -40); await espera(p, 500); }
      await a.ate('#tabs [data-tab="trending"]', m ? 600 : 800); await espera(p, 200);
      await a.clicar();
      await visivel(p, "#trProx .tr-up"); await p.waitForSelector("#trBox svg"); await a.parado();
      await espera(p, 500);
      await a.ate("#trProx .tr-up", m ? 500 : 700, m ? 0 : -60, 0);
      await espera(p, m ? 1500 : 1700);
    },
  },
};
const ESPERADO = {   // checked after each scene: the recording is refused when the page is not in the expected state
  hero: p => p.evaluate(() => { const b = document.getElementById("colBox"), t = s => b.querySelector(s)?.textContent || ""; return !document.getElementById("tColecao").hidden && /Camel wool coats/.test(t("h1")) && /7\.4/.test(t(".cp-nums")) && /38/.test(t(".cp-nums")) && /Expanding: DE, FR/.test(t(".cp-sinais")) && /Low · 2 stores in IT/.test(t(".cp-sinais")) && /Next market to test: ES/.test(t(".cp-prox")) && /Italy/.test(t(".cp-meta")); }),
  today: p => p.evaluate(() => { const f = document.getElementById("feed"), n = s => f.querySelectorAll(s).length; return !document.getElementById("tHoje").hidden && n(".cc[data-c]") === 2 && n('.cc[data-tipo="produto"]') === 1 && n(".tipo-p") === 1 && n('[data-selo="growing"]') === 1 && n('[data-sinal="expansao"]') === 1 && n(".orc") === 2; }),
  colecao: p => p.evaluate(() => { const b = document.getElementById("colBox"); return b.querySelector('[data-ctab="ads"]').getAttribute("aria-selected") === "true" && b.querySelectorAll('[data-cpainel="ads"] .wa li').length === 3 && [...b.querySelectorAll("[data-zip]")].every(x => !x.disabled); }),
  produtos: p => p.evaluate(() => !document.getElementById("tProduto").hidden && /Quilted puffer vest/.test(document.querySelector("#prodBox h1")?.textContent || "") && /High budget/.test(document.getElementById("prodBox").textContent)),
  lojas: p => p.evaluate(() => !document.getElementById("tTrending").hidden && document.querySelectorAll("#trProx .tr-up").length === 5 && document.getElementById("trPais").value === "GB" && !!document.querySelector("#trBox svg")),
};

/* ── recording: screencast frames → constant 30 fps → mp4, webm, poster ─────────────────────────────────── */
function ffmpeg(args){
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if(r.error) throw new Error("ffmpeg could not start (" + FFMPEG + "): " + r.error.message);
  if(r.status !== 0) throw new Error("ffmpeg failed: " + (r.stderr || "").slice(-600));
}
async function gravar(browser, base, dados, nome, perfil){
  const m = perfil.telemovel, vp = perfil.viewport, ficheiro = nome + (m ? "-m" : "");
  const dir = path.join(TMP, ficheiro); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: perfil.escala, ...(m ? { isMobile: true, hasTouch: true, userAgent: UA_TELEMOVEL } : {}), locale: "en-GB", timezoneId: "Europe/Lisbon", colorScheme: "light", reducedMotion: "no-preference" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
  await modoDemo(ctx, base, dados);
  await ctx.addInitScript(cursorNaPagina, m);
  const p = await ctx.newPage(), erros = [];
  p.on("pageerror", e => erros.push("page error: " + String(e).slice(0, 200)));
  p.on("dialog", d => { erros.push("dialog: " + d.message()); d.dismiss().catch(() => {}); });
  const a = ajudas(p, vp), c = CENAS[nome];
  await c.preparar(p, base, a, vp, m);
  await espera(p, 400);

  const cdp = await ctx.newCDPSession(p), frames = []; let n = 0;
  cdp.on("Page.screencastFrame", f => {
    const nomeF = "f" + String(++n).padStart(5, "0") + ".jpg";
    fs.writeFileSync(path.join(dir, nomeF), Buffer.from(f.data, "base64"));
    frames.push({ t: f.metadata.timestamp, f: nomeF });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 96, everyNthFrame: 1, maxWidth: 4096, maxHeight: 4096 });
  await a.tremer();                                      // makes the browser paint, so there is a frame before the scene starts
  await espera(p, 250);
  const t0 = Date.now() / 1000;
  await c.cena(p, a, vp, m);
  await espera(p, 650);                                  // stillness at the end, so the loop does not feel abrupt
  const t1 = Date.now() / 1000;
  await espera(p, 150);
  await cdp.send("Page.stopScreencast");
  const ok = await ESPERADO[nome](p);
  await ctx.close();
  if(!ok) erros.push("the page did not end in the expected state");
  if(erros.length) throw new Error(ficheiro + ": " + erros.join(" | "));
  if(frames.length < 20) throw new Error(ficheiro + ": only " + frames.length + " frames captured");

  /* constant frame rate: at each 1/30 s, the newest frame the browser had painted by then */
  const total = Math.round((t1 - t0) * FPS), linhas = ["ffconcat version 1.0"]; let i = 0;
  for(let k = 0; k < total; k++){ const t = t0 + k / FPS; while(i + 1 < frames.length && frames[i + 1].t <= t) i++; linhas.push("file '" + frames[i].f + "'", "duration " + (1 / FPS).toFixed(6)); }
  linhas.push("file '" + frames[i].f + "'");
  const lista = path.join(dir, "frames.ffconcat"); fs.writeFileSync(lista, linhas.join("\n") + "\n");
  const vf = `fps=${FPS},scale=${perfil.largura}:-2:flags=lanczos`, entrada = ["-f", "concat", "-safe", "0", "-i", lista];
  const mp4 = path.join(OUT, ficheiro + ".mp4"), webm = path.join(OUT, ficheiro + ".webm"), webp = path.join(OUT, ficheiro + ".webp");
  ffmpeg([...entrada, "-vf", vf + ",format=yuv420p", "-c:v", "libx264", "-preset", "veryslow", "-crf", String(perfil.crf), "-profile:v", "high", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
  ffmpeg([...entrada, "-vf", vf + ",format=yuv420p", "-c:v", "libvpx-vp9", "-crf", String(perfil.crfVp9), "-b:v", "0", "-deadline", "good", "-cpu-used", "1", "-row-mt", "1", "-an", webm]);
  ffmpeg(["-i", path.join(dir, frames[Math.max(0, frames.findIndex(f => f.t > t0) - 1)].f), "-vf", `scale=${perfil.largura}:-2:flags=lanczos`, "-frames:v", "1", "-c:v", "libwebp", "-quality", "75", webp]);
  if(!flag("keep")) fs.rmSync(dir, { recursive: true, force: true });
  const kb = f => Math.round(fs.statSync(f).size / 1024);
  console.log(`${ficheiro.padEnd(11)} ${(total / FPS).toFixed(1)} s · ${frames.length} frames · mp4 ${kb(mp4)} KB · webm ${kb(webm)} KB · poster ${kb(webp)} KB`);
}

/* ── --shots <dir>: still pictures of every screen of the member area (same demo mode, no recording) ─────── */
const ECRAS = [
  ["today", "", p => p.waitForSelector(CARTAO)],
  ["collections", "?tab=collections", p => p.waitForSelector("#arqBox tr[data-c]")],
  ["collection", "?c=" + ESTRELA, p => painelPronto(p)],
  ["products", "?tab=products", p => p.waitForSelector("#pdBox [data-produto], #pdBox a[href*='produto=']")],
  ["stores", "?tab=stores", p => p.waitForSelector("#ljBox [data-loja], #ljBox a[href*='store=']")],
  ["store", "?store=atelier-nord.example", p => p.waitForSelector("#lojaBox svg")],
  ["trending", "?tab=trending", p => p.waitForSelector("#trProx .tr-up")],
  ["saved", "?tab=saved", p => p.waitForSelector("#svBox [data-c]")],
];
async function capturar(browser, base, dados, dir, perfil){
  fs.mkdirSync(dir, { recursive: true });
  const cortes = [];
  const m = perfil.telemovel, larg = m ? Number(arg("width", "390")) : 0, vp = m ? { width: larg, height: 844 } : perfil.viewport;
  for(const esquema of ["light", "dark"]){
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: m ? 2 : 1, ...(m ? { isMobile: true, hasTouch: true, userAgent: UA_TELEMOVEL } : {}), locale: "en-GB", timezoneId: "Europe/Lisbon", colorScheme: esquema, reducedMotion: "reduce" });
    await modoDemo(ctx, base, dados);
    await ctx.addInitScript(e => { try { localStorage.setItem("pd_tema", e); } catch { /* storage blocked */ } }, esquema);
    const p = await ctx.newPage(), a = ajudas(p, vp);
    for(const [nome, query, pronto] of ECRAS){
      await p.goto(base + "/app.html" + query, { waitUntil: "networkidle" });
      await pronto(p); await a.pronto(); await espera(p, 500);
      const ficheiro = path.join(dir, `${nome}-${m ? larg : vp.width}${esquema === "dark" ? "-dark" : ""}.png`);
      await p.screenshot({ path: ficheiro, fullPage: true });
      if(flag("keep")) fs.writeFileSync(ficheiro.replace(/\.png$/, ".html"), await p.evaluate(() => document.querySelector("main, #vApp").outerHTML));
      console.log("shot", path.basename(ficheiro));
      /* the bar of tabs must show every tab whole: nothing past the edge of the screen, no label cut */
      const fora = await p.evaluate(() => { const n = document.getElementById("tabs"); if(!n || n.hidden) return 0; let d = n.scrollWidth - n.clientWidth; for(const b of n.children){ const r = b.getBoundingClientRect(); d = Math.max(d, r.right - innerWidth, -r.left, b.scrollWidth - b.clientWidth); } return Math.round(d); });
      if(fora > 0) cortes.push(path.basename(ficheiro) + ": the bar of tabs is cut by " + fora + " px");
    }
    await ctx.close();
  }
  if(cortes.length) throw new Error(cortes.join(" | "));
}

(async () => {
  const dados = carregarDados();
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
  let srv = null, base = arg("base", process.env.PD_DEMO_BASE || "");
  if(!base){ srv = await servir(); base = srv.base; }
  base = base.replace(/\/+$/, "");
  const PERFIS = [
    { id: "d", telemovel: false, viewport: { width: 1280, height: 800 }, escala: 1, largura: 960, crf: 23, crfVp9: 33, args: [] },
    /* phone: a square 420×420 CSS px (the phone frame on the home page is 1:1), painted at 2× (840×840), saved 640×640. --force-device-scale-factor makes the screencast 2× too. */
    { id: "m", telemovel: true, viewport: { width: 420, height: 420 }, escala: 2, largura: 640, crf: 23, crfVp9: 33, args: ["--force-device-scale-factor=2"] },
  ].filter(x => !TAMANHO || x.id === TAMANHO);
  const cenas = Object.keys(CENAS).filter(n => !SO.length || SO.includes(n));
  let falhas = 0;
  const FOTOS_DIR = arg("shots", "");
  try {
    for(const perfil of PERFIS){
      const browser = await chromium.launch({ channel: "chrome", args: FOTOS_DIR ? [] : perfil.args });
      if(FOTOS_DIR){ try { await capturar(browser, base, dados, path.resolve(FOTOS_DIR), perfil); } catch(e){ falhas++; console.error("FAILED", e.message); } finally { await browser.close(); } continue; }
      try { for(const nome of cenas){ try { await gravar(browser, base, dados, nome, perfil); } catch(e){ falhas++; console.error("FAILED", e.message); } } }
      finally { await browser.close(); }
    }
  } finally {
    if(srv) await srv.fechar();
    if(!flag("keep")) fs.rmSync(TMP, { recursive: true, force: true });
  }
  [...new Set(problemas)].forEach(x => { falhas++; console.error("FAILED:", x); });   // the app asked for something the demo does not answer
  console.log(falhas ? `${falhas} recording(s) failed` : "done: " + OUT);
  process.exit(falhas ? 1 : 0);
})();
