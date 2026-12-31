// Shows alerts, and opens the circle when one is tapped. Nothing is stored offline.
self.addEventListener("push", (e) => {
  const m = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(m.title ?? "TendTogether", { body: m.body, icon: "/icon-192.png", data: { url: m.url ?? "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(new URL(e.notification.data.url, self.location.origin).href));
});
