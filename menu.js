/* Phone menu (2026-12-19): below 1024 px the side menu (#side) is a drawer that opens from the ☰ button in the top
   bar (#btnMenu). Closes with ✕, a tap outside, Esc, or after choosing a section. The account in the drawer mirrors
   #whoEmail and "Sign out" presses the real #btnSair (app.js keeps the sign-out logic). No effect on a computer. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var estreito = window.matchMedia("(max-width: 1023px)");
  var aberto = function () { return document.body.classList.contains("menu-aberto"); };
  function abrir() {
    var e = $("#whoEmail"), t = e ? e.textContent.trim() : "";
    $("#sideEmail").textContent = t; $("#sideAv").textContent = t ? t[0].toUpperCase() : "";
    document.body.classList.add("menu-aberto"); $("#sideScrim").hidden = false;
    $("#btnMenu").setAttribute("aria-expanded", "true");
    var s = $('#tabs [aria-selected="true"]') || $("#btnMenuX"); if (s) s.focus();
  }
  function fechar(devolver) {
    if (!aberto()) return;
    document.body.classList.remove("menu-aberto"); $("#sideScrim").hidden = true;
    $("#btnMenu").setAttribute("aria-expanded", "false");
    if (devolver) $("#btnMenu").focus();
  }
  function iniciar() {
    if (!$("#btnMenu") || !$("#side")) return;
    $("#btnMenu").addEventListener("click", abrir);
    $("#btnMenuX").addEventListener("click", function () { fechar(true); });
    $("#sideScrim").addEventListener("click", function () { fechar(true); });
    $("#tabs").addEventListener("click", function (e) {
      if (!(e.target.closest("[data-tab]") && estreito.matches)) return;
      fechar(false);
      /* focus the title of the section just opened (not the page body) */
      setTimeout(function () { var h = Array.prototype.find.call(document.querySelectorAll("main .pg-h"), function (x) { return x.offsetParent !== null; }); if (h) { if (!h.hasAttribute("tabindex")) h.tabIndex = -1; h.focus({ preventScroll: true }); } }, 0);
    });
    $("#btnSair2").addEventListener("click", function () { var b = $("#btnSair"); if (b) b.click(); });
    document.addEventListener("keydown", function (e) {
      if (!aberto()) return;
      if (document.querySelector("#instAjuda:not([hidden])")) return;   /* a dialog over the drawer closes first, alone */
      if (e.key === "Escape") { fechar(true); return; }
      if (e.key === "Tab") {   /* keep Tab inside the open drawer */
        var f = Array.prototype.filter.call($("#side").querySelectorAll("a[href],button:not([disabled])"), function (x) { return x.offsetParent !== null; });
        if (!f.length) return; var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    var mudou = function () { if (!estreito.matches) fechar(false); };
    if (estreito.addEventListener) estreito.addEventListener("change", mudou); else estreito.addListener(mudou);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
