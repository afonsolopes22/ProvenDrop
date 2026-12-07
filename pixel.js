/* ProvenDrop · Meta Pixel 2214511372433829, only with consent (GDPR) — since 2026-11-29.
   Loaded in the <head> of every public page (never admin.html). Nothing from Meta loads until the visitor
   clicks "Accept" on the cookie banner; the choice is kept in localStorage ("pd_consent_marketing":
   "granted" | "denied") and can be changed from "Cookie settings" (any element with [data-cookies]).
   Events (window.pdPixel):
     lead()                       → Lead, no parameters (never the e-mail). Called by the home page only after the
                                    e-mail was saved (free sample form). Sent ONCE per browser: the first one is kept
                                    in localStorage "pd_px_lead" (its eventID) and any later call is ignored;
     checkout(plan)               → InitiateCheckout, value 40 (Platform) or 15 (Click), EUR;
     purchase(plan)               → Purchase, same values, eventID = the Stripe session_id (read from the URL
                                    at load, before the page removes it), sent once per session_id (kept in
                                    localStorage "pd_px_compras").
   Events asked for before the visitor chooses wait on that page and are sent only if they accept.
   No personal data goes to the pixel: no e-mail, no advanced matching (autoConfig off, no user data in init).
   Off on localhost (like analytics.js), unless ?pd_pixel=1 (local tests). */
