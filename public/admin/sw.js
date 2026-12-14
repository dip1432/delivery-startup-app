/* BazarHub ADMIN app service worker (scope /admin/ — separate installed app).
   Caches the admin shell; API always from network so orders are live. */
var CACHE = "bazarhub-admin-v12";
var SHELL = ["/admin/", "/assets/styles.css?v=12", "/assets/core.js?v=12", "/assets/admin.js?v=12",
             "/assets/ringtone.js?v=12", "/admin/manifest.webmanifest",
             "/icons/admin-192.png", "/icons/admin-512.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("bazarhub-admin-") === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () { return caches.match(e.request); }));
});

/* Push: new-order alerts even when the installed admin app is closed. */
self.addEventListener("push", function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) {}
  e.waitUntil(self.registration.showNotification(data.title || "🔔 New order!", {
    body: data.body || "", icon: "/icons/admin-192.png", badge: "/icons/admin-192.png",
    tag: data.tag || "bazarhub-admin", vibrate: [300, 100, 300, 100, 300],
    requireInteraction: true, data: { url: data.url || "/admin/" },
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || "/admin/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (new URL(list[i].url).pathname.indexOf("/admin") === 0 && "focus" in list[i]) return list[i].focus();
    }
    return clients.openWindow(target);
  }));
});
