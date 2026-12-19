/* "Install app" (2026-12-19): the member area can be installed on the phone's home screen or as a desktop app
   (manifest.webmanifest: own icon, opens full screen without the browser bar). Where the browser offers it
   (Chrome, Edge, Samsung Internet, Android) the button opens the browser's own install prompt; elsewhere it explains
   how (iPhone/iPad: Share → Add to Home Screen; Safari on a Mac: File → Add to Dock). Hidden once the app is
   installed or when it is already open as an app. No service worker and no cache: the app always loads the site. */
(function () {
  "use strict";
  var pedido = null;
  var $ = function (s) { return document.querySelector(s); };
  var instalada = function () { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; };
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var safariMac = !ios && /Macintosh/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Firefox/.test(navigator.userAgent);
  function ajuda() {
    var d = $("#instAjuda"); if (!d) return;
    var t = ios
      ? "<b>On iPhone or iPad:</b> tap <b>Share</b> <span aria-hidden=\"true\">(□↑)</span> at the bottom of Safari, then <b>Add to Home Screen</b>."
      : safariMac
        ? "<b>In Safari on a Mac:</b> open the <b>File</b> menu and choose <b>Add to Dock</b>."
        : "<b>In your browser menu</b> <span aria-hidden=\"true\">(⋮ or ⋯)</span>, choose <b>Install app</b> or <b>Add to Home screen</b>. Firefox on a computer cannot install apps: use Chrome, Edge or Safari.";
    d.querySelector(".inst-t").innerHTML = t;
    d.hidden = false; d.querySelector("button").focus();
  }
  function atualizar() { var b = $("#btnInstalar"); if (b) b.hidden = instalada(); }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); pedido = e; atualizar(); });
  window.addEventListener("appinstalled", function () { pedido = null; atualizar(); });
  function iniciar() {
    var b = $("#btnInstalar"); if (!b) return;
    atualizar();
    b.addEventListener("click", function () {
      if (pedido) { var p = pedido; pedido = null; p.prompt(); p.userChoice.finally(atualizar); return; }
      ajuda();
    });
    var d = $("#instAjuda");
    if (d) {
      d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-fechar]")) { d.hidden = true; b.focus(); } });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !d.hidden) { d.hidden = true; b.focus(); } });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