(function(){
  var ID = "2214511372433829", KEY = "pd_consent_marketing", COMPRAS = "pd_px_compras", LEAD = "pd_px_lead";
  var VALOR = { platform: 40, click: 15 };
  var h = location.hostname, local = h === "localhost" || h === "127.0.0.1" || h === "[::1]" || /\.localhost$/.test(h);
  var params = new URLSearchParams(location.search);
  var ativo = !local || params.get("pd_pixel") === "1";
  var sessao = String(params.get("session_id") || "").trim();
  if (!/^cs_[A-Za-z0-9_]{8,}$/.test(sessao)) sessao = "";
  var ler = function(k){ try { return localStorage.getItem(k); } catch (e) { return null; } };
  var gravar = function(k, v){ try { localStorage.setItem(k, v); } catch (e) { /* private mode: ask again next visit */ } };
  var fila = [], carregado = false, aEsperar = false, leadPedido = false;

  /* The pixel sends the page address (dl) to Meta. A sign-in link arrives as app.html?token_hash=…&type=magiclink
     (or #access_token=…): that must never reach Meta. With such parameters the pixel waits for the page to finish
     loading (app.js reads and removes them), removes whatever is still there itself, and only then loads. */
  var SENSIVEL = /^(token_hash|token|type|access_token|refresh_token|expires_at|expires_in|token_type|provider_token|code|error|error_code|error_description)$/i;
  function sujos(){
    var q = new URLSearchParams(location.search), hsh = new URLSearchParams(location.hash.replace(/^#/, "")), n = 0;
    q.forEach(function(v, k){ if (SENSIVEL.test(k)) n++; }); hsh.forEach(function(v, k){ if (SENSIVEL.test(k)) n++; });
    return n;
  }
  function limpar(){
    var q = new URLSearchParams(location.search), hsh = new URLSearchParams(location.hash.replace(/^#/, ""));
    Array.from(q.keys()).forEach(function(k){ if (SENSIVEL.test(k)) q.delete(k); });
    Array.from(hsh.keys()).forEach(function(k){ if (SENSIVEL.test(k)) hsh.delete(k); });
    var qs = q.toString(), hs = hsh.toString();
    try { history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + (hs ? "#" + hs : "")); } catch (e) { /* ignore */ }
  }

  function carregar(){
    if (carregado || !ativo) return;
    if (sujos()) {
      if (aEsperar) return; aEsperar = true;
      var depois = function(){ setTimeout(function(){ if (sujos()) limpar(); aEsperar = false; if (!sujos()) carregar(); }, 0); };
      if (document.readyState === "complete") depois(); else window.addEventListener("load", depois);
      return;
    }
    carregado = true;
    /* official Meta Pixel base code */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("set", "autoConfig", false, ID);   // no automatic form/advanced matching
    window.fbq("init", ID);
    window.fbq("track", "PageView");
    while (fila.length) enviar.apply(null, fila.shift());
  }
  function enviar(nome, dados, opcoes){
    if (!carregado) return;
    if (nome === "Lead") {
      if (ler(LEAD)) return;                                       // a Lead already went from this browser
      gravar(LEAD, (opcoes && opcoes.eventID) || "1");
    }
    if (nome === "Purchase" && opcoes && opcoes.eventID) {
      var feitas = (ler(COMPRAS) || "").split(",").filter(Boolean);
      if (feitas.indexOf(opcoes.eventID) !== -1) return;          // already sent for this checkout
      gravar(COMPRAS, feitas.concat(opcoes.eventID).slice(-20).join(","));
    }
    window.fbq("track", nome, dados || {}, opcoes || {});
  }
  function pedir(nome, dados, opcoes){
    if (!ativo) return;
    var c = ler(KEY);
    if (c === "granted") { carregar(); if (carregado) enviar(nome, dados, opcoes); else fila.push([nome, dados, opcoes]); }
    else if (c !== "denied") fila.push([nome, dados, opcoes]);     // undecided: wait for the banner
  }
  var plano = function(p){ return p === "click" ? "click" : "platform"; };
  window.pdPixel = {
    lead: function(){
      if (leadPedido || ler(LEAD)) return;                         // once per page and once per browser
      leadPedido = true;
      pedir("Lead", {}, { eventID: "lead_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) });
    },
    checkout: function(p){ pedir("InitiateCheckout", { value: VALOR[plano(p)], currency: "EUR" }); },
    purchase: function(p){ if (sessao) pedir("Purchase", { value: VALOR[plano(p)], currency: "EUR" }, { eventID: sessao }); }
  };

  /* ── cookie banner ─────────────────────────────────────────────── */
  var CSS = "#pdCookies{position:fixed;left:16px;right:16px;bottom:16px;z-index:60;max-width:560px;margin:0 auto;background:#fff;color:#0A1C12;border:1px solid #CFE0CC;border-radius:16px;box-shadow:0 18px 40px rgba(18,48,31,.18);padding:18px 20px;font:15px/1.5 Geist,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif}"
    + "#pdCookies p{margin:0 0 12px}#pdCookies a{color:#12301F;font-weight:600}"
    + "#pdCookies .pdc-acts{display:flex;flex-wrap:wrap;gap:10px}"
    + "#pdCookies button{font:600 14px/1 'Geist Mono',ui-monospace,monospace;letter-spacing:.03em;border-radius:8px;padding:12px 18px;cursor:pointer;min-height:44px}"
    /* "Accept" and "Decline" look the same: declining must be as easy as accepting (GDPR guidance) */
    + "#pdCookies .pdc-sim,#pdCookies .pdc-nao{background:#12301F;color:#D4F57A;border:1.5px solid #12301F}"
    + "#pdCookies button:focus-visible{outline:2px solid #12301F;outline-offset:3px}"
    + "@media (max-width:480px){#pdCookies{left:12px;right:12px;bottom:12px;padding:16px}#pdCookies button{flex:1}}";
  function banner(){
    if (!ativo || document.getElementById("pdCookies")) return;
    if (!document.getElementById("pdCookiesCss")) { var st = document.createElement("style"); st.id = "pdCookiesCss"; st.textContent = CSS; document.head.appendChild(st); }
    var d = document.createElement("div");
    /* Same banner, in Portuguese on pages with <html lang="pt-…"> (the /pt/ landing page, 2026-11-30). */
    var pt = /^pt\b/i.test(document.documentElement.lang || "");
    var T = pt
      ? { rotulo: "Consentimento de cookies", texto: "Usamos o pixel da Meta (cookies) para medir os nossos anúncios no Facebook e no Instagram. Só é carregado se aceitares.", politica: "Política de privacidade (EN)", sim: "Aceitar", nao: "Recusar" }
      : { rotulo: "Cookie consent", texto: "We use the Meta pixel (cookies) to measure our ads on Facebook and Instagram. It only loads if you accept.", politica: "Privacy policy", sim: "Accept", nao: "Decline" };
    d.id = "pdCookies"; d.setAttribute("role", "dialog"); d.setAttribute("aria-live", "polite"); d.setAttribute("aria-label", T.rotulo);
    d.innerHTML = '<p>' + T.texto + ' <a href="/privacy.html#cookies">' + T.politica + '</a></p>'
      + '<div class="pdc-acts"><button type="button" class="pdc-sim">' + T.sim + '</button><button type="button" class="pdc-nao">' + T.nao + '</button></div>';
    d.querySelector(".pdc-sim").addEventListener("click", function(){ gravar(KEY, "granted"); d.remove(); if (carregado && window.fbq) window.fbq("consent", "grant"); carregar(); });
    d.querySelector(".pdc-nao").addEventListener("click", function(){ gravar(KEY, "denied"); fila = []; leadPedido = false; d.remove(); if (carregado && window.fbq) window.fbq("consent", "revoke"); });
    document.body.appendChild(d);
  }
  window.pdCookies = function(){ var d = document.getElementById("pdCookies"); if (d) d.remove(); banner(); var b = document.querySelector("#pdCookies .pdc-sim"); if (b) b.focus(); };
  document.addEventListener("click", function(e){ var a = e.target.closest && e.target.closest("[data-cookies]"); if (a) { e.preventDefault(); window.pdCookies(); } });

  if (!ativo) return;
  var c = ler(KEY);
  if (c === "granted") carregar();
  else if (c !== "denied") {
    /* Speed (2026-12-01): the banner is added right after the first frame of the page is painted, in its own task,
       so building it never delays the first screen on a phone. */
    var depoisDoPrimeiroEcra = function(){ if (window.requestAnimationFrame) requestAnimationFrame(function(){ setTimeout(banner, 0); }); else setTimeout(banner, 0); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", depoisDoPrimeiroEcra); else depoisDoPrimeiroEcra();
  }
})();
