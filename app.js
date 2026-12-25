/* ProvenDrop · member area (app.html). Loaded as an external file so the page
   can carry a strict Content-Security-Policy (no inline scripts). Values come
   from config.js (public only); access is decided by the RLS policies. */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const url = v => /^https?:\/\//i.test(String(v||"")) ? String(v) : "";
  /* Markets strip (2026-11-08): eight markets, in this order. */
  const MARKETS = ["US","CA","GB","DE","DK","FR","IT","ES"];
  /* The eight markets plus the countries also tracked by the routine (NL/AT/CH/HU): always shown by name, never "No data". */
  const PAIS = {US:"United States",CA:"Canada",GB:"United Kingdom",DE:"Germany",DK:"Denmark",FR:"France",IT:"Italy",ES:"Spain",NL:"Netherlands",AT:"Austria",CH:"Switzerland",HU:"Hungary"};
  const EU = new Set(["IT","ES","FR","DE","DK","NL","AT","HU"]);   /* countries covered by Meta's EU ad data (US/CA/GB/CH are not) */
  const pais = c => { const k = String(c||"").trim().toUpperCase(); return k ? (PAIS[k] || k) : ""; };
  /* Niche values are stored as the Portuguese labels used by the research routine.
     Selectable niches (preferences): three since 2026-11-04 (jewellery left). Labels keep jewellery for older rows in the archive. */
  const NICHOS = [["Roupa Feminina","Women’s fashion"],["Roupa Masculina","Men’s fashion"],["House Decor","Home decoration"]];
  const NICHO_LABEL = Object.assign({ "joalharia": "Women’s jewellery" }, Object.fromEntries(NICHOS.map(([v, l]) => [v.toLowerCase(), l])));
  const nicho = v => NICHO_LABEL[String(v||"").trim().toLowerCase()] || String(v||"");
  const C = window.PROVENDROP_CONFIG || {};
  const HORA = String(C.DAILY_TIME||"").trim();
  const PORTAL = url(C.STRIPE_PORTAL_LINK);
  /* Returning members: only the dedicated monthly-only link (no fallback to the Direct link, which carries the joining fee). */
  const LINK_RETURN = url(C.STRIPE_LINK_RETURN);
  /* Optional public contact in the footer (CONTACT_EMAIL in config.js; empty = not shown). */
  { const mail = String(C.CONTACT_EMAIL||"").trim(), fc = $("#footContact");
    if(fc && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)){ fc.innerHTML = `<a class="font-medium hover:text-ink" href="mailto:${esc(mail)}">${esc(mail)}</a>`; fc.hidden = false; } }
  const SIGNED_URL_SECONDS = 120;   /* S7: kit download links are valid for 2 minutes */
  const fmt = n => n == null || n === "" ? "—" : Math.round(Number(n)).toLocaleString("en-GB");
  const score = n => n == null || n === "" ? "—" : (Math.round(Number(n)*10)/10).toFixed(1);
  const parse = v => { if(!v) return null; const d = new Date(String(v).length === 10 ? v+"T12:00:00" : v); return isNaN(d) ? null : d; };
  const dia = v => { const d = parse(v); return d ? d.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}) : ""; };
  const diaCurto = v => { const d = parse(v); return d ? d.toLocaleDateString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric"}) : ""; };
  /* Status of a collection (the same rule as the daily e-mail, email-diario/estado.ts). Since 2026-11-17 "nova"
     (confirmation tomorrow) comes first, even with a 🟢 verdict: it is never "Approved"; it shows
     "New · confirmation tomorrow" in amber, like the WhatsApp message. */
  const situacao = r => /^\s*nova\s*$/i.test(r.estado||"") ? "nova" : (/aprov/i.test(r.estado||"") || /🟢/.test(r.veredito||"")) ? "aprovada" : "observar";
  const aprovada = r => situacao(r) === "aprovada";
  const NOVA = "New · confirmation tomorrow";
  const rotulo = (r, observar) => situacao(r) === "aprovada" ? "Approved" : situacao(r) === "nova" ? NOVA : observar;
  /* 2026-12-23 (migration 0051): a row of feed_dia is a collection or a product (tipo = 'produto': one product a day,
     next to the collections). A row without tipo (before the migration) is a collection. A product row has the same
     kit, photo, short id and page as a collection, but many measurements may not come (score, ads, days, markets,
     demand): on a product whatever was not measured is left out, never shown as "—" or 0. */
  const ehProduto = r => String(r?.tipo || "").trim().toLowerCase() === "produto";
  const ehColecao = r => !ehProduto(r);
  /* Ads per platform (0005). Meta ads = anuncios_meta, or anuncios_ativos − anuncios_google when only the total is known
     (rows published before 2026-11-02 only have anuncios_ativos, which were Meta). Google ads = anuncios_google. */
  const googleAds = r => r.anuncios_google != null ? r.anuncios_google : 0;
  const metaAds = r => r.anuncios_meta != null ? r.anuncios_meta : (r.anuncios_ativos != null ? Math.max(0, Number(r.anuncios_ativos) - (r.anuncios_google != null ? Number(r.anuncios_google) : 0)) : null);
  /* Reach comes from Meta's EU ad data. Rules (2026-11-08), Today and Library alike: the number only when
     alcance_eu > 0, never a false "0". Google-only store → "Google ads · reach not public". Meta ads without
     EU reach (ads only in the UK/US/CH) → "Not public (UK)" after the strongest market. */
  const adCountries = r => (Array.isArray(r.paises_ads) && r.paises_ads.length ? r.paises_ads : [r.mercado_destaque]).map(c => String(c||"").toUpperCase()).filter(Boolean);
  const MK_CURTO = { GB: "UK", US: "US", CA: "CA", CH: "CH" };
  const REACH_TIP = 'title="Reach is only published for Meta ads in the EU."';
  const reach = r => {
    const m = Number(metaAds(r)) || 0, g = Number(googleAds(r)) || 0, a = r.alcance_eu == null || r.alcance_eu === "" ? null : Number(r.alcance_eu);
    if(a > 0) return `<span ${REACH_TIP}>${fmt(a)}</span>`;
    const nota = t => `<span class="sub !text-inherit" ${REACH_TIP}>${t}</span>`;
    if(m === 0 && g > 0) return nota("Google ads · reach not public");
    if(m > 0){
      const cs = adCountries(r), mk = String(r.mercado_destaque||"").toUpperCase();
      const fora = MK_CURTO[mk] || (cs.length && cs.every(c => !EU.has(c)) ? (MK_CURTO[cs[0]] || cs[0]) : "");
      return nota(`Not public${fora ? ` (${esc(fora)})` : ""}`);
    }
    return nota("No Meta data");
  };
  /* Collection link: always the full collection URL (link_colecao, with or without "https://"), opened in a new
     tab; the visible text is the host plus the path ("store.it/collections/handle"), shortened. Never the store home. */
  const ligacao = r => {
    let v = String(r.link_colecao||"").trim(); if(!v) return null;
    if(!/^https?:\/\//i.test(v)) v = "https://" + v;
    let u; try { u = new URL(v); } catch { return null; }
    if(!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    const p = u.pathname.replace(/\/+$/, ""); let t = u.hostname.replace(/^www\./, "") + (p && p !== "/" ? p : "");
    if(t.length > 46) t = t.slice(0, 44) + "…";
    return { href: u.href, texto: t };
  };
  const diaMes = v => { const d = parse(v); return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""; };
  /* The routine's internal note name ("2026-10-30 — Niche — Collection (store)") is never shown; only its date, as "Analysed 30 Oct". */
  const analisado = r => { const m = String(r.nota||"").match(/^\s*(\d{4}-\d{2}-\d{2})/); return m ? diaMes(m[1]) : ""; };
  /* A product has its own key space ("p|…"): it never meets a collection of the same store and name, nor an entry
     of the approved archive (verdes holds collections only). */
  const chave = r => `${ehProduto(r) ? "p|" : ""}${String(r.loja||"").trim().toLowerCase()}|${String(r.colecao||"").trim().toLowerCase()}`;
  /* Title shown to the member: never with the store name in it (titulo.js, shared with the daily e-mail).
     "Men's Fashion | HERLINE London" → "Men's Fashion"; a title that is only the store name → "Collection". */
  const titulo = r => (typeof window.pdLimparTitulo === "function" ? window.pdLimparTitulo(r.colecao, r.loja, r.link_colecao) : String(r.colecao||"").trim()) || (ehProduto(r) ? "Product" : "Collection");
  const plats = r => {
    const p = (Array.isArray(r.plataformas) ? r.plataformas : []).map(s => String(s).toLowerCase()).filter(s => s === "meta" || s === "google");
    if(p.length) return [...new Set(p)];
    const d = []; if(Number(metaAds(r)) > 0) d.push("meta"); if(Number(googleAds(r)) > 0) d.push("google");
    return d.length ? d : ["meta"];
  };
  const platTexto = r => plats(r).map(p => p === "meta" ? "Meta" : "Google").join(" + ");
  /* A kit comes only from the private bucket (zip_path, signed URL valid for two minutes). Since 2026-12-06 the member
     area no longer asks for zip_url (the external link, which never expires and kept working after a subscription
     ended): feed_dia and verdes are read with the explicit column lists below, never "*". A row without zip_path
     shows "Kit being prepared" (cards) or no kit button (lists). A new column of feed_dia or verdes that the page
     needs has to be added here. */
  const temKit = r => !!r.zip_path;
  const COLS_FEED = "dia,ordem,nicho,colecao,loja,link_colecao,score,veredito,mercado_destaque,mercados_verdes,paises_ads,estado,alcance_eu,anuncios_ativos,dias_ativo,trends_validados,keyword_en,keyword_it,zip_path,nota,atualizado_em,data_inicio,anuncios_meta,anuncios_google,plataformas,anunciante_google,kit_pronto,retirada,retirada_motivo,id_curto,trends_total,imagem_url,porque_funciona,scores_mercado,preco_min,preco_max,moeda,meta_page_id,data_analise,data_confirmacao,procura_mercado,orcamento";
  /* orcamento (migration 0043): the budget label of the strongest market. Before the migration the column does not
     exist (or cannot be read yet): the list is then read without it and nothing shows a label. */
  const COLS_FEED_SEM_ORC = COLS_FEED.replace(",orcamento", "");
  /* tipo, grupo, link_produto (migration 0051). Before the migration they do not exist (or cannot be read yet): the
     list is then read without them and every row is a collection, as before. */
  const COLS_1MAIS1 = ",tipo,grupo,link_produto";
  const lerFeed = async () => {
    const pedir = cols => sb.from("feed_dia").select(cols).order("dia", { ascending: false }).order("ordem");
    const falta = r => r.error && (/orcamento|tipo|grupo|link_produto/.test(String(r.error.message || "")) || r.error.code === "42703" || r.error.code === "42501");
    let r = await pedir(COLS_FEED + COLS_1MAIS1);
    if(falta(r)) r = await pedir(COLS_FEED);
    if(falta(r)) r = await pedir(COLS_FEED_SEM_ORC);
    return r;
  };
  /* Budget label (Low / Mid / High budget), on collections and products. No label: nothing is shown, and the item
     only appears under "Budget: All". */
  const ORC = { low: "Low budget", mid: "Mid budget", high: "High budget" };
  const orcDe = r => { const k = String(r?.orcamento || "").trim().toLowerCase(); return ORC[k] ? k : ""; };
  const chipOrc = r => { const k = orcDe(r); return k ? `<span class="orc" data-orc="${k}">${ORC[k]}</span>` : ""; };
  const COLS_VERDES = "loja,colecao,nicho,link_colecao,score,veredito,mercado_destaque,mercados_verdes,paises_ads,trends_validados,alcance_eu,anuncios_ativos,dias_ativo,data_aprovacao,ainda_a_anunciar,anuncios_ultima_verificacao,ultima_verificacao,zip_path,nota,atualizado_em,data_inicio,anuncios_google,plataformas,trends_total";
  /* Days advertising: counted up to today when data_inicio exists; otherwise the value measured at analysis. */
  /* Whole calendar days between two days (YYYY-MM-DD). */
  const diasEntre = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
  /* Days since the oldest active ad started, in calendar days of Lisbon: the same count as "running N days" of the
     winning ads, at any hour (before, it was one day lower until midday). */
  const diasAgora = r => { const d = String(r.data_inicio || "").slice(0, 10); if(!/^\d{4}-\d{2}-\d{2}$/.test(d) || !parse(d)) return null; const n = diasEntre(d, hojeLisboa()); return n >= 0 ? n : null; };
  const dias = r => { const n = diasAgora(r); return n != null ? fmt(n) : `${fmt(r.dias_ativo)}<small class="at">at analysis</small>`; };

  /* Mirror of public.tem_acesso() (0029): not blocked, active or in trial, and either a direct subscription or a Click
     one that Click has confirmed (estado_click = 'validado'; 'pendente'/'recusado' wait outside). Since 2026-12-04 an
     overdue payment ("em_atraso") has no access: the member sees only the payment screen for 3 days, then it ends. */
  const ehClick = s => s?.origem === "click";
  const temAcesso = s => !!s && !s.bloqueado_em && (s.origem === "direto" || (ehClick(s) && s.estado_click === "validado")) && (s.estado === "ativo" || s.estado === "teste");

  const views = ["vConfig","vLogin","vPreview","vSemAcesso","vApp"];
  function show(id){ views.forEach(v => { $("#"+v).hidden = v !== id; }); const app = id === "vApp"; $("#tabs").hidden = !app; if(id === "vLogin") prepararLogin(); }
  function msg(el, texto, tipo){ el.textContent = texto; el.className = "msg" + (tipo ? " "+tipo : ""); el.hidden = !texto; }

  const SB_URL = String(C.SUPABASE_URL||"").trim(), SB_KEY = String(C.SUPABASE_ANON_KEY||"").trim();
  if(!/^https:\/\//.test(SB_URL) || !SB_KEY || !window.supabase){ show("vConfig"); return; }
  /* S12: PKCE instead of implicit (no tokens in the URL fragment). */
  /* The sign-in e-mail link is "{{ .RedirectTo }}?token_hash=…&type=magiclink" (EMAIL.md §5). When the redirect already
     carries a query (app.html?tab=trending, ?c=<id>, ?store=<domain>) the link arrives with a second "?":
     app.html?tab=trending?token_hash=…&type=magiclink. Read every "?" after the first as "&" before anything else
     reads the address, so both the tab and the token survive (2026-12-06: /trending and /stores fell on Today). */
  { const s = location.search, i = s.indexOf("?", 1);
    if(i > 0) history.replaceState(history.state, "", location.pathname + s.slice(0, i) + "&" + s.slice(i + 1).replace(/\?/g, "&") + location.hash); }
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", detectSessionInUrl: true } });

  let user = null, sub = null, feedRows = [], feedTodos = [], verdes = null, retiradas = new Set();
  /* Collections withdrawn after being sent (0007: feed_dia.retirada = true; the store was excluded, the verdict
     dropped, the link died). Never shown and no kit offered. A store+collection whose newest sending is withdrawn
     disappears everywhere: Today, Earlier this week, the Library and its verdes entry. */
  const visivel = r => r.retirada !== true && !retiradas.has(chave(r));

  /* ── short links /c/<id> (R7) ───────────────────────────────────── */
  /* provendrop.com/c/<id> (WhatsApp message) → 404.html → app.html?c=<id>. The id (feed_dia.id_curto, six characters
     without 0/O/1/I) is read here once, kept in sessionStorage so it survives the sign-in round trip (and also goes
     into the magic-link redirect), and removed from the URL at once; abrirColecao() consumes it after the feed loads. */
  const C_RE = /^[A-HJ-NP-Z2-9]{6}$/, C_KEY = "pd_c";
  let cPedido = null;
  { const q = new URLSearchParams(location.search), c = String(q.get("c") || "").trim().toUpperCase();
    if(C_RE.test(c)){ cPedido = c; try { sessionStorage.setItem(C_KEY, c); } catch { /* private mode */ } }
    else { try { const s = sessionStorage.getItem(C_KEY); if(C_RE.test(s || "")) cPedido = s; } catch { /* private mode */ } }
    if(q.has("c")){ q.delete("c"); const qs = q.toString(); history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } }
  const esquecerC = () => { cPedido = null; try { sessionStorage.removeItem(C_KEY); } catch { /* private mode */ } };
  /* A shared store page, app.html?store=<domain> (Stores, 2026-12-05): same handling as ?c=<id>. */
  const DOM_RE = /^[a-z0-9.-]+\.[a-z0-9-]+$/, LOJA_KEY = "pd_store";
  let lojaPedida = null;
  { const q = new URLSearchParams(location.search), d = String(q.get("store") || "").trim().toLowerCase();
    if(DOM_RE.test(d)){ lojaPedida = d; try { sessionStorage.setItem(LOJA_KEY, d); } catch { /* private mode */ } }
    else { try { const v = sessionStorage.getItem(LOJA_KEY); if(DOM_RE.test(v || "")) lojaPedida = v; } catch { /* private mode */ } }
    if(q.has("store")){ q.delete("store"); const qs = q.toString(); history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } }
  const esquecerLoja = () => { lojaPedida = null; try { sessionStorage.removeItem(LOJA_KEY); } catch { /* private mode */ } };
  /* A shared product page, app.html?produto=<id_grupo> (Products, 2026-12-11): same handling as ?store=<domain>.
     id_grupo is "store.com/products/handle" (with "/" and "."): it is written with encodeURIComponent and read with
     URLSearchParams, which decodes it once (never decoded a second time). */
  const PROD_OK = v => typeof v === "string" && v.length > 0 && v.length <= 400 && !/[\u0000-\u001f\u007f]/.test(v), PROD_KEY = "pd_produto";
  let produtoPedido = null;
  { const q = new URLSearchParams(location.search), v = String(q.get("produto") || "").trim();
    if(PROD_OK(v)){ produtoPedido = v; try { sessionStorage.setItem(PROD_KEY, v); } catch { /* private mode */ } }
    else { try { const g = sessionStorage.getItem(PROD_KEY); if(PROD_OK(g)) produtoPedido = g; } catch { /* private mode */ } }
    if(q.has("produto")){ q.delete("produto"); const qs = q.toString(); history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } }
  const esquecerProduto = () => { produtoPedido = null; try { sessionStorage.removeItem(PROD_KEY); } catch { /* private mode */ } };

  /* ── addresses per tab (2026-11-28) ─────────────────────────────── */
  /* Each tab has its own address, named like the menu: provendrop.com/today, /collections, /products, /saved, /stores, /trending, /preferences, /subscription.
     GitHub Pages has no rewrites, so opening one of these directly lands on 404.html, which sends it here as
     app.html?tab=<name>; the tab is read once, kept for after sign-in, and the address is set back with
     history.pushState/replaceState in go(). The page itself is still app.html (sign-in links keep using it).
     /library was the address of Collections until 2026-12-12: it still opens that tab, and go() then shows /collections. */
  const ROTAS = { hoje: "/today", arquivo: "/collections", produtos: "/products", guardadas: "/saved", lojas: "/stores", trending: "/trending", prefs: "/preferences", conta: "/subscription" };
  const TAB_DA_ROTA = { ...Object.fromEntries(Object.entries(ROTAS).map(([t, r]) => [r.slice(1), t])), library: "arquivo" };
  const tabDoCaminho = p => TAB_DA_ROTA[String(p || "").replace(/^\/+|\/+$/g, "").toLowerCase()] || null;
  let tabPedida = tabDoCaminho(location.pathname), tabAtual = null;
  { const q = new URLSearchParams(location.search), t = tabDoCaminho(q.get("tab"));
    if(t) tabPedida = t;
    if(q.has("tab")){ q.delete("tab"); const qs = q.toString(); history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } }
  /* Reload without going through 404.html: back to app.html on the same tab. */
  const recarregar = () => location.replace("/app.html" + (tabAtual && tabAtual !== "hoje" ? "?tab=" + ROTAS[tabAtual].slice(1) : ""));

  /* ── the e-mail of the last sign-in (2026-12-12) ────────────────── */
  /* A member who comes back should not have to type the e-mail again. Once a session is valid AND the plan gives
     access (entrar(), never when the link is asked for: no typos, nobody who is not a member), this browser keeps
     "pd_last_email" (trimmed, lower-case) and "pd_last_method" ("email" | "google") in localStorage. The sign-in
     screen then comes with the field filled in, and the button of that method focused and marked "Last used".
     Signing out keeps it; only "Not you?" removes it. It never leaves this browser (not in analytics, not in an
     address, not in any request but the magic-link one the member asks for). Without localStorage (private mode)
     every read answers "nothing" and the sign-in is the one of always. */
  const ULT_EMAIL = "pd_last_email", ULT_METODO = "pd_last_method", EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function lerUltimo(){
    try {
      const e = String(localStorage.getItem(ULT_EMAIL) || "").trim().toLowerCase(); if(!EMAIL_RE.test(e)) return null;
      const m = localStorage.getItem(ULT_METODO); return { email: e, metodo: m === "google" || m === "email" ? m : null };
    } catch { return null; }
  }
  /* How this session was opened, from the "amr" claim of its access token (Supabase Auth writes "oauth" for Google,
     the only provider here, and "otp" or "magiclink" for the e-mail link). null when the token does not say. */
  function metodoDaSessao(session){
    try {
      const p = JSON.parse(atob(String(session.access_token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      const ms = (Array.isArray(p.amr) ? p.amr : []).map(a => typeof a === "string" ? a : a?.method);
      return ms.includes("oauth") ? "google" : ms.some(m => m === "otp" || m === "magiclink") ? "email" : null;
    } catch { return null; }
  }
  function lembrarEmail(session){
    const e = String(session?.user?.email || "").trim().toLowerCase(), m = metodoDaSessao(session);
    if(!EMAIL_RE.test(e)) return;
    try {
      const antes = localStorage.getItem(ULT_EMAIL);
      localStorage.setItem(ULT_EMAIL, e);
      if(m) localStorage.setItem(ULT_METODO, m); else if(antes !== e) localStorage.removeItem(ULT_METODO);
    } catch { /* private mode: nothing is remembered */ }
  }
  /* The sign-in screen for whoever is remembered: subtitle, "Not you?" and the "Last used" label. The subtitle names
     the remembered address only while the field still holds it. */
  function pintarLogin(){
    const u = lerUltimo(), on = !!u && $("#email").value.trim().toLowerCase() === u.email;
    $("#loginSub").hidden = on; $("#loginVolta").hidden = !on; $("#loginQuem").textContent = on ? u.email : "";
    $("#loginNaoEu").hidden = !u;
    $("#btnGoogle").toggleAttribute("data-ultimo", u?.metodo === "google"); $("#btnLogin").toggleAttribute("data-ultimo", u?.metodo === "email");
    return on;
  }
  /* Where the keyboard goes on the sign-in form: with the remembered e-mail in the field, the button of the way the
     member came in last time ("Continue with Google" after Google, else "Send sign-in link"); otherwise the field. */
  const botaoUltimo = () => $(lerUltimo()?.metodo === "google" ? "#btnGoogle" : "#btnLogin");
  function focoLogin(){ (pintarLogin() ? botaoUltimo() : $("#email")).focus(); }
  /* Every way into the sign-in screen passes here (show("vLogin")). A field someone is typing in is never replaced. */
  function prepararLogin(){
    const u = lerUltimo(), c = $("#email");
    if(u && !c.value) c.value = u.email;
    if(pintarLogin()) botaoUltimo().focus();
  }
  $("#btnNaoEu").addEventListener("click", () => {
    try { localStorage.removeItem(ULT_EMAIL); localStorage.removeItem(ULT_METODO); } catch { /* private mode */ }
    const c = $("#email"); c.value = ""; c.removeAttribute("aria-invalid"); msg($("#msgLogin"), ""); pintarLogin(); c.focus();
  });

  /* ── session ────────────────────────────────────────────────────── */
  /* Sign-in links from our e-mails carry ?token_hash=…&type=magiclink: they are only
     consumed here, by verifyOtp, so an e-mail scanner that opens the URL does not burn them. */
  const LINK_GASTO = "This sign-in link has expired or was already used. Enter your e-mail to get a new one.";
  function linkGasto(){ show("vLogin"); $("#formLogin").hidden = false; $("#loginEnviado").hidden = true; msg($("#msgLogin"), LINK_GASTO, "erro"); focoLogin(); }
  /* "Continue with Google" (2026-12-11). Members only: Supabase links Google to the account that already has that
     (verified) e-mail and, with sign-ups off in the project, never creates one. The button leaves a mark in this tab
     (G_KEY, 15 minutes) so an error on the way back is known to be Google's and not a spent e-mail link; a message
     about it stays on the sign-in screen (ficarNoLogin: not replaced by the preview of a pending /c/<id>). */
  const G_KEY = "pd_google", ERRO_GOOGLE = "Google sign-in didn't go through. Try again, or get a sign-in link by e-mail below.";
  const semMembro = quem => "There is no ProvenDrop membership for " + quem + ". Sign in with the e-mail you used to pay, or contact us.";
  let veioDoGoogle = false, ficarNoLogin = false;
  try { veioDoGoogle = Date.now() - Number(sessionStorage.getItem(G_KEY) || 0) < 9e5; sessionStorage.removeItem(G_KEY); } catch { /* private mode */ }
  function avisoGoogle(texto){ ficarNoLogin = true; show("vLogin"); $("#formLogin").hidden = false; $("#loginEnviado").hidden = true; msg($("#msgGoogle"), texto, "erro"); }
  async function entrarPorTokenHash(){
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
    const cod = q.get("error_code") || h.get("error_code") || "", desc = q.get("error_description") || h.get("error_description") || "";
    /* Back from Google with an error (the person cancelled, Google or Supabase failed, or that Google account has no
       member account: "signup_disabled"): a plain sentence on the sign-in screen, never the code. */
    const semConta = cod === "signup_disabled" || /signups? not allowed/i.test(desc);
    if(cod !== "otp_expired" && (semConta || (veioDoGoogle && (q.get("error") || h.get("error") || cod)))){ history.replaceState(null, "", location.pathname); avisoGoogle(semConta ? semMembro("this Google account") : ERRO_GOOGLE); return false; }
    /* A link already used or expired (Supabase redirects with ?error=access_denied&error_code=otp_expired, in the
       query or in the fragment): say so and offer a new one. The URL is cleaned either way. */
    if(/^(access_denied|otp_expired)$/.test(q.get("error") || q.get("error_code") || h.get("error") || h.get("error_code") || "")){ history.replaceState(null, "", location.pathname); linkGasto(); return false; }
    const th = q.get("token_hash"), tipo = q.get("type");
    if(!th) return false;
    history.replaceState(null, "", location.pathname);
    const { error } = await sb.auth.verifyOtp({ token_hash: th, type: tipo === "recovery" ? "recovery" : "magiclink" });
    if(error) linkGasto();
    return !error;
  }

  /* Sign-in (interface of 2026-12-01; the magic link itself is asked for exactly as before). pedirLink() answers
     "ok" (neutral: the same whether or not the e-mail has an account, S11), "limite" (too many requests) or "erro". */
  /* Where a sign-in comes back to (the magic link and Google alike): a pending /c/<id>, store, product or tab rides along. */
  const urlRegresso = () => location.origin + "/app.html" + (cPedido ? "?c=" + cPedido : lojaPedida ? "?store=" + encodeURIComponent(lojaPedida) : produtoPedido ? "?produto=" + encodeURIComponent(produtoPedido) : (tabPedida && tabPedida !== "hoje" ? "?tab=" + ROTAS[tabPedida].slice(1) : ""));
  async function pedirLink(email){
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: urlRegresso(), shouldCreateUser: false } });
    if(!error || /signup|not allowed|not found|user/i.test(error.message)) return "ok";
    return error.status === 429 || /rate limit|too many|security purposes/i.test(error.message) ? "limite" : "erro";
  }
  const ERRO_LINK = { limite: "Too many requests. Wait a minute and try again.", erro: "The link could not be sent right now. Please try again in a minute." };
  const erroLogin = t => { msg($("#msgLogin"), t, "erro"); if(t) $("#email").setAttribute("aria-invalid", "true"); else $("#email").removeAttribute("aria-invalid"); };
  $("#email").addEventListener("input", () => { if(!$("#msgLogin").hidden) erroLogin(""); msg($("#msgGoogle"), ""); pintarLogin(); });
  /* Google: the browser leaves for Google (through Supabase) and comes back to urlRegresso() with ?code=…, which
     supabase-js exchanges for the session and takes out of the address (PKCE, detectSessionInUrl). */
  $("#btnGoogle").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; msg($("#msgGoogle"), ""); erroLogin("");
    try { sessionStorage.setItem(G_KEY, String(Date.now())); } catch { /* private mode */ }
    let falhou = false;
    try { const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: urlRegresso(), queryParams: { prompt: "select_account" } } }); falhou = !!error; } catch { falhou = true; }
    if(falhou){ try { sessionStorage.removeItem(G_KEY); } catch { /* private mode */ } b.disabled = false; avisoGoogle(ERRO_GOOGLE); }
  });
  /* Back from Google with the browser's "back" button: the page may come from its cache with the button still off. */
  addEventListener("pageshow", () => { $("#btnGoogle").disabled = false; });
  /* "Resend link" is available again 30 seconds after each request. */
  const ESPERA_REENVIO = 30;
  let emailPedido = "", reenvioTimer = null;
  function esperarReenvio(){
    const b = $("#btnReenviar"); let s = ESPERA_REENVIO;
    clearInterval(reenvioTimer); b.disabled = true; b.textContent = `Resend link in ${s} s`;
    reenvioTimer = setInterval(() => { s -= 1; if(s <= 0){ clearInterval(reenvioTimer); b.disabled = false; b.textContent = "Resend link"; } else b.textContent = `Resend link in ${s} s`; }, 1000);
  }
  function loginEnviado(on){
    $("#formLogin").hidden = on; $("#loginEnviado").hidden = !on;
    if(on){ $("#loginEmail").textContent = emailPedido; msg($("#msgReenviar"), ""); $("#codigo").value = ""; msg($("#msgCodigo"), ""); esperarReenvio(); $("#loginEnviadoT").focus(); }
    else { clearInterval(reenvioTimer); $("#email").focus(); }
  }
  $("#formLogin").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#email").value.trim().toLowerCase(), b = $("#btnLogin");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ erroLogin("Enter a valid e-mail address."); $("#email").focus(); return; }
    erroLogin(""); b.disabled = true; b.textContent = "Sending…";
    const r = await pedirLink(email);
    b.disabled = false; b.textContent = "Send sign-in link";
    if(r !== "ok") return erroLogin(ERRO_LINK[r]);
    emailPedido = email; loginEnviado(true);
  });
  /* Sign-in code (2026-12-19). The installed app (home screen) cannot receive the e-mail link: on an iPhone the link
     opens in Safari, which has its own session, so the app stayed signed out. The same e-mail carries the one-time
     code of that request ({{ .Token }} in the Supabase "Magic Link" template); typed here it signs in this window. */
  const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if(instalada()) $("#loginDica").textContent = "Not there? Check the spam or promotions folder. In the app, type the code from the e-mail: the link would open in your browser instead.";
  $("#formCodigo").addEventListener("submit", async e => {
    e.preventDefault();
    const c = $("#codigo"), b = $("#btnCodigo"), token = c.value.replace(/\D/g, "");
    if(!emailPedido) return;
    if(token.length < 6){ msg($("#msgCodigo"), "Type the code from the e-mail (6 digits or more).", "erro"); c.focus(); return; }
    b.disabled = true; b.textContent = "Checking…"; msg($("#msgCodigo"), "");
    let erro = null;
    try { ({ error: erro } = await sb.auth.verifyOtp({ email: emailPedido, token, type: "email" })); } catch (x) { erro = x || true; }
    b.disabled = false; b.textContent = "Sign in";
    if(erro){ msg($("#msgCodigo"), "That code is wrong or has expired. Use the code from the latest e-mail, or resend it.", "erro"); c.select(); return; }
    location.replace(urlRegresso());   /* the session is in this window now; open the page that was asked for */
  });
  $("#btnReenviar").addEventListener("click", async () => {
    const b = $("#btnReenviar"); if(!emailPedido) return;
    b.disabled = true; b.textContent = "Sending…"; msg($("#msgReenviar"), "");
    const r = await pedirLink(emailPedido);
    if(r !== "ok"){ msg($("#msgReenviar"), ERRO_LINK[r], "erro"); }
    esperarReenvio();
  });
  $("#loginOutro").addEventListener("click", () => loginEnviado(false));
  $("#btnSair").addEventListener("click", async () => { await sb.auth.signOut(); location.replace("/app.html"); });

  /* Theme (tema.js; subscritores.tema, migration 0031). The buttons in the header and the first paint are tema.js; here
     the choice follows the member: after sign-in the account's value wins over this browser's, and a new choice is
     saved in the account. Read on its own, never with the member's row: without the column (before the migration)
     or on a network error the member area opens as always and the choice just stays in this browser. */
  const TEMA = window.pdTema;
  let temaEscolhido = false;
  async function lerTema(){
    if(!TEMA || !user) return;
    try { const { data, error } = await sb.from("subscritores").select("tema").eq("user_id", user.id).maybeSingle(); if(!error && data?.tema && !temaEscolhido) TEMA.set(data.tema); } catch { /* keeps this browser's choice */ }
  }
  if(TEMA) TEMA.onPick(v => { temaEscolhido = true; if(user) sb.from("subscritores").update({ tema: v }).eq("user_id", user.id).then(() => {}, () => {}); });

  /* Both paths may fire for the same session (INITIAL_SESSION and getSession); the area is entered once per user
     (2026-11-09: a second entrar() re-rendered the tables and lost the /c/<id> highlight). */
  const mesmoUser = session => !!session?.user?.id && session.user.id === user?.id;
  sb.auth.onAuthStateChange((_ev, session) => { if(session?.user?.id !== user?.id) entrar(session); });
  /* Google's ?code=… is exchanged and removed by supabase-js before getSession() answers. One it could not exchange
     (expired, used twice, or opened in another browser) stays in the address with nobody signed in: take it out and say so. */
  const tinhaCode = new URLSearchParams(location.search).has("code");
  function codigoPorTrocar(session){
    if(!tinhaCode) return;
    const q = new URLSearchParams(location.search);
    if(q.has("code")){ q.delete("code"); const qs = q.toString(); history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash); }
    if(!session) avisoGoogle(ERRO_GOOGLE);
  }
  entrarPorTokenHash().then(ok => { if(!ok) sb.auth.getSession().then(({ data }) => { codigoPorTrocar(data.session); if(!mesmoUser(data.session)) entrar(data.session); }); });

  const CAMPOS_BASE = "email,origem,estado,estado_click,nichos,paises,guia_visto,criado_em,em_atraso_desde,acesso_fim,bloqueado_em,boas_vindas_em,teste_fim";
  /* periodo_fim (migration 0025): end of the paid period = day of the next payment. Without the column the page works as before. */
  const CAMPOS = CAMPOS_BASE + ",periodo_fim";
  /* prazo_pagamento (migration 0029): the deadline to fix an overdue payment. Without the column the page works as before. */
  const CAMPOS_PRAZO = CAMPOS + ",prazo_pagamento";
  /* Notifications (2026-12-19, Afonso: "já dá para meter notificações?"; only the 09:00 list). The button lives under
     "Install app" and shows only where web push works: inside the installed app (on iPhone, iOS 16.4+ and only from
     the Home Screen) or in a desktop browser that supports it. A tap asks the browser's permission, subscribes with
     the public VAPID key (config.js) and saves the subscription in push_subscricoes (0048; RLS: own rows only).
     Tapping again turns them off (unsubscribes and deletes the row). The push itself is sent by email-diario right
     after the e-mail, to the same people (supabase/functions/_shared/push.ts); sw.js shows it and a tap opens /today. */
  const VAPID = String(C.VAPID_PUBLIC_KEY || "");
  const pushPossivel = () => !!VAPID && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
    && (!/iPad|iPhone|iPod/.test(navigator.userAgent) || instaladaApp());
  function instaladaApp(){ return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
  const b64url = s => { const p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(b, c => c.charCodeAt(0)); };
  async function regSW(){ return navigator.serviceWorker.register("/sw.js", { scope: "/" }); }
  function pintarNotif(on){
    const b = $("#btnNotif"); if(!b) return;
    b.setAttribute("aria-pressed", on ? "true" : "false");
    $("#notifTxt").textContent = on ? "Notifications on" : "Turn on notifications";
    b.title = on ? "You get a notification at 09:00 when the day's collections are ready. Tap to turn off." : "";
  }
  function avisoNotif(t){ const m = $("#msgNotif"); if(!m) return; m.textContent = t || ""; m.hidden = !t; }
  let notifIniciada = false;
  async function iniciarNotif(){
    const b = $("#btnNotif"); if(!b || !pushPossivel()) return;
    b.hidden = false;
    let atual = null;
    try { const r = await regSW(); atual = await r.pushManager.getSubscription(); } catch(_){ }
    pintarNotif(!!atual && Notification.permission === "granted");
    if(notifIniciada) return; notifIniciada = true;
    b.addEventListener("click", async () => {
      avisoNotif(""); b.disabled = true;
      try {
        const r = await regSW(); await navigator.serviceWorker.ready;
        const ja = await r.pushManager.getSubscription();
        if(ja && Notification.permission === "granted"){
          await sb.from("push_subscricoes").delete().eq("endpoint", ja.endpoint);
          await ja.unsubscribe().catch(() => {});
          pintarNotif(false); avisoNotif("Notifications are off."); window.pdTrack?.("notificacoes_off", {});
          return;
        }
        const perm = await Notification.requestPermission();
        if(perm !== "granted"){ pintarNotif(false); avisoNotif(perm === "denied"
          ? (/iPad|iPhone|iPod|Android/.test(navigator.userAgent) ? "Notifications are blocked for ProvenDrop. Turn them on in your phone's Settings → Notifications → ProvenDrop." : "Notifications are blocked for ProvenDrop. Allow them in your browser's site settings (the icon next to the address).")
          : "Notifications were not turned on."); return; }
        const s = ja || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(VAPID) });
        const k = s.toJSON().keys || {};
        const { error } = await sb.from("push_subscricoes").upsert({ user_id: user.id, endpoint: s.endpoint, p256dh: k.p256dh, auth: k.auth,
          aparelho: (navigator.userAgent || "").slice(0, 200) }, { onConflict: "endpoint" });
        if(error) throw error;
        pintarNotif(true); avisoNotif("Done: you get a notification at 09:00 when the day's collections are ready.");
        window.pdTrack?.("notificacoes_on", {});
      } catch(e){ avisoNotif("Could not turn on notifications. Try again in a moment."); }
      finally { b.disabled = false; }
    });
  }

  /* The ProvenDrop logo in the member area (side menu and top bar) goes to Today, not to the homepage (2026-12-19,
     Afonso: "quando clico aqui tem de vir para /today"). Inside the area it switches tab without reloading and closes
     the drawer. Signed out (sign-in screen; on a phone the top-bar logo is the only one) it stays a link to the homepage. */
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-hoje]"); if(!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    if(!user || $("#vApp")?.hidden) return;
    e.preventDefault();
    if(document.body.classList.contains("menu-aberto")) $("#btnMenuX")?.click();
    go("hoje"); scrollTo({ top: 0 });
  });

  async function entrar(session){
    user = session?.user || null;
    if(!user){ sub = null; $("#who").hidden = true; if(cPedido && !previewFechada && !ficarNoLogin) return mostrarPreview(cPedido); show("vLogin"); return; }
    $("#whoEmail").textContent = user.email || ""; $("#who").hidden = false;
    lerTema();
    let { data, error } = await sb.from("subscritores").select(CAMPOS_PRAZO).eq("user_id", user.id).maybeSingle();
    if(error && /prazo_pagamento/.test(String(error.message || ""))) ({ data, error } = await sb.from("subscritores").select(CAMPOS).eq("user_id", user.id).maybeSingle());
    if(error && /periodo_fim/.test(String(error.message || ""))) ({ data, error } = await sb.from("subscritores").select(CAMPOS_BASE).eq("user_id", user.id).maybeSingle());
    sub = error ? null : data;
    /* An account that exists only because of Google (its one identity) and has no member row was not made by a
       payment: signed out at once, with the reason. (With sign-ups off in Supabase such an account is never made;
       this is the second lock.) A member whose row exists, whatever its state, goes on to the usual screens. */
    const pr = user.app_metadata?.providers;
    if(!error && !data && Array.isArray(pr) && pr.length === 1 && pr[0] === "google"){
      const quem = user.email || "this Google account"; ficarNoLogin = true;
      const r = await sb.auth.signOut().catch(() => ({ error: true }));
      if(r?.error) await sb.auth.signOut({ scope: "local" }).catch(() => {});
      user = null; $("#who").hidden = true; avisoGoogle(semMembro(quem)); return;
    }
    if(!temAcesso(sub)) return semAcesso();
    lembrarEmail(session);
    show("vApp"); iniciarNotif();
    go(tabPedida || "hoje", "replace"); tabPedida = null;
    { const lj = lojaPedida, pr = produtoPedido; esquecerLoja(); esquecerProduto();
      if(lj && !cPedido) abrirLoja(lj, "replace"); else if(pr && !cPedido) abrirProduto(pr, "replace"); }
    window.pdIdentify(user.id, { origem: sub?.origem || "" }); window.pdTrack("area_membros_entrada", { via_link_c: !!cPedido });
    renderPlano(); renderConta(); renderPrefsForm(); renderBarras(); renderAvisos(); renderCaixaClick(); renderTeste(); iniciarContagem();
    /* Someone arriving from a /c/<id> link came for that collection: the guide waits for a normal visit. */
    if(!sub.guia_visto && !cPedido) abrirGuia(); else mostrarDica();
    /* The Library loads right after the list, so "From your library" can say how many collections it has. */
    carregarGuardadas();
    carregarHoje().then(async ok => { if(!ok) return; await abrirColecao(); if(!verdes && !emTeste()) carregarArquivo(); });
  }

  function semAcesso(){
    const t = $("#semTitulo"), p = $("#semTexto"), g = $("#semPortal"), r = $("#semRegresso"), s = $("#semSubscrever"), pl = $("#semPlataforma");
    const pg = $("#semPagar"), pz = $("#semPrazo"), ck = $("#semClick"), aj = $("#semAjuda");
    r.hidden = true; s.hidden = false; pl.hidden = true; pl.textContent = "See the ProvenDrop Platform plan"; pl.href = "./#join";
    pg.hidden = true; pg.disabled = false; pz.hidden = true; ck.hidden = true; aj.hidden = true; msg($("#semMsg"), "");
    let portal = !!PORTAL && !!sub;
    if(!sub){ t.textContent = "No active subscription"; p.textContent = "This e-mail has an account but is not linked to an active ProvenDrop subscription. If you have just paid, wait a minute and reload the page."; }
    else if(sub.bloqueado_em){ t.textContent = "Access suspended"; p.textContent = "Your access was suspended because of a payment dispute. Reply to any ProvenDrop e-mail and we sort it out with you."; s.hidden = true; }
    /* Click plan (0009): Click still has to confirm the person is a client; a refusal was refunded and cancelled by us. */
    else if(ehClick(sub) && sub.estado_click === "recusado"){ t.textContent = "Your Click plan was not confirmed"; p.textContent = "Click could not confirm you as a client, so your payment was refunded in full and the subscription cancelled. You can still join ProvenDrop directly."; s.hidden = true; pl.hidden = false; portal = false; }
    else if(ehClick(sub) && sub.estado_click === "pendente" && (sub.estado === "ativo" || sub.estado === "em_atraso")){ t.textContent = "Your Click access is being confirmed"; p.textContent = "Usually the same day. You'll get an e-mail as soon as Click confirms you're a client."; s.hidden = true; }
    else if(sub.estado === "incompleto"){ t.textContent = "Payment not completed"; p.textContent = "Your payment was started but not completed (for example, the bank confirmation was not finished). Nothing was charged yet. Subscribe again to complete it."; }
    /* Payment overdue (0029): only this screen for 3 days. Days left are rounded up; on the last day it says "within 1 day". */
    else if(sub.estado === "em_atraso"){
      const fim = parse(sub.prazo_pagamento), n = fim ? Math.max(1, Math.ceil((fim.getTime() - Date.now()) / 864e5)) : null;
      t.textContent = "Your payment didn't go through";
      p.textContent = n ? "Update your payment method within " + n + (n === 1 ? " day" : " days") + " to keep your access to ProvenDrop." : "Update your payment method to keep your access to ProvenDrop.";
      if(fim){ pz.textContent = "Access ends on " + fim.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Lisbon" }) + "."; pz.hidden = false; }
      ck.hidden = !ehClick(sub); pg.hidden = false; aj.hidden = false; s.hidden = true; portal = false;
    }
    /* Ended for lack of payment (the deadline stays on the row): back through the plan the member had. */
    else if(sub.estado === "cancelado" && sub.prazo_pagamento){
      t.textContent = "Your subscription has ended"; p.textContent = "Your payment couldn't be completed, so your access has ended. You can come back any time.";
      s.hidden = true; portal = false; pl.hidden = false;
      pl.textContent = ehClick(sub) ? "See the ProvenDrop × Click plan" : "See the ProvenDrop Platform plan"; pl.href = ehClick(sub) ? "./#planClick" : "./#planPlatform";
    }
    else if(sub.estado === "cancelado"){ t.textContent = "Subscription ended"; const volta = !!(LINK_RETURN && sub.boas_vindas_em); p.textContent = volta ? "Your subscription has ended. Start your ProvenDrop plan again whenever you want: as a former member you only pay the monthly fee, not the joining fee again." : "Your subscription has ended. Start your ProvenDrop plan again whenever you want."; if(volta){ r.href = LINK_RETURN; r.hidden = false; s.hidden = true; } }
    else { t.textContent = "No access to the member area"; p.textContent = "This account is not linked to an active ProvenDrop subscription right now. If you have just paid, wait a minute and reload the page."; }
    g.hidden = !portal; if(PORTAL) g.href = PORTAL;
    show("vSemAcesso");
  }
  /* "Update payment": a Stripe Customer Portal session for this member (conta-membro); if that fails, the fixed portal link. */
  $("#semPagar").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; msg($("#semMsg"), "");
    const r = await contaMembro({ acao: "portal" }), destino = (r.status === 200 && url(r.body.url)) || PORTAL;
    if(destino){ location.href = destino; return; }
    b.disabled = false;
    msg($("#semMsg"), "We couldn't open the payment page. Reply to any ProvenDrop e-mail and we sort it out with you.", "erro");
  });

  /* Which plan this member is on (design §5): in the top of Today and in Subscription. */
  const PLANO = { click: "Plan: ProvenDrop × Click — member area + daily e-mail + daily list in the Click WhatsApp group", direto: "Plan: ProvenDrop Platform — member area + daily e-mail" };
  const planoTexto = () => ehClick(sub) ? PLANO.click : PLANO.direto;
  function renderPlano(){ $("#plano").textContent = planoTexto(); }

  /* First visit of a Click member: a closable box saying the area has everything the WhatsApp group has, and more.
     Closing it is remembered in this browser only (localStorage, like the niches tip). */
  const CAIXA_CLICK_KEY = "pd_caixa_click_fechada";
  const caixaClickFechada = () => { try { return localStorage.getItem(CAIXA_CLICK_KEY) === "1"; } catch { return false; } };
  function renderCaixaClick(){ $("#caixaClick").hidden = !ehClick(sub) || caixaClickFechada(); }
  $("#caixaClickFechar").addEventListener("click", () => { try { localStorage.setItem(CAIXA_CLICK_KEY, "1"); } catch { /* private mode */ } $("#caixaClick").hidden = true; });

  /* Banner inside the area: scheduled end (B4). An overdue payment never gets here (0029: it has no access). */
  function renderAvisos(){
    const a = $("#aviso"); a.hidden = true; a.textContent = "";
    if(sub.acesso_fim){ a.textContent = "Your subscription is cancelled and ends on " + dia(sub.acesso_fim) + ". You keep access until then."; a.hidden = false; }
  }

  /* ── tabs ───────────────────────────────────────────────────────── */
  const paineis = { hoje:"#tHoje", arquivo:"#tArquivo", produtos:"#tProdutos", guardadas:"#tGuardadas", lojas:"#tLojas", trending:"#tTrending", prefs:"#tPrefs", conta:"#tConta" };
  function go(tab, historico = "push"){
    if(!paineis[tab]) tab = "hoje";
    const rota = ROTAS[tab];
    /* ?c=<id>, ?store=<domain> and ?produto=<id> belong to the collection, store and product pages only: a tab address never keeps them. */
    if(historico){ const q = new URLSearchParams(location.search); q.delete("c"); q.delete("store"); q.delete("produto"); const destino = rota + (q.toString() ? "?" + q : "") + location.hash;
      if(location.pathname + location.search + location.hash !== destino) history[historico === "replace" || !tabAtual ? "replaceState" : "pushState"](null, "", destino); }
    if(colAtual) fecharPagina();
    if(lojaAtual) fecharLoja();
    if(produtoAtual) fecharProduto();
    tabAtual = tab;
    Object.entries(paineis).forEach(([k, s]) => { $(s).hidden = k !== tab; });
    document.querySelectorAll("#tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
    if(tab === "lojas") carregarRanking();
    if(tab === "produtos") carregarProdutos();
    if(tab === "trending") carregarTrending();
    if(tab === "guardadas") abrirGuardadas();
    if(tab === "arquivo"){ const t = emTeste(); $("#libTeste").hidden = !t; $("#libCorpo").hidden = t; $("#barLib").hidden = t; if(!t && !verdes) carregarArquivo(); }
    scrollTo({ top: 0 });
  }
  $("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if(b) go(b.dataset.tab); });
  /* Back/forward between tabs: the address already changed, only the panel follows. */
  /* Back/forward also moves between a list and a collection page (app.html?c=<id>, 2026-12-01). */
  addEventListener("popstate", () => {
    if($("#vApp").hidden) return;
    if(!$("#colZoom").hidden) fecharZoom();
    const c = String(new URLSearchParams(location.search).get("c") || "").toUpperCase();
    if(C_RE.test(c)) return abrirPagina(c, false);
    const lj = String(new URLSearchParams(location.search).get("store") || "").toLowerCase();
    if(DOM_RE.test(lj)) return abrirLoja(lj, false);
    const pr = String(new URLSearchParams(location.search).get("produto") || "").trim();
    if(PROD_OK(pr)) return abrirProduto(pr, false);
    const t = tabDoCaminho(location.pathname); if(t) go(t, false);
  });
  document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if(a){ e.preventDefault(); go(a.dataset.go); } });

  /* ── today ──────────────────────────────────────────────────────── */
  /* Resolves true when the feed was loaded (even if empty), false when the query failed. */
  async function carregarHoje(){
    const feed = $("#feed");
    feed.innerHTML = '<div class="empty">Loading…</div>';
    /* One query serves the latest list, "Earlier this week" and the Library: every sending, newest first
       (PostgREST returns at most 1000 rows, i.e. the most recent ones; enough for many months of lists). */
    const [{ data, error }] = await Promise.all([lerFeed(), lerUltimoEnvio()]);
    feedLido = true;
    if(error){ feed.innerHTML = '<div class="empty">The collections could not be loaded right now.</div>'; pintarGuardadasSeAberto(); return false; }
    feedTodos = data || [];
    if(lojaAtual && lojaDados) pintarLoja();   // "View in ProvenDrop" needs the feed
    renderRecebidas(); renderPrefsForm();
    retiradas = new Set(); { const vistas = new Set(); for(const r of feedTodos){ const k = chave(r); if(vistas.has(k)) continue; vistas.add(k); if(r.retirada === true) retiradas.add(k); } }
    if(tabAtual === "trending") pintarTrDetalhe();   // "In ProvenDrop" (Trending) needs the feed and the withdrawn ones
    pintarGuardadasSeAberto();
    if(!feedTodos.length){ diaLista = ""; renderTopo([]); feed.innerHTML = '<div class="empty">No collections published yet. ' + (HORA ? "They arrive every day at " + esc(HORA) + "." : "") + '</div>'; return true; }
    const d = feedTodos[0].dia;
    feedRows = feedTodos.filter(r => r.dia === d && visivel(r));
    diaLista = d;
    renderFeed(); renderSemana(d);
    if(verdes) renderArquivo();
    /* the trend badges arrive on their own: the cards never wait for the history */
    carregarHistorico().then(ok => { if(ok && (historico.size || terminadas.size || sinais.size) && feedRows.length) renderFeed(); pintarGuardadasSeAberto(); });
    return true;
  }

  /* ── public preview of a /c/<id> collection (2026-11-28) ───────────── */
  /* Someone who opens a /c/<id> link from the Click group without a session sees a preview of that collection
     instead of the sign-in (PostHog: they landed on the sign-in, had no account and left). The data comes from
     colecao_publica() (migration 0019): only safe fields, never the store, its domain, the collection link or the kit;
     the title and the "Why it's working" sentence come back null when they name the store. feed_dia itself stays
     closed to anonymous visitors (RLS). Without 0019 (or on any error) the page falls back to the sign-in, as before.
     "Already a member? Sign in" keeps the id (sessionStorage + magic-link redirect), so the collection opens after it. */
  let previewFechada = false, previewEmCurso = null;
  function mostrarPreview(c){
    if(previewEmCurso) return previewEmCurso;
    previewEmCurso = (async () => {
      let r = null;
      try {
        const { data, error } = await sb.rpc("colecao_publica", { p_id: c });
        if(error) throw error;
        r = data;
      } catch { previewEmCurso = null; show("vLogin"); return; }
      if(user) return;                                   // signed in meanwhile: the area takes over
      const disponivel = !!(r && r.id_curto);
      const prod = disponivel && r.produto === true;   // migration 0051; without it every preview is a collection, as before
      $("#prevTitulo").textContent = prod ? "A product that is selling right now" : disponivel ? "A collection that is selling right now" : "This collection is no longer available";
      $("#prevTexto").textContent = prod ? "Members see the store, the product link and a ready-to-launch kit for the product of the day."
        : disponivel
        ? "Members see the store, the collection link and a ready-to-launch kit for every collection in the daily list."
        : "Collections leave the list when they stop working. Members get new ones every morning, each with the store and a ready-to-launch kit.";
      $("#prevCartao").innerHTML = disponivel ? cartaoPublico(r) : "";
      show("vPreview");
      window.pdTrack("colecao_preview_vista", { id_curto: c, disponivel });
    })();
    return previewEmCurso;
  }
  /* The member card without the kit and the store button. The heading is the product type (from the "Why it's working"
     sentence) or the niche: the exact collection title is for members only. The photo is a 32×24 thumbnail from the
     colecao-foto Edge Function, blown up with a strong blur; the original's address never reaches the page. */
  const FN_FOTO = SB_URL.replace(/\/+$/, "") + "/functions/v1/colecao-foto?c=";
  function cartaoPublico(r){
    const ok = aprovada(r), mk = String(r.mercado_destaque||"").toUpperCase(), [adsL, adsV, adsT] = kpiAds(r);
    const t = String(r.tipo || "").trim() || nicho(r.nicho);
    const foto = r.tem_foto && C_RE.test(String(r.id_curto || "")) ? `<span class="prev-recorte"><img class="prev-blur" src="${FN_FOTO + esc(r.id_curto)}" alt="" decoding="async" data-foto></span><span class="prev-selo">Members see the full photo</span>` : "";
    /* A product: the same safe fields, and only the ones that were measured (no "—", no score line without a score).
       Never its title, its store or its link: colecao_publica() does not send them. */
    if(r.produto === true){
      const sub = [nicho(r.nicho), mk ? `best in ${emPais(mk)}` : "", platsSabidas(r).map(p => p === "meta" ? "Meta" : "Google").join(" + ")].filter(Boolean).map(esc).join(" · ");
      const k = [], ads = adsSabidos(r), d = diasSabidos(r);
      if(ads) k.push(`<div${ads[2] ? ` title="${esc(ads[2])}"` : ""}><dt>${ads[0]}</dt><dd>${ads[1]}</dd></div>`);
      if(d != null) k.push(`<div><dt>Days live</dt><dd>${fmt(d)}</dd></div>`);
      if(Number(r.alcance_eu) > 0) k.push(`<div><dt>Reach</dt>${kpiAlcance(r)}</div>`);
      return `<article class="cc cc-prod" data-tipo="produto">
      <div class="cc-photo"><span class="cc-ph">${iconeNicho(r)}</span>${foto}${ETIQUETA_PRODUTO}</div>
      <div class="cc-body">
        <div class="cc-title"><h3>${esc(t || "Product")}</h3>${sub ? `<span>${sub}</span>` : ""}</div>
        <div class="cc-meta">${ponto(ok ? "ok" : "obs", rotulo(r, "Under observation"))}</div>
        ${blocoPorque(r)}
        ${k.length ? `<dl class="cc-kpis">${k.join("")}</dl>` : ""}
        ${temScore(r) ? `<p class="cc-sub">Score <b>${score(r.score)}</b> out of 10${mk ? ` · strongest market: ${esc(pais(mk))}` : ""}</p>` : ""}
      </div>
    </article>`;
    }
    return `<article class="cc">
      <div class="cc-photo"><span class="cc-ph">${iconeNicho(r)}</span>${foto}</div>
      <div class="cc-body">
        <div class="cc-title"><h3>${esc(t)}</h3><span>${esc(nicho(r.nicho))}${mk ? ` · best in ${esc(emPais(mk))}` : ""} · ${platTexto(r)}</span></div>
        <div class="cc-meta">${ponto(ok ? "ok" : "obs", rotulo(r, "Under observation"))}</div>
        ${blocoPorque(r)}
        <dl class="cc-kpis"><div${adsT ? ` title="${esc(adsT)}"` : ""}><dt>${adsL}</dt><dd>${adsV}</dd></div><div><dt>Days live</dt><dd>${kpiDias(r)}</dd></div><div><dt>Reach</dt>${kpiAlcance(r)}</div></dl>
        <p class="cc-sub">Score <b>${score(r.score)}</b> out of 10${mk ? ` · strongest market: ${esc(pais(mk))}` : ""}</p>
      </div>
    </article>`;
  }
  $("#prevEntrar").addEventListener("click", () => { previewFechada = true; window.pdTrack("preview_sign_in_click", { id_curto: cPedido || "" }); show("vLogin"); focoLogin(); });
  $("#prevAcesso").addEventListener("click", () => { window.pdTrack("preview_get_access_click", { id_curto: cPedido || "" }); });

  /* Attribute for /c/<id>: lets abrirColecao() find a collection in Today (card or "From your library" row) or in the Library table. */
  /* data-c: the card/row opens the collection page (click or Enter); tabindex makes it reachable by keyboard. */
  const attrC = r => C_RE.test(String(r.id_curto || "")) ? ` data-c="${esc(r.id_curto)}" tabindex="0"` : "";
  /* Opens the collection a /c/<id> link asked for (R7), once the feed is in: the newest sending with that id_curto
     that is still visible (not withdrawn). Today when it sits in the day's list or in "Earlier this week", else the
     Library ("Show all" is ticked if the niche filter would hide it). Unknown id or withdrawn only → Library with a
     notice. The id is forgotten either way. */
  /* A /c/<id> link or a shared app.html?c=<id> address opens that collection's page (2026-12-01; before, the card was
     only highlighted in the list). Unknown or withdrawn ids get the page's own "no longer available" notice. */
  async function abrirColecao(){
    const c = cPedido; if(!c) return; esquecerC();
    window.pdTrack("link_colecao_aberto", { id_curto: c });
    if(!verdes && !emTeste()) await carregarArquivo();   // approval date and tracking from the Library, when there is one
    abrirPagina(c, "replace");
  }

  /* Preferred niches first (the stored countries are no longer used to order or filter anything, 2026-11-08). */
  const porPreferencia = rows => { const pref = new Set((sub?.nichos||[]).map(s => s.toLowerCase())); return rows.slice().sort((a,b) => (pref.has(String(b.nicho||"").toLowerCase()) - pref.has(String(a.nicho||"").toLowerCase())) || (a.ordem - b.ordem)); };
  /* ── Today: deep-green top, numbers, one card per collection, "From your library" (design Member.dc.html, 2026-11-10) ── */
  const LISBOA = "Europe/Lisbon";
  const emLisboa = (d, o) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: LISBOA }, o)).formatToParts(d).filter(p => p.type !== "literal").map(p => [p.type, p.value]));
  /* Today's date on the Lisbon calendar ("2026-11-10"): feed_dia.dia is a Lisbon day. */
  const hojeLisboa = () => { const p = emLisboa(new Date(), { year: "numeric", month: "2-digit", day: "2-digit" }); return `${p.year}-${p.month}-${p.day}`; };
  const diaExtenso = d => { const p = emLisboa(d, { weekday: "long", day: "numeric", month: "long" }); return `${p.weekday}, ${p.day} ${p.month}`; };
  const saudacao = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
  /* Time left until the next list: the next DAILY_TIME on the Lisbon clock. It is counted on the wall clock, so on the
     night of a clock change the figure is off by that hour. Null when DAILY_TIME is not "HH:MM". */
  function proximaLista(agora){
    const m = HORA.match(/^(\d{1,2}):(\d{2})$/); if(!m) return null;
    const p = emLisboa(agora, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const s = (Number(p.hour) % 24) * 3600 + Number(p.minute) * 60 + Number(p.second);
    let falta = Number(m[1]) * 3600 + Number(m[2]) * 60 - s; if(falta <= 0) falta += 86400;
    const quando = new Date(agora.getTime() + falta * 1000), min = Math.ceil(falta / 60);
    const mesmoDia = emLisboa(quando, { day: "numeric" }).day === emLisboa(agora, { day: "numeric" }).day;
    return { h: Math.floor(min / 60), min: min % 60, dia: mesmoDia ? "Today" : emLisboa(quando, { weekday: "long" }).weekday };
  }
  function renderContagem(){
    const box = $("#hojeProx"), p = proximaLista(new Date());
    box.hidden = !p; if(!p) return;
    $("#hojeConta").textContent = (p.h ? p.h + " h " : "") + p.min + " min";
    $("#hojeQuando").textContent = `${p.dia} at ${HORA} · Lisbon time`;
  }
  let contagem = null;
  function iniciarContagem(){ $("#hojeData").textContent = diaExtenso(new Date()); renderContagem(); if(!contagem) contagem = setInterval(renderContagem, 20000); }

  /* Greeting and summary of the list shown (diaLista: its day, "" while there is none). */
  let diaLista = "", filtroHoje = "todas";
  /* "Today's list" (2026-11-17): the list sent this morning is the PREVIOUS day's list, so "today's" is the list of
     today's sending (envios_diarios, read through ultimo_envio(), migration 0018), not the one dated today. Before
     today's sending (or without 0018) it falls back to the old rule: the list dated today. */
  let ultimoEnvio = null;
  async function lerUltimoEnvio(){
    try { const { data, error } = await sb.rpc("ultimo_envio"); ultimoEnvio = !error && data && data.dia ? data : null; } catch { ultimoEnvio = null; }
  }
  const listaDeHoje = () => !!diaLista && (ultimoEnvio ? ultimoEnvio.dia === hojeLisboa() && ultimoEnvio.feed_dia === diaLista : diaLista === hojeLisboa());
  function renderTopo(rows){
    const n = rows.length, ok = rows.filter(aprovada).length, nov = rows.filter(r => situacao(r) === "nova").length, obs = n - ok - nov, kits = rows.filter(temKit).length, deHoje = listaDeHoje();
    const col = k => k + (k === 1 ? " collection" : " collections"), e = k => (k === 1 ? "is" : "are");
    /* What the list holds, by type (never by position): "3 collections", "1 collection and 1 product", "1 product". */
    const np = rows.filter(ehProduto).length, nc = n - np;
    const quantos = np ? [nc ? col(nc) : "", np + (np === 1 ? " product" : " products")].filter(Boolean).join(" and ") : col(n);
    $("#hojeData").textContent = diaExtenso(new Date());
    /* 2026-12-25: one collection and one product sit side by side under one heading ("Today’s list"). */
    $("#hojeLista").textContent = np && nc ? (!diaLista || deHoje ? "Today’s list" : "List for " + dia(diaLista)) : np ? (!diaLista || deHoje ? "Today’s product" : "Product for " + dia(diaLista)) : !diaLista || deHoje ? "Today’s collections" : "Collections for " + dia(diaLista);
    if(!diaLista){ $("#hojeTitulo").textContent = saudacao() + ". No collections yet."; $("#hojeSub").textContent = HORA ? "They arrive every day at " + HORA + "." : ""; return; }
    /* A list dated today that is not today’s sending yet (it goes out by e-mail tomorrow morning) is already here:
       saying "not in yet" over it read as a contradiction. */
    const adiantada = !deHoje && diaLista === hojeLisboa();
    $("#hojeTitulo").textContent = adiantada ? saudacao() + ". Tomorrow’s list is already here." : !deHoje ? saudacao() + ". Today’s list is not in yet." : n ? `${saudacao()}. ${quantos} ${e(n)} ready.` : saudacao() + ". No collections in today’s list.";
    const partes = []; if(ok) partes.push(`${ok} ${e(ok)} approved`); if(nov) partes.push(`${nov} ${e(nov)} new (confirmation tomorrow)`); if(obs) partes.push(`${obs} ${e(obs)} under observation`);
    const frases = []; if(partes.length) frases.push((partes.length > 1 ? partes.slice(0, -1).join(", ") + " and " + partes.at(-1) : partes[0]) + ".");
    if(n) frases.push(kits === n ? (n === 1 ? "Its kit is ready to download." : "Every kit is ready to download.") : `${kits} of ${n} kits ${e(kits)} ready to download.`);
    $("#hojeSub").textContent = (deHoje ? "" : adiantada ? `Ready early, before tomorrow’s e-mail: ${quantos}. ` : `This is the most recent one, from ${dia(diaLista)}: ${quantos}. `) + frases.join(" ");
  }

  /* Card photo: only the collection's own product photo, published by the research routine in the public bucket
     "fotos" (feed_dia.imagem_url, migration 0012). An address anywhere else is ignored. Without a photo, or when it
     does not load, the card keeps a plain light-green background with the niche icon: never another picture. */
  const FOTOS_BASE = SB_URL.replace(/\/+$/, "") + "/storage/v1/object/public/fotos/";
  const foto = r => { const u = String(r.imagem_url || "").trim(); return u.startsWith(FOTOS_BASE) && u.length > FOTOS_BASE.length && !/[\s"'<>\\]/.test(u) && !u.includes("..") ? u : ""; };
  const imagem = r => { const u = foto(r); return u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" data-foto>` : ""; };
  document.addEventListener("error", e => { const t = e.target; if(t instanceof HTMLImageElement && t.hasAttribute("data-foto")) t.remove(); }, true);
  const NICHO_ICON = {
    "roupa feminina": '<path d="M9 3v3.5L6.5 10l2 1.5L6 21h12l-2.5-9.5 2-1.5L15 6.5V3"/><path d="M9 6.5c1.2 1 4.8 1 6 0"/>',
    "roupa masculina": '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
    "house decor": '<path d="M8 3h8l3 8H5z"/><path d="M12 11v8M8 21h8"/>',
    "joalharia": '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18"/>',
    "": '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  };
  const iconeNicho = r => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NICHO_ICON[String(r.nicho||"").trim().toLowerCase()] || NICHO_ICON[""]}</svg>`;

  const EM_PAIS = { GB: "the UK", US: "the US", NL: "the Netherlands" };
  const emPais = c => EM_PAIS[c] || pais(c);
  const compacto = n => n >= 1e6 ? String(Math.round(n / 1e5) / 10) + "M" : n >= 1e4 ? Math.round(n / 1e3) + "k" : n >= 1e3 ? String(Math.round(n / 100) / 10) + "k" : String(Math.round(n));
  /* A state is a dot and a text (2026-12-05): green = positive, amber = waiting / under observation, grey = ended. */
  const ponto = (cls, t, dica) => `<span class="st ${cls}"${dica ? ` title="${esc(dica)}"` : ""}><i></i>${t}</span>`;
  const temScore = r => r.score != null && r.score !== "" && Number.isFinite(Number(r.score));
  /* The eight markets: the strongest one dark, the other green markets (mercados_verdes) light green, the rest plain.
     A strongest market outside the eight (NL/AT/CH/HU) is added as a ninth so it is never lost. */
  const mercados = (mk, verdesMk) => { const g = new Set((verdesMk || []).map(s => String(s).toUpperCase())), cols = MARKETS.concat(mk && !MARKETS.includes(mk) ? [mk] : []);
    return `<ul class="cc-mk" aria-label="Markets">${cols.map(c => `<li${c === mk ? ' class="best"' : g.has(c) ? ' class="g"' : ""} title="${esc(pais(c))}${c === mk ? " · strongest market" : g.has(c) ? " · strong market" : ""}">${esc(c)}</li>`).join("")}</ul>`; };
  /* Ads: Meta and Google together in one number (the split goes in the tooltip; the platform chips sit on the photo). */
  const kpiAds = r => { const m = metaAds(r), g = Number(googleAds(r)) || 0, mm = Number(m) || 0;
    if(m == null && !g) return ["Ads", "—", ""];
    return g > 0 && mm > 0 ? ["Ads", fmt(mm + g), `${fmt(mm)} on Meta · ${fmt(g)} on Google`] : g > 0 ? ["Google ads", fmt(g), ""] : ["Meta ads", fmt(mm), ""]; };
  const kpiDias = r => { const n = diasAgora(r); return n != null ? fmt(n) : fmt(r.dias_ativo); };
  const kpiAlcance = r => { const a = r.alcance_eu == null || r.alcance_eu === "" ? 0 : Number(r.alcance_eu); return a > 0 ? `<dd title="${fmt(a)} people reached by its Meta ads in the EU">${compacto(a)}</dd>` : `<dd ${REACH_TIP}>—</dd>`; };
  /* "Why it's working" (feed_dia.porque_funciona, migration 0015): one sentence from the research routine, up to 140
     characters. Shown under the title, two lines at most (the full sentence is in the tooltip). No sentence: nothing. */
  const porque = r => String(r.porque_funciona ?? "").replace(/\s+/g, " ").trim();
  const blocoPorque = (r, cls) => { const t = porque(r); return t ? `<p class="why${cls ? " " + cls : ""}" title="${esc(t)}"><span class="why-l">Why it’s working</span><span class="why-t">${esc(t)}</span></p>` : ""; };
  const SETA = '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4"/></svg>';

  /* 2026-12-23: the collections first (all of them: up to four a day until the routine moves to one), then the
     product, each found by its tipo and never by its position. One of the two missing: only what there is, with no
     empty card and no empty heading. */
  function renderFeed(){
    const rows = porPreferencia(feedRows), cols = rows.filter(ehColecao), prods = rows.filter(ehProduto);
    renderTopo(rows);
    const passa = r => filtroHoje === "todas" || (filtroHoje === "ok") === aprovada(r), vc = cols.filter(passa), vp = prods.filter(passa);
    const tituloProd = !diaLista || listaDeHoje() ? "Today’s product" : "Product for " + dia(diaLista);
    /* 2026-12-25 (1 collection + 1 product a day): the two side by side, each with a small label and a wide card
       (photo on the left), instead of two narrow cards stacked in grids made for four. */
    /* 2026-12-25: a day with a single item (only the product, or only one collection) gets the same wide card, alone
       across the width (.td-so), without the small label: the heading above already says "Today’s product" /
       "Today’s collections". */
    const so = cols.length + prods.length === 1, duo = cols.length <= 1 && prods.length <= 1 && cols.length + prods.length > 0;
    const vaga = (rot, lista, html) => `<section class="td-slot" data-lista="${lista}" aria-label="${rot}">${so ? "" : `<h3 class="td-slot-h">${rot}</h3>`}${html}</section>`;
    $("#feed").innerHTML = duo && (vc.length || vp.length)
      ? `<div class="td-duo${so ? " td-so" : ""}">${vc.map(r => vaga("Collection", "colecoes", cartao(r))).join("")}${vp.map(r => vaga("Product", "produtos", cartaoDoProduto(r))).join("")}</div>`
      : vc.length || vp.length
      ? (vc.length ? `<div class="cc-grid" data-lista="colecoes">${vc.map(cartao).join("")}</div>` : "")
        + (vp.length ? `<section class="td-prod" aria-label="${tituloProd}">${cols.length ? `<h2 class="sec-h">${tituloProd}</h2>` : ""}<div class="cc-grid" data-lista="produtos">${vp.map(cartaoDoProduto).join("")}</div></section>` : "")
      : `<div class="empty">${!rows.length ? "No collections on this day." : filtroHoje === "ok" ? (prods.length ? "Nothing approved in this list." : "No approved collections in this list.") : (prods.length ? "Nothing under observation in this list." : "No collections under observation in this list.")}</div>`;
    /* numbers above the cards (counts of the whole list, whatever the filter) */
    const kpi = (id, v) => { const el = $(id); if(el) el.textContent = String(v); };
    /* 2026-12-25: the label follows the heading: a list that is not today’s sending is not "today’s list" (the one
       dated today goes out tomorrow morning; an older one is just the most recent list). */
    const deHoje = !diaLista || listaDeHoje();
    kpi("#kpiTotalL", prods.length ? (deHoje ? "In today’s list" : diaLista === hojeLisboa() ? "In tomorrow’s list" : "In this list") : "Collections today");
    kpi("#kpiTotal", rows.length); kpi("#kpiOk", rows.filter(aprovada).length); kpi("#kpiWatch", rows.filter(r => !aprovada(r)).length); kpi("#kpiKits", rows.filter(temKit).length);
  }
  $("#hojeFiltro").addEventListener("click", e => {
    const b = e.target.closest("[data-f]"); if(!b) return;
    filtroHoje = b.dataset.f;
    document.querySelectorAll("#hojeFiltro [data-f]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderFeed();
  });

  /* "From your library": the four collections sent before the list shown, one row per store+collection (the newest
     sending wins), each with its kit. Hidden when there are none. The full list, with filters, is the Library tab. */
  const ANTERIORES = 4;
  function renderSemana(d){
    const sec = $("#semana"), vistos = new Set(feedRows.map(chave)), rows = [];
    for(const r of feedTodos){ if(rows.length >= ANTERIORES) break; if(!d || r.dia >= d || !visivel(r) || ehProduto(r)) continue; const k = chave(r); if(vistos.has(k)) continue; vistos.add(k); rows.push(r); }
    sec.hidden = !rows.length; if(!rows.length) return;
    $("#semanaBox").innerHTML = rows.map(linhaBib).join("");
    renderVerTodos();
  }
  /* "See all N": N is known once the Library has loaded (it also counts approved collections from before the platform). */
  function renderVerTodos(){ const a = $("#semanaTodos"); if(a) a.textContent = verdes ? `See all ${biblioteca().filter(ehColecao).length} →` : "See all →"; }
  function linhaBib(r){
    const ok = aprovada(r), mk = String(r.mercado_destaque||"").toUpperCase(), st = rotulo(r, "Observing");
    const kit = r.zip_path ? `<button class="lkit" type="button" data-zip="${esc(r.zip_path)}" aria-label="Download the kit of ${esc(titulo(r))}">Kit</button>` : `<span></span>`;
    return `<div class="lrow"${attrC(r)}><span class="lthumb">${iconeNicho(r)}${imagem(r)}</span><span class="min-w-0"><b class="block truncate">${esc(titulo(r))}</b><span class="lsub">${st}${mk ? " · " + esc(mk) : ""} · ${score(r.score)}</span></span><span class="mut hide-m">${esc(nicho(r.nicho))}</span><span class="hide-m"${mk ? ` title="${esc(pais(mk))}"` : ""}>${esc(mk || "—")}</span><b class="hide-m">${score(r.score)}</b><span class="lst hide-m ${ok ? "ok" : "obs"}">${st}</span>${kit}</div>`;
  }

  /* Score of the strongest market, shown next to the global score so it is clear why a collection is approved
     ("7.3 in CH"): the market named in a 🟢 verdict, else mercado_destaque; the routine's per-market score when
     the row carries one (scores_mercado), else the collection score. */
  const mercadoDoVeredito = r => { const m = String(r.veredito||"").match(/🟢[^()]*\(([A-Z]{2})\)/); return m ? m[1] : ""; };
  const scoreMercado = r => { const mk = mercadoDoVeredito(r) || String(r.mercado_destaque||"").toUpperCase(); const porMk = mk && r.scores_mercado && typeof r.scores_mercado === "object" ? r.scores_mercado[mk] : null; return { valor: score(porMk != null ? porMk : r.score), mk, proprio: porMk != null }; };

  /* Demand line: X = markets where search demand was confirmed (trends_validados); N = markets checked (trends_total,
     sent by the research routine). While a row has no trends_total, the line shows X alone: no number is assumed. */
  const procura = r => {
    if(r.trends_validados == null) return "Demand: no data";
    const x = Number(r.trends_validados), n = Number(r.trends_total);
    return Number.isFinite(n) && n > 0 ? `Demand checked in ${esc(x)} of ${esc(n)} markets` : `Demand checked in ${esc(x)} ${x === 1 ? "market" : "markets"}`;
  };
  /* Chips shared by the Today cards and the Library rows (2026-12-01, the visual system of the collection panel):
     the best market with its flag and score, and "N days · state". "Still active" / "No longer advertising" only
     when the approved archive checked it (verdes); otherwise the status of the collection. */
  const nomeCurto = c => c === "GB" ? "UK" : c === "US" ? "USA" : pais(c);
  const chipMercado = r => { const sm = scoreMercado(r); return sm.mk ? `<span class="pd-chip" title="Best market: ${esc(pais(sm.mk))}"><span class="cp-flag">${BANDEIRA[sm.mk] || ""}</span>${esc(nomeCurto(sm.mk))}${sm.proprio ? " " + esc(sm.valor) : ""}</span>` : ""; };
  const estadoAnuncios = r => r.ainda_a_anunciar === true ? ["live", "Still active"] : r.ainda_a_anunciar === false ? ["off", "No longer advertising"] : situacao(r) === "aprovada" ? ["live", "Approved"] : situacao(r) === "nova" ? ["obs", "Confirmation tomorrow"] : ["obs", "Under observation"];
  const chipEstado = (r, comDias) => { const [c, t] = estadoAnuncios(r), n = r.ainda_a_anunciar === false ? r.dias_ativo : (diasAgora(r) ?? r.dias_ativo), tem = comDias && n != null && n !== "" && Number(n) > 0;
    return `<span class="pd-chip ${c}"${r.ainda_a_anunciar === false && r.terminada_em ? ` title="Stopped advertising on ${esc(diaMes(r.terminada_em))}"` : ""}><i></i>${tem ? fmt(n) + " days · " : ""}${t}</span>`; };
  /* A list row with what the approved archive knows about it (once the Library has loaded). */
  const doArquivo = r => { if(r.ainda_a_anunciar !== undefined || !verdes) return r; const v = verdes.find(x => chave(x) === chave(r)); return v ? Object.assign({}, r, { ainda_a_anunciar: v.ainda_a_anunciar, ultima_verificacao: v.ultima_verificacao }) : r; };
  /* On a card the status dot comes first; "Still active" / "No longer advertising" follows only when the approved
     archive checked it (and the badge does not already say it). The days are in the numbers below. */
  const adsEstado = r => { const a = doArquivo(r); return a.ainda_a_anunciar == null || parouSelo(r) ? "" : chipEstado(a, false); };
  /* One card per collection. Every collection in the list comes with its kit (approved and under observation) since
     2026-11-02. The title never carries the store name (titulo.js); the store itself is one click away ("Store"). */
  function cartao(r){
    const ok = aprovada(r), lk = ligacao(r), mk = String(r.mercado_destaque||"").toUpperCase(), [adsL, adsV, adsT] = kpiAds(r);
    const kit = r.zip_path ? `<button class="cc-btn bd" type="button" data-zip="${esc(r.zip_path)}">Download kit</button>`
      : `<span class="cc-btn off">Kit being prepared</span>`;
    return `<article class="cc"${attrC(r)}>
      <div class="cc-photo"><span class="cc-ph">${iconeNicho(r)}</span>${imagem(r)}</div>
      <div class="cc-body">
        ${seloTopo(r, "cc-selo")}<div class="cc-title"><h3>${esc(titulo(r))}</h3><span>${esc(nicho(r.nicho))} · ${platTexto(r)}</span></div>
        <div class="cc-meta">${ponto(ok ? "ok" : "obs", rotulo(r, "Observing"))}${chipMercado(r)}${chipOrc(r)}${adsEstado(r)}</div>${seloESinais(r, "cc-selo")}
        <dl class="cc-kpis"><div${adsT ? ` title="${esc(adsT)}"` : ""}><dt>${adsL}</dt><dd>${adsV}</dd></div><div><dt>Days live</dt><dd>${kpiDias(r)}</dd></div>${Number(r.alcance_eu) > 0 ? `<div><dt>Reach</dt>${kpiAlcance(r)}</div>` : ""}${temScore(r) ? `<div title="Score ${score(r.score)} out of 10"><dt>Score</dt><dd>${score(r.score)}</dd></div>` : ""}</dl>
        ${ok ? "" : `<p class="cc-note">Test with a small budget, or wait for tomorrow’s re-check.</p>`}
        <div class="cc-acts">${kit}${lk ? `<a class="cc-btn bl" href="${esc(lk.href)}" target="_blank" rel="noopener" title="Opens the collection on the store, in a new tab">Store ${SETA}</a>` : ""}${botaoGuardar(r, "cc-btn bl")}</div>
      </div>
    </article>`;
  }

  /* The product of the day (tipo = 'produto'), with the "Product" label on its photo. Only what the row carries:
     a platform when the row names one or has ads counted there (never the "Meta" assumed for old collections), ads
     and days when they are above zero (a 0 here is "not measured"), reach, score and price when they exist. A row
     with nothing measured is a title, its status and its kit. No Save button: Saved follows the daily ad history of
     collections, and a product has none. */
  const ligacaoProduto = r => ligacao({ link_colecao: r.link_produto || r.link_colecao });
  /* the publisher fills plataformas with ["meta"] and the ads with 0 when a product has no ad count: without ads
     above zero no platform is known */
  const platsSabidas = r => { if(!((Number(metaAds(r)) || 0) + (Number(googleAds(r)) || 0) > 0)) return [];
    const p = (Array.isArray(r.plataformas) ? r.plataformas : []).map(s => String(s).toLowerCase()).filter(s => s === "meta" || s === "google");
    if(p.length) return [...new Set(p)]; const d = []; if(Number(metaAds(r)) > 0) d.push("meta"); if(Number(googleAds(r)) > 0) d.push("google"); return d; };
  const adsSabidos = r => (Number(metaAds(r)) || 0) + (Number(googleAds(r)) || 0) > 0 ? kpiAds(r) : null;
  const diasSabidos = r => { const n = diasAgora(r); if(n != null) return n; const d = Number(r.dias_ativo); return r.dias_ativo != null && r.dias_ativo !== "" && d > 0 ? d : null; };
  const kpisDoProduto = r => {
    const k = [], ads = adsSabidos(r), d = diasSabidos(r), precos = faixaPrecos(r);
    if(ads) k.push(`<div${ads[2] ? ` title="${esc(ads[2])}"` : ""}><dt>${ads[0]}</dt><dd>${ads[1]}</dd></div>`);
    if(d != null) k.push(`<div><dt>Days live</dt><dd>${fmt(d)}</dd></div>`);
    if(Number(r.alcance_eu) > 0) k.push(`<div><dt>Reach</dt>${kpiAlcance(r)}</div>`);
    if(temScore(r)) k.push(`<div title="Score ${score(r.score)} out of 10"><dt>Score</dt><dd>${score(r.score)}</dd></div>`);
    if(precos) k.push(`<div><dt>Price</dt><dd>${esc(precos)}</dd></div>`);
    return k.length ? `<dl class="cc-kpis">${k.join("")}</dl>` : "";
  };
  const ETIQUETA_PRODUTO = '<span class="tipo-p">Product</span>';
  function cartaoDoProduto(r){
    const ok = aprovada(r), lk = ligacaoProduto(r), sub = [nicho(r.nicho), platsSabidas(r).map(p => p === "meta" ? "Meta" : "Google").join(" + ")].filter(Boolean).map(esc).join(" · ");
    const kit = r.zip_path ? `<button class="cc-btn bd" type="button" data-zip="${esc(r.zip_path)}">Download kit</button>`
      : `<span class="cc-btn off">Kit being prepared</span>`;
    return `<article class="cc cc-prod"${attrC(r)} data-tipo="produto">
      <div class="cc-photo"><span class="cc-ph">${iconeNicho(r)}</span>${imagem(r)}${ETIQUETA_PRODUTO}</div>
      <div class="cc-body">
        <div class="cc-title"><h3>${esc(titulo(r))}</h3>${sub ? `<span>${sub}</span>` : ""}</div>
        <div class="cc-meta">${ponto(ok ? "ok" : "obs", rotulo(r, "Observing"))}${chipMercado(r)}${chipOrc(r)}</div>
        ${kpisDoProduto(r)}
        ${ok ? "" : `<p class="cc-note">Test with a small budget first.</p>`}
        <div class="cc-acts">${kit}${lk ? `<a class="cc-btn bl" href="${esc(lk.href)}" target="_blank" rel="noopener" title="Opens the product on the store, in a new tab">Product page ${SETA}</a>` : ""}</div>
      </div>
    </article>`;
  }

  /* kits: short-lived signed URL from the private bucket; only works for members with access (RLS) */
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-zip]"); if(!b) return;
    window.pdTrack("kit_descarregado", { id_curto: b.closest("[data-c]")?.dataset.c || "" });
    b.disabled = true; const t = b.textContent; b.textContent = "Preparing…";
    let link = null;
    if(emTeste()){
      /* Free trial: the link comes from conta-membro, which allows one kit a day (the bucket is closed to trials). */
      const r = await contaMembro({ acao: "kit", zip_path: b.dataset.zip });
      b.disabled = false; b.textContent = t;
      if(r.status === 429) return avisoTeste("Free trial: one kit download a day. You can download today’s kit again, or start your plan to download them all.");
      if(r.status !== 200 || !r.body.url) return alert("The kit could not be prepared. Please try again.");
      link = r.body.url;
    } else {
      const { data, error } = await sb.storage.from("kits").createSignedUrl(b.dataset.zip, SIGNED_URL_SECONDS);
      b.disabled = false; b.textContent = t;
      if(error || !data?.signedUrl) return alert("The kit could not be prepared. Please try again.");
      link = data.signedUrl;
    }
    const a = document.createElement("a"); a.href = link; a.rel = "noopener"; a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove();
  });

  /* analytics: the member opens a collection on the store ("Store" button) or an external kit link */
  document.addEventListener("click", e => {
    const a = e.target.closest("a.cc-btn, a.lkit"); if(!a) return;
    const c = a.closest("[data-c]")?.dataset.c || "";
    window.pdTrack(a.classList.contains("bl") ? "colecao_aberta" : "kit_descarregado", { id_curto: c });
  });

  /* ── collection page, app.html?c=<id> (2026-12-01) ────────────────── */
  /* Clicking a card in Today, a row of "From your library" or a row of the Library (anywhere except its buttons and
     links) opens that collection's own page, with its own address (app.html?c=<id>) so members can share it and the
     phone's back button returns to the list. Data: the rows of feed_dia for that id (the newest sending wins; the
     first one gives the day it entered the list) and, for members whose plan is running, colecao_kit (all reference
     photos, reduced, and the two prompts; migration 0024). Members with a session only: without one, the address
     goes to the sign-in (or the blurred public preview of 0019), never to this page. app.html is noindex.
     The layout is an analysis panel since the second design of 2026-12-01 (see paginaColecao below). */
  const ADLIB = id => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${encodeURIComponent(id)}&search_type=page&media_type=all`;
  const TITULO_PAGINA = document.title;
  let colAtual = null, colAberta = false, colFotos = [];
  const linhasDa = id => feedTodos.filter(r => String(r.id_curto || "").toUpperCase() === id && visivel(r));
  const fotoOk = u => { const s = String(u || "").trim(); return s.startsWith(FOTOS_BASE) && s.length > FOTOS_BASE.length && !/[\s"'<>\\]/.test(s) && !s.includes("..") ? s : ""; };
  const preco = (v, moeda) => { try { const n = Number(v); return new Intl.NumberFormat("en-GB", { style: "currency", currency: moeda, minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n); } catch { return `${fmt(v)} ${esc(moeda)}`; } };
  const faixaPrecos = r => {
    const a = Number(r.preco_min), b = Number(r.preco_max), m = String(r.moeda || "").toUpperCase();
    if(!(a > 0) || !(b > 0) || !/^[A-Z]{3}$/.test(m)) return "";
    return a === b ? preco(a, m) : `${preco(a, m)}–${preco(b, m)}`;
  };
  /* The page (style of 2026-12-05): title, one line of states (status · trend badge · niche · best market) and the
     links that must always be in view (store collection, their ads, Download kit); one row of numbers with dividers;
     "Why it's working" as a line of text; then the Overview in two columns: the gallery on the left (one large photo,
     thumbnails and "+N"), and on the right "Active ads over time", the markets table and the key dates. A number, a
     market or the chart without data is left out: nothing is shown as "Not available" and nothing is estimated. */
  /* Small flags for the markets (simplified drawings; a market without one just shows its name). */
  const tri = (a, b, c) => `<svg viewBox="0 0 3 2" aria-hidden="true"><rect width="1" height="2" fill="${a}"/><rect x="1" width="1" height="2" fill="${b}"/><rect x="2" width="1" height="2" fill="${c}"/></svg>`;
  const lis = (a, b, c) => `<svg viewBox="0 0 3 3" preserveAspectRatio="none" aria-hidden="true"><rect width="3" height="1" fill="${a}"/><rect y="1" width="3" height="1" fill="${b}"/><rect y="2" width="3" height="1" fill="${c}"/></svg>`;
  const BANDEIRA = {
    IT: tri("#009246", "#fff", "#CE2B37"), FR: tri("#0055A4", "#fff", "#EF4135"), DE: lis("#000", "#D00", "#FFCE00"), NL: lis("#AE1C28", "#fff", "#21468B"),
    AT: lis("#ED2939", "#fff", "#ED2939"), HU: lis("#CE2939", "#fff", "#477050"),
    ES: '<svg viewBox="0 0 3 2" aria-hidden="true"><rect width="3" height="2" fill="#AA151B"/><rect y=".5" width="3" height="1" fill="#F1BF00"/></svg>',
    GB: '<svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" stroke-width="3"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="13"/><path d="M30 0v40M0 20h60" stroke="#C8102E" stroke-width="7"/></svg>',
    US: '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#B22234"/><path d="M0 3h30M0 7h30M0 11h30M0 15h30M0 19h30" stroke="#fff" stroke-width="1.500"/><rect width="13" height="11" fill="#3C3B6E"/></svg>',
    CA: '<svg viewBox="0 0 6 4" aria-hidden="true"><rect width="6" height="4" fill="#fff"/><rect width="1.500" height="4" fill="#D52B1E"/><rect x="4.500" width="1.500" height="4" fill="#D52B1E"/><path d="M3 .9l.5 1 .7-.2-.3 1 .5.3-1 .2-.1.6h-.6l-.1-.6-1-.2.5-.3-.3-1 .7.2z" fill="#D52B1E"/></svg>',
    DK: '<svg viewBox="0 0 37 28" aria-hidden="true"><rect width="37" height="28" fill="#C8102E"/><path d="M12 0v28M0 14h37" stroke="#fff" stroke-width="4"/></svg>',
    CH: '<svg viewBox="0 0 6 4" aria-hidden="true"><rect width="6" height="4" fill="#DA291C"/><path d="M3 1v2M2 2h2" stroke="#fff" stroke-width=".7"/></svg>',
  };
  /* Sign-in page, dark panel: one real collection from a past list (the one of the free sample e-mail: list of
     12 November 2026), by product type and numbers only — no photo, store or link. The six flags are the markets
     where its demand was validated (6 of 6). To change it, change this object and the sample e-mail together. */
  const LOGIN_COLECAO = { tipo: "Men’s winter jackets", nicho: "Men’s fashion", score: 7.51, melhor: "ES", notaMelhor: "8.1", anuncios: 8, dias: 14, alcance: 333706, mercados: ["ES", "US", "GB", "DE", "FR", "IT"], lista: "12 November 2026" };
  function cartaoLogin(){
    const box = $("#lgCard"), c = LOGIN_COLECAO; if(!box) return;
    box.innerHTML = `<div class="lg-card">
        <div class="lg-card-top">${ponto("ok", "Approved")}<b class="lg-card-n">${c.tipo}</b><span class="lg-card-s">${c.nicho}</span></div>
        <dl class="cc-kpis"><div><dt>Meta ads</dt><dd>${fmt(c.anuncios)}</dd></div><div><dt>Days live</dt><dd>${fmt(c.dias)}</dd></div><div><dt>Reach</dt><dd>${compacto(c.alcance)}</dd></div><div><dt>Score</dt><dd>${score(c.score)}</dd></div></dl>
        <p class="lg-card-l">Demand validated in ${c.mercados.length} of ${c.mercados.length} markets</p>
        <ul class="lg-flags">${c.mercados.map(m => `<li${m === c.melhor ? ' class="best"' : ""} title="${esc(pais(m))}"><span class="cp-flag">${BANDEIRA[m] || ""}</span>${esc(nomeCurto(m))}${m === c.melhor ? " " + c.notaMelhor : ""}<i aria-hidden="true">✓</i></li>`).join("")}</ul></div>
      <p class="lg-cap">A real collection from the list of ${c.lista}. Members also see the photos, the store and the Launch Kit.</p>`;
  }
  cartaoLogin();
  { const h = document.querySelector("[data-hora]"); if(h && HORA) h.textContent = HORA; }
  /* Markets: one row per market the routine scored (scores_mercado), highest score first. "Ads there" only when the
     row says in which countries the ads run (paises_ads); without it the column is left out, never guessed.
     "Demand" only when the row carries the search demand of each market (procura_mercado: ok / fraco / sem, sent since
     2026-12-06); a market without it says "— Not measured" in grey (never an empty cell), and a collection without it
     keeps the table as it was. */
  const DEMAND = { ok: ["Confirmed", "M3.5 8.5l3 3 6-7"], fraco: ["Weak", "M8 2.5l6 11H2zM8 7v3M8 12v.5"], sem: ["Not found", "M4 4l8 8M12 4l-8 8"] };
  function tabelaMercados(r){
    const pm = r.procura_mercado && typeof r.procura_mercado === "object" && !Array.isArray(r.procura_mercado) ? r.procura_mercado : {};
    const dem = c => Object.hasOwn(pm, c) && Object.hasOwn(DEMAND, pm[c]) ? pm[c] : null;
    const sc = r.scores_mercado && typeof r.scores_mercado === "object" ? r.scores_mercado : {}, best = scoreMercado(r).mk;
    const val = c => { const v = Number(sc[c]); return sc[c] != null && sc[c] !== "" && Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : null; };
    const cols = MARKETS.concat(best && !MARKETS.includes(best) ? [best] : []).filter(c => val(c) != null);
    if(!cols.length) return "";
    cols.sort((a, b) => (val(b) - val(a)) || ((b === best) - (a === best)));
    const ads = Array.isArray(r.paises_ads) && r.paises_ads.length ? new Set(r.paises_ads.map(c => String(c || "").toUpperCase())) : null;
    const temDem = cols.some(c => dem(c));
    const celDem = d => d ? `<td class="mk-d"><span class="mk-dem ${d}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${DEMAND[d][1]}"/></svg><span>${DEMAND[d][0]}</span></span></td>` : '<td class="mk-d"><span class="mk-dem nm">— Not measured</span></td>';
    return `<section class="cp-sec cp-o-mk"><h2 class="cp-lbl">Markets</h2><table class="mk cp-mk${temDem ? " mk-4" : ""}"><thead><tr><th>Market</th><th class="r">Score</th>${temDem ? "<th>Demand</th>" : ""}${ads ? '<th class="r">Ads<span class="mk-x"> there</span></th>' : ""}</tr></thead><tbody>${cols.map(c => `<tr${c === best ? ' class="best"' : ""}><td><span class="mk-n"><span class="cp-flag">${BANDEIRA[c] || ""}</span>${esc(pais(c))}${c === best ? '<span class="cp-best">Best market</span>' : ""}</span></td><td class="r"><b>${score(val(c))}</b></td>${temDem ? celDem(dem(c)) : ""}${ads ? `<td class="r${ads.has(c) ? "" : " no"}">${ads.has(c) ? "Yes" : "No"}</td>` : ""}</tr>`).join("")}</tbody></table></section>`;
  }
  /* Light grid of a chart: the base line, half and the highest value. */
  const grelha = (max, W, H) => { const m = max / 1.15; return [0, m / 2, m].map(v => `<path class="cp-gr" d="M0 ${(H - 8 - (v / max) * (H - 20)).toFixed(1)}H${W}" vector-effect="non-scaling-stroke"/>`).join(""); };
  /* "Active ads over time": one point per day this collection was in a list (feed_dia.anuncios_ativos) and, when the
     Library has it, the last check of the approved archive. Fewer than three points: no chart. */
  function graficoAnuncios(rows, r){
    const porDia = new Map();
    for(const x of rows){ const n = Number(x.anuncios_ativos); if(x.dia && x.anuncios_ativos != null && Number.isFinite(n) && !porDia.has(String(x.dia))) porDia.set(String(x.dia), n); }
    if(r.ultima_verificacao && r.anuncios_ultima_verificacao != null && Number.isFinite(Number(r.anuncios_ultima_verificacao))) porDia.set(String(r.ultima_verificacao), Number(r.anuncios_ultima_verificacao));
    const pts = [...porDia.entries()].map(([d, n]) => ({ d, t: parse(d)?.getTime(), n })).filter(p => p.t).sort((a, b) => a.t - b.t);
    if(pts.length < 3) return "";
    const W = 600, H = 120, t0 = pts[0].t, t1 = pts.at(-1).t, max = Math.max(1, ...pts.map(p => p.n)) * 1.15;
    const X = p => t1 === t0 ? W / 2 : ((p.t - t0) / (t1 - t0)) * W, Y = p => H - 8 - (p.n / max) * (H - 20);
    const linha = pts.map((p, i) => `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(p).toFixed(1)}`).join(" "), u = pts.at(-1);
    return `<section class="cp-sec cp-chart cp-o-chart"><div class="cp-chart-top"><h2 class="cp-lbl">Active ads over time</h2></div><div class="cp-chart-h"><b>${fmt(u.n)}<small>ads on ${esc(diaMes(u.d))}</small></b></div>
      <div class="cp-ch"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Active ads on each day it was checked: ${esc(pts.map(p => `${diaMes(p.d)}, ${p.n}`).join("; "))}">${grelha(max, W, H)}<path class="cp-ln" d="${linha}" vector-effect="non-scaling-stroke"/></svg></div>
      <div class="cp-chart-x"><span>${esc(diaMes(pts[0].d))} · ${fmt(pts[0].n)} ads</span><span>${pts.length} checks</span><span>${esc(diaMes(u.d))} · ${fmt(u.n)} ads</span></div></section>`;
  }
  /* ── history of the ads (2026-12-03; migration 0027, rules in evolucao.js) ──────── */
  /* The research routine measures every collection of the platform every day (colecao_historico) and records the
     ones that stopped advertising (colecao_terminada). Both are read once per visit, whole (in pages of 1000 rows:
     RLS already limits them to what this member may see), and serve the chart of every collection page and the
     trend badges (selo.js). While the tables are empty, or do not exist yet, nothing changes anywhere: the page keeps
     the chart above and there are no badges. */
  const EV = window.pdEvolucao || null;
  let historico = null, terminadas = new Map(), historicoACarregar = null, historicoComMetodo = true;
  /* metodo (migration 0040): how the Meta ads of that day were counted. Before the migration the column is not there:
     the history is read without it (charts as before, no marks) and there is no Growing / Slowing down badge. */
  const H_COLS = "link_colecao,dia,anuncios_meta,anuncios_google,alcance_eu";
  const linkDe = r => String(r?.link_colecao ?? "");
  /* ── signals of the collections (2026-12-12; migration 0044, rules and texts in sinais.js) ──────── */
  /* Badges next to the trend badge (Dropping fast / Expanding / Competition and, since migration 0045, Peak / Collection
     KPI / ad age / All-season demand; the Google CPC of the category on the collection page only) and the line "Next
     market to test", from colecao_sinais, written every night by the research routine. Read ONCE per visit, in one request for
     every list and page: the rows of the last two days, newest first (never one request per card, and the address
     does not grow with the number of collections). sinais.js keeps only the last day there is, and nothing when that
     day is more than 2 days old. While the table is empty, missing (before 0044) or the read fails: no badges, and
     nothing else changes. It is read together with the history (carregarHistorico), so every place that repaints
     when the history arrives shows the signals too. */
  const SIN = window.pdSinais || null;
  let sinais = new Map(), sinaisACarregar = null;
  function carregarSinais(){
    if(!SIN || !sb) return Promise.resolve(false);
    if(sinaisACarregar) return sinaisACarregar;
    sinaisACarregar = (async () => {
      const linhas = [], PAG = 1000, hoje = hojeLisboa();
      const desde = new Date(Date.parse(hoje + "T12:00:00Z") - SIN.MAX_IDADE * 864e5).toISOString().slice(0, 10);
      try {
        for(let de = 0; de < 20 * PAG; de += PAG){
          const { data, error } = await sb.from("colecao_sinais").select("link_colecao,dia,tipo,detalhe").gte("dia", desde).order("dia", { ascending: false }).order("link_colecao").order("tipo").range(de, de + PAG - 1);
          if(error) throw error;
          for(const x of data || []) linhas.push(x);
          /* newest first: once a page is not full, or already reaches an older day, the last day is complete */
          if(!data || data.length < PAG || String(data.at(-1).dia) !== String(linhas[0].dia)) break;
        }
        sinais = SIN.doDia(linhas, hoje).porLink;
      } catch { sinais = new Map(); /* table not there yet (before 0044) or network: same as no signals */ }
      return true;
    })();
    return sinaisACarregar;
  }
  function carregarHistorico(){
    if(!EV || !sb) return Promise.resolve(false);
    if(historico) return Promise.resolve(true);
    if(historicoACarregar) return historicoACarregar;
    historicoACarregar = (async () => {
      const mapa = new Map(), fim = new Map(), PAG = 1000;
      let comMetodo = true;
      const lerSinais = carregarSinais();
      try {
        for(let de = 0; de < 100 * PAG; de += PAG){
          const ler = cols => sb.from("colecao_historico").select(cols).order("link_colecao").order("dia").range(de, de + PAG - 1);
          let { data, error } = await ler(comMetodo ? H_COLS + ",metodo" : H_COLS);
          /* 42703: the column does not exist yet (before migration 0040) */
          if(error && comMetodo && de === 0 && (error.code === "42703" || /metodo/i.test(String(error.message || "")))){ comMetodo = false; ({ data, error } = await ler(H_COLS)); }
          if(error) throw error;
          for(const h of data || []){ const k = String(h.link_colecao); if(!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(h); }
          if(!data || data.length < PAG) break;
        }
        const t = await sb.from("colecao_terminada").select("link_colecao,terminada_em");
        if(!t.error) for(const x of t.data || []) if(x.terminada_em) fim.set(String(x.link_colecao), String(x.terminada_em));
      } catch { mapa.clear(); fim.clear(); /* tables not there yet (before 0027) or network: same as no history */ }
      await lerSinais;
      historico = mapa; terminadas = fim; historicoComMetodo = comMetodo;
      return true;
    })().finally(() => { historicoACarregar = null; });
    return historicoACarregar;
  }
  /* The series of one collection (history + the days it was in a list), or null while it has no history row. */
  const serieDe = lk => EV && historico && lk && historico.get(lk)?.length ? EV.serie(historico.get(lk), feedTodos.filter(x => linkDe(x) === lk && visivel(x))) : null;
  /* ── trend badge (2026-12-04; rule and texts in selo.js) ──────────── */
  /* Growing / Slowing down / No longer advertising, the same for every member, from the collection's real
     measurements (colecao_historico.anuncios_meta, only the ones made with the current method) and colecao_terminada.
     Shown on the Library, on the collection page and on the cards of the daily list, once the history has loaded.
     No badge: no element at all.
     Growing stands out (2026-12-07): on a card of the daily list and on a row of the Library it is the first thing,
     before the title, with its "<base> → <last> ads in <N> days" in strong text (seloTopo); the other badges stay
     where they were (seloResto). On the collection page every badge sits next to the title, with a small chart of
     the measurements it compares (seloTitulo). */
  const SELO = window.pdSelo || null;
  const seloDe = r => { const lk = linkDe(r); return SELO && historico && lk ? SELO.tendencia(historico.get(lk) || [], terminadas.get(lk) || null, hojeLisboa()) : null; };
  const htmlSelo = (s, cls, extra = "") => `<span class="selo ${s.tipo}${cls ? " " + cls : ""}" data-selo="${s.tipo}"><b><span aria-hidden="true">${s.icone}</span>${esc(s.rotulo)}</b>${s.texto ? (s.tipo === "growing" ? `<strong>${esc(s.texto)}</strong>` : `<small>${esc(s.texto)}</small>`) : ""}${extra}</span>`;
  const seloTopo = (r, cls) => { const s = seloDe(r); return s && s.tipo === "growing" ? htmlSelo(s, "selo-top" + (cls ? " " + cls : "")) : ""; };
  const seloResto = (r, cls) => { const s = seloDe(r); return s && s.tipo !== "growing" ? htmlSelo(s, cls) : ""; };
  /* The small chart next to the badge of the collection page: the measurements the badge compares (current method
     only), one line, no axes. Decorative: the numbers are in the badge and in the chart below. */
  function miniGrafico(r){
    const p = SELO && historico ? SELO.comparaveis(historico.get(linkDe(r)) || []).slice(-14) : [];
    if(p.length < 2) return "";
    const W = 64, H = 20, n0 = EV.nDia(p[0].dia), n1 = EV.nDia(p.at(-1).dia), max = Math.max(1, ...p.map(x => x.valor));
    const d = p.map((x, i) => `${i ? "L" : "M"}${(n1 === n0 ? W / 2 : 2 + (EV.nDia(x.dia) - n0) / (n1 - n0) * (W - 4)).toFixed(1)} ${(H - 3 - x.valor / max * (H - 6)).toFixed(1)}`).join(" ");
    return `<svg class="selo-mini" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
  }
  /* Always there on the collection page (empty until the history loads, or with no badge), so it can be repainted. */
  const seloTitulo = r => { const s = seloDe(r); return `<span class="cp-trend">${s ? htmlSelo(s, "cp-selo" + (s.tipo === "growing" ? " selo-top" : ""), s.tipo === "stopped" ? "" : miniGrafico(r)) : ""}</span>`; };
  /* Signals (sinais.js): the badges of a collection, in the style of the trend badge and next to it. No row: no
     element at all. On a card the competition is the level only (the rest is its tooltip); the collection page
     writes it in full, and has the line "Next market to test". */
  const sinaisDe = (r, lk) => SIN && sinais.size ? (lk && sinais.get(lk)) || sinais.get(linkDe(r)) || null : null;
  const htmlSinal = (b, pagina) => {
    const comp = b.tipo === "concorrencia", texto = comp && !pagina ? "" : b.texto;
    /* the badges of migration 0045 (pico, kpi_colecao, idade_anuncios, todo_ano): label, then the rest of the sentence */
    if(b.resto != null) return `<span class="selo sinal ${b.tipo}" data-sinal="${b.tipo}"${b.fase ? ` data-fase="${b.fase}"` : ""}${b.dica ? ` title="${esc(b.dica)}"` : ""}><b>${b.icone ? `<span aria-hidden="true">${b.icone}</span>` : ""}${esc(b.rotulo)}</b>${b.resto ? ` <small>${esc(b.resto)}</small>` : ""}</span>`;
    return `<span class="selo sinal ${b.tipo}" data-sinal="${b.tipo}"${b.nivel ? ` data-nivel="${b.nivel}"` : ""}${b.texto ? ` title="${esc(b.texto)}"` : ""}><b><span aria-hidden="true">${b.icone}</span>${esc(comp && pagina ? "Competition" : b.rotulo)}</b>${texto ? `<small>${esc(texto)}</small>` : ""}</span>`;
  };
  /* On a card: at most 3 signal badges, by priority (sinais.js, selosCartao); the rest is a quiet "+N". The card
     itself opens the collection page on a click, so does the "+N"; the page shows every signal. */
  const sinaisHtml = (r, lk) => {
    const s = sinaisDe(r, lk); if(!s) return "";
    const c = SIN.selosCartao ? SIN.selosCartao(s) : { selos: SIN.selos(s), mais: 0 };
    return c.selos.map(b => htmlSinal(b, false)).join("") + (c.mais ? `<span class="selo sinal-mais" data-mais="${c.mais}" title="${c.mais} more ${c.mais === 1 ? "signal" : "signals"} on the collection page">+${c.mais}</span>` : "");
  };
  /* The trend badge that is not Growing and, next to it, the signals (one row that wraps). Without signals: exactly
     what there was before (the trend badge alone, or nothing). */
  const seloESinais = (r, cls) => { const t = seloResto(r, cls), s = sinaisHtml(r); return s ? `<div class="sinais">${t}${s}</div>` : t; };
  /* Collections table, Trend column (2026-12-19, Afonso: "too full and hard to read"): ONE badge, label only, on one
     line — the trend badge when it is not Growing (Growing already sits above the title), otherwise the first signal
     by the sinais.js priority — and a quiet "+N" for the rest. Every label with its sentence is in the tooltip; the
     collection page still shows them all in full. Cards (Today, Saved) keep seloESinais. */
  const trendTabela = (r, cls) => {
    const t = seloDe(r), s = sinaisDe(r), itens = [];
    if(t && t.tipo !== "growing") itens.push({ html: htmlSelo({ ...t, texto: "" }, cls), dica: t.rotulo + (t.texto ? ` — ${t.texto}` : "") });
    const bs = s ? (SIN.selosCartao ? SIN.selosCartao(s, 99).selos : SIN.selos(s)) : [];
    /* the tooltip of the cell is the only one (a badge with its own title would hide it); the sentence of a signal is
       its texto, its resto (written "· …" after the label) or, for the badges whose card text is the tooltip, its dica */
    for(const b of bs) { const fr = b.texto || String(b.resto || "").replace(/^·\s*/, "") || b.dica || "";
      itens.push({ html: htmlSinal({ ...b, texto: "", dica: "", resto: b.resto != null ? "" : b.resto }, false), dica: b.rotulo + (fr ? ` — ${fr}` : "") }); }
    if(!itens.length) return "";
    const mais = itens.length - 1, dica = itens.map(i => i.dica).join("\n");
    return `<div class="sinais lib-trend" title="${esc(dica)}">${itens[0].html}${mais ? `<span class="selo sinal-mais" data-mais="${mais}">+${mais}</span>` : ""}</div>`;
  };
  /* Always there on the collection page (hidden while there is nothing to show), so it can be repainted. */
  const sinaisPagina = r => {
    /* selosPagina / linhasPagina came with 0045: a sinais.js still in the browser's cache from before does not have them */
    const s = sinaisDe(r), bs = s ? (SIN.selosPagina || SIN.selos)(s).map(b => htmlSinal(b, true)).join("") : "", prox = s ? SIN.linhaProximo(SIN.proximo(s)) : "";
    /* lines under the badges (0045): "Low-budget tests…" under the ad-age badge; the Google CPC of the category, page only, always with its note */
    const ls = s && SIN.linhasPagina ? SIN.linhasPagina(s).sort((a, b) => (b.tipo === "idade_anuncios") - (a.tipo === "idade_anuncios")).map(l => `<p class="cp-prox cp-linha" data-linha="${l.tipo}"${l.nota ? ` title="${esc(l.nota)}"` : ""}>${esc(l.texto)}${l.nota ? `<small class="cp-nota">${esc(l.nota)}</small>` : ""}</p>`).join("") : "";
    return `<div class="cp-sinais"${bs || prox || ls ? "" : " hidden"}>${bs ? `<div class="sinais">${bs}</div>` : ""}${ls}${prox ? `<p class="cp-prox">${esc(prox)}</p>` : ""}</div>`;
  };
  /* The badge already says "No longer advertising": the state chip next to it is left out, not to say it twice. */
  const parouSelo = r => seloDe(r)?.tipo === "stopped";
  /* One chart: a plain line through the real measurements (a dot each; days never measured have none) over a light
     grid and, when given, a second dashed line. The drawing stretches with the card, so the dots are HTML (they stay
     round). The dot nearest to the pointer or finger shows its tooltip (ligarGrafico). */
  function painelGrafico(pts, segunda, dica){
    const W = 600, H = 120, todos = pts.concat(segunda), dias = todos.map(p => EV.nDia(p.dia));
    const n0 = Math.min(...dias), n1 = Math.max(...dias), max = Math.max(1, ...todos.map(p => p.valor)) * 1.15;
    const X = p => n1 === n0 ? W / 2 : ((EV.nDia(p.dia) - n0) / (n1 - n0)) * W, Y = p => H - 8 - (p.valor / max) * (H - 20);
    const cam = l => l.map((p, i) => `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(p).toFixed(1)}`).join(" ");
    const pc = (v, t) => (v / t * 100).toFixed(2);
    /* a point measured with an older method (p.antigo, collection pages only): hollow dot, and its tooltip says so */
    const dicaDe = p => dica(p.dia) + (p.antigo ? " · " + EV.NOTA_ANTIGO : "");
    const pontos = (l, cls, ativo) => l.map(p => `<i class="${cls}${p.antigo ? " oco" : ""}" style="left:${pc(X(p), W)}%;top:${pc(Y(p), H)}%"${ativo ? ` data-x="${pc(X(p), W)}" data-y="${pc(Y(p), H)}" data-t="${esc(dicaDe(p))}"` : ""}${p.antigo ? " data-antigo" : ""}></i>`).join("");
    const linha = cam(pts);
    return `<div class="cp-ch" data-grafico><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(pts.slice(-40).map(dicaDe).join("; "))}">${grelha(max, W, H)}
        ${segunda.length > 1 ? `<path class="cp-ln2" d="${cam(segunda)}" vector-effect="non-scaling-stroke"/>` : ""}
        ${pts.length > 1 ? `<path class="cp-ln" d="${linha}" vector-effect="non-scaling-stroke"/>` : ""}</svg>
      ${pontos(segunda, "cp-dot2", false)}${pontos(pts, "cp-dot", true)}<span class="cp-ch-l" hidden></span><span class="cp-ch-t" hidden></span></div>`;
  }
  /* "Active ads over time" with the history: tabs Ads / Reach, last measurement, first and last check. */
  function graficoHistorico(r, s){
    const a = EV.anuncios(s), alc = EV.alcance(s), fim = terminadas.get(linkDe(r));
    if(!a.pontos.length) return "";
    /* the method is only known with migration 0040, and only about Meta counts: otherwise no point is marked */
    if(!historicoComMetodo || a.fonte !== "meta") a.pontos.forEach(p => { delete p.antigo; });
    const antigos = a.pontos.some(p => p.antigo);
    const doDia = new Map(s.map(x => [x.dia, x])), g = a.fonte === "google", nome = g ? "Google ads" : "ads";
    const dica = d => { const x = doDia.get(d) || {}, v = g ? x.google : x.meta, p = [diaMes(d)];
      if(v != null) p.push(`${fmt(v)} ${nome}`); if(!g && x.google != null) p.push(`${fmt(x.google)} Google ads`); if(x.alcance != null) p.push(`reach ${compacto(x.alcance)}`);
      return p.join(" · "); };
    const u = a.pontos.at(-1), ua = alc.at(-1);
    const tab = (k, t, on) => `<button type="button" role="tab" class="cp-tab" aria-selected="${on}" data-gtab="${k}">${t}</button>`;
    return `<section class="cp-sec cp-chart cp-o-chart" data-hist>
      <div class="cp-chart-top"><h2 class="cp-lbl">Active ads over time</h2><div class="cp-tabs" role="tablist" aria-label="What the chart shows">${tab("ads", "Ads", true)}${tab("reach", "Reach", false)}</div></div>
      <div data-gpainel="ads"><div class="cp-chart-h"><b>${fmt(u.valor)}<small>${nome} on ${esc(diaMes(u.dia))}</small></b></div>
        ${painelGrafico(a.pontos, a.segunda, dica)}${g ? '<p class="cp-chart-n">Google ads (weekly check)</p>' : a.segunda.length ? '<p class="cp-chart-n"><i></i>Dashed line: Google ads (weekly check)</p>' : ""}${antigos ? `<p class="cp-chart-n cp-chart-old"><i class="cp-oco"></i>Hollow dots: ${esc(EV.NOTA_ANTIGO.charAt(0).toLowerCase() + EV.NOTA_ANTIGO.slice(1))}</p>` : ""}</div>
      <div data-gpainel="reach" hidden>${alc.length >= 2 ? `<div class="cp-chart-h"><b>${compacto(ua.valor)}<small>reach on ${esc(diaMes(ua.dia))}</small></b></div>${painelGrafico(alc, [], dica)}` : `<p class="cp-chart-vazio">${esc(EV.razaoSemAlcance(r))}</p>`}</div>
      <div class="cp-chart-x"><span>First seen ${esc(diaMes(s[0].dia))} · ${s.length} ${s.length === 1 ? "check" : "checks"} · last check ${esc(diaMes(s.at(-1).dia))}</span>${fim ? `<span class="cp-chart-fim">Stopped advertising on ${esc(diaMes(fim))}</span>` : ""}</div></section>`;
  }
  /* Tooltip of the nearest dot: mouse over, and tap or drag on the phone (the page still scrolls up and down). */
  function ligarGrafico(sec){
    sec.querySelectorAll("[data-grafico]").forEach(ch => {
      const dots = [...ch.querySelectorAll(".cp-dot")], l = ch.querySelector(".cp-ch-l"), t = ch.querySelector(".cp-ch-t");
      if(!dots.length) return;
      const esconder = () => { l.hidden = true; t.hidden = true; dots.forEach(d => d.classList.remove("on")); };
      const mostrar = e => {
        const b = ch.getBoundingClientRect(); if(!b.width) return;
        const x = (e.clientX - b.left) / b.width * 100;
        let m = dots[0]; for(const d of dots) if(Math.abs(Number(d.dataset.x) - x) < Math.abs(Number(m.dataset.x) - x)) m = d;
        dots.forEach(d => d.classList.toggle("on", d === m));
        const px = Number(m.dataset.x);
        l.style.left = px + "%"; l.hidden = false;
        t.textContent = m.dataset.t; t.style.left = px + "%"; t.dataset.lado = px < 22 ? "e" : px > 78 ? "d" : "c"; t.hidden = false;
      };
      ch.addEventListener("pointermove", mostrar); ch.addEventListener("pointerdown", mostrar);
      ch.addEventListener("pointerleave", e => { if(e.pointerType === "mouse") esconder(); });
    });
  }
  /* The collection page shows the chart above at once and swaps it for the one with the history when there is any.
     A collection in colecao_terminada is shown as no longer advertising, with the day it stopped. */
  async function carregarGraficoPagina(id, r){
    if(!EV) return;
    await carregarHistorico();
    if(colAtual !== id) return;   // the member already left this page
    const lk = linkDe(r), fim = terminadas.get(lk), grid = document.querySelector("#colBox .cp-grid"); if(!grid) return;
    if(fim && r.terminada_em !== fim) Object.assign(r, { ainda_a_anunciar: false, terminada_em: fim });
    atualizarTopo(r);   // with the history: the trend badge and the day of the last measurement
    const s = serieDe(lk), html = s && s.length ? graficoHistorico(r, s) : ""; if(!html) return;
    const velho = grid.querySelector(".cp-chart"); if(velho) velho.outerHTML = html; else grid.insertAdjacentHTML("afterbegin", html);
    ligarGrafico(grid.querySelector(".cp-chart"));
  }
  /* The day of the collection's most recent measurement, so the card and the chart never show two different days:
     the last point of the chart with the history; without history, the days it was in a list with its ads counted
     (the points of the first chart); and the approved archive's last check. The latest of them. */
  const ultimaMedicao = r => {
    const s = serieDe(linkDe(r)), p = s && s.length ? EV.anuncios(s).pontos.at(-1) : null, dias = [r.ultima_verificacao, p && p.dia];
    if(!p) for(const x of linhasDa(String(r.id_curto || "").toUpperCase())) if(x.anuncios_ativos != null && Number.isFinite(Number(x.anuncios_ativos))) dias.push(x.dia);
    return dias.map(d => String(d || "").slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1) || "";
  };
  /* The line under the title: status · ads still running (when the approved archive checked it) · niche · best
     market. The trend badge is next to the title (seloTitulo). */
  function metaLinha(r){
    const sm = scoreMercado(r), parou = r.ainda_a_anunciar === false;
    const anuncia = parouSelo(r) ? "" : parou ? ponto("off", "No longer advertising", r.terminada_em ? `Stopped advertising on ${diaMes(r.terminada_em)}` : "") : r.ainda_a_anunciar === true ? ponto("ok", "Still active") : "";
    return `<p class="cp-meta">${[ehProduto(r) ? ETIQUETA_PRODUTO : "", ponto(aprovada(r) ? "ok" : "obs", rotulo(r, "Observing")), anuncia, nicho(r.nicho) ? `<span>${esc(nicho(r.nicho))}</span>` : "", sm.mk ? `<span>Best market ${esc(pais(sm.mk))}</span>` : "", chipOrc(r)].filter(Boolean).join("")}</p>`;
  }
  /* One row of numbers: Score · ads · Days running · EU reach · Store prices · Demand. A number without data has no cell. */
  function faixa(r){
    const [adsL, adsV, adsT] = kpiAds(r), precos = faixaPrecos(r), c = [];
    const cel = (nome, v, extra, dica) => c.push(`<div${dica ? ` title="${esc(dica)}"` : ""}><dt>${nome}</dt><dd>${v}${extra ? `<small>${extra}</small>` : ""}</dd></div>`);
    const parou = r.ainda_a_anunciar === false, n = parou ? r.dias_ativo : (diasAgora(r) ?? r.dias_ativo), nt = Number(r.trends_total) > 0;
    const prod = ehProduto(r), dp = prod ? diasSabidos(r) : null;   // a product: only what was measured (a 0 is left out)
    if(temScore(r)) cel("Score", score(r.score), "/ 10");
    if(prod ? adsSabidos(r) : adsV !== "—") cel(adsL, adsV, "", adsT);
    if(prod){ if(dp != null) cel("Days running", fmt(dp)); }
    else if(n != null && n !== "" && Number.isFinite(Number(n))) cel("Days running", fmt(n), parou ? "when sent" : "");
    if(Number(r.alcance_eu) > 0) cel("EU reach", fmt(r.alcance_eu), "", "People reached by its Meta ads in the EU");
    if(precos) cel(prod ? "Price" : "Store prices", esc(precos));
    if(r.trends_validados != null) cel("Demand", nt ? `${esc(r.trends_validados)} / ${esc(r.trends_total)}` : esc(r.trends_validados), nt || Number(r.trends_validados) !== 1 ? "markets" : "market", "Markets where search demand was confirmed");
    return `<dl class="nums cp-nums"${c.length ? "" : " hidden"}>${c.join("")}</dl>`;
  }
  /* Key dates, as a plain list; a date that is not known has no row. */
  function datas(r){
    const l = [], li = (n, v) => { if(v) l.push(`<div><dt>${n}</dt><dd>${esc(v)}</dd></div>`); };
    li("Added to the list", dia(r.entrou_em)); li("Confirmed", dia(r.data_confirmacao)); li("Advertising since", dia(r.data_inicio));
    if(r.ainda_a_anunciar === false) li("Stopped advertising", dia(r.terminada_em));
    li("Last check", dia(ultimaMedicao(r)));
    return `<section class="cp-sec cp-o-dates"${l.length ? "" : " hidden"}><h2 class="cp-lbl">Key dates</h2><dl class="cp-dates">${l.join("")}</dl></section>`;
  }
  const analise = r => { const u = ultimaMedicao(r); return [r.entrou_em ? `Analysis ${esc(dia(r.entrou_em))}` : "", u ? `last check ${esc(diaMes(u))}` : ""].filter(Boolean).join(" · "); };
  function atualizarTopo(r){
    const troca = (sel, html) => { const el = document.querySelector("#colBox " + sel); if(el) el.outerHTML = html; };
    troca(".cp-meta", metaLinha(r)); troca(".cp-trend", seloTitulo(r)); troca(".cp-sinais", sinaisPagina(r)); troca(".cp-nums", faixa(r)); troca(".cp-o-dates", datas(r));
    const d = document.querySelector("#colBox .cp-why-d"); if(d) d.innerHTML = analise(r);
  }
  /* Tabs of the page. A tab stays out of the page until its data exists, and the row of tabs only shows when there
     are two or more (set the third value to true when a tab is always ready). "Winning ads" is switched on per
     collection, once its ads have loaded (carregarWinningAds). */
  const COL_TABS = [["overview", "Overview", true], ["ads", "Winning ads", false], ["store", "This store", false], ["similar", "Similar collections", false]];
  const abas = () => `<div class="cp-tabsbar" role="tablist" aria-label="Sections of this collection"${COL_TABS.filter(t => t[2]).length < 2 ? " hidden" : ""}>${COL_TABS.map((t, i) => `<button type="button" role="tab" class="cp-ptab" data-ctab="${t[0]}" aria-selected="${i === 0}"${t[2] ? "" : " hidden"}>${t[1]}</button>`).join("")}</div>`;
  function paginaColecao(id){
    const rows = linhasDa(id), box = $("#colBox");
    const voltar = `<a class="cp-back" href="/today" data-voltar>← Back</a>`;
    if(!rows.length){
      document.title = TITULO_PAGINA;
      box.innerHTML = voltar + `<div class="cp-card mt-3"><p class="text-[15px] font-semibold text-ink">${emTeste() ? "This collection is from an earlier list" : "This collection is no longer available"}</p><p class="mt-1 text-[14px] text-ink-2">${emTeste() ? "During the free trial you see the latest list. Earlier collections open when your plan starts." : "It may have been withdrawn after it was sent."}</p></div>`;
      return;
    }
    const r = Object.assign({}, rows[0], { entrou_em: rows.reduce((m, x) => !m || String(x.dia) < m ? String(x.dia) : m, "") });
    /* A product (tipo = 'produto') opens on this same page, by the same /c/<id>: its kit, its photos and its prompts
       (colecao_kit). It takes nothing from the approved archive, which holds collections only. */
    const prod = ehProduto(r);
    const lib = verdes && !prod ? biblioteca().find(x => chave(x) === chave(r)) : null;
    if(lib) Object.assign(r, { data_aprovacao: lib.data_aprovacao, ainda_a_anunciar: lib.ainda_a_anunciar, ultima_verificacao: lib.ultima_verificacao, anuncios_ultima_verificacao: lib.anuncios_ultima_verificacao });
    if(terminadas.has(linkDe(r))) Object.assign(r, { ainda_a_anunciar: false, terminada_em: terminadas.get(linkDe(r)) });
    const lk = prod ? ligacaoProduto(r) : ligacao(r), t = titulo(r), porqueT = porque(r);
    const pagina = /^\d{5,20}$/.test(String(r.meta_page_id || "")) ? String(r.meta_page_id) : "";
    const kit = cls => r.zip_path ? `<button class="${cls}" type="button" data-zip="${esc(r.zip_path)}">Download kit</button>`
      : `<span class="${cls} off">Kit being prepared</span>`;
    document.title = `${t} · ProvenDrop`;
    box.innerHTML = `<div class="cp-page" data-c="${esc(id)}"${prod ? ' data-tipo="produto"' : ""}>${voltar}
      <header class="cp-head">
        <div class="cp-id"><div class="cp-tit"><h1>${esc(t)}</h1>${seloTitulo(r)}</div>${metaLinha(r)}${sinaisPagina(r)}</div>
        <div class="cp-acts">${prod ? "" : `<span class="cp-sv" data-sv-pag="${esc(linkDe(r))}">${botaoGuardar(r, "cc-btn bl")}</span>`}${lk ? `<a class="cc-btn bl" href="${esc(lk.href)}" target="_blank" rel="noopener" data-ev="colecao_aberta">${prod ? "Open product page" : "Open store collection"} ${SETA}</a>` : ""}${pagina ? `<a class="cc-btn bl" href="${esc(ADLIB(pagina))}" target="_blank" rel="noopener noreferrer" data-ev="anuncios_abertos">See their ads ${SETA}</a>` : ""}${kit("cc-btn bd cp-kit-top")}</div>
      </header>
      ${faixa(r)}
      ${porqueT ? `<p class="cp-whyline cp-o-why"><b>Why it’s working</b><span class="cp-why">${esc(porqueT)}</span>${r.ainda_a_anunciar === false ? ' <span class="cp-why-s">The store has stopped advertising since then.</span>' : ""}<span class="cp-why-d">${analise(r)}</span></p>` : ""}
      ${abas()}
      <div class="cp-cols" role="tabpanel" data-cpainel="overview">
        <div class="cp-left"><section class="cp-galeria" id="colGaleria"></section>${prod ? '<section class="cp-sec cp-pr" id="colPrompts" hidden></section>' : ""}</div>
        <div class="cp-grid">${graficoAnuncios(rows, r)}<p class="cp-wa-line" data-wa-resumo hidden></p>${tabelaMercados(r)}${datas(r)}</div>
      </div>
      <section class="cp-wa" role="tabpanel" data-cpainel="ads" hidden></section>
      <div class="cp-mobkit">${kit("cp-kit")}</div></div>`;
    galeria(r, null);
    carregarKitPagina(id, r);
    carregarGraficoPagina(id, r);
    if(!prod) carregarWinningAds(id, r, rows);
  }
  /* ── winning ads (2026-12-06; migration 0035) ──────── */
  /* Up to three Meta ads of the collection that have been running the longest (colecao_winning_ads: one row per
     collection, written by the research routine). We never show the store's creative: only the format, how long it
     has run, its reach, our own one-line description of the hook and the offer, and a link to the ad in Meta's Ad
     Library. The "Winning ads" tab and the line under the chart only exist on a collection that has them; while the
     table is empty, or does not exist yet, the page is exactly as before. */
  const WA_FORMATO = { video: "Video", image: "Image", carousel: "Carousel" }, WA_DIA = /^\d{4}-\d{2}-\d{2}$/;
  const AD_UM = id => `https://www.facebook.com/ads/library/?id=${encodeURIComponent(id)}`;
  const nDias = n => `${fmt(n)} ${n === 1 ? "day" : "days"}`;
  /* The newest row of the collection → { ads (oldest first, at most 3), visto (latest day seen) }, or null without
     a valid ad. An ad without a numeric id or a start day is left out. One without a known format or without a hook
     stays: the page leaves out what is missing (never an empty label, never "null"). */
  const waTexto = v => { const t = String(v ?? "").trim(); return /^(null|undefined|none|~)?$/i.test(t) ? "" : t; };
  function winningAdsDe(linhas){
    const l = (linhas || []).filter(x => x && Array.isArray(x.ads)).sort((a, b) => String(b.visto_em || "").localeCompare(String(a.visto_em || "")))[0];
    if(!l) return null;
    const ads = l.ads.filter(a => a && /^\d{5,25}$/.test(String(a.id ?? "")) && WA_DIA.test(String(a.inicio || "")))
      .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio))).slice(0, 3);
    if(!ads.length) return null;
    return { ads, visto: [l.visto_em, ...ads.map(a => a.visto_em)].map(d => String(d || "").slice(0, 10)).filter(d => WA_DIA.test(d)).sort().at(-1) || "" };
  }
  /* "running N days" counts up to today (Lisbon). On a collection that stopped advertising the ad may be gone, so it
     is "ran N days", counted up to the last day we saw it. */
  function tempoAd(a, w, parou){
    const fim = parou ? [a.visto_em, w.visto].map(d => String(d || "").slice(0, 10)).find(d => WA_DIA.test(d)) : hojeLisboa();
    const n = fim ? Math.max(0, diasEntre(a.inicio, fim)) : null;
    return n == null || !Number.isFinite(n) ? "" : `${parou ? "ran" : "running"} ${nDias(n)}`;
  }
  const alcanceAd = a => Number(a.alcance_eu) > 0 ? `${compacto(Number(a.alcance_eu))} reached` : "reach n/a";   // never "0 reached"
  function painelWinningAds(w, parou){
    return `<h2 class="cp-lbl">Winning ads</h2><p class="cp-wa-sub">This collection’s longest-lived Meta ads. Hook and offer are our own description, not the ad’s text.</p>
      <ul class="wa">${w.ads.map(a => `<li><p class="wa-m">${[WA_FORMATO[a.formato], tempoAd(a, w, parou), alcanceAd(a)].filter(Boolean).join(" · ")}</p>
        <div class="wa-d">${waTexto(a.gancho) ? `<p><b>Hook:</b> ${esc(waTexto(a.gancho))}</p>` : ""}${waTexto(a.oferta) ? `<p><b>Offer:</b> ${esc(waTexto(a.oferta))}</p>` : ""}</div>
        <a class="wa-a" href="${esc(AD_UM(a.id))}" target="_blank" rel="noopener noreferrer" data-ev="winning_ad_aberto">View ad <span aria-hidden="true">↗</span></a></li>`).join("")}</ul>
      ${w.visto ? `<p class="wa-asof">As of ${esc(diaMes(w.visto))}</p>` : ""}`;
  }
  const waLidos = new Map();   // one request per collection and visit
  async function carregarWinningAds(id, r, rows){
    if(!sb) return;
    const links = [...new Set(rows.map(linkDe).filter(Boolean))]; if(!links.length) return;
    if(!waLidos.has(id)) waLidos.set(id, (async () => {
      try { const { data, error } = await sb.from("colecao_winning_ads").select("link_colecao,ads,visto_em").in("link_colecao", links); return error ? null : winningAdsDe(data); }
      catch { return null; /* table not there yet (before 0035) or network: same as no winning ads */ }
    })());
    const w = await waLidos.get(id); if(!w) return;
    await carregarHistorico();   // to know whether the collection stopped advertising
    const pg = document.querySelector("#colBox .cp-page");
    if(colAtual !== id || !pg || pg.dataset.c !== id) return;   // the member already left this page
    const parou = terminadas.has(linkDe(r)) || r.ainda_a_anunciar === false, n = w.ads.length, t = tempoAd(w.ads[0], w, parou);
    const painel = pg.querySelector('[data-cpainel="ads"]'), resumo = pg.querySelector("[data-wa-resumo]"), aba = pg.querySelector('[data-ctab="ads"]'), barra = pg.querySelector(".cp-tabsbar");
    if(!painel || !resumo || !aba || !barra) return;
    painel.innerHTML = painelWinningAds(w, parou);
    resumo.innerHTML = `${n} winning ${n === 1 ? "ad" : "ads"}${t ? ` · ${n > 1 ? "oldest " : ""}${t}` : ""} <span aria-hidden="true">→</span> <button type="button" class="wa-ver" data-wa-ver>See winning ads</button>`;
    resumo.hidden = false; aba.hidden = false; barra.hidden = false;
  }
  /* Gallery: one large photo and up to five thumbnails ("+N" opens the rest in the viewer). */
  const MINIATURAS = 5;
  let colFoto = 0;
  function galeria(r, fotos){
    const g = $("#colGaleria"); if(!g) return;
    colFotos = (fotos && fotos.length ? fotos : [r.imagem_url]).map(fotoOk).filter(Boolean); colFoto = 0;
    if(!colFotos.length){ g.hidden = true; g.innerHTML = ""; return; }
    g.hidden = false;
    const n = colFotos.length, extra = n > MINIATURAS + 1 ? n - MINIATURAS : 0, mostra = extra ? MINIATURAS : n;
    g.innerHTML = `<button class="cp-big" type="button" data-zoom="0" aria-label="Enlarge the photo"><img src="${esc(colFotos[0])}" alt="" decoding="async" data-foto></button>
      ${n > 1 ? `<div class="cp-strip">${colFotos.slice(0, mostra).map((u, i) => `<button type="button" data-thumb="${i}"${i === 0 ? ' aria-current="true"' : ""} aria-label="Show photo ${i + 1} of ${n}"><img src="${esc(u)}" alt="" loading="lazy" decoding="async" data-foto></button>`).join("")}${extra ? `<button type="button" class="cp-more" data-zoom="${MINIATURAS}" aria-label="See the other ${extra} photos">+${extra}</button>` : ""}</div>` : ""}
      ${!fotos && emTeste() ? '<p class="cp-gal-n">All reference photos are in the kit</p>' : ""}`;
  }
  function mostrarFoto(i){
    const g = $("#colGaleria"), big = g?.querySelector(".cp-big"); if(!big || !colFotos[i]) return;
    colFoto = i; big.dataset.zoom = String(i); big.querySelector("img")?.remove();
    big.insertAdjacentHTML("afterbegin", `<img src="${esc(colFotos[i])}" alt="" decoding="async" data-foto>`);
    g.querySelectorAll("[data-thumb]").forEach(b => { if(Number(b.dataset.thumb) === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  }
  /* All reference photos of the collection (colecao_kit, migration 0024), for members whose plan is running; in the
     free trial they stay in the kit. The prompts are in the kit too: the page no longer shows them (2026-12-05). */
  /* A product page also shows its two prompts (2026-12-23), from the same row of colecao_kit: Creative and Video in
     tabs, one Copy button. Without prompts the section stays out of the page. In the free trial the database does not
     serve colecao_kit: a line says they are in the kit. */
  function blocoPrompts(pc, pv){
    const lista = [["Creative", pc], ["Video", pv]].filter(x => x[1]);
    const tabs = lista.length > 1 ? `<div class="cp-tabs" role="tablist" aria-label="Prompts">${lista.map((x, i) => `<button type="button" role="tab" class="cp-tab" aria-selected="${i === 0}" data-ptab="${i}">${x[0]}</button>`).join("")}</div>` : `<h2 class="cp-lbl">${lista[0][0]} prompt</h2>`;
    return `<div class="cp-pr-h">${tabs}<button class="cc-btn bl cp-copy" type="button" data-copiar>Copy</button></div>
      ${lista.map((x, i) => `<pre data-ppre="${i}"${i ? " hidden" : ""}>${esc(x[1])}</pre>`).join("")}${lista.some(x => x[1].length > 260) ? '<button class="cp-pr-mais" type="button" data-mais>Show all</button>' : ""}`;
  }
  const copiar = async t => {
    try { await navigator.clipboard.writeText(t); return true; }
    catch { try { const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; } catch { return false; } }
  };
  async function carregarKitPagina(id, r){
    const prod = ehProduto(r), caixa = () => (prod ? $("#colPrompts") : null);
    if(emTeste()){ const b = caixa(); if(b){ b.innerHTML = '<h2 class="cp-lbl">Prompts</h2><p class="cp-gal-n">During the free trial the prompts and all reference photos are in the kit. They show here when your plan starts.</p>'; b.hidden = false; } return; }
    let k = null;
    try { const { data, error } = await sb.from("colecao_kit").select(prod ? "fotos,prompt_criativos,prompt_video" : "fotos").eq("id_curto", id).maybeSingle(); if(!error) k = data; } catch { /* network: keep what is shown */ }
    if(colAtual !== id) return;   // the member already left this page
    if(k && Array.isArray(k.fotos) && k.fotos.length) galeria(r, k.fotos);
    const b = caixa(), pc = String(k?.prompt_criativos || "").trim(), pv = String(k?.prompt_video || "").trim();
    if(b && (pc || pv)){ b.innerHTML = blocoPrompts(pc, pv); b.hidden = false; }
  }
  /* Opens the page. historico: "push" (from a click), "replace" (from a shared link) or false (back/forward). */
  function abrirPagina(id, historico = "push"){
    id = String(id || "").toUpperCase(); if(!C_RE.test(id)) return;
    const url = "/app.html?c=" + id;
    if(historico && location.pathname + location.search !== url) history[historico === "replace" ? "replaceState" : "pushState"]({ c: id }, "", url);
    colAberta = colAberta || historico === "push";
    colAtual = id;
    if(lojaAtual) fecharLoja();
    if(produtoAtual) fecharProduto();
    Object.values(paineis).forEach(s => { $(s).hidden = true; });
    document.querySelectorAll("#tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", "false"));
    $("#tColecao").hidden = false;
    paginaColecao(id);
    /* phones: the fixed "Download kit" bar sits right above the bottom tab bar */
    /* 2026-12-19: the phone menu is now a drawer (menu.js), not a bar at the bottom, so nothing to leave room for */
    $("#colBox").style.setProperty("--cp-tabs", "0px");
    scrollTo({ top: 0 });
    window.pdTrack("pagina_colecao_aberta", { id_curto: id });
  }
  function fecharPagina(){ colAtual = null; $("#tColecao").hidden = true; document.title = TITULO_PAGINA; }
  /* Click anywhere on a card/row except its buttons, links and form fields. */
  const ABRE = ".cc[data-c], .lrow[data-c], #arqBox tr[data-c], .sv-card[data-c]";
  document.addEventListener("click", e => {
    if($("#vApp").hidden) return;
    const el = e.target.closest(ABRE); if(!el || el.closest("#tColecao")) return;
    if(e.target.closest("a, button, input, textarea, select, label, summary")) return;
    if(window.getSelection && String(window.getSelection()).length) return;   // selecting text, not opening
    e.preventDefault(); abrirPagina(el.dataset.c);
  });
  document.addEventListener("keydown", e => { if(e.key !== "Enter" || !e.target.matches?.(ABRE)) return; e.preventDefault(); abrirPagina(e.target.dataset.c); });
  document.addEventListener("click", e => {
    const v = e.target.closest("[data-voltar]");
    if(v){ e.preventDefault(); if(colAberta && history.state && history.state.c){ history.back(); } else { fecharPagina(); go("hoje", "replace"); } return; }
    const cp = e.target.closest("[data-copiar]");
    if(cp){ const t = cp.closest(".cp-pr").querySelector("pre:not([hidden])").textContent; copiar(t).then(okC => { cp.textContent = okC ? "Copied" : "Copy failed"; setTimeout(() => { cp.textContent = "Copy"; }, 2000); }); window.pdTrack("prompt_copiado", { id_curto: colAtual || "" }); return; }
    const pt = e.target.closest("[data-ptab]");
    if(pt){ const p = pt.closest(".cp-pr"); p.querySelectorAll("[data-ptab]").forEach(b => b.setAttribute("aria-selected", String(b === pt))); p.querySelectorAll("[data-ppre]").forEach(x => { x.hidden = x.dataset.ppre !== pt.dataset.ptab; }); return; }
    const pm = e.target.closest(".cp-pr [data-mais]");
    if(pm){ const p = pm.closest(".cp-pr"); p.classList.toggle("aberto"); pm.textContent = p.classList.contains("aberto") ? "Show less" : "Show all"; return; }
    const ct = e.target.closest("[data-ctab]");
    if(ct){ const pg = ct.closest(".cp-page"), k = ct.dataset.ctab; pg.querySelectorAll("[data-ctab]").forEach(b => b.setAttribute("aria-selected", String(b === ct))); pg.querySelectorAll("[data-cpainel]").forEach(x => { x.hidden = x.dataset.cpainel !== k; }); return; }
    const wv = e.target.closest("[data-wa-ver]");
    if(wv){ const aba = wv.closest(".cp-page")?.querySelector('[data-ctab="ads"]'); if(aba && !aba.hidden){ aba.click(); aba.closest(".cp-tabsbar").scrollIntoView({ block: "nearest" }); } return; }
    const gt = e.target.closest("[data-gtab]");
    if(gt){ const sec = gt.closest(".cp-chart"), k = gt.dataset.gtab; sec.querySelectorAll("[data-gtab]").forEach(b => b.setAttribute("aria-selected", String(b === gt))); sec.querySelectorAll("[data-gpainel]").forEach(x => { x.hidden = x.dataset.gpainel !== k; });
      const h = sec.querySelector(".cp-chart-top .cp-lbl"); if(h) h.textContent = k === "reach" ? "Reach over time" : "Active ads over time"; return; }
    const th = e.target.closest("[data-thumb]");
    if(th){ mostrarFoto(Number(th.dataset.thumb)); return; }
    const z = e.target.closest("[data-zoom]");
    if(z){ abrirZoom(Number(z.dataset.zoom)); return; }
    const a = e.target.closest("#tColecao a[data-ev]");
    if(a) window.pdTrack(a.dataset.ev, { id_curto: colAtual || "" });
  });
  /* Photo viewer: every photo full screen, swipe sideways on the phone, arrows and keys on the computer. */
  let zoomAntes = null;
  function abrirZoom(i){
    const z = $("#colZoom"), rail = $("#colZoomRail");
    zoomAntes = document.activeElement;
    rail.innerHTML = colFotos.map((u, k) => `<figure><img src="${esc(u)}" alt="Reference photo ${k + 1} of ${colFotos.length}" decoding="async"></figure>`).join("");
    z.hidden = false; document.documentElement.style.overflow = "hidden";
    rail.scrollTo({ left: i * rail.clientWidth, behavior: "instant" }); zoomN();
    $("#colZoomX").focus();
  }
  const zoomIdx = () => { const rail = $("#colZoomRail"); return Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth)); };
  function zoomN(){ $("#colZoomN").textContent = `${zoomIdx() + 1} / ${colFotos.length}`; }
  function fecharZoom(){ $("#colZoom").hidden = true; document.documentElement.style.overflow = ""; $("#colZoomRail").innerHTML = ""; if(zoomAntes && zoomAntes.focus) zoomAntes.focus(); }
  const zoomIr = d => { const rail = $("#colZoomRail"); rail.scrollTo({ left: Math.max(0, Math.min(colFotos.length - 1, zoomIdx() + d)) * rail.clientWidth, behavior: "smooth" }); };
  $("#colZoomRail").addEventListener("scroll", () => requestAnimationFrame(zoomN), { passive: true });
  $("#colZoomX").addEventListener("click", fecharZoom);
  $("#colZoomPrev").addEventListener("click", () => zoomIr(-1));
  $("#colZoomNext").addEventListener("click", () => zoomIr(1));
  $("#colZoom").addEventListener("click", e => { if(e.target.matches("figure, .cz-rail")) fecharZoom(); });
  document.addEventListener("keydown", e => { if($("#colZoom").hidden) return; if(e.key === "Escape") fecharZoom(); else if(e.key === "ArrowLeft") zoomIr(-1); else if(e.key === "ArrowRight") zoomIr(1); });

  /* ── stores (2026-12-05; migration 0032) ────────────────────────── */
  /* "Stores": per country, the generic stores verified by ProvenDrop with the most active Meta ads (ranking_lojas():
     top 20 of the last measured day (40 are asked, so that 20 are left after hiding the testing ones), the change against the real measurement of about 7 days before, the weekly
     Google count and the store's top collection), and one page per store (app.html?store=<domain>) with its
     description, its ads over time and its top collections. Read-only; RLS decides who reads (as for the lists).
     Before the migration, or on any error, the tab just says there is nothing measured yet.
     2026-12-07 (migration 0042): the ranking goes by the ads running for 14 days or more ("Proven ads"), not by the
     active ads: a store can keep hundreds of new ads on tiny budgets without selling. Each store has a quality,
     "proven" / "testing" / "unknown": the one the routine saved (lojas.qualidade) or, when it is missing, the same
     rule in qualidade.js (window.pdQualidade), for the country on screen. The testing stores are hidden unless the
     member unticks "Hide testing stores" (remembered on this device). A value that was not measured shows "—",
     never 0; the reach of the top ads only exists in the EU. */
  const QL = window.pdQualidade || null;
  const LJ_TESTING_KEY = "pd_lojas_testing";   /* "1": the member chose to see the testing stores too */
  let ljEsconder = (() => { try { return localStorage.getItem(LJ_TESTING_KEY) !== "1"; } catch { return true; } })();
  const TESTING_DICA = "Many new ads with low reach — likely testing, not scaling";
  const TAG_TESTING = `<span class="lj-tag" title="${TESTING_DICA}">Mostly testing</span>`;
  const TAG_PROVEN = '<span class="lj-tag ok" title="Has ads that have been running for 14 days or more">Proven</span>';
  const LJ_PAIS_KEY = "pd_lojas_pais";
  let ljPais = (() => { try { const v = localStorage.getItem(LJ_PAIS_KEY); return MARKETS.includes(v) ? v : MARKETS[0]; } catch { return MARKETS[0]; } })();
  const LJ_TOP = 20, LJ_PEDIR = 40;   /* stores listed · stores asked from the server (room for the hidden testing ones) */
  const ljCache = new Map();   /* country → rows of ranking_lojas (kept for this visit) */
  const ADS_LOJA = (id, cc) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${cc && MARKETS.includes(cc) ? cc : "ALL"}&view_all_page_id=${encodeURIComponent(id)}&search_type=page&media_type=all`;
  const paginaMeta = v => /^\d{5,20}$/.test(String(v || "")) ? String(v) : "";
  const botaoAds = (id, cc, cls) => paginaMeta(id) ? `<a class="${cls}" href="${esc(ADS_LOJA(paginaMeta(id), cc))}" target="_blank" rel="noopener noreferrer" data-lj-ads>See their ads ${SETA}</a>` : "";
  const inteiro = v => { if(v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  /* What the routine measured about the age and the reach of a store's ads. Empty stays empty (shown as "—"). */
  const pctNovos = v => { const n = inteiro(v); return n != null && n >= 0 && n <= 100 ? n : null; };
  const alcanceTop = v => { const n = inteiro(v); return n != null && n > 0 ? n : null; };   /* a reach of 0 is not a measurement */
  const qualidadeLoja = (gravada, d) => QL ? QL.de(gravada, d) : "unknown";
  /* ("3 de 3", "DE") → "3 of 3 ads, Germany": how many of the main ads were measured, and where. */
  const alcanceOnde = (nDeM, cc) => { const p = QL ? QL.partes(nDeM) : null; return [p ? `${p.n} of ${p.m} ${p.m === 1 ? "ad" : "ads"}` : "", pais(cc)].filter(Boolean).join(", "); };
  /* "https://store.com/collections/winter-coats" → "Winter Coats" (the handle, readable). */
  const nomeColecao = link => {
    let h = "";
    try { const u = new URL(String(link)), m = u.pathname.match(/\/collections\/([^/]+)/i); h = decodeURIComponent(m ? m[1] : u.pathname.split("/").filter(Boolean).pop() || ""); } catch { h = ""; }
    h = h.replace(/[-_+]+/g, " ").replace(/\s+/g, " ").trim();
    return h ? h.replace(/(^|\s)(\p{L})/gu, (_, e, c) => e + c.toUpperCase()) : "Collection";
  };
  const nichosTexto = v => (Array.isArray(v) ? v : []).map(nicho).filter(Boolean).join(", ");
  /* The same collection in the member area, when it was sent in a list and is still visible: its id (page ?c=<id>). */
  const normLink = l => String(l || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[?#]/)[0].replace(/\/+$/, "");
  const idNaProvenDrop = link => { const k = normLink(link); if(!k) return ""; const r = feedTodos.find(x => visivel(x) && normLink(x.link_colecao) === k); const id = String(r?.id_curto || "").toUpperCase(); return C_RE.test(id) ? id : ""; };
  /* The store's logo: its own icon, copied by the routine to our public bucket (lojas.logo_url, same rule as the card
     photos: an address anywhere else is ignored). Without one, or when the file fails to load (the image is removed,
     data-foto), the first letter of the domain shows. g: the large one of the store page. */
  const logoLoja = (d, u, g) => { const f = fotoOk(u); return `<span class="lj-logo${g ? " g" : ""}" aria-hidden="true"><i>${esc(String(d).charAt(0).toUpperCase())}</i>${f ? `<img src="${esc(f)}" alt="" loading="lazy" decoding="async" data-foto>` : ""}</span>`; };
  /* Change of the active ads in about 7 days, shown under the number (since 2026-12-07; it had its own column). No
     measurement about 7 days before: nothing is shown. */
  const variacao = v => { const n = inteiro(v), t = ' title="Change against the check of about 7 days before"'; return n == null ? "" : n > 0 ? `<span class="lj-var up"${t}>▲ +${fmt(n)}</span>` : n < 0 ? `<span class="lj-var down"${t}>▼ −${fmt(-n)}</span>` : `<span class="lj-var"${t}>±0</span>`; };
  { const sel = $("#ljPais"); sel.innerHTML = MARKETS.map(c => `<option value="${c}">${esc(pais(c))}</option>`).join(""); sel.value = ljPais;
    sel.addEventListener("change", () => { if(!MARKETS.includes(sel.value)) return; ljPais = sel.value; try { localStorage.setItem(LJ_PAIS_KEY, ljPais); } catch { /* private mode */ } carregarRanking(); }); }
  /* "Hide testing stores": on unless the member turned it off. It only repaints what is already loaded. */
  { const f = $("#ljTesting"); f.checked = ljEsconder;
    f.addEventListener("change", () => { ljEsconder = f.checked; try { localStorage.setItem(LJ_TESTING_KEY, ljEsconder ? "0" : "1"); } catch { /* private mode */ } if(ljCache.has(ljPais)) pintarRanking(ljPais, ljCache.get(ljPais)); }); }
  async function carregarRanking(){
    const cc = ljPais, box = $("#ljBox"); $("#ljPais").value = cc;
    if(!ljCache.has(cc)){
      box.innerHTML = '<div class="empty">Loading…</div>'; $("#ljRodape").hidden = true;
      let rows = null;
      try { const { data, error } = await sb.rpc("ranking_lojas", { p_pais: cc, p_limite: LJ_PEDIR }); if(!error && Array.isArray(data)) rows = data; } catch { /* network: same as nothing measured */ }
      if(rows) ljCache.set(cc, rows);
      if(ljPais !== cc) return;   // another country was chosen meanwhile
      return pintarRanking(cc, rows || []);
    }
    pintarRanking(cc, ljCache.get(cc));
  }
  function pintarRanking(cc, rows){
    const box = $("#ljBox"), rod = $("#ljRodape"), nota = $("#ljEscondidas"), ue = !!QL && QL.eUE(cc);
    $("#ljTesting").checked = ljEsconder;
    rows = rows.filter(r => DOM_RE.test(String(r.dominio || "")));
    if(!rows.length){ box.innerHTML = `<div class="empty">No stores measured in ${esc(pais(cc))} yet.</div>`; rod.hidden = true; nota.hidden = true; return; }
    const dia0 = rows.map(r => String(r.dia || "").slice(0, 10)).filter(Boolean).sort().at(-1);
    rod.textContent = dia0 ? "updated " + diaMes(dia0) : ""; rod.hidden = !dia0;
    const qual = new Map(rows.map(r => [r, qualidadeLoja(r.qualidade, { pais: cc, anuncios_meta: r.anuncios_meta, anuncios_maduros: r.anuncios_maduros, pct_novos_7d: r.pct_novos_7d, alcance_top: r.alcance_top })]));
    /* The server sends up to LJ_PEDIR stores; the list is the first LJ_TOP of them, after the filter. The note counts the
       testing stores that were skipped to get there (the ones ranked above the last store shown). */
    const ultima = (ljEsconder ? rows.filter(r => qual.get(r) !== "testing") : rows).slice(0, LJ_TOP).at(-1);
    const nTesting = ljEsconder ? rows.slice(0, ultima ? rows.indexOf(ultima) : rows.length).filter(r => qual.get(r) === "testing").length : 0;
    nota.textContent = ljEsconder && nTesting ? `${nTesting} testing ${nTesting === 1 ? "store" : "stores"} hidden` : ""; nota.hidden = !nota.textContent;
    if(ljEsconder) rows = rows.filter(r => qual.get(r) !== "testing");
    rows = rows.slice(0, LJ_TOP);
    if(!rows.length){ box.innerHTML = `<div class="empty">Every store measured in ${esc(pais(cc))} is mostly testing new ads. Untick “Hide testing stores” to see ${nTesting === 1 ? "it" : "them"}.</div>`; return; }
    const comGoogle = rows.some(r => inteiro(r.anuncios_google) != null);
    box.innerHTML = `<table class="ljt"><thead><tr><th class="n">#</th><th>Store</th><th class="n q lj-ord" aria-sort="descending" title="Active Meta ads that started 14 or more days ago. The ranking goes by this number.">Proven ads (14d+)</th><th class="n" title="Active Meta ads on the last check and, below, the change against the check of about 7 days before">Active ads</th><th class="n q" title="Share of the active ads that started in the last 7 days">New this week %</th><th class="n q" title="People reached in the EU by the store’s main ads. Reach is only public in the EU.">Top ads reach</th><th>Niche</th><th>Top collection</th>${comGoogle ? '<th class="n">Google ads</th>' : ""}<th><span class="sr-only">Ads library</span></th></tr></thead><tbody>${rows.map((r, i) => {
      const d = String(r.dominio), m = inteiro(r.anuncios_meta), g = inteiro(r.anuncios_google), nt = nichosTexto(r.nichos), ta = inteiro(r.top_colecao_anuncios);
      const ma = inteiro(r.anuncios_maduros), pn = pctNovos(r.pct_novos_7d), at = alcanceTop(r.alcance_top), onde = alcanceOnde(r.alcance_top_n, r.alcance_top_pais);
      const alcance = !ue ? '<td data-l="Top ads reach" class="n" title="Reach is only public in the EU">—</td>'
        : at == null ? '<td data-l="Top ads reach" class="n" title="Not measured yet">—</td>'
        : `<td data-l="Top ads reach" class="n" title="${esc(`${fmt(at)} people reached in the EU by its top ads${onde ? ` (${onde})` : ""}`)}">${compacto(at)}</td>`;
      return `<tr data-loja="${esc(d)}" tabindex="0">
        <td class="n lj-pos">${i + 1}</td>
        <td class="lj-nome"><span class="lj-st">${logoLoja(d, r.logo_url)}<span class="lj-nm"><a href="/app.html?store=${encodeURIComponent(d)}" data-abrir-loja="${esc(d)}">${esc(d)}</a>${qual.get(r) === "testing" ? TAG_TESTING : ""}</span></span></td>
        <td data-l="Proven ads (14d+)" class="n"><b>${ma == null || ma < 0 ? "—" : fmt(ma)}</b></td>
        <td data-l="Active ads" class="n">${m == null ? "—" : fmt(m)}${inteiro(r.variacao_7d) == null ? "" : ` <span class="sub">${variacao(r.variacao_7d)}</span>`}</td>
        <td data-l="New this week %" class="n">${pn == null ? "—" : Math.round(pn) + "%"}</td>
        ${alcance}
        <td data-l="Niche">${nt ? esc(nt) : "—"}</td>
        <td data-l="Top collection">${r.top_colecao ? `<span>${esc(nomeColecao(r.top_colecao))}</span>${ta != null ? `<span class="sub">${fmt(ta)} ${ta === 1 ? "ad" : "ads"}</span>` : ""}` : "—"}</td>
        ${comGoogle ? `<td data-l="Google ads" class="n">${g == null ? "—" : fmt(g)}</td>` : ""}
        <td class="lj-a">${botaoAds(r.meta_page_id, cc, "btn btn-sm")}</td></tr>`; }).join("")}</tbody></table>`;
  }
  /* Opening a store: the name, or anywhere on its row except the buttons (as for a collection). */
  document.addEventListener("click", e => {
    if($("#vApp").hidden) return;
    const a = e.target.closest("[data-abrir-loja]");
    if(a){ if(e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); abrirLoja(a.dataset.abrirLoja); return; }
    const tr = e.target.closest("#ljBox tr[data-loja]");
    if(tr && !e.target.closest("a, button, input, select, label") && !(window.getSelection && String(window.getSelection()).length)){ abrirLoja(tr.dataset.loja); return; }
    const v = e.target.closest("[data-voltar-loja]");
    if(v){ e.preventDefault(); if(lojaAberta && history.state && history.state.store){ history.back(); } else { fecharLoja(); go("lojas", "replace"); } return; }
    const c = e.target.closest("[data-ver-c]");
    if(c){ abrirPagina(c.dataset.verC); return; }
    if(e.target.closest("#lojaBox [data-loja-site]") && lojaAtual){ window.pdTrack("loja_site_aberta", { loja: lojaAtual }); return; }
    if(e.target.closest("#ljBest [data-bs-open]") && lojaAtual){ window.pdTrack("loja_best_seller_aberto", { loja: lojaAtual }); return; }
    const ads = e.target.closest("[data-lj-ads]");
    if(ads) window.pdTrack("loja_anuncios_abertos", { loja: lojaAtual || ads.closest("tr[data-loja]")?.dataset.loja || "" });
  });
  document.addEventListener("keydown", e => { if(e.key !== "Enter" || !e.target.matches?.("#ljBox tr[data-loja]")) return; e.preventDefault(); abrirLoja(e.target.dataset.loja); });

  /* Store page. historico: "push" (from a click), "replace" (from a shared link) or false (back/forward). */
  let lojaAtual = null, lojaAberta = false, lojaDados = null, lojaMercado = "";
  function fecharLoja(){ lojaAtual = null; lojaDados = null; $("#tLoja").hidden = true; document.title = TITULO_PAGINA; }
  const VOLTAR_LOJA = '<a class="cp-back" href="/stores" data-voltar-loja>← Back</a>';
  /* Title of the store page: the domain is a link that opens the store itself. d is the domain already checked by DOM_RE
     (never another field). No space before the arrow: the text of the title stays the domain alone. */
  const tituloLoja = d => `<h1><a class="lj-site" href="https://${esc(d)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(d)} in a new tab" data-loja-site>${esc(d)}${SETA}</a></h1>`;
  async function abrirLoja(d, historico = "push"){
    d = String(d || "").trim().toLowerCase(); if(!DOM_RE.test(d)) return;
    const destino = "/app.html?store=" + encodeURIComponent(d);
    if(historico && location.pathname + location.search !== destino) history[historico === "replace" ? "replaceState" : "pushState"]({ store: d }, "", destino);
    lojaAberta = lojaAberta || historico === "push";
    if(colAtual) fecharPagina();
    if(produtoAtual) fecharProduto();
    lojaAtual = d; lojaDados = null; tabAtual = "lojas";
    Object.values(paineis).forEach(s => { $(s).hidden = true; });
    document.querySelectorAll("#tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === "lojas"));
    $("#tLoja").hidden = false;
    document.title = `${d} · ProvenDrop`;
    $("#lojaBox").innerHTML = `<div class="cp-page">${VOLTAR_LOJA}<header class="cp-head"><div class="cp-id lj-id">${logoLoja(d, "", true)}<div class="min-w-0">${tituloLoja(d)}</div></div></header><div class="cp-card cp-sec"><p class="text-[13.5px] text-ink-3">Loading…</p></div></div>`;
    scrollTo({ top: 0 });
    window.pdTrack("pagina_loja_aberta", { loja: d });
    let loja = null, hist = [], tops = [], best = [], naProd = new Map();
    try {
      const PAG = 1000;
      const [l, t, b] = await Promise.all([
        sb.from("lojas").select("dominio,nichos,meta_page_id,so_google,descricao,logo_url,alcance_top,alcance_top_n,alcance_top_pais,alcance_em,qualidade").eq("dominio", d).maybeSingle(),
        sb.from("loja_top_colecoes").select("ordem,link_colecao,anuncios,desde,visto_em").eq("dominio", d).order("ordem"),
        sb.from("loja_best_sellers").select("pos,handle,titulo,preco,moeda,imagem_url,novo,subiu,visto_em").eq("dominio", d).order("pos")]);
      if(!l.error) loja = l.data; if(!t.error) tops = t.data || [];
      if(loja && !b.error) best = bsLinhas(b.data);
      for(let de = 0; loja && de < 20 * PAG; de += PAG){
        const { data, error } = await sb.from("loja_historico").select("dia,pais,anuncios_meta,anuncios_google,anuncios_maduros,pct_novos_7d").eq("dominio", d).order("dia").order("pais").range(de, de + PAG - 1);
        if(error) break; hist.push(...(data || [])); if(!data || data.length < PAG) break;
      }
    } catch { loja = null; /* network, or the tables are not there yet: the "not available" notice below */ }
    /* "View in Products": the products of the Products tab sold by this store (one request, only when there are
       best-sellers). Any error here just leaves the links out. */
    if(loja && best.length){
      try {
        const { data, error } = await sb.from("produto_lojas").select("id_grupo,link_produto,produtos!inner(estado)").ilike("link_produto", `%${d}/products/%`).in("produtos.estado", PD_ESTADOS);
        if(!error) for(const x of data || []){ const k = bsChave(x?.link_produto); if(k && PROD_OK(x.id_grupo) && !naProd.has(k)) naProd.set(k, x.id_grupo); }
      } catch { /* no links */ }
    }
    if(lojaAtual !== d) return;   // the member already left this page
    if(!loja){ $("#lojaBox").innerHTML = `<div class="cp-page">${VOLTAR_LOJA}<div class="cp-card cp-sec"><p class="text-[15px] font-semibold text-ink">This store is not available</p><p class="mt-1 text-[14px] text-ink-2">It may have left the list of stores we follow.</p></div></div>`; return; }
    lojaDados = { loja, hist, tops, best, naProd };
    /* The chart starts on the country of the ranking when the store was measured there; otherwise on all markets. */
    lojaMercado = hist.some(h => h.pais === ljPais) ? ljPais : "";
    pintarLoja();
  }
  /* Series of the chart: one market, or all of them added up. Only real measurements: a day counts for "All markets"
     only when every market of the store's latest measurement was measured that day (a day with fewer markets would
     draw a drop that never happened). → what evolucao.js gives: { fonte, pontos, segunda }. */
  function serieLoja(hist, cc){
    let s;
    if(cc) s = hist.filter(h => h.pais === cc).map(h => ({ dia: String(h.dia).slice(0, 10), meta: inteiro(h.anuncios_meta), google: inteiro(h.anuncios_google) }));
    else {
      const soma = campo => {
        const porDia = new Map();
        for(const h of hist){ const v = inteiro(h[campo]); if(v == null) continue; const k = String(h.dia).slice(0, 10), o = porDia.get(k) || { v: 0, ps: new Set() }; o.v += v; o.ps.add(h.pais); porDia.set(k, o); }
        const dias = [...porDia.keys()].sort(); if(!dias.length) return new Map();
        const ref = [...porDia.get(dias.at(-1)).ps];
        return new Map(dias.filter(k => ref.every(p => porDia.get(k).ps.has(p))).map(k => [k, porDia.get(k).v]));
      };
      const m = soma("anuncios_meta"), g = soma("anuncios_google");
      s = [...new Set([...m.keys(), ...g.keys()])].map(k => ({ dia: k, meta: m.has(k) ? m.get(k) : null, google: g.has(k) ? g.get(k) : null }));
    }
    s = s.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.dia) && (x.meta != null || x.google != null)).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
    return Object.assign(EV.anuncios(s), { dias: s });
  }
  function graficoLoja(){
    const cc = lojaMercado, onde = cc ? ` in ${pais(cc)}` : "";
    const sel = `<select class="field lj-sel" id="ljMercado" aria-label="Market of the chart"><option value="">All markets</option>${MARKETS.map(c => `<option value="${c}"${c === cc ? " selected" : ""}>${esc(pais(c))}</option>`).join("")}</select>`;
    const topo = `<div class="cp-chart-top"><h2 class="cp-lbl">Active ads over time</h2>${sel}</div>`;
    const a = EV ? serieLoja(lojaDados.hist, cc) : { pontos: [] };
    if(!a.pontos.length) return `<section class="cp-card cp-sec cp-chart" data-hist id="ljGraf">${topo}<p class="cp-chart-vazio">No measurements${esc(onde)} yet.</p></section>`;
    const g = a.fonte === "google", nome = g ? "Google ads" : "ads", doDia = new Map(a.dias.map(x => [x.dia, x])), u = a.pontos.at(-1);
    const dica = k => { const x = doDia.get(k) || {}, v = g ? x.google : x.meta, p = [diaMes(k)]; if(v != null) p.push(`${fmt(v)} ${nome}`); if(!g && x.google != null) p.push(`${fmt(x.google)} Google ads`); return p.join(" · "); };
    return `<section class="cp-card cp-sec cp-chart" data-hist id="ljGraf">${topo}
      <div class="cp-chart-h"><b>${fmt(u.valor)}<small>${nome}${esc(onde)} on ${esc(diaMes(u.dia))}</small></b></div>
      ${painelGrafico(a.pontos, a.segunda, dica)}${g ? '<p class="cp-chart-n">Google ads (weekly check)</p>' : a.segunda.length ? '<p class="cp-chart-n"><i></i>Lighter line: Google ads (weekly check)</p>' : ""}
      <div class="cp-chart-x"><span>First check ${esc(diaMes(a.pontos[0].dia))} · ${a.pontos.length} ${a.pontos.length === 1 ? "check" : "checks"} · last check ${esc(diaMes(u.dia))}</span></div></section>`;
  }
  /* "Is it really scaling?" (2026-12-07): for one market, the ads running for 14 days or more against the active ones,
     the share of new ads, the reach of the store's main ads (one EU country, "N of M ads, <country>") and the label.
     It follows the market of the chart; on "All markets" it shows the store's largest market (a percentage cannot be
     added up across countries). The numbers come from the latest day the age of the ads was measured there. */
  function mercadoPrincipal(hist){
    let dia = "", melhor = null;
    for(const h of hist){ const m = inteiro(h.anuncios_meta), k = String(h.dia).slice(0, 10); if(m == null) continue; if(k > dia){ dia = k; melhor = null; } if(k === dia && (!melhor || m > melhor.m)) melhor = { cc: h.pais, m }; }
    return melhor && MARKETS.includes(melhor.cc) ? melhor.cc : "";
  }
  function escalaLoja(){
    const { loja, hist } = lojaDados, cc = lojaMercado || mercadoPrincipal(hist), linhas = cc ? hist.filter(h => h.pais === cc) : [];
    const idade = linhas.filter(h => inteiro(h.anuncios_maduros) != null || pctNovos(h.pct_novos_7d) != null).at(-1) || null;
    const ult = idade || linhas.filter(h => inteiro(h.anuncios_meta) != null).at(-1) || null;
    const ma = idade ? inteiro(idade.anuncios_maduros) : null, pn = idade ? pctNovos(idade.pct_novos_7d) : null, ativos = ult ? inteiro(ult.anuncios_meta) : null;
    const at = alcanceTop(loja.alcance_top), onde = alcanceOnde(loja.alcance_top_n, loja.alcance_top_pais);
    const q = qualidadeLoja(loja.qualidade, { pais: cc, anuncios_meta: ativos, anuncios_maduros: ma, pct_novos_7d: pn, alcance_top: at });
    const sub = [cc ? esc(pais(cc)) + (lojaMercado ? "" : ", its largest market") : "", idade ? "checked " + esc(diaMes(idade.dia)) : ""].filter(Boolean).join(" · ");
    const cel = (nome, v, extra, dica) => `<div${dica ? ` title="${esc(dica)}"` : ""}><dt>${nome}</dt><dd>${v}${extra ? `<small>${esc(extra)}</small>` : ""}</dd></div>`;
    return `<section class="cp-card cp-sec lj-esc" id="ljEscala">
      <div class="lj-esc-top"><h2 class="cp-lbl">Is it really scaling?</h2>${q === "testing" ? TAG_TESTING : q === "proven" ? TAG_PROVEN : ""}</div>
      ${sub ? `<p class="lj-esc-onde">${sub}</p>` : ""}
      <dl class="nums lj-esc-n">
        ${cel("Proven ads (14d+)", ma == null || ma < 0 ? "—" : fmt(ma), ma == null || ativos == null ? "" : `of ${fmt(ativos)} active ${ativos === 1 ? "ad" : "ads"}`, "Active Meta ads that started 14 or more days ago")}
        ${cel("New this week", pn == null ? "—" : Math.round(pn) + "%", pn == null ? "" : "of the active ads", "Share of the active ads that started in the last 7 days")}
        ${cel("Top ads reach", at == null ? "—" : compacto(at), at == null ? "" : onde, at == null ? "Reach is only public in the EU" : `${fmt(at)} people reached in the EU by its top ads${loja.alcance_em ? " · checked " + diaMes(loja.alcance_em) : ""}`)}
      </dl>${ma == null && pn == null && at == null ? '<p class="lj-esc-vazio">Not measured yet.</p>' : ""}</section>`;
  }
  /* Best-sellers (2026-12-12; migration 0046): the top 10 the store itself shows when its catalogue is sorted by best
     selling, checked once a week. Only the product's title (or its handle), photo from our bucket, price and the link to
     the store's own product page. What was not collected is left out: no title → the handle made readable, no photo →
     a plain square, no price → nothing. No rows: no section. */
  const bsHandle = v => { const h = String(v ?? "").trim(); return h && h.length <= 300 && !/[\s\/?#"'<>\\\u0000-\u001f\u007f]/.test(h) ? h : ""; };
  const bsLinhas = rows => { const vistos = new Set();
    return (Array.isArray(rows) ? rows : []).map(r => ({ r, pos: inteiro(r?.pos), handle: bsHandle(r?.handle) }))
      .filter(x => x.handle && x.pos >= 1 && x.pos <= 10 && !vistos.has(x.pos) && vistos.add(x.pos))
      .sort((a, b) => a.pos - b.pos).map(x => Object.assign({}, x.r, { pos: x.pos, handle: x.handle })); };
  const bsLink = (d, h) => `https://${d}/products/${encodeURIComponent(h)}`;
  /* The key that says two product addresses are the same: host without "www." and the path without the final slash. */
  const bsChave = u => { try { const x = new URL(String(u || "")); if(x.protocol !== "https:") return ""; return x.hostname.toLowerCase().replace(/^www\./, "") + x.pathname.replace(/\/+$/, ""); } catch { return ""; } };
  const bsTitulo = b => { const t = String(b.titulo || "").replace(/\s+/g, " ").trim(); if(t) return t;
    let h = b.handle; try { h = decodeURIComponent(h); } catch { /* as it is */ }
    h = h.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim(); return h ? h.charAt(0).toUpperCase() + h.slice(1) : b.handle; };
  /* "€18.00": always two decimals; EUR, USD and GBP show their symbol, another currency its code, none: the number alone. */
  const bsPreco = b => { const n = pdNum(b.preco); if(n == null || n <= 0) return "";
    return pdSimbolo(b.moeda) + new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n); };
  function bestSellersLoja(){
    const { best, naProd } = lojaDados, d = lojaAtual; if(!best || !best.length) return "";
    const visto = best.map(b => String(b.visto_em || "").slice(0, 10)).filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v)).sort().at(-1), quando = visto ? diaMes(visto) : "";
    const itens = best.map(b => {
      const lk = bsLink(d, b.handle), t = bsTitulo(b), pr = bsPreco(b), sub = inteiro(b.subiu), id = naProd.get(bsChave(lk));
      const tags = (b.novo === true ? '<span class="bs-novo">🆕 New in top 10</span>' : "") + (sub > 0 ? `<span class="bs-up" title="Up ${fmt(sub)} ${sub === 1 ? "place" : "places"} since the last check">↑${fmt(sub)}</span>` : "");
      return `<li class="bs" data-bs="${b.pos}">
        <a class="bs-foto" href="${esc(lk)}" target="_blank" rel="noopener nofollow" tabindex="-1" aria-hidden="true" data-bs-open>${imagem(b)}</a><span class="bs-pos" aria-label="Position ${b.pos}">${b.pos}</span>
        <div class="bs-body"><a class="bs-t" href="${esc(lk)}" target="_blank" rel="noopener nofollow" data-bs-open>${esc(t)}</a>${pr ? `<p class="bs-preco">${esc(pr)}</p>` : ""}${tags ? `<p class="bs-tags">${tags}</p>` : ""}${id ? `<a class="bs-pd" href="${esc(pdEndereco(id))}" data-abrir-produto="${esc(id)}">View in Products</a>` : ""}</div></li>`; }).join("");
    return `<section class="cp-card cp-sec lj-best" id="ljBest"><div class="lj-best-top"><h2 class="cp-lbl">Best-sellers</h2><p class="lj-best-sub">Store ranking${quando ? ` · checked ${esc(quando)}` : ""}</p></div><ol class="lj-bs">${itens}</ol></section>`;
  }
  function pintarLoja(){
    if(!lojaAtual || !lojaDados) return;
    const { loja, tops } = lojaDados, d = lojaAtual, nt = nichosTexto(loja.nichos), desc = String(loja.descricao || "").trim();
    const lista = tops.filter(t => url(t.link_colecao)).slice(0, 5).map(t => {
      const n = inteiro(t.anuncios), id = idNaProvenDrop(t.link_colecao);
      return `<li><div class="lj-top-t"><b>${esc(nomeColecao(t.link_colecao))}</b><span>${[n != null ? `${fmt(n)} ${n === 1 ? "ad" : "ads"}` : "", t.desde ? `since ${esc(diaMes(t.desde))}` : ""].filter(Boolean).join(" · ")}</span></div>
        <div class="lj-top-a"><a class="btn btn-sm" href="${esc(url(t.link_colecao))}" target="_blank" rel="noopener noreferrer" data-lj-col>Open store collection ${SETA}</a>${id ? `<button class="btn btn-sm lj-pd" type="button" data-ver-c="${esc(id)}">View in ProvenDrop</button>` : ""}</div></li>`; }).join("");
    $("#lojaBox").innerHTML = `<div class="cp-page" data-loja-pag="${esc(d)}">${VOLTAR_LOJA}
      <header class="cp-head">
        <div class="cp-id lj-id">${logoLoja(d, loja.logo_url, true)}<div class="min-w-0">${tituloLoja(d)}${nt ? `<p class="cp-meta"><span>${esc(nt)}</span></p>` : ""}${desc ? `<p class="lj-desc">${esc(desc)}</p>` : ""}</div></div>
        <div class="cp-acts" id="ljAds">${botaoAds(loja.meta_page_id, lojaMercado, "btn")}</div>
      </header>
      ${escalaLoja()}
      <div class="lj-cols">${graficoLoja()}
        <section class="cp-card cp-sec" id="ljTops"><h2 class="cp-lbl">Top collections</h2>${lista ? `<ol class="lj-tops">${lista}</ol>` : '<p class="text-[13.5px] text-ink-2">No collections measured for this store yet.</p>'}</section>
      </div>${bestSellersLoja()}</div>`;
    ligarGrafico($("#ljGraf"));
  }
  /* Another market: only the chart, "Is it really scaling?" and the "See their ads" link change. */
  document.addEventListener("change", e => {
    if(e.target.id !== "ljMercado" || !lojaDados) return;
    lojaMercado = MARKETS.includes(e.target.value) ? e.target.value : "";
    $("#ljGraf").outerHTML = graficoLoja(); ligarGrafico($("#ljGraf"));
    $("#ljEscala").outerHTML = escalaLoja();
    $("#ljAds").innerHTML = botaoAds(lojaDados.loja.meta_page_id, lojaMercado, "btn");
    $("#ljMercado").focus();
  });

  /* ── trending (2026-12-06; migrations 0036 and 0037) ────────────── */
  /* "Trending": per country, the keywords the routine measures (trending_keywords: change of Google searches in 30
     days, Meta ads mentioning it, stores we track, peak month, rising searches, linked collections) and, for the chosen
     one, its weekly series (trending_series: Google Trends 0-100 and Meta ads). Read-only; RLS decides who reads (as for
     the lists). Before the migration, or on any error, the tab says there is nothing measured yet. A missing value is
     shown as "—" (or left out), never as 0. Light on purpose: one list, one line of facts, one chart, three lines. */
  const TR_PAIS_KEY = "pd_trending_pais";
  let trPais = (() => { try { const v = localStorage.getItem(TR_PAIS_KEY); return MARKETS.includes(v) ? v : MARKETS[0]; } catch { return MARKETS[0]; } })();
  const trCache = new Map();      /* country → rows of trending_keywords (kept for this visit) */
  const trSerieCache = new Map(); /* "CC|keyword" → rows of trending_series */
  let trSel = null, trNicho = "", trFalhou = null;
  const TR_ERRO = "The keywords could not be loaded right now.";   /* same wording as Today and the Library */
  const TR_NICHOS = [["", "All"], ["Roupa Feminina", "Women"], ["Roupa Masculina", "Men"], ["House Decor", "Home"]];
  const MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  /* Search key: lower case, no accents, the letters NFD does not split folded by hand (ø, æ, œ, ß, ł, đ), single spaces.
     "panier a linge" finds "Panier à linge"; "strikket troje" finds "Strikket trøje". Same rule as publicar_plataforma.py. */
  const DOBRA = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d" };
  const dobrar = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[øæœßłđ]/g, c => DOBRA[c]).replace(/\s+/g, " ").trim();
  const trNome = r => String(r.keyword_en || "").trim() || String(r.keyword || "").trim();
  const numero = v => { if(v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const pct = v => { const n = numero(v); if(n == null) return "—"; const k = Math.round(n); return k > 0 ? `+${fmt(k)}%` : k < 0 ? `−${fmt(-k)}%` : "0%"; };
  const trD30 = v => { const n = numero(v), k = n == null ? null : Math.round(n); return k == null ? '<span class="tr-d">—</span>' : k > 0 ? `<span class="tr-d up">▲ ${pct(k)}</span>` : k < 0 ? `<span class="tr-d down">▼ ${pct(k)}</span>` : '<span class="tr-d">0%</span>'; };
  const trLista = v => (Array.isArray(v) ? v : []).map(s => String(s ?? "").trim()).filter(Boolean);
  const mesData = s => Date.parse(String(s).slice(0, 10) + "T12:00:00Z");
  const MESES_LONGOS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* Google searches a month (volume_mensal, migration 0037): "~880", "~1.2k", "~12k", "~1.2M". Empty → null (nothing shown). */
  const trVolume = v => { const n = numero(v); if(n == null || n < 0) return null; const r = Math.round(n);
    if(r < 1000) return `~${r}`;
    if(r < 1e4){ const k = Math.round(r / 100) / 10; if(k < 10) return `~${k.toFixed(1)}k`; }   // 9 960 rounds to 10k: next line
    if(r < 1e6){ const k = Math.round(r / 1000); if(k < 1000) return `~${k}k`; }                   // 999 600 rounds to 1000k: millions
    const m = r / 1e6; return m < 9.95 ? `~${m.toFixed(1)}M` : `~${Math.round(m)}M`; };
  const hojeISO = (dias = 0) => { const d = new Date(); d.setDate(d.getDate() + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const TR_COLS = "pais,keyword,keyword_en,nicho,d30,pico_mes,related,anuncios_meta,lojas_seguidas,colecoes,atualizado_em";
  const TR_COLS_0037 = ",volume_mensal,proximo_pico,subida_esperada";
  { const sel = $("#trPais"); sel.innerHTML = MARKETS.map(c => `<option value="${c}">${esc(pais(c))}</option>`).join(""); sel.value = trPais;
    sel.addEventListener("change", () => { if(!MARKETS.includes(sel.value)) return; trPais = sel.value; trSel = null; try { localStorage.setItem(TR_PAIS_KEY, trPais); } catch { /* private mode */ } carregarTrending(); });
    $("#trNichos").innerHTML = TR_NICHOS.map(([v, l]) => `<button type="button" data-tr-nicho="${esc(v)}" aria-pressed="${v === trNicho}">${esc(l)}</button>`).join("");
    $("#trNichos").addEventListener("click", e => { const b = e.target.closest("[data-tr-nicho]"); if(!b) return; trNicho = b.dataset.trNicho; $("#trNichos").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); pintarTrending(); });
    $("#trBusca").addEventListener("input", () => pintarTrending()); }
  /* The country the tab opens on (2026-12-06): the one chosen before (kept in this browser), else the member's market
     (subscritores.paises), else the first of MARKETS, each only if it has keywords. Read once per visit, from the
     all-countries read that "Where else it's hot" uses anyway. If that read fails or comes back empty, the tab stays
     on the usual country. */
  let trInicial = false;
  async function trPaisInicial(){
    let guardado = null; try { guardado = localStorage.getItem(TR_PAIS_KEY); } catch { /* private mode */ }
    const antes = trPais;
    $("#trBox").innerHTML = '<div class="empty">Loading…</div>'; $("#trRodape").hidden = true; $("#trNichos").hidden = true; $("#trProx").hidden = true;
    await carregarTrTodos();
    if(!trTodos || trPais !== antes) return;   // no list of countries, or a country was chosen meanwhile
    const com = new Set(trTodos.map(x => String(x.pais ?? "").trim().toUpperCase()));
    const meus = (Array.isArray(sub?.paises) ? sub.paises : []).map(p => String(p ?? "").trim().toUpperCase());
    const cc = [guardado, ...meus, ...MARKETS].find(p => MARKETS.includes(p) && com.has(p));
    if(cc) trPais = cc;
  }
  async function carregarTrending(){
    if(!trInicial){ trInicial = true; await trPaisInicial(); }
    const cc = trPais, box = $("#trBox"); $("#trPais").value = cc;
    if(!trCache.has(cc)){
      box.innerHTML = '<div class="empty">Loading…</div>'; $("#trRodape").hidden = true; $("#trNichos").hidden = true; $("#trProx").hidden = true;
      let rows = null; trFalhou = null;
      const ler = cols => sb.from("trending_keywords").select(cols).eq("pais", cc).order("d30", { ascending: false, nullsFirst: false }).order("keyword");
      try { let { data, error } = await ler(TR_COLS + TR_COLS_0037);
        /* before migration 0037 the three new columns do not exist (42703): read without them (no Coming up, no volume) */
        if(error && error.code === "42703") ({ data, error } = await ler(TR_COLS));
        if(!error && Array.isArray(data)) rows = data; } catch { /* network: the "could not be loaded" notice below */ }
      /* a failed read (network, RLS, table missing) is not an empty country: say so, and do not keep it (next visit retries) */
      if(!rows) trFalhou = cc;
      if(rows) trCache.set(cc, rows.filter(r => String(r.keyword || "").trim()).sort((a, b) => { const x = numero(a.d30), y = numero(b.d30); return (x == null) - (y == null) || (y ?? 0) - (x ?? 0) || trNome(a).localeCompare(trNome(b)); }));
      if(trPais !== cc) return;   // another country was chosen meanwhile
    }
    pintarTrending();
  }
  /* The list (country, niche, search) and the detail of the chosen keyword. The search looks in every keyword of the
     country (keyword and keyword_en), whatever the niche: "We don't track this keyword yet." is then true. */
  function pintarTrending(){
    const cc = trPais, box = $("#trBox"), rod = $("#trRodape"), rows = trCache.get(cc) || [];
    pintarTrProx(rows);
    if(!trCache.has(cc) && trFalhou === cc){ box.innerHTML = `<div class="empty">${TR_ERRO}</div>`; rod.hidden = true; $("#trNichos").hidden = true; return; }
    if(!rows.length){ box.innerHTML = `<div class="empty">Arrives with the next weekly update.</div>`; rod.hidden = true; $("#trNichos").hidden = true; return; }
    $("#trNichos").hidden = false;
    const termo = dobrar($("#trBusca").value);
    const vis = termo ? rows.filter(r => dobrar(r.keyword).includes(termo) || dobrar(r.keyword_en).includes(termo)) : rows.filter(r => !trNicho || String(r.nicho || "").trim().toLowerCase() === trNicho.toLowerCase());
    if(!vis.some(r => r.keyword === trSel)) trSel = vis.length ? vis[0].keyword : null;
    const listaHtml = vis.length ? vis.map(r => `<button type="button" class="tr-row" data-tr-kw="${esc(r.keyword)}" aria-current="${r.keyword === trSel}"><span>${esc(trNome(r))}</span>${trD30(r.d30)}</button>`).join("")
      : termo ? "" : `<p class="tr-vazio">No keywords in this niche yet.</p>`;
    box.innerHTML = `<div class="tr-grid"><div class="tr-lista" id="trLista"${!vis.length && termo ? " hidden" : ""}>${listaHtml}</div><div class="tr-det" id="trDet" aria-live="polite"></div></div>`;
    const ult = rows.map(r => String(r.atualizado_em || "").slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
    rod.textContent = `${ult ? `Updated ${dia(ult)}. ` : ""}Google searches are relative (0-100). Meta ads include all advertisers.`; rod.hidden = false;
    if(!vis.length && termo){ $("#trDet").innerHTML = `<h2>${esc($("#trBusca").value.trim())}</h2><p class="tr-facts">We don't track this keyword yet.</p>`; return; }
    pintarTrDetalhe();
  }
  /* "Coming up" (migration 0037): up to 5 keywords of the country whose usual peak week (proximo_pico, the Monday of
     that week) has not ended yet: proximo_pico >= today - 6 days, so the peak week in course counts. The nearest first
     (same week: the bigger expected rise first). The month shown is that of the later of proximo_pico and today (a
     peak week that began on 30 November says "December" on 2 December). Every keyword of the country, whatever the
     niche or the search. None → the section is not shown. */
  function pintarTrProx(rows){
    const box = $("#trProx"), hoje = hojeISO(), desde = hojeISO(-6);
    const prox = rows.map(r => ({ r, d: String(r.proximo_pico ?? "").slice(0, 10), s: numero(r.subida_esperada) }))
      .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && x.d >= desde && Number.isFinite(mesData(x.d)))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0) || (a.s == null) - (b.s == null) || (b.s ?? 0) - (a.s ?? 0) || trNome(a.r).localeCompare(trNome(b.r))).slice(0, 5);
    if(!prox.length){ box.hidden = true; box.innerHTML = ""; return; }
    box.innerHTML = `<h2 class="tr-prox-h">Coming up</h2>` + prox.map(({ r, d, s }) => `<button type="button" class="tr-up" data-tr-up="${esc(r.keyword)}"><span class="tr-up-k">${esc(trNome(r))}</span> · Usually peaks in ${MESES_LONGOS[new Date(mesData(d > hoje ? d : hoje)).getUTCMonth()]}${s == null ? "" : ` · ${pct(s)} vs now (last year)`}</button>`).join("");
    box.hidden = false;
  }
  /* Opens a keyword (of this country or another): clears the search and the niche, so the list shows it, and selects it.
     Another country becomes the chosen one (remembered), without reloading the page. */
  function trAbrir(cc, kw){
    if(!MARKETS.includes(cc)) return;
    trSel = kw; trNicho = ""; $("#trBusca").value = "";
    $("#trNichos").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.trNicho === "")));
    if(cc !== trPais){ trPais = cc; try { localStorage.setItem(TR_PAIS_KEY, cc); } catch { /* private mode */ } }
    carregarTrending().then(() => { if(matchMedia("(max-width: 759px)").matches) $("#trDet")?.scrollIntoView({ block: "start", behavior: "smooth" }); });
  }
  $("#trProx").addEventListener("click", e => { const b = e.target.closest("[data-tr-up]"); if(b) trAbrir(trPais, b.dataset.trUp); });
  /* "Where else it's hot": the same keyword_en (folded as in the search) in the other countries. One read of every
     country's keywords (pais, keyword, keyword_en, d30), kept for the visit only when it worked and brought rows: an
     error or an empty answer (no session or no access yet) is not kept and is tried again when the next keyword is
     opened (at most once per opening). Until then the line is simply not shown. */
  let trTodos = null, trTodosP = null, trTodosTentou = "";
  function carregarTrTodos(){
    if(trTodos || trTodosP) return trTodosP;
    trTodosP = (async () => { let rows = null;
      try { const { data, error } = await sb.from("trending_keywords").select("pais,keyword,keyword_en,d30").order("pais").order("keyword").range(0, 999); if(!error && Array.isArray(data) && data.length) rows = data; } catch { /* network: no line */ }
      trTodos = rows; trTodosP = null; if(rows) pintarTrOnde(); })();
    return trTodosP;
  }
  function trOnde(cc, r){
    const k = dobrar(r.keyword_en); if(!k || !trTodos) return "";
    const por = new Map();
    /* two keywords of one country with the same keyword_en: the one with the highest d30 (null last; tie: the first by keyword) */
    for(const x of trTodos){ const p = String(x.pais ?? "").trim().toUpperCase(); if(p === cc || !MARKETS.includes(p) || !String(x.keyword ?? "").trim() || dobrar(x.keyword_en) !== k) continue;
      const a = por.get(p), dx = numero(x.d30), da = a ? numero(a.d30) : null; if(!a || (dx != null && (da == null || dx > da))) por.set(p, x); }
    const ps = MARKETS.filter(p => por.has(p)); if(!ps.length) return "";
    return `<p>Where else it's hot: ${ps.map(p => `<a href="/trending" data-tr-onde="${esc(p)}" data-tr-okw="${esc(por.get(p).keyword)}">${esc(pais(p))}</a> ${pct(por.get(p).d30)}`).join(" · ")}</p>`;
  }
  function pintarTrOnde(){   /* the cross-country read arrived after the detail was painted */
    const slot = $("#trDet .tr-onde"); if(!slot) return;
    const r = (trCache.get(trPais) || []).find(x => x.keyword === trSel); slot.innerHTML = r ? trOnde(trPais, r) : "";
  }
  $("#trBox").addEventListener("click", e => {
    const b = e.target.closest("[data-tr-kw]");
    if(b){ trSel = b.dataset.trKw; $("#trBox").querySelectorAll("[data-tr-kw]").forEach(x => x.setAttribute("aria-current", String(x === b))); pintarTrDetalhe();
      if(matchMedia("(max-width: 759px)").matches) $("#trDet")?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    const o = e.target.closest("[data-tr-onde]");
    if(o){ if(e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); trAbrir(o.dataset.trOnde, o.dataset.trOkw); return; }
    const c = e.target.closest("[data-tr-c]");
    if(c){ if(e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); abrirPagina(c.dataset.trC); }
  });
  /* Interactive chart (2026-12-19): a vertical line, a dot on the Google line and a small box with the week, the
     Google value (0-100) and the Meta ads of that week, for the week nearest the pointer; arrow keys step through the
     weeks when the chart has focus. Nothing is fetched: the weeks are the ones the chart already drew (data-pts). */
  const trPts = f => { if(!f._pts){ try { f._pts = JSON.parse(f.dataset.pts || "[]"); } catch { f._pts = []; } } return f._pts; };
  function trMarcar(f, i){
    const ps = trPts(f), c = f.querySelector(".tr-cross"); if(!c || !ps.length) return;
    i = Math.max(0, Math.min(ps.length - 1, i)); f._i = i; const p = ps[i];
    c.hidden = false; c.style.setProperty("--x", p.x + "%"); c.style.setProperty("--y", (p.y ?? 0) + "px");
    c.classList.toggle("dir", p.x > 62); c.classList.toggle("sem-g", p.g == null);
    c.querySelector(".tr-tip").innerHTML = `<b>${p.g != null ? "Week of" : "Counted on"} ${esc(p.d)}</b>${p.g != null ? `<span><i class="l"></i>Google <b>${fmt(p.g)}</b>/100</span>` : ""}${p.m != null ? `<span><i class="b"></i><b>${fmt(p.m)}</b> Meta ${p.m === 1 ? "ad" : "ads"}</span>` : ""}`;
    /* keep the box inside the chart at every width (2026-12-19): right of the point when it fits, else left of it,
       and never past either edge (on narrow phones it may sit over the point rather than leave the screen) */
    const tip = c.querySelector(".tr-tip"), W = f.clientWidth, tw = tip.offsetWidth, px = p.x / 100 * W, GAP = 12;
    let left = px + GAP + tw <= W ? px + GAP : px - GAP - tw;
    tip.style.left = Math.max(0, Math.min(W - tw, left)) + "px";
  }
  const trApagar = f => { const c = f?.querySelector(".tr-cross"); if(c) c.hidden = true; };
  const trNoPonteiro = e => {
    const f = e.target.closest("[data-tr-graf]"); if(!f) return;
    const sv = f.querySelector("svg"), b = sv.getBoundingClientRect(); if(!b.width) return;
    const x = (e.clientX - b.left) / b.width * 100, ps = trPts(f); if(!ps.length) return;
    let k = 0; for(let j = 1; j < ps.length; j++) if(Math.abs(ps[j].x - x) < Math.abs(ps[k].x - x)) k = j;
    trMarcar(f, k);
  };
  /* a tap fires pointerdown (and then focus): mark the tapped week there, and never let the focus move it to the last week */
  $("#trBox").addEventListener("pointermove", trNoPonteiro);
  $("#trBox").addEventListener("pointerdown", e => { const f = e.target.closest("[data-tr-graf]"); if(f) f._toque = Date.now(); trNoPonteiro(e); });
  $("#trBox").addEventListener("pointerleave", e => { if(e.pointerType === "mouse") $("#trBox").querySelectorAll("[data-tr-graf]").forEach(trApagar); }, true);
  $("#trBox").addEventListener("focusout", e => { const f = e.target.closest?.("[data-tr-graf]"); if(f) trApagar(f); });
  $("#trBox").addEventListener("keydown", e => {
    const f = e.target.closest?.("[data-tr-graf]"); if(!f || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault(); const n = trPts(f).length, i = f._i ?? n - 1;
    trMarcar(f, e.key === "Home" ? 0 : e.key === "End" ? n - 1 : i + (e.key === "ArrowRight" ? 1 : -1));
  });
  $("#trBox").addEventListener("focusin", e => { const f = e.target.closest?.("[data-tr-graf]"); if(f && f === e.target && !(f._toque && Date.now() - f._toque < 800)) trMarcar(f, f._i ?? trPts(f).length - 1); });
  /* The same collection in the member area: the newest visible sending of that link (its title and its page ?c=<id>). */
  const colNaProvenDrop = link => { const k = normLink(link); if(!k) return null; const r = feedTodos.find(x => visivel(x) && normLink(x.link_colecao) === k); const id = String(r?.id_curto || "").toUpperCase(); return C_RE.test(id) ? { id, nome: titulo(r), r } : null; };
  const trCartao = c => { const r = c.r || {}, n = r.ainda_a_anunciar === false ? r.dias_ativo : (diasAgora(r) ?? r.dias_ativo);
    const ads = r.anuncios_ultima_verificacao != null ? r.anuncios_ultima_verificacao : r.anuncios_ativos;
    const dados = [ads != null && ads !== "" ? `<b>${fmt(ads)}</b> ads` : "", n != null && n !== "" ? `<b>${fmt(n)}</b> days` : ""].filter(Boolean).join(" · ");
    return `<a class="tr-card" href="/app.html?c=${esc(c.id)}" data-tr-c="${esc(c.id)}"><span class="lthumb">${iconeNicho(r)}${imagem(r)}</span><span class="tr-card-b"><b class="tr-card-n" title="${esc(c.nome)}">${esc(c.nome)}</b><span class="tr-card-m">${chipMercado(r)}<span class="tr-card-sc">Score <b>${score(r.score)}</b></span></span>${dados ? `<span class="tr-card-d">${dados}</span>` : ""}<span class="tr-card-st">${chipEstado(r, false)}</span></span></a>`; };
  async function pintarTrDetalhe(){
    const det = $("#trDet"); if(!det || $("#tTrending").hidden) return;
    const cc = trPais, r = (trCache.get(cc) || []).find(x => x.keyword === trSel); if(!r) return;
    const chaveS = cc + "|" + r.keyword;
    if(!trTodos && trTodosTentou !== chaveS){ trTodosTentou = chaveS; carregarTrTodos(); }   // "Where else": never waited for
    const facto = v => { const n = inteiro(v); return n == null ? "—" : fmt(n); };
    const rel = trLista(r.related);
    const cols = [...new Map(trLista(r.colecoes).map(colNaProvenDrop).filter(Boolean).map(c => [c.id, c])).values()];
    const vol = trVolume(r.volume_mensal);   /* empty: left out (never "—") */
    /* "stores we track" only when it was measured (2026-12-06: null → the part is left out, not "—") */
    const factos = [`Searches <b>${pct(r.d30)}</b> in 30 days`, ...(vol ? [`<b>${vol}</b> searches/month`] : []), `<b>${facto(r.anuncios_meta)}</b> Meta ads mentioning it`, ...(inteiro(r.lojas_seguidas) == null ? [] : [`<b>${facto(r.lojas_seguidas)}</b> stores we track`])];
    const mais = [`<p>Searched as “${esc(String(r.keyword).trim())}” in ${esc(pais(cc))}.</p>`];
    if(rel.length) mais.push(`<p>Rising: ${rel.map(esc).join(", ")}.</p>`);
    /* "In ProvenDrop" (2026-12-19): cards right under the chart (photo, market and score, ads, days, status), not a line of links */
    const cartoesPD = cols.length ? `<section class="tr-cols" aria-label="Collections in ProvenDrop"><h3 class="tr-cols-h">In ProvenDrop <span>${cols.length} ${cols.length === 1 ? "collection" : "collections"} with this search</span></h3><div class="tr-cards">${cols.map(trCartao).join("")}</div></section>` : "";
    const pintar = serie => { if(trSel !== r.keyword || trPais !== cc) return;
      const pico = trPico(serie, r.pico_mes), fs = pico ? [...factos, pico] : factos;
      det.innerHTML = `<h2>${esc(trNome(r))}</h2><p class="tr-facts">${fs.map(f => `<span class="tr-f">${f}</span>`).join(" · ")}</p>${serie == null ? '<p class="tr-nodata">Loading…</p>' : serie === false ? '<p class="tr-nodata">The chart could not be loaded right now.</p>' : trGrafico(serie)}${cartoesPD}<div class="tr-more">${mais.join("")}<div class="tr-onde">${trOnde(cc, r)}</div></div>`; };
    if(trSerieCache.has(chaveS)) return pintar(trSerieCache.get(chaveS));
    pintar(null);
    let serie = null;   /* null after the read: it failed (shown as "could not be loaded", never as "No data"); not kept */
    try { const { data, error } = await sb.from("trending_series").select("semana,google,anuncios_meta").eq("pais", cc).eq("keyword", r.keyword).order("semana"); if(!error && Array.isArray(data)){ serie = data; trSerieCache.set(chaveS, data); } } catch { /* network: the notice below */ }
    pintar(serie || false);
  }
  /* The Google weeks the chart draws: a value, and up to 52 weeks back from the newest row (exactly 52 weekly rows). */
  const trLinha = serie => { const s = serie.map(x => ({ t: mesData(x.semana), g: inteiro(x.google), m: inteiro(x.anuncios_meta) })).filter(x => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
    const fim = s.length ? s.at(-1).t : 0; return { s, fim, linha: s.filter(x => x.g != null && x.t > fim - 364 * 864e5) }; };
  /* "peaks in <month>" read from the line the chart draws, so it never contradicts it (2026-12-06): the latest week with
     the highest value; if that is the newest week drawn (the last complete week), "rising now". While the series loads
     nothing is said; if it could not be read, the stored pico_mes is used. */
  function trPico(serie, picoMes){
    if(serie == null) return "";
    if(serie === false){ const p = inteiro(picoMes); return p >= 1 && p <= 12 ? `peaks in <b>${MESES[p - 1]}</b>` : ""; }
    const { linha } = trLinha(serie); if(linha.length < 2) return "";
    const max = Math.max(...linha.map(x => x.g)), pk = linha.findLast(x => x.g === max);
    return pk === linha.at(-1) ? "<b>rising now</b>" : `peaks in <b>${MESES[new Date(pk.t).getUTCMonth()]}</b>`;
  }
  /* One chart, on one axis of dates: the Google line (weeks with a value, up to 52 weeks back from the newest row) and
     the Meta bars (weeks with a value in the last 84 days). A week without a value has no point and no bar; a measured
     0 gets a thin bar. No Google point at all: "no data" instead of the chart. */
  function trGrafico(serie){
    const { s, fim, linha } = trLinha(serie), DIA = 864e5;
    if(!s.length) return '<p class="tr-nodata">No data</p>';
    const barras = s.filter(x => x.m != null && x.t > fim - 84 * DIA);   /* exactly 12 weekly rows */
    if(!linha.length) return '<p class="tr-nodata">No data</p>';
    const ini = Math.min(linha[0].t, barras.length ? barras[0].t : Infinity, fim - 7 * DIA), W = 600, H = 216, span = Math.max(DIA, fim - ini);
    const X = t => (t - ini) / span * W, Y = g => 6 + (1 - Math.max(0, Math.min(100, g)) / 100) * (H - 12);
    const mMax = Math.max(1, ...barras.map(x => x.m)), bw = Math.max(4, 4 * DIA / span * W);
    const rects = barras.map(x => { const h = Math.max(1.5, x.m / mMax * H * 0.22); return `<rect class="tr-bar" x="${Math.max(0, Math.min(W - bw, X(x.t) - bw / 2)).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2"><title>${esc(diaMes(new Date(x.t).toISOString().slice(0, 10)))} · ${fmt(x.m)} Meta ${x.m === 1 ? "ad" : "ads"}</title></rect>`; }).join("");
    const pts = linha.map(x => `${X(x.t).toFixed(1)},${Y(x.g).toFixed(1)}`).join(" ");
    /* month labels (HTML, so the stretched SVG never distorts them): every 2nd month, every 3rd on phones */
    const rot = []; { const d = new Date(ini); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCHours(12, 0, 0, 0);
      for(let k = 0; d.getTime() <= fim; k++, d.setUTCMonth(d.getUTCMonth() + 1)){ const p = (d.getTime() - ini) / span * 100; if(p < 3 || p > 97) continue;
        if(k % 2 && k % 3) continue; rot.push(`<span class="${[k % 2 ? "n2" : "", k % 3 ? "n3" : ""].join(" ").trim()}" style="left:${p.toFixed(2)}%">${MESES[d.getUTCMonth()]}</span>`); } }
    /* hover / touch / arrow keys (2026-12-19): one point per drawn week, read by the listener below */
    /* Google weeks and Meta bars do not share dates (Google ends on the last complete week, Meta is counted on the
       measuring day): a Meta bar joins the Google week within 3 days of it, otherwise it is a point of its own (Meta
       only, no dot), so every bar can be read too. */
    const sem = linha.map(x => ({ t: x.t, g: x.g, m: null }));
    for(const b of barras){ const p = sem.find(q => Math.abs(q.t - b.t) <= 3 * DIA && q.m == null); if(p) p.m = b.m; else sem.push({ t: b.t, g: null, m: b.m }); }
    sem.sort((a, b) => a.t - b.t);
    const pontos = sem.map(p => ({ x: +(X(p.t) / W * 100).toFixed(2), y: p.g != null ? +Y(p.g).toFixed(1) : null, d: diaMes(new Date(p.t).toISOString().slice(0, 10)), g: p.g, m: p.m }));
    return `<div class="tr-fig" data-tr-graf tabindex="0" aria-describedby="trFigAjuda" data-pts="${esc(JSON.stringify(pontos))}"><span id="trFigAjuda" class="sr-only">Move along the chart, or use the left and right arrow keys, to read each week.</span><div class="tr-cross" hidden><i class="tr-vl"></i><i class="tr-dot"></i><div class="tr-tip" role="status"></div></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Google searches over the last 12 months and Meta ads over the last 12 weeks">
        <line class="tr-base" x1="0" y1="${H}" x2="${W}" y2="${H}"/>${rects}${linha.length > 1 ? `<polyline class="tr-line" points="${pts}"/>` : `<circle class="tr-pt" cx="${pts.split(",")[0]}" cy="${pts.split(",")[1]}" r="3"/>`}</svg>
        <div class="tr-x" aria-hidden="true">${rot.join("")}</div></div>
      <p class="tr-leg"><span><i class="l"></i>Google Trends, last 12 months</span><span><i class="b"></i>Meta ads, last 12 weeks</span></p>`;
  }

  /* ── products (2026-12-11; migration 0043) ───────────────────────── */
  /* "Products": single products that generic stores are advertising now, ONE card per product (the routine groups the
     same product across stores; id_grupo is its key, "store.com/products/handle"), with its stores inside the product
     page (app.html?produto=<id_grupo>, always through encodeURIComponent). Read-only; RLS decides who reads.
     One request for the whole list: the stores and the last week of measurements come embedded, never one request per
     product. Only the store's domain and the product's title are ever shown: no advertiser or company names.
     A number that was not measured is null and shows as "—" or is left out: never a 0. */
  const PD_COLS = "id_grupo,titulo,nicho,mercado_destaque,orcamento,estado,anuncios,dias_ativo,data_inicio,alcance_eu,alcance_n,referencia,preco_min,preco_max,moeda,imagem_url,atualizado_em,fotos,preco_riscado,opcoes,winning_ads,winning_ads_em";
  const PD_LOJAS = "produto_lojas(link_produto,loja,anuncios,data_inicio,alcance_eu,meta_page_id)";
  const PD_ESTADOS = ["a bater", "watching"];
  let produtos = null, produtosACarregar = null;
  let produtoAtual = null, produtoAberto = false, produtoDados = null;
  const pdNum = v => { if(v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };
  const pdTitulo = p => String(p?.titulo || "").replace(/\s+/g, " ").trim() || "Product";
  const pdMk = p => { const c = String(p?.mercado_destaque || "").trim().toUpperCase(); return /^[A-Z]{2}$/.test(c) ? c : ""; };
  /* Products also come from markets outside the eight of the lists (SE, AT, NL, CH, IE…): their English name. */
  const pdRegioes = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
  const pdPais = c => { if(PAIS[c]) return PAIS[c]; try { return (pdRegioes && pdRegioes.of(c)) || c; } catch { return c; } };
  const pdChipMk = p => { const c = pdMk(p); return c ? `<span class="pd-chip" title="Strongest market: ${esc(pdPais(c))}">${BANDEIRA[c] ? `<span class="cp-flag">${BANDEIRA[c]}</span>` : ""}${esc(pdPais(c))}</span>` : ""; };
  const pdWatch = p => p?.estado === "watching" ? '<span class="pc-watch" title="Reach between 50% and 99% of our reference for this market">Watching</span>' : "";
  /* A store of a product: its domain only (lower case, no "www."), and its product link only when it is https. */
  const pdDominio = l => { const d = String(l?.loja || "").trim().toLowerCase().replace(/^www\./, ""); if(DOM_RE.test(d)) return d;
    try { const h = new URL(String(l?.link_produto || "")).hostname.toLowerCase().replace(/^www\./, ""); return DOM_RE.test(h) ? h : ""; } catch { return ""; } };
  const pdLink = l => /^https:\/\/[^\s"'<>\\]+$/i.test(String(l?.link_produto || "")) ? String(l.link_produto) : "";
  const pdPagina = v => /^\d{5,20}$/.test(String(v ?? "")) ? String(v) : "";
  /* The stores of a product, the one with the most ads first (no count goes last; a tie goes by domain). */
  const pdLojas = p => (Array.isArray(p?.produto_lojas) ? p.produto_lojas : []).filter(l => l && pdDominio(l))
    .sort((a, b) => ((pdNum(b.anuncios) ?? -1) - (pdNum(a.anuncios) ?? -1)) || pdDominio(a).localeCompare(pdDominio(b)));
  /* "See their ads": the Ad Library of that store's page in the product's strongest market. No page id: no button.
     "Open product": that store's product page, in a new tab. */
  const PD_ADS = (id, cc) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${/^[A-Z]{2}$/.test(cc) ? cc : "ALL"}&view_all_page_id=${encodeURIComponent(id)}`;
  const pdBotoes = (l, cc, cls) => { if(!l) return ""; const id = pdPagina(l.meta_page_id), lk = pdLink(l);
    return (id ? `<a class="${cls}" href="${esc(PD_ADS(id, cc))}" target="_blank" rel="noopener noreferrer" data-pd-ads>See their ads ${SETA}</a>` : "")
      + (lk ? `<a class="${cls}" href="${esc(lk)}" target="_blank" rel="noopener noreferrer" data-pd-open>Open product ${SETA}</a>` : ""); };
  /* Price: "€55–60", one value when both are equal, nothing without a price. EUR, USD and GBP show their symbol, any
     other currency its code ("SEK 550–600"); no currency: the numbers alone. */
  const pdSimbolo = m => { m = String(m || "").trim().toUpperCase(); if(!/^[A-Z]{3}$/.test(m)) return "";
    try { const curto = m === "EUR" || m === "USD" || m === "GBP", p = new Intl.NumberFormat("en-GB", { style: "currency", currency: m, currencyDisplay: curto ? "narrowSymbol" : "code" }).formatToParts(1).find(x => x.type === "currency");
      return p ? (curto ? p.value : p.value + " ") : ""; } catch { return ""; } };
  const pdValor = n => new Intl.NumberFormat("en-GB", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
  /* No currency stored (the store's cart.json is often blocked): the currency of the product's market (2026-12-19) */
  const PD_MOEDA_MK = { US: "USD", CA: "CAD", GB: "GBP", DK: "DKK", SE: "SEK", CH: "CHF" };
  const pdMoeda = p => String(p?.moeda || "").trim() || PD_MOEDA_MK[pdMk(p)] || (pdMk(p) ? "EUR" : "");
  const pdPreco = p => { const a = pdNum(p.preco_min), b = pdNum(p.preco_max), lo = a > 0 ? a : null, hi = b > 0 ? b : null; if(lo == null && hi == null) return "";
    const x = Math.min(lo ?? hi, hi ?? lo), y = Math.max(lo ?? hi, hi ?? lo); return pdSimbolo(pdMoeda(p)) + (x === y ? pdValor(x) : `${pdValor(x)}–${pdValor(y)}`); };
  const pdDias = p => { const n = diasAgora(p); return n != null ? n : pdNum(p.dias_ativo); };
  /* "22 ads · 18 days · 61k reached (ref. 50k → above)". Reach not measured (or 0, which Meta never publishes): "Reach —".
     Without a reference the brackets are left out. "watching" = between 50% and 99% of the reference. */
  function pdFactos(p){
    const an = pdNum(p.anuncios), d = pdDias(p), a = pdNum(p.alcance_eu), ref = pdNum(p.referencia), partes = [];
    if(an != null) partes.push(`<span>${fmt(an)} ${an === 1 ? "ad" : "ads"}</span>`);
    if(d != null) partes.push(`<span>${fmt(d)} ${d === 1 ? "day" : "days"}</span>`);
    partes.push(a > 0 ? `<span title="${fmt(a)} people reached by its Meta ads in the EU">${compacto(a)} reached${ref > 0 ? ` (ref. ${compacto(ref)} → ${p.estado === "watching" ? "watching" : "above"})` : ""}</span>` : `<span ${REACH_TIP}>Reach —</span>`);
    return partes.join(" · ");
  }
  /* In how many of the product's ads the reach was measured. */
  const pdDeN = p => { const k = pdNum(p.alcance_n), m = pdNum(p.anuncios); return k > 0 && pdNum(p.alcance_eu) > 0 ? `<p class="pc-n">from ${fmt(k)}${m != null ? ` of ${fmt(m)}` : ""} ads</p>` : ""; };
  /* Small trend sign: the first against the last real measurement of the last 7 days (two different days at least).
     Its own simple rule: not the badge of the collections (selo.js). */
  const pdHaDias = n => new Date(Date.parse(hojeLisboa() + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  function pdTendencia(hist){
    const de = pdHaDias(7), ate = hojeLisboa();
    const m = (Array.isArray(hist) ? hist : []).map(x => ({ dia: String(x?.dia || "").slice(0, 10), v: pdNum(x?.anuncios_ativos) }))
      .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.dia) && x.v != null && x.dia >= de && x.dia <= ate).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
    if(m.length < 2 || m[0].dia === m.at(-1).dia) return null;
    const a = m[0].v, b = m.at(-1).v;
    return { tipo: b > a ? "growing" : b < a ? "dropping" : "flat", de: a, para: b };
  }
  const PD_SETA = { growing: "▲", flat: "→", dropping: "▼" };
  const pdTrend = hist => { const t = pdTendencia(hist); return t ? `<span class="pc-trend ${t.tipo}" data-trend="${t.tipo}" title="Active ads in the last 7 days: ${fmt(t.de)} → ${fmt(t.para)}"><span aria-hidden="true">${PD_SETA[t.tipo]}</span> ${t.tipo}</span>` : ""; };
  /* The product's own photo from our public bucket (same rule as the collection photos); without one, a plain square. */
  const pdFoto = (p, cls) => `<div class="${cls}">${imagem(p)}</div>`;
  const pdNLojas = n => n ? `<span class="pc-lojas">${fmt(n)} ${n === 1 ? "store" : "stores"}</span>` : "";
  const pdEndereco = id => "/app.html?produto=" + encodeURIComponent(id);

  function cartaoProduto(p){
    const id = String(p.id_grupo), lojas = pdLojas(p), nc = nicho(p.nicho), pr = pdPreco(p);
    const sub = [pdNLojas(lojas.length), nc ? `<span>${esc(nc)}</span>` : "", pr ? `<b class="pc-preco">${esc(pr)}</b>` : ""].filter(Boolean).join(" · ");
    return `<article class="pc" data-produto="${esc(id)}" tabindex="0">
      ${pdFoto(p, "pc-photo")}
      <div class="pc-body">
        <div class="pc-title"><h3><a href="${esc(pdEndereco(id))}" data-abrir-produto="${esc(id)}">${esc(pdTitulo(p))}</a></h3>${sub ? `<p class="pc-sub">${sub}</p>` : ""}</div>
        <div class="pc-meta">${pdChipMk(p)}${chipOrc(p)}${pdWatch(p)}${pdTrend(p.produto_historico)}</div>
        <p class="pc-facts">${pdFactos(p)}</p>${pdDeN(p)}
        <div class="pc-acts">${pdBotoes(lojas[0], pdMk(p), "cc-btn bl")}</div>
      </div>
    </article>`;
  }
  function pintarProdutos(){
    const box = $("#pdBox"); if(!produtos) return;
    if(!produtos.length){ box.innerHTML = '<div class="empty">No products yet.</div>'; return; }
    const n = $("#pdNicho").value, c = $("#pdPais").value, o = $("#pdOrc").value;
    const rows = produtos.filter(p => (!n || p.nicho === n) && (!c || pdMk(p) === c) && (!o || orcDe(p) === o));
    box.innerHTML = rows.length ? `<div class="pc-grid">${rows.map(cartaoProduto).join("")}</div>` : '<div class="empty">No products match these filters.</div>';
  }
  ["#pdNicho", "#pdPais", "#pdOrc"].forEach(s => $(s).addEventListener("change", pintarProdutos));
  /* One load per visit (a failed one is tried again the next time the tab opens). Before the migration, or on any
     error, the tab just says there are no products yet. Default order: most ads first. */
  function carregarProdutos(){
    if(produtos){ pintarProdutos(); return Promise.resolve(); }
    if(produtosACarregar) return produtosACarregar;
    $("#pdBox").innerHTML = '<div class="empty">Loading…</div>';
    produtosACarregar = (async () => {
      let rows = null;
      try {
        const { data, error } = await sb.from("produtos").select(`${PD_COLS},${PD_LOJAS},produto_historico(dia,anuncios_ativos)`)
          .in("estado", PD_ESTADOS).gte("produto_historico.dia", pdHaDias(7)).order("anuncios", { ascending: false, nullsFirst: false }).order("id_grupo");
        if(!error && Array.isArray(data)) rows = data;
      } catch { /* network: same as nothing published */ }
      if(!rows){ $("#pdBox").innerHTML = '<div class="empty">No products yet.</div>'; return; }
      produtos = rows.filter(p => p && typeof p.id_grupo === "string" && PROD_OK(p.id_grupo) && PD_ESTADOS.includes(p.estado))
        .map((p, i) => ({ p, i })).sort((a, b) => ((pdNum(b.p.anuncios) ?? -1) - (pdNum(a.p.anuncios) ?? -1)) || a.i - b.i).map(x => x.p);
      const nichos = NICHOS.map(([v]) => v).filter(v => produtos.some(p => p.nicho === v));
      const paises = [...new Set(produtos.map(pdMk).filter(Boolean))].sort((a, b) => pdPais(a).localeCompare(pdPais(b)));
      const manter = (sel, html) => { const el = $(sel), v = el.value; el.innerHTML = html; el.value = [...el.options].some(o => o.value === v) ? v : ""; };
      manter("#pdNicho", '<option value="">All niches</option>' + nichos.map(v => `<option value="${esc(v)}">${esc(nicho(v))}</option>`).join(""));
      manter("#pdPais", '<option value="">All countries</option>' + paises.map(c => `<option value="${esc(c)}">${esc(pdPais(c))}</option>`).join(""));
      pintarProdutos();
    })().finally(() => { produtosACarregar = null; });
    return produtosACarregar;
  }
  /* Opening a product: its title, or anywhere on its card except the buttons (as for a collection). */
  document.addEventListener("click", e => {
    if($("#vApp").hidden) return;
    const a = e.target.closest("[data-abrir-produto]");
    if(a){ if(e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); abrirProduto(a.dataset.abrirProduto); return; }
    const c = e.target.closest("#pdBox .pc[data-produto]");
    if(c && !e.target.closest("a, button, input, select, label") && !(window.getSelection && String(window.getSelection()).length)){ abrirProduto(c.dataset.produto); return; }
    const v = e.target.closest("[data-voltar-produto]");
    if(v){ e.preventDefault(); if(produtoAberto && history.state && history.state.produto){ history.back(); } else { fecharProduto(); go("produtos", "replace"); } return; }
    const th = e.target.closest(".pg-th[data-pg]");
    if(th){ const h = $("#pgHero"); if(h) h.src = th.dataset.pg; for(const b of document.querySelectorAll(".pg-th")) b.classList.toggle("on", b === th); return; }
    const ad = e.target.closest("[data-pd-ads], [data-pd-open]");
    if(ad) window.pdTrack(ad.hasAttribute("data-pd-ads") ? "produto_anuncios_abertos" : "produto_aberto_na_loja", { produto: produtoAtual || ad.closest("[data-produto]")?.dataset.produto || "" });
  });
  document.addEventListener("keydown", e => { if(e.key !== "Enter" || !e.target.matches?.("#pdBox .pc[data-produto]")) return; e.preventDefault(); abrirProduto(e.target.dataset.produto); });

  /* Product page. historico: "push" (from a click), "replace" (from a shared link) or false (back/forward). */
  function fecharProduto(){ produtoAtual = null; produtoDados = null; $("#tProduto").hidden = true; document.title = TITULO_PAGINA; }
  const VOLTAR_PROD = '<a class="cp-back" href="/products" data-voltar-produto>← Back</a>';
  async function abrirProduto(id, historico = "push"){
    id = String(id ?? "").trim(); if(!PROD_OK(id)) return;
    const destino = pdEndereco(id);
    if(historico && location.pathname + location.search !== destino) history[historico === "replace" ? "replaceState" : "pushState"]({ produto: id }, "", destino);
    produtoAberto = produtoAberto || historico === "push";
    if(colAtual) fecharPagina();
    if(lojaAtual) fecharLoja();
    produtoAtual = id; produtoDados = null; tabAtual = "produtos";
    Object.values(paineis).forEach(s => { $(s).hidden = true; });
    document.querySelectorAll("#tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === "produtos"));
    $("#tProduto").hidden = false;
    const visto = (produtos || []).find(p => p.id_grupo === id), t0 = visto ? pdTitulo(visto) : "Product";
    document.title = `${t0} · ProvenDrop`;
    $("#prodBox").innerHTML = `<div class="cp-page">${VOLTAR_PROD}<header class="cp-head"><div class="cp-id pp-id">${pdFoto(visto || {}, "pp-photo")}<div class="min-w-0"><h1>${esc(t0)}</h1></div></div></header><div class="cp-card cp-sec"><p class="text-[13.5px] text-ink-3">Loading…</p></div></div>`;
    scrollTo({ top: 0 });
    window.pdTrack("pagina_produto_aberta", { produto: id });
    let p = null;
    try {
      const { data, error } = await sb.from("produtos").select(`${PD_COLS},${PD_LOJAS},produto_historico(dia,anuncios_ativos,alcance_eu)`).eq("id_grupo", id).in("estado", PD_ESTADOS).maybeSingle();
      if(!error && data && data.id_grupo === id) p = data;
    } catch { p = null; /* network, or the tables are not there yet: the "not available" notice below */ }
    if(produtoAtual !== id) return;   // the member already left this page
    if(!p){ document.title = TITULO_PAGINA; $("#prodBox").innerHTML = `<div class="cp-page">${VOLTAR_PROD}<div class="cp-card cp-sec"><p class="text-[15px] font-semibold text-ink">This product is not available</p><p class="mt-1 text-[14px] text-ink-2">It may have left the list of products we follow.</p></div></div>`; return; }
    produtoDados = p;
    pintarProduto();
  }
  /* "Active ads over time": the same chart as the collections (painelGrafico), on the product's real measurements
     only (a day without one has no dot; nothing is interpolated). With two reach measurements or more, a second tab
     shows the reach. Fewer than two measurements of the ads: "Not enough data yet". */
  function graficoProduto(p){
    const s = (Array.isArray(p.produto_historico) ? p.produto_historico : []).map(h => { const a = pdNum(h?.alcance_eu); return { dia: String(h?.dia || "").slice(0, 10), ads: pdNum(h?.anuncios_ativos), alc: a > 0 ? a : null }; })
      .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.dia) && (x.ads != null || x.alc != null)).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
    const ads = s.filter(x => x.ads != null).map(x => ({ dia: x.dia, valor: x.ads })), alc = s.filter(x => x.alc != null).map(x => ({ dia: x.dia, valor: x.alc }));
    const topo = tabs => `<div class="cp-chart-top"><h2 class="cp-lbl">Active ads over time</h2>${tabs}</div>`;
    /* fewer than 3 checks (2026-12-19): a flat line says nothing, so the numbers in words until the 3rd check */
    if(!EV || ads.length < 3){
      if(!ads.length) return `<section class="cp-card cp-sec cp-chart" data-hist id="ppGraf">${topo("")}<p class="cp-chart-vazio">Not enough data yet</p></section>`;
      const a0 = ads[0], a1 = ads.at(-1), n = ads.length;
      return `<section class="cp-card cp-sec cp-chart" data-hist id="ppGraf">${topo("")}<div class="cp-chart-h"><b>${fmt(a1.valor)}<small>${a1.valor === 1 ? "ad" : "ads"} on ${esc(diaMes(a1.dia))}</small></b></div><p class="pp-mede">Measuring since ${esc(diaMes(a0.dia))} · ${n} ${n === 1 ? "check" : "checks"}${n > 1 ? `: ${fmt(a0.valor)} → ${fmt(a1.valor)} ads` : ""}. The chart appears from the 3rd check; we count its ads every night.</p></section>`;
    }
    const doDia = new Map(s.map(x => [x.dia, x]));
    const dica = d => { const x = doDia.get(d) || {}, t = [diaMes(d)]; if(x.ads != null) t.push(`${fmt(x.ads)} ${x.ads === 1 ? "ad" : "ads"}`); if(x.alc != null) t.push(`reach ${compacto(x.alc)}`); return t.join(" · "); };
    const u = ads.at(-1), ua = alc.at(-1), comAlc = alc.length >= 2;
    const tab = (k, t, on) => `<button type="button" role="tab" class="cp-tab" aria-selected="${on}" data-gtab="${k}">${t}</button>`;
    return `<section class="cp-card cp-sec cp-chart" data-hist id="ppGraf">${topo(comAlc ? `<div class="cp-tabs" role="tablist" aria-label="What the chart shows">${tab("ads", "Ads", true)}${tab("reach", "Reach", false)}</div>` : "")}
      <div data-gpainel="ads"><div class="cp-chart-h"><b>${fmt(u.valor)}<small>${u.valor === 1 ? "ad" : "ads"} on ${esc(diaMes(u.dia))}</small></b></div>${painelGrafico(ads, [], dica)}</div>
      ${comAlc ? `<div data-gpainel="reach" hidden><div class="cp-chart-h"><b>${compacto(ua.valor)}<small>reach on ${esc(diaMes(ua.dia))}</small></b></div>${painelGrafico(alc, [], dica)}</div>` : ""}
      <div class="cp-chart-x"><span>First check ${esc(diaMes(ads[0].dia))} · ${ads.length} checks · last check ${esc(diaMes(u.dia))}</span></div></section>`;
  }
  /* "Why it is on the list" (2026-12-19): the rule behind its label, with its own numbers (values of the routine's
     _dados/produtos/regua.json; keep them in step). Outside the EU Meta publishes no reach, so the rule there is
     ads + days; in the EU it is the reach against our reference for the market and its days. */
  const PD_FORA_UE = new Set(["US", "CA", "GB"]);
  function pdPorque(p){
    const cc = pdMk(p), an = pdNum(p.anuncios), d = pdDias(p), a = pdNum(p.alcance_eu), ref = pdNum(p.referencia), w = p.estado === "watching";
    const onde = cc ? ` in ${/^(United|Netherlands)/.test(pdPais(cc)) ? "the " : ""}${esc(pdPais(cc))}` : "", nA = an != null ? `${fmt(an)} ${an === 1 ? "ad" : "ads"}` : "", nD = d != null ? `${fmt(d)} ${d === 1 ? "day" : "days"}` : "";
    const corre = [nA, nD].filter(Boolean).join(" running for ");
    let regra, alc;
    if(PD_FORA_UE.has(cc)){
      regra = w ? `<b>Watching:</b> ${corre}${onde}. It moves up to <b>Selling</b> at 10 ads running for 14 days.` : `<b>Selling:</b> ${corre}${onde}, above our bar of 10 ads for 14 days.`;
      alc = `Meta does not publish reach for ads outside the EU, so here we go by the number of ads and how long they run.`;
    } else if(a > 0 && ref > 0){
      const pc = Math.round(a / ref * 100);
      regra = w ? `<b>Watching:</b> ${compacto(a)} people reached${onde} in ${nD || "its first days"} — ${pc}% of our reference (${compacto(ref)}). It moves up to <b>Selling</b> when it reaches the reference.` : `<b>Selling:</b> ${compacto(a)} people reached${onde} in ${nD || "its first days"}, above our reference of ${compacto(ref)}.`;
      alc = "";
    } else {
      regra = `<b>${w ? "Watching" : "Selling"}:</b> ${corre || "measured"}${onde}.`; alc = "";
    }
    return `<section class="cp-card cp-sec pp-porque"><h2 class="cp-lbl">Why it is on the list</h2><p>${regra}</p>${alc ? `<p class="pp-nota">${alc}</p>` : ""}</section>`;
  }
  /* ── product page v2 (2026-12-19, Afonso: "está demasiado fraca"): gallery, variants, compare-at price and the
     store's working ads, in two columns. Every field is optional (migration 0050); a product without them shows the
     same page as before. The product photos are our own copies in the public bucket (publicar_plataforma), never
     hot-linked. The winning ads follow the SAME rule as the collections (winningAdsDe / painelWinningAds above): we
     never show the store's creative, only the format, how long it runs, its reach, our own hook/offer and a link to
     the ad in Meta's Ad Library. ── */
  const pdUrlFoto = u => { u = String(u || "").trim(); return u.startsWith(FOTOS_BASE) && u.length > FOTOS_BASE.length && !/[\s"'<>\\]/.test(u) && !u.includes("..") ? u : ""; };
  const pdFotos = p => { const a = (Array.isArray(p?.fotos) ? p.fotos : []).map(pdUrlFoto).filter(Boolean); if(a.length) return a.slice(0, 6); const u = foto(p); return u ? [u] : []; };
  function pdGaleria(p){
    const fs = pdFotos(p);
    if(!fs.length) return `<div class="pg-wrap"><div class="pg-hero">${iconeNicho(p)}</div></div>`;
    const thumb = (u, i) => `<button type="button" class="pg-th${i === 0 ? " on" : ""}" data-pg="${esc(u)}" aria-label="Photo ${i + 1}"><img src="${esc(u)}" alt="" loading="lazy" decoding="async" data-foto></button>`;
    const extra = fs.length - 5;
    const tira = fs.length > 1 ? `<div class="pg-strip">${fs.slice(0, 5).map(thumb).join("")}${extra > 0 ? `<span class="pg-more">+${extra}</span>` : ""}</div>` : "";
    return `<div class="pg-wrap"><div class="pg-hero"><img id="pgHero" src="${esc(fs[0])}" alt="" decoding="async" data-foto></div>${tira}</div>`;
  }
  function pdVariantes(p){
    const os = (Array.isArray(p?.opcoes) ? p.opcoes : []).map(o => ({ nome: String(o?.nome || "").replace(/\s+/g, " ").trim(), valores: (Array.isArray(o?.valores) ? o.valores : []).map(v => String(v || "").replace(/\s+/g, " ").trim()).filter(Boolean) })).filter(o => o.nome && o.valores.length).slice(0, 4);
    if(!os.length) return "";
    const linha = o => `<div class="pv-row"><span class="pv-n">${esc(o.nome)}</span><span class="pv-v">${o.valores.slice(0, 12).map(v => `<span class="pv-chip">${esc(v)}</span>`).join("")}${o.valores.length > 12 ? `<span class="pv-chip pv-mais">+${o.valores.length - 12}</span>` : ""}</span></div>`;
    return `<section class="cp-card cp-sec pv"><h2 class="cp-lbl">Variants on the store</h2>${os.map(linha).join("")}</section>`;
  }
  function pdPrecoBloco(p){
    const pr = pdPreco(p); if(!pr) return "";
    const risc = pdNum(p.preco_riscado), lo = pdNum(p.preco_min), mostra = risc > 0 && lo > 0 && risc > lo;
    return `<b class="pc-preco">${esc(pr)}</b>${mostra ? ` <span class="pc-risc" title="Compare-at price on the store">${esc(pdSimbolo(pdMoeda(p)) + pdValor(risc))}</span>` : ""}`;
  }
  /* Product winning ads: same shape and rule as the collection ones. winning_ads is a list of {id, formato, inicio,
     alcance_eu, gancho, oferta}; we show the 3 oldest, text only, with a link to each ad in Meta's Ad Library. */
  function pdWinningAds(p, cc){
    const ads = (Array.isArray(p?.winning_ads) ? p.winning_ads : [])
      .filter(a => a && /^\d{5,25}$/.test(String(a.id ?? "")) && WA_DIA.test(String(a.inicio || "")))
      .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio))).slice(0, 3);
    const lj = pdLojas(p)[0], id = lj && pdPagina(lj.meta_page_id);
    const verTodos = id ? `<a class="cc-btn bl" href="${esc(PD_ADS(id, cc))}" target="_blank" rel="noopener noreferrer" data-pd-ads>See all their ads ${SETA}</a>` : "";
    const topo = `<div class="cp-chart-top"><h2 class="cp-lbl">The ads that are working</h2>${verTodos}</div>`;
    if(!ads.length) return id ? `<section class="cp-card cp-sec wa-sec">${topo}<p class="wa-vazio">We pull in the store\u2019s longest-running ads with tonight\u2019s update. Meanwhile, open their live ads above.</p></section>` : "";
    const asof = String(p.winning_ads_em || "").slice(0, 10);
    const linha = a => { const n = diasEntre(String(a.inicio), hojeLisboa()); const meta = [WA_FORMATO[a.formato], Number.isFinite(n) && n >= 0 ? `running ${nDias(n)}` : "", Number(a.alcance_eu) > 0 ? `${compacto(Number(a.alcance_eu))} reached` : ""].filter(Boolean).join(" · ");
      return `<li><p class="wa-m">${meta}</p><div class="wa-d">${waTexto(a.gancho) ? `<p><b>Hook:</b> ${esc(waTexto(a.gancho))}</p>` : ""}${waTexto(a.oferta) ? `<p><b>Offer:</b> ${esc(waTexto(a.oferta))}</p>` : ""}</div><a class="wa-a" href="${esc(AD_UM(String(a.id)))}" target="_blank" rel="noopener noreferrer" data-ev="winning_ad_aberto">View ad <span aria-hidden="true">↗</span></a></li>`; };
    return `<section class="cp-card cp-sec wa-sec">${topo}<p class="cp-wa-sub">The store’s longest-running Meta ads. Hook and offer are our own description, not the ad’s text.</p><ul class="wa">${ads.map(linha).join("")}</ul>${WA_DIA.test(asof) ? `<p class="wa-asof">As of ${esc(diaMes(asof))}</p>` : ""}</section>`;
  }
  function pintarProduto(){
    const p = produtoDados; if(!produtoAtual || !p) return;
    const lojas = pdLojas(p), cc = pdMk(p), t = pdTitulo(p), nc = nicho(p.nicho);
    document.title = `${t} · ProvenDrop`;
    const linhas = lojas.map(l => { const an = pdNum(l.anuncios), a = pdNum(l.alcance_eu), desde = diaMes(l.data_inicio);
      return `<tr data-pp-loja><td class="pp-dom">${esc(pdDominio(l))}</td>
        <td data-l="Ads" class="n">${an == null ? "—" : `${fmt(an)} ${an === 1 ? "ad" : "ads"}`}</td>
        <td data-l="Running">${desde ? `since ${esc(desde)}` : "—"}</td>
        <td data-l="Reach" class="n">${a > 0 ? `<span title="${fmt(a)} people reached by its Meta ads in the EU">${compacto(a)}</span>` : `<span ${REACH_TIP}>—</span>`}</td>
        <td class="pp-a">${pdBotoes(l, cc, "btn btn-sm")}</td></tr>`; }).join("");
    const sub = [pdNLojas(lojas.length), pdPrecoBloco(p)].filter(Boolean).join(" · ");
    $("#prodBox").innerHTML = `<div class="cp-page" data-produto-pag>${VOLTAR_PROD}
      <header class="cp-head">
        <div class="cp-id min-w-0"><h1>${esc(t)}</h1>
          <div class="pp-meta">${nc ? `<span class="pp-nicho">${esc(nc)}</span>` : ""}${pdChipMk(p)}${chipOrc(p)}${pdWatch(p)}${pdTrend(p.produto_historico)}</div>
          <p class="pp-facts">${pdFactos(p)}</p>${pdDeN(p)}${sub ? `<p class="pc-sub">${sub}</p>` : ""}</div>
        <div class="cp-acts">${pdBotoes(lojas[0], cc, "btn")}</div>
      </header>
      <div class="cp-cols">
        <div class="cp-main-l">
          ${pdGaleria(p)}
          ${pdVariantes(p)}
          ${pdPorque(p)}
        </div>
        <div class="cp-main-r">
          ${pdWinningAds(p, cc)}
          ${graficoProduto(p)}
          <section class="cp-card cp-sec" id="ppLojas"><h2 class="cp-lbl">Stores selling this product</h2>${linhas ? `<table class="ppt"><thead><tr><th>Store</th><th class="n">Ads</th><th>Running</th><th class="n">Reach</th><th><span class="sr-only">Links</span></th></tr></thead><tbody>${linhas}</tbody></table>` : '<p class="text-[13.5px] text-ink-2">No stores listed for this product yet.</p>'}</section>
        </div>
      </div>
    </div>`;
    ligarGrafico($("#ppGraf"));
  }

  /* ── library (was "Archive" until 2026-11-08) ───────────────────── */
  /* One load at a time (go("arquivo") and abrirColecao() may both ask for it); a failed load can be retried. */
  let arquivoACarregar = null;
  function carregarArquivo(){
    if(arquivoACarregar) return arquivoACarregar;
    arquivoACarregar = (async () => {
      const box = $("#arqBox"); box.innerHTML = '<div class="empty">Loading…</div>';
      const { data, error } = await sb.from("verdes").select(COLS_VERDES).order("data_aprovacao", { ascending: false });
      arquivoLido = true;
      if(error){ box.innerHTML = '<div class="empty">The collections could not be loaded right now.</div>'; pintarGuardadasSeAberto(); return; }
      verdes = data || [];
      if(feedRows.length) renderFeed();   // the cards can now say "Still active"
      renderPrefsForm();
      renderVerTodos();
      const rows = biblioteca();
      const nichos = [...new Set(rows.map(r => r.nicho).filter(Boolean))], paises = [...new Set(rows.map(r => String(r.mercado_destaque||"").toUpperCase()).filter(Boolean))].sort();
      $("#fNicho").innerHTML = '<option value="">All niches</option>' + nichos.map(n => `<option value="${esc(n)}">${esc(nicho(n))}</option>`).join("");
      $("#fPais").innerHTML = '<option value="">All markets</option>' + paises.map(p => `<option value="${esc(p)}">${esc(pais(p))}</option>`).join("");
      renderArquivo(); pintarGuardadasSeAberto();
      /* the trend badges and the "stopped advertising" days arrive on their own: the table never waits for them */
      carregarHistorico().then(ok => { if(ok && (historico.size || terminadas.size || sinais.size) && verdes) renderArquivo(); pintarGuardadasSeAberto(); });
    })().finally(() => { arquivoACarregar = null; });
    return arquivoACarregar;
  }
  /* Library rows: every collection we have sent (feed_dia, one row per store+collection, the newest sending wins),
     carrying the kit of the day it was sent, enriched with the tracking data of the approved archive (verdes: approval
     date, still advertising, last check). Approved collections never in a daily list (before the platform) come from
     verdes alone, without a kit. Withdrawn collections (retirada) are left out, verdes entry included.
     Order: still advertising first, then score. */
  function biblioteca(){
    const porChave = new Map();
    for(const r of feedTodos){ if(!visivel(r)) continue; const k = chave(r); if(!porChave.has(k)) porChave.set(k, Object.assign({}, r, { enviado_em: r.dia })); }
    for(const v of verdes||[]){
      const k = chave(v), f = porChave.get(k); if(retiradas.has(k)) continue;
      if(f) Object.assign(f, { estado: "aprovada", data_aprovacao: v.data_aprovacao, ainda_a_anunciar: v.ainda_a_anunciar, anuncios_ultima_verificacao: v.anuncios_ultima_verificacao, ultima_verificacao: v.ultima_verificacao, scores_mercado: v.scores_mercado ?? f.scores_mercado, zip_path: f.zip_path || v.zip_path || null });
      else porChave.set(k, Object.assign({}, v, { estado: v.estado || "aprovada", enviado_em: v.data_aprovacao }));
    }
    /* 2026-12-03: a collection the routine recorded as stopped (colecao_terminada) is "No longer advertising", with that day. */
    if(terminadas.size) for(const r of porChave.values()){ const fim = terminadas.get(linkDe(r)); if(fim) Object.assign(r, { ainda_a_anunciar: false, terminada_em: fim }); }
    return [...porChave.values()].sort((a, b) => ((b.ainda_a_anunciar === true) - (a.ainda_a_anunciar === true)) || ((Number(b.score) || 0) - (Number(a.score) || 0)) || String(b.enviado_em||"").localeCompare(String(a.enviado_em||"")));
  }
  ["#fNicho","#fPais","#fOrc","#fPlat","#fAtivas","#fGrowing","#fTodos"].forEach(s => $(s).addEventListener("change", renderArquivo));
  /* Type (2026-12-23): All / Collections / Products. The Library lists every row of feed_dia that is still visible,
     whatever its type; a withdrawn row (retirada) stays out, product or collection. */
  let filtroTipo = "";
  $("#fTipo").addEventListener("click", e => {
    const b = e.target.closest("[data-t]"); if(!b) return;
    filtroTipo = b.dataset.t;
    document.querySelectorAll("#fTipo [data-t]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    renderArquivo();
  });
  /* Search (2026-12-05): by collection name and niche, on the rows already loaded. */
  $("#fBusca").addEventListener("input", renderArquivo);

  /* ── Library order by column (2026-11-28) ───────────────────────── */
  /* Every header is a button with aria-sort. 1st click: biggest / newest first (A→Z for the two text columns);
     2nd click: the other way. Applied after the filters; until a column is chosen the old order stays (your niches
     first, then still advertising and score). The choice is kept in localStorage. Rows without a value go last in
     both directions (Reach: "Not public", "Google ads · reach not public" and no Meta data). Phones use #fOrdem. */
  const ORD_KEY = "pd_lib_ordem";
  const ORD_COLS = {
    sent:       { txt: false, v: r => { const d = parse(r.enviado_em); return d ? d.getTime() : null; } },
    status:     { txt: false, v: r => ({ aprovada: 2, observar: 1 })[situacao(r)] ?? 0 },
    collection: { txt: true,  v: r => titulo(r).toLowerCase() },
    niche:      { txt: true,  v: r => (nicho(r.nicho) + " " + pais(r.mercado_destaque)).trim().toLowerCase() || null },
    score:      { txt: false, v: r => r.score == null || r.score === "" || !Number.isFinite(Number(r.score)) ? null : Number(r.score) },
    ads:        { txt: false, v: r => { const a = r.anuncios_ultima_verificacao != null ? r.anuncios_ultima_verificacao : r.anuncios_ativos; return a == null || a === "" ? null : Number(a); } },
    reach:      { txt: false, v: r => { const a = r.alcance_eu == null || r.alcance_eu === "" ? 0 : Number(r.alcance_eu); return a > 0 ? a : null; } },
    days:       { txt: false, v: r => { const n = r.ainda_a_anunciar === false ? null : diasAgora(r); return n != null ? n : (r.dias_ativo == null || r.dias_ativo === "" ? null : Number(r.dias_ativo)); } },
  };
  let ordemLib = null;   // { col, dir: "asc" | "desc" } or null (default order)
  try { const o = JSON.parse(localStorage.getItem(ORD_KEY) || "null"); if(o && ORD_COLS[o.col] && (o.dir === "asc" || o.dir === "desc")) ordemLib = o; } catch { /* private mode */ }
  function guardarOrdem(){ try { ordemLib ? localStorage.setItem(ORD_KEY, JSON.stringify(ordemLib)) : localStorage.removeItem(ORD_KEY); } catch { /* private mode */ } }
  function ordenarLib(rows){
    if(!ordemLib) return rows;
    const c = ORD_COLS[ordemLib.col], s = ordemLib.dir === "asc" ? 1 : -1;
    const k = rows.map((r, i) => ({ r, i, v: c.v(r) }));
    k.sort((a, b) => {
      if(a.v == null || b.v == null) return (a.v == null) - (b.v == null) || a.i - b.i;   // no value: always last
      const d = c.txt ? String(a.v).localeCompare(String(b.v), "en", { sensitivity: "base" }) : a.v - b.v;
      return d ? s * d : a.i - b.i;
    });
    return k.map(x => x.r);
  }
  /* First click on a column: newest / biggest first (A→Z for text); the same column again: the other way. */
  function escolherOrdem(col){
    const prim = ORD_COLS[col].txt ? "asc" : "desc";
    ordemLib = ordemLib && ordemLib.col === col ? { col, dir: ordemLib.dir === "asc" ? "desc" : "asc" } : { col, dir: prim };
    guardarOrdem(); renderArquivo();
    requestAnimationFrame(() => $(`#arqBox [data-ord="${col}"]`)?.focus({ preventScroll: true }));
  }
  const SETAS = { asc: "▲", desc: "▼", none: "↕" };
  const cab = (col, rotulo, cls, titulo) => { const at = ordemLib && ordemLib.col === col ? ordemLib.dir : "none";
    return `<th${cls ? ` class="${cls}"` : ""} aria-sort="${at === "asc" ? "ascending" : at === "desc" ? "descending" : "none"}"${titulo ? ` title="${titulo}"` : ""}><button class="th-ord${at !== "none" ? " on" : ""}" type="button" data-ord="${col}">${rotulo}<span class="seta" aria-hidden="true">${SETAS[at]}</span></button></th>`; };
  document.addEventListener("click", e => { const b = e.target.closest("#arqBox [data-ord]"); if(b) escolherOrdem(b.dataset.ord); });
  $("#fOrdem").addEventListener("change", e => { const [col, dir] = String(e.target.value).split(":"); ordemLib = ORD_COLS[col] ? { col, dir } : null; guardarOrdem(); renderArquivo(); });
  /* Library and your niches (2026-11-08): with niches chosen, only those are listed until "Show all" is ticked; with
     "Show all" (or no niches) every collection is listed, yours first. */
  const prefNichos = () => new Set((sub?.nichos||[]).map(s => s.toLowerCase()));
  const ehPref = r => prefNichos().has(String(r.nicho||"").toLowerCase());
  /* Platform filter: "meta" / "google" = advertises there (alone or with the other); "both" = on both.
     plats() reads plataformas / anuncios_meta / anuncios_google, so a Google-only store is never shown as Meta. */
  const plataformaOk = (r, pl) => !pl || (pl === "both" ? plats(r).length === 2 : plats(r).includes(pl));
  function renderArquivo(){
    const n = $("#fNicho").value, p = $("#fPais").value, orc = $("#fOrc").value, pl = $("#fPlat").value, so = $("#fAtivas").checked, sg = $("#fGrowing").checked, q = $("#fBusca").value.trim().toLowerCase();
    const temPref = prefNichos().size > 0, todos = !temPref || $("#fTodos").checked;
    $("#fTodosWrap").hidden = !temPref;
    const tipoOk = r => !filtroTipo || (filtroTipo === "produtos") === ehProduto(r);
    const filtradas = biblioteca().filter(r => tipoOk(r) && (todos || ehPref(r) || (ehProduto(r) && !r.nicho)) && (!q || (titulo(r) + " " + nicho(r.nicho)).toLowerCase().includes(q)) && (!n || r.nicho === n) && (!p || String(r.mercado_destaque||"").toUpperCase() === p) && (!orc || orcDe(r) === orc) && plataformaOk(r, pl) && (!so || r.ainda_a_anunciar === true) && (!sg || seloDe(r)?.tipo === "growing"));
    /* A chosen column replaces the default order; otherwise your niches first (stable: keeps "still advertising, then score"). */
    const rows = ordemLib ? ordenarLib(filtradas) : filtradas.sort((a, b) => ehPref(b) - ehPref(a));
    $("#fOrdem").value = ordemLib ? `${ordemLib.col}:${ordemLib.dir}` : "";
    if(!rows.length){ $("#arqBox").innerHTML = `<div class="empty">${filtroTipo === "produtos" ? "No products match these filters." : temPref && !todos ? "No collections in your niches match these filters. Tick “Show all” to see the other niches." : "No collections match these filters."}</div>`; return; }
    /* a product row: the "Product" label, and only what was measured (an empty cell, never "—" or an invented 0) */
    const cabNome = filtroTipo === "produtos" ? "Product" : rows.some(ehProduto) ? "Name" : "Collection";
    /* A dense table (2026-12-05): photo, name and "niche · sent <day>" | market | ads | trend badge | days | score |
       status (a dot and a text) | Save, Kit and Open. On a phone it is a compact list: photo, name, market, ads and badge.
       A Growing badge is not in its column: it is the first thing of the row, above the name (2026-12-07). */
    $("#arqBox").innerHTML = `<table class="lib"><thead><tr>${cab("collection", cabNome)}<th>Market</th>${cab("ads", "Ads", "r", "Active ads at the last check (or when sent)")}<th>Trend</th>${cab("days", "Days", "r", "Days advertising")}${cab("score", "Score", "r")}${cab("status", "Status", "lib-hst")}<th><span class="sr-only">Kit and collection page</span></th></tr></thead><tbody>${rows.map(r => {
      const n = r.ainda_a_anunciar === false ? r.dias_ativo : (diasAgora(r) ?? r.dias_ativo), id = C_RE.test(String(r.id_curto || "")) ? String(r.id_curto) : "";
      const ads = r.anuncios_ultima_verificacao != null ? fmt(r.anuncios_ultima_verificacao) : r.anuncios_ativos != null ? fmt(r.anuncios_ativos) : "", enviado = diaMes(r.enviado_em);
      const kit = r.zip_path ? `<button class="lkit" type="button" data-zip="${esc(r.zip_path)}" aria-label="Download the kit of ${esc(titulo(r))}">Kit</button>` : "";
      /* the badge already says "No longer advertising": the status is the short "Ended", not the same words twice */
      const st = parouSelo(r) ? ponto("off", "Ended", r.terminada_em ? `Stopped advertising on ${diaMes(r.terminada_em)}` : "") : chipEstado(r, false);
      if(ehProduto(r)){
        const a = adsSabidos(r), d = diasSabidos(r), sub = [nicho(r.nicho) ? esc(nicho(r.nicho)) : "", enviado ? `sent ${esc(enviado)}` : "", orcDe(r) ? chipOrc(r) : ""].filter(Boolean).join(" · ");
        return `<tr${attrC(r)} data-tipo="produto">
        <td class="lib-c"><span class="lib-col"><span class="lthumb">${iconeNicho(r)}${imagem(r)}</span><span class="min-w-0"><b class="lib-n" title="${esc(titulo(r))}">${esc(titulo(r))}</b><span class="sub">${ETIQUETA_PRODUTO}${sub ? " " + sub : ""}</span></span></span></td>
        <td class="lib-mk">${chipMercado(r)}</td>
        <td class="n lib-a r">${a ? a[1] + '<span class="lib-u"> ads</span>' : ""}</td>
        <td class="lib-t"></td>
        <td class="n lib-d r">${d != null ? fmt(d) : ""}</td>
        <td class="n lib-sc r">${temScore(r) ? `<b>${score(r.score)}</b>` : ""}</td>
        <td class="lib-st">${st}</td>
        <td class="lib-k">${kit}${id ? `<a class="lopen" href="/app.html?c=${esc(id)}" data-abrir="${esc(id)}" aria-label="Open ${esc(titulo(r))}">Open</a>` : ""}</td>
      </tr>`; }
      return `<tr${attrC(r)}>
        <td class="lib-c"><span class="lib-col"><span class="lthumb">${iconeNicho(r)}${imagem(r)}</span><span class="min-w-0">${seloTopo(r, "lib-selo")}<b class="lib-n" title="${esc(titulo(r))}">${esc(titulo(r))}</b><span class="sub">${esc(nicho(r.nicho))}${enviado ? ` · sent ${esc(enviado)}` : ""}${orcDe(r) ? " · " + chipOrc(r) : ""}</span></span></span></td>
        <td class="lib-mk">${chipMercado(r)}</td>
        <td class="n lib-a r"${r.anuncios_ultima_verificacao != null ? ` title="At the last check, on ${esc(diaMes(r.ultima_verificacao) || "")}"` : ""}>${ads}${ads ? '<span class="lib-u"> ads</span>' : ""}</td>
        <td class="lib-t">${trendTabela(r, "lib-selo")}</td>
        <td class="n lib-d r">${n != null && n !== "" ? fmt(n) : ""}</td>
        <td class="n lib-sc r"><b>${score(r.score)}</b></td>
        <td class="lib-st">${st}</td>
        <td class="lib-k">${botaoGuardar(r, "lkit")}${kit}${id ? `<a class="lopen" href="/app.html?c=${esc(id)}" data-abrir="${esc(id)}" aria-label="Open ${esc(titulo(r))}">Open</a>` : ""}</td>
      </tr>`; }).join("")}</tbody></table>`;
  }
  /* "Open" at the end of a row: the collection page (the row itself opens it too). */
  document.addEventListener("click", e => { const a = e.target.closest("[data-abrir]"); if(!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); abrirPagina(a.dataset.abrir); });

  /* ── saved (2026-12-07; migration 0041) ─────────────────────────── */
  /* Each member saves collections ("☆ Save" on a card of the daily list, on a row of the Library and on the collection
     page) and follows them in the "Saved" tab: the trend badge, "<base> → <last> ads in <N> days", a small chart of
     the last 14 days and what changed since the day it was saved. colecoes_guardadas holds only the choice (the
     link, the day, an optional private note); RLS gives each member their own rows, and only with access. Every
     number comes from the real measurements of colecao_historico made with the current method (pdSelo.comparaveis,
     the same ones the badge compares): nothing is estimated, and a figure that is not known is left out.
     Before the migration (or on an error) there is no Save button anywhere and the tab says it could not load. */
  const SV_MAX = 50, SV_COLS = "id,link_colecao,guardada_em,nota", SV_NOTA = 200;
  const SV_VAZIO = "Save collections to track how their ads grow day by day.";
  const SV_CHEIO = `You can save up to ${SV_MAX} collections. Remove one to save another.`;
  let guardadas = null, guardadasACarregar = null, guardadasFalhou = false, feedLido = false, arquivoLido = false;
  const svPendentes = new Set();   /* links with a save or a removal still running: their buttons stay disabled */
  function carregarGuardadas(){
    if(guardadas) return Promise.resolve(true);
    if(guardadasACarregar) return guardadasACarregar;
    guardadasACarregar = (async () => {
      try {
        const { data, error } = await sb.from("colecoes_guardadas").select(SV_COLS).order("guardada_em", { ascending: false });
        if(error) throw error;
        guardadas = new Map((data || []).map(x => [String(x.link_colecao), x])); guardadasFalhou = false;
      } catch { guardadas = null; guardadasFalhou = true; /* table not there yet (before 0041) or network */ }
      /* the buttons appear where the collections are already painted */
      if(guardadas){ if(feedRows.length) renderFeed(); if(verdes) renderArquivo(); pintarBotaoPagina(); }
      pintarGuardadasSeAberto();
      return !!guardadas;
    })().finally(() => { guardadasACarregar = null; });
    return guardadasACarregar;
  }
  /* The button. Its state is read here on every paint, so a list repainted while a request runs keeps it disabled. */
  const rotuloGuardar = on => `<span aria-hidden="true">${on ? "★" : "☆"}</span> <span class="sv-tx">${on ? "Saved" : "Save"}</span>`;
  const dicaGuardar = on => on ? "Remove from Saved" : "Save it to follow its ads day by day";
  function botaoLink(lk, cls, fixo){
    if(!guardadas || !lk) return "";
    const on = guardadas.has(lk);
    return `<button class="sv-btn${cls ? " " + cls : ""}" type="button" data-guardar="${esc(lk)}" aria-pressed="${on}" title="${dicaGuardar(on)}"${fixo ? ` data-fixo="1"` : ""}${svPendentes.has(lk) ? " disabled" : ""}>${fixo ? esc(fixo) : rotuloGuardar(on)}</button>`;
  }
  const botaoGuardar = (r, cls) => botaoLink(linkDe(r), cls);
  function atualizarBotoes(lk){
    const on = !!guardadas?.has(lk);
    document.querySelectorAll("[data-guardar]").forEach(b => { if(b.dataset.guardar !== lk) return;
      b.disabled = svPendentes.has(lk); b.setAttribute("aria-pressed", String(on)); b.title = dicaGuardar(on); if(!b.dataset.fixo) b.innerHTML = rotuloGuardar(on); });
  }
  function pintarBotaoPagina(){ const el = document.querySelector("#colBox [data-sv-pag]"); if(el) el.innerHTML = botaoLink(el.dataset.svPag, "cc-btn bl"); }
  let avisoTimer = null;
  function avisoGuardar(t){ const a = $("#svAviso"); a.textContent = t; a.hidden = false; clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { a.hidden = true; }, 6000); }
  /* Save / remove. One request per collection at a time: a second click while it runs does nothing (and the unique
     (user_id, link_colecao) of the table refuses a second row anyway). */
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-guardar]"); if(!b) return;
    e.preventDefault();
    const lk = b.dataset.guardar; if(!guardadas || !lk || svPendentes.has(lk)) return;
    const tirar = guardadas.has(lk), id = b.closest("[data-c]")?.dataset.c || "";
    if(!tirar && guardadas.size >= SV_MAX) return avisoGuardar(SV_CHEIO);
    svPendentes.add(lk); atualizarBotoes(lk);
    let erro = "";
    try {
      if(tirar){
        const { error } = await sb.from("colecoes_guardadas").delete().eq("link_colecao", lk);
        if(error) throw error;
        guardadas.delete(lk);
      } else {
        let { data, error } = await sb.from("colecoes_guardadas").insert({ link_colecao: lk }).select(SV_COLS).single();
        /* 23505: already saved (in another window): take the row that is there */
        if(error && error.code === "23505") ({ data, error } = await sb.from("colecoes_guardadas").select(SV_COLS).eq("link_colecao", lk).maybeSingle());
        if(error || !data) throw error || new Error("no row");
        guardadas.set(lk, data);
      }
      window.pdTrack(tirar ? "colecao_removida_das_guardadas" : "colecao_guardada", { id_curto: id });
    } catch(err){
      erro = /colecoes_guardadas_limite/.test(String(err?.message || "")) ? SV_CHEIO : tirar ? "The collection could not be removed. Please try again." : "The collection could not be saved. Please try again.";
    }
    svPendentes.delete(lk); atualizarBotoes(lk);
    if(erro) avisoGuardar(erro);
    if(tabAtual === "guardadas") renderGuardadas(true);
  });
  /* The private note: written when the member leaves the field (or presses Enter), cut to 200 characters. */
  document.addEventListener("change", async e => {
    const c = e.target; if(!c.matches?.(".sv-nota") || !guardadas) return;
    const lk = c.dataset.nota, g = guardadas.get(lk); if(!g) return;
    const v = c.value.replace(/\s+/g, " ").trim().slice(0, SV_NOTA), st = c.closest(".sv-card")?.querySelector(".sv-nota-st");
    c.value = v; if(v === (g.nota || "")) return;
    const { error } = await sb.from("colecoes_guardadas").update({ nota: v || null }).eq("link_colecao", lk).then(r => r, () => ({ error: true }));
    if(!error) g.nota = v || null;
    if(st){ st.textContent = error ? "Not saved. Try again." : "Saved ✓"; st.hidden = false; setTimeout(() => { st.hidden = true; }, 2500); }
  });
  document.addEventListener("keydown", e => { if(e.key === "Enter" && e.target.matches?.(".sv-nota")) e.target.blur(); });

  /* The day (Lisbon calendar) of a moment: guardada_em is a timestamp, the measurements are Lisbon days. */
  const diaLisboa = v => { const d = new Date(v); if(isNaN(d)) return ""; const p = emLisboa(d, { year: "numeric", month: "2-digit", day: "2-digit" }); return `${p.year}-${p.month}-${p.day}`; };
  const nAds = n => `${fmt(n)} ${Number(n) === 1 ? "ad" : "ads"}`;
  /* What the card of a saved collection shows. rows: biblioteca(). → { g, r, selo, janela, era, agora, varia, pontos, … }
     r: the collection as the Library has it, or null when it is not there (withdrawn after it was saved, or outside
     what this member can see).
     era: the ads on the day it was saved = the last real measurement on or before that day; null when there is none
     (saved before its first measurement of the current method). agora: the latest measurement; null once the
     collection stopped advertising (the badge says so) or was never measured. varia: (agora − era) / era. */
  function dadosGuardada(g, rows){
    const lk = String(g.link_colecao);
    let r = rows.find(x => linkDe(x) === lk) || null;
    if(!r){ const f = feedTodos.find(x => linkDe(x) === lk && visivel(x)); if(f) r = rows.find(x => chave(x) === chave(f)) || null; }
    if(!r) return { g, lk, r: null };
    const lkH = historico?.has(lk) ? lk : linkDe(r), med = historico?.get(lkH) || [], hoje = hojeLisboa(), fim = terminadas.get(lkH) || terminadas.get(lk) || "";
    const comp = SELO ? SELO.comparaveis(med) : [], selo = SELO ? SELO.tendencia(med, fim || null, hoje) : null;
    const diaG = diaLisboa(g.guardada_em), antes = comp.filter(x => diaG && x.dia <= diaG).at(-1) || null, ult = comp.at(-1) || null;
    const era = antes ? antes.valor : null, agora = fim || !ult ? null : ult.valor;
    const n1 = EV ? EV.nDia(hoje) : 0;
    return { g, lk, r, selo, janela: !selo && SELO ? SELO.janela(med, hoje) : null, diaG, era, agora, ult, fim,
      varia: era > 0 && agora != null ? (agora - era) / era : null,
      pontos: EV ? comp.filter(x => { const n = EV.nDia(x.dia); return n <= n1 && n >= n1 - 13; }) : [] };
  }
  /* The small chart of a card: the real measurements of the last 14 days, each one a dot on its own day (a day that
     was not measured has no dot), joined by a line. The 14 days are always the same width, today on the right. */
  function miniGuardada(d){
    const p = d.pontos;
    if(!p.length) return `<p class="sv-semgraf">${d.ult ? "No measurements in the last 14 days" : "No measurements yet"}</p>`;
    const W = 148, H = 40, n1 = EV.nDia(hojeLisboa()), max = Math.max(1, ...p.map(x => x.valor));
    const X = x => 5 + (EV.nDia(x.dia) - (n1 - 13)) / 13 * (W - 10), Y = x => H - 6 - x.valor / max * (H - 12);
    const linha = p.length > 1 ? `<path d="${p.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(x).toFixed(1)}`).join(" ")}"/>` : "";
    return `<svg class="sv-mini" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Meta ads in the last 14 days: ${esc(p.map(x => `${diaMes(x.dia)}, ${fmt(x.valor)}`).join("; "))}">${linha}${p.map(x => `<circle cx="${X(x).toFixed(1)}" cy="${Y(x).toFixed(1)}" r="2.3"><title>${esc(diaMes(x.dia))} · ${esc(nAds(x.valor))}</title></circle>`).join("")}</svg>`;
  }
  function cartaoGuardada(d){
    const g = d.g, rem = t => botaoLink(d.lk, "lkit", t);
    if(!d.r) return `<article class="sv-card sv-off"><div class="min-w-0"><p class="sv-off-t">${emTeste() ? "This collection is from an earlier list" : "This collection is no longer available"}</p><p class="sv-off-s">${emTeste() ? "Earlier collections open when your plan starts." : "It may have been withdrawn after you saved it."}</p></div>${rem("Remove")}</article>`;
    const r = d.r, t = titulo(r), mk = chipMercado(r), tipo = d.selo?.tipo || "";
    const tendencia = d.selo ? htmlSelo(d.selo, tipo === "growing" ? "selo-top" : "") : d.janela ? `<p class="sv-evo">${esc(SELO.textoJanela(d.janela))}</p>` : "";
    const partes = [d.diaG ? `Saved ${esc(diaMes(d.diaG))}` : "Saved"];
    if(d.era != null) partes.push(`was ${nAds(d.era)}${d.agora != null ? `, now ${fmt(d.agora)}` : ""}`);
    else if(d.agora != null) partes.push(`now ${nAds(d.agora)}`);
    return `<article class="sv-card${tipo ? " " + tipo : ""}"${attrC(r)}>
      <div class="sv-top"><span class="lthumb">${iconeNicho(r)}${imagem(r)}</span><div class="sv-id"><h3 title="${esc(t)}">${esc(t)}</h3><p class="sv-mk">${mk}${mk ? " " : ""}<span>${esc(nicho(r.nicho))}</span></p></div>${rem()}</div>
      ${tendencia || sinaisHtml(r, d.lk) ? `<div class="sv-trend">${tendencia}${sinaisHtml(r, d.lk)}</div>` : ""}
      <div class="sv-graf">${miniGuardada(d)}${d.ult ? `<p class="sv-ult"><b>${fmt(d.ult.valor)}</b> ${Number(d.ult.valor) === 1 ? "ad" : "ads"} on ${esc(diaMes(d.ult.dia))}</p>` : ""}</div>
      <p class="sv-was">${partes.join(" · ")}</p>
      <div class="sv-nota-w"><input class="field sv-nota" type="text" maxlength="${SV_NOTA}" data-nota="${esc(d.lk)}" value="${esc(g.nota || "")}" placeholder="Add a private note" aria-label="Private note for ${esc(t)}" autocomplete="off"><span class="sv-nota-st" role="status" hidden></span></div>
    </article>`;
  }
  /* Order: Growing first, then by the change since it was saved (biggest growth first; the ones without it after,
     newest saved first); a collection that is no longer available goes last. */
  function renderGuardadas(forcar){
    const box = $("#svBox"); if(!box) return;
    /* a list arriving in the background never takes the note out of the member's hands */
    if(!forcar && box.contains(document.activeElement) && document.activeElement.matches(".sv-nota")) return;
    const pronto = feedLido && historico && (emTeste() || arquivoLido);
    if(guardadasFalhou && !guardadas){ box.innerHTML = '<div class="empty">Your saved collections could not be loaded right now.</div>'; return; }
    if(!guardadas || (guardadas.size && !pronto)){ box.innerHTML = '<div class="empty">Loading…</div>'; return; }
    $("#svSub").textContent = guardadas.size ? `${guardadas.size} of ${SV_MAX} saved · the collections you follow, and how their ads change day by day.` : "The collections you follow, and how their ads change day by day.";
    if(!guardadas.size){ box.innerHTML = `<div class="empty">${SV_VAZIO}</div>`; return; }
    const rows = biblioteca(), ds = [...guardadas.values()].map(g => dadosGuardada(g, rows));
    const cres = d => d.selo?.tipo === "growing" ? 1 : 0;
    ds.sort((a, b) => (!!b.r - !!a.r) || (a.r ? (cres(b) - cres(a)) || ((b.varia != null) - (a.varia != null)) || ((b.varia ?? 0) - (a.varia ?? 0)) : 0) || String(b.g.guardada_em).localeCompare(String(a.g.guardada_em)));
    box.innerHTML = `<div class="sv-grid">${ds.map(cartaoGuardada).join("")}</div>`;
  }
  function pintarGuardadasSeAberto(){ if(tabAtual === "guardadas" && !colAtual && !lojaAtual) renderGuardadas(); }
  /* The tab needs the saved rows, the lists, the Library (not in the free trial) and the history; each one repaints
     the tab when it arrives (and a failed read of the saved rows is tried again on the next visit). */
  function abrirGuardadas(){
    renderGuardadas();
    carregarGuardadas();
    if(!emTeste() && !verdes) carregarArquivo();
    carregarHistorico().then(pintarGuardadasSeAberto);
  }

  /* ── preferences ────────────────────────────────────────────────── */
  /* Niches only, and optional (2026-11-08). "Countries you sell in" was removed: subscritores.paises stays in the
     database untouched but is neither shown nor used. */
  /* Niche cards (2026-12-01): an example image, a tick and how many collections of the niche the Library has.
     Tapping a card saves at once ("Saved ✓"); there is no Save button. */
  const NICHO_IMG = { "Roupa Feminina": "/assets/home/s0.webp", "Roupa Masculina": "/assets/home/s1.webp", "House Decor": "/assets/home/s6.webp" };
  function renderPrefsForm(){
    const n = new Set(sub?.nichos||[]), conta = {};
    if(!emTeste()){ const vistas = new Set(); for(const r of (verdes ? biblioteca() : feedTodos.filter(visivel)).filter(ehColecao)){ const k = chave(r); if(vistas.has(k)) continue; vistas.add(k); conta[r.nicho] = (conta[r.nicho] || 0) + 1; } }
    const temConta = !emTeste() && feedTodos.length > 0;
    $("#prefNichos").innerHTML = NICHOS.map(([v,l]) => { const c = conta[v] || 0;
      return `<button type="button" class="pn${n.has(v) ? " on" : ""}" role="checkbox" aria-checked="${n.has(v)}" data-nicho="${esc(v)}"><span class="pn-img"><img src="${NICHO_IMG[v] || ""}" alt="" width="480" height="480" loading="lazy" decoding="async" data-foto></span><span class="pn-ck" aria-hidden="true">✓</span><span class="pn-t"><b>${esc(l)}</b>${temConta ? `<span>${c} ${c === 1 ? "collection" : "collections"} in the Library</span>` : ""}</span></button>`; }).join("");
  }
  /* Saves the niches (from the Preferences tab or from a bar) and refreshes everything that depends on them. */
  async function guardarNichos(nichos){
    const { error } = await sb.from("subscritores").update({ nichos }).eq("user_id", user.id);
    if(error) return false;
    sub.nichos = nichos; mostrarDica(); renderPrefsForm(); renderBarras();
    renderFeed(); if(feedRows.length) renderSemana(feedRows[0].dia); if(verdes) renderArquivo();
    return true;
  }
  let prefsTimer = null;
  $("#prefNichos").addEventListener("click", async e => {
    const b = e.target.closest("[data-nicho]"); if(!b || b.disabled) return;
    const atuais = new Set(sub?.nichos||[]), v = b.dataset.nicho; if(atuais.has(v)) atuais.delete(v); else atuais.add(v);
    const novos = NICHOS.map(x => x[0]).filter(x => atuais.has(x)), m = $("#msgPrefs");
    $("#prefNichos").querySelectorAll("[data-nicho]").forEach(x => { x.disabled = true; });
    const ok = await guardarNichos(novos);
    if(!ok){ renderPrefsForm(); m.className = "pn-msg erro"; m.textContent = "The preferences could not be saved right now."; m.hidden = false; return; }
    m.className = "pn-msg"; m.textContent = "Saved ✓"; m.hidden = false; clearTimeout(prefsTimer); prefsTimer = setTimeout(() => { m.hidden = true; }, 2500);
    $(`#prefNichos [data-nicho="${CSS.escape(v)}"]`)?.focus();
  });
  /* Niches bar on Today and Library (2026-11-08): "Your niches: … · Edit"; Edit opens the same choice right there. */
  function renderBarras(){
    const n = sub?.nichos||[];
    const escolhidos = NICHOS.filter(([v]) => n.includes(v)).length, lema = $("#hojeLema");
    /* Only true, and only shown, when one or two of the three niches are chosen. */
    if(lema) lema.textContent = escolhidos > 0 && escolhidos < NICHOS.length ? "Your niches first" : "";
    const lista = n.length ? `<b>${esc(n.map(nicho).join(", "))}</b>` : `<span class="text-ink-3">none chosen — all collections, in the list’s order</span>`;
    document.querySelectorAll("[data-barra]").forEach(box => {
      box.innerHTML = `<p class="nb"><span>Your niches:</span> ${lista}<button class="lnk" type="button" data-pref-edit>Edit</button></p>
        <form class="card nb-f" data-pref-form hidden><p class="text-[13px] font-semibold text-ink">Your niches (optional) — these come first; the others stay visible.</p><div class="mt-2 flex flex-wrap gap-x-5 gap-y-1">${NICHOS.map(([v,l]) => `<label class="check"><input type="checkbox" name="nicho" value="${esc(v)}"${n.includes(v) ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div><div class="mt-3 flex flex-wrap gap-2"><button class="btn btn-go btn-sm" type="submit">Save</button><button class="btn btn-line btn-sm" type="button" data-pref-cancel>Cancel</button></div><div class="msg" data-pref-msg hidden></div></form>`;
    });
  }
  document.addEventListener("click", e => {
    const ed = e.target.closest("[data-pref-edit]"), ca = e.target.closest("[data-pref-cancel]");
    if(ed){ const f = ed.closest("[data-barra]").querySelector("[data-pref-form]"); f.hidden = !f.hidden; if(!f.hidden) f.querySelector("input")?.focus(); }
    if(ca){ renderBarras(); }
  });
  document.addEventListener("submit", async e => {
    const f = e.target.closest("[data-pref-form]"); if(!f) return;
    e.preventDefault();
    const nichos = [...f.querySelectorAll('input[name="nicho"]:checked')].map(i => i.value);
    if(!await guardarNichos(nichos)){ const m = f.querySelector("[data-pref-msg]"); msg(m, "The preferences could not be saved right now.", "erro"); }
  });
  /* Discreet tip on Today while no niche is chosen; closing it is remembered in this browser only. */
  const DICA_KEY = "pd_dica_nichos_fechada";
  const dicaFechada = () => { try { return localStorage.getItem(DICA_KEY) === "1"; } catch { return false; } };
  function mostrarDica(){ $("#hojePrefs").hidden = !!(sub?.nichos||[]).length || dicaFechada(); }
  $("#hojePrefsFechar").addEventListener("click", () => { try { localStorage.setItem(DICA_KEY, "1"); } catch { /* private mode */ } $("#hojePrefs").hidden = true; });

  /* ── free trial (Click plan, 0017) ─────────────────────────────────── */
  /* Since 2026-11-26 the Click payment link has no free trial: new members arrive "ativo". This part only runs for a
     subscription still in trial (estado "teste"), so it stays for those; nobody else ever sees the strip or the notice. */
  /* In trial the database serves only the latest list and no Library (RLS), and kits come from conta-membro (one a day).
     The strip shows the days left and "Start my plan now", which ends the trial and charges the first month at once. */
  const emTeste = () => sub?.estado === "teste";
  const FN_CONTA = SB_URL.replace(/\/+$/, "") + "/functions/v1/conta-membro";
  async function contaMembro(corpo){
    const { data } = await sb.auth.getSession();
    const token = data?.session?.access_token;
    if(!token) return { status: 401, body: {} };
    try {
      const r = await fetch(FN_CONTA, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token, "apikey": SB_KEY }, body: JSON.stringify(corpo) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    } catch { return { status: 0, body: {} }; }
  }
  function avisoTeste(texto){ const m = $("#testeMsg"); m.textContent = texto; m.hidden = !texto; if(texto) $("#teste").scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  function diasRestantes(){ const f = parse(sub?.teste_fim); return f ? Math.max(0, Math.ceil((f.getTime() - Date.now()) / 864e5)) : null; }
  function renderTeste(){
    const box = $("#teste"); box.hidden = !emTeste(); if(!emTeste()) return;
    const n = diasRestantes(), cancelado = !!sub.acesso_fim;
    $("#testeTitulo").textContent = "Free trial" + (n == null ? "" : ` · ${n} ${n === 1 ? "day" : "days"} left`);
    $("#testeTexto").textContent = cancelado
      ? `You cancelled: your access ends on ${dia(sub.acesso_fim)} and you won’t be charged.`
      : `Then €${PRECO_MES}/month${sub.teste_fim ? ", from " + dia(sub.teste_fim) : ""}. During the trial: the full daily list and one kit download a day. Collections opens when your plan starts.`;
    $("#testeAcoes").hidden = cancelado; $("#testeConfirmar").hidden = true;
  }
  const PRECO_MES = String(C.PRICE_MONTHLY || "15").replace(/[^\d.,]/g, "") || "15";
  document.querySelectorAll("[data-preco-mes]").forEach(e => { e.textContent = PRECO_MES; });
  $("#testeComecar").addEventListener("click", () => { $("#testeAcoes").hidden = true; $("#testeConfirmar").hidden = false; avisoTeste(""); });
  $("#testeNao").addEventListener("click", () => { $("#testeConfirmar").hidden = true; $("#testeAcoes").hidden = false; });
  $("#testeSim").addEventListener("click", async () => {
    const b = $("#testeSim"); b.disabled = true; b.textContent = "Starting…";
    const r = await contaMembro({ acao: "comecar_plano" });
    b.disabled = false; b.textContent = "Yes, start my plan";
    if(r.status === 402){ $("#testeConfirmar").hidden = true; $("#testeAcoes").hidden = false; return avisoTeste("Your card was declined, so nothing changed. Update your card in Subscription → Manage subscription and try again."); }
    if(r.status !== 200 && r.status !== 409){ return avisoTeste("Your plan could not be started right now. Please try again in a minute."); }
    $("#testeConfirmar").hidden = true;
    avisoTeste("Your plan has started and the first month was charged. Opening everything for you…");
    /* The webhook turns the trial into "active" a few seconds later: wait for it, then reload. */
    for(let i = 0; i < 15; i++){
      await new Promise(res => setTimeout(res, 2000));
      const { data } = await sb.from("subscritores").select("estado").eq("user_id", user.id).maybeSingle();
      if(data && data.estado !== "teste") break;
    }
    recarregar();
  });

  /* ── subscription ───────────────────────────────────────────────── */
  /* Plan card in the style of the "days running" card: plan, status, price, and the date that matters now —
     "Next payment on" (periodo_fim, migration 0025), "Access until" when cancelled, or the trial end. Next to it, how many collections arrived since the member joined (counted
     from the lists themselves; not shown in the free trial, which only sees the latest list). */
  function renderConta(){
    $("#contaEmail").textContent = sub.email;
    const cancelada = !!sub.acesso_fim, ativo = sub.estado === "ativo" && !cancelada;
    /* the dot: green while the plan is running (or in the free trial), amber when a payment is missing, grey once cancelled */
    $("#contaEstado").className = "st " + (cancelada || sub.estado === "cancelado" ? "off" : sub.estado === "ativo" || sub.estado === "teste" ? "ok" : "obs");
    $("#contaEstado").innerHTML = "<i></i>" + esc({ teste: "Free trial", ativo: cancelada ? "Cancelled" : "Active", em_atraso: "Payment overdue", cancelado: "Cancelled", incompleto: "Payment not completed" }[sub.estado] || sub.estado);
    $("#contaCartao").classList.toggle("obs", !ativo && sub.estado !== "teste");
    $("#contaDesde").textContent = dia(sub.criado_em) || "";
    $("#contaDesdeL").hidden = !dia(sub.criado_em);
    $("#contaPlano").textContent = ehClick(sub) ? "ProvenDrop × Click" : "ProvenDrop Platform";
    $("#contaEntrega").textContent = ehClick(sub) ? "Member area + daily e-mail + daily list in the Click WhatsApp group" : "Member area + daily e-mail";
    const d = $("#contaData");
    d.textContent = cancelada ? "Access until " + dia(sub.acesso_fim) : sub.estado === "teste" ? (sub.teste_fim ? "Free trial until " + dia(sub.teste_fim) : "") : ativo && dia(sub.periodo_fim) ? "Next payment on " + dia(sub.periodo_fim) : "";
    d.hidden = !d.textContent;
    const g = $("#contaPortal"); g.hidden = !PORTAL; if(PORTAL) g.href = PORTAL;
    $("#contaNota").textContent = PORTAL ? "Change your card, see your invoices or cancel in “Manage subscription”." : "To change your card or cancel, reply to the welcome e-mail.";
    /* Click plan: the group is Click's; cancelling here ends both. */
    $("#contaClick").hidden = !ehClick(sub);
    renderRecebidas();
  }
  function renderRecebidas(){
    const box = $("#contaRecebidas"), desde = String(sub?.criado_em || "").slice(0, 10);
    if(!box) return;
    if(emTeste() || !/^\d{4}-\d{2}-\d{2}$/.test(desde) || !feedTodos.length){ box.hidden = true; return; }
    const vistas = new Set(); for(const r of feedTodos){ if(visivel(r) && ehColecao(r) && String(r.dia) >= desde) vistas.add(chave(r)); }
    box.hidden = vistas.size === 0; $("#contaRecebidasN").textContent = fmt(vistas.size);
    $("#contaRecebidasT").textContent = (vistas.size === 1 ? "collection" : "collections") + " received since you joined";
  }

  /* ── guide ──────────────────────────────────────────────────────── */
  function abrirGuia(){ $("#guia").hidden = false; $("#guiaOk").focus(); }
  async function fecharGuia(tab){
    $("#guia").hidden = true;
    if(sub && !sub.guia_visto){ sub.guia_visto = true; await sb.from("subscritores").update({ guia_visto: true }).eq("user_id", user.id); }
    if(tab !== "prefs") mostrarDica();
    go(tab);
  }
  $("#guiaOk").addEventListener("click", () => fecharGuia("prefs"));
  $("#guiaSaltar").addEventListener("click", () => fecharGuia("hoje"));
  $("#guiaFechar").addEventListener("click", () => fecharGuia("hoje"));
  $("#btnGuia").addEventListener("click", abrirGuia);
  addEventListener("keydown", e => { if(e.key === "Escape" && !$("#guia").hidden) fecharGuia("hoje"); });
})();
