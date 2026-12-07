/* ProvenDrop · theme of the member area (2026-12-05): Light, Dark or System. Light until the member chooses.
   Loaded in the <head> of app.html WITHOUT defer, before the stylesheet: it sets data-theme on <html> before
   anything is drawn, so the page never flashes in the wrong theme. (It is a file and not an inline script
   because the page's CSP only allows scripts from this site.)

   The choice ("light" | "dark" | "system") is kept in localStorage ("pd_tema") so the next visit starts right;
   after sign-in app.js reads subscritores.tema and calls pdTema.set(valor): the account's value wins and
   replaces the one in localStorage. With no choice yet, or without localStorage (private mode), the page is Light:
   nobody changes look without choosing. "system", once chosen, follows prefers-color-scheme and reacts when the
   system changes with the page open.

   The dark colours are in tailwind.css under html[data-theme="dark"]; only this file sets that attribute, so
   the pages that share the stylesheet (home, admin, legal pages) stay as they are. */
(function(){
  var CHAVE = "pd_tema", VALORES = { light: 1, dark: 1, system: 1 };
  var raiz = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var ouvintes = [];
  function ler(){ try { var v = localStorage.getItem(CHAVE); return VALORES[v] ? v : null; } catch (e) { return null; } }
  function gravar(v){ try { localStorage.setItem(CHAVE, v); } catch (e) { /* private mode: Light on the next visit, until the account's value arrives */ } }
  var escolha = ler() || "light";
  function efetivo(){ return escolha === "dark" || (escolha === "system" && mq && mq.matches) ? "dark" : "light"; }
  function aplicar(){
    var t = efetivo();
    if(raiz.getAttribute("data-theme") !== t) raiz.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]');
    if(m) m.setAttribute("content", t === "dark" ? "#0C1510" : "#F4F7F6");
    for(var i = 0; i < ouvintes.length; i++){ try { ouvintes[i](escolha, t); } catch (e) { /* a listener never breaks the theme */ } }
  }
  aplicar();
  if(mq){ var mudou = function(){ if(escolha === "system") aplicar(); }; if(mq.addEventListener) mq.addEventListener("change", mudou); else if(mq.addListener) mq.addListener(mudou); }
  /* another tab of this browser changed the theme */
  window.addEventListener("storage", function(e){ if(e.key === CHAVE && VALORES[e.newValue] && e.newValue !== escolha){ escolha = e.newValue; aplicar(); } });
  /* set("dark") → applies it now and remembers it in this browser; anything else than the three values is ignored */
  function set(v){ if(!VALORES[v]) return false; escolha = v; gravar(v); aplicar(); return true; }
  var aoEscolher = null;
  window.pdTema = {
    get: function(){ return escolha; },
    efetivo: efetivo,
    set: set,
    /* fn(choice) runs when the member picks a theme in the header (app.js saves it in the account) */
    onPick: function(fn){ aoEscolher = fn; }
  };

  /* The control in the header (app.html #tema): a radio group "Theme" with Light, Dark and System. One Tab stop;
     the arrow keys (and Home / End) move to the next option and choose it, as in any radio group. */
  function ligar(){
    var grupo = document.getElementById("tema"); if(!grupo) return;
    var botoes = Array.prototype.slice.call(grupo.querySelectorAll('[role="radio"]'));
    function pintar(){ botoes.forEach(function(b){ var on = b.getAttribute("data-tema") === escolha; b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; }); }
    function escolher(b, foco){ var v = b.getAttribute("data-tema"); if(foco) b.focus(); if(v === escolha || !set(v)) return; if(aoEscolher){ try { aoEscolher(v); } catch (e) { /* saving is optional */ } } }
    pintar(); ouvintes.push(pintar);
    botoes.forEach(function(b, i){
      b.addEventListener("click", function(){ escolher(b, false); });
      b.addEventListener("keydown", function(e){
        var n = botoes.length, j = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
        if(j < 0) return; e.preventDefault(); escolher(botoes[j], true);
      });
    });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
})();
