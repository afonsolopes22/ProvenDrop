/* ProvenDrop service worker (2026-12-19): ONLY for notifications. No fetch handler and no cache: the app always
   loads the site as before. The 09:00 push (supabase/functions/_shared/push.ts, sent by email-diario right after the
   e-mail) carries {title, body, url}; a tap opens that page in the installed app (or focuses it if it is open). */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "ProvenDrop", {
    body: d.body || "Today's collections are ready.",
    icon: "/assets/app/icon-192.png", badge: "/assets/app/icon-192.png",
    tag: d.tag || "provendrop-hoje", data: { url: d.url || "/today" }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || "/today", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if ("focus" in cs[i]) { return cs[i].navigate ? cs[i].navigate(url).then(function (c) { return c && c.focus(); }) : cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
