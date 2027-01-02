self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {
    title: "Touchline",
    body: "You have a new direct message.",
    url: "/messages",
    tag: "touchline-dm",
  };

  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed === "object") {
      payload = {
        title: typeof parsed.title === "string" ? parsed.title : payload.title,
        body: typeof parsed.body === "string" ? parsed.body : payload.body,
        url: typeof parsed.url === "string" ? parsed.url : payload.url,
        tag: typeof parsed.tag === "string" ? parsed.tag : payload.tag,
      };
    }
  } catch {
    const text = event.data.text();
    if (text) payload.body = text;
  }

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      // Suppress redundant OS popup only when user is actively focused inside /messages
      const activelyViewingMessages = windowClients.some(
        (client) =>
          client.focused &&
          client.visibilityState === "visible" &&
          typeof client.url === "string" &&
          client.url.includes("/messages")
      );
      if (activelyViewingMessages) {
        return;
      }

      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/icon.svg",
        badge: "/icon.svg",
        tag: payload.tag,
        renotify: true,
        data: { url: payload.url || "/messages" },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/messages";

  // Allow relative internal paths only
  const safePath = rawUrl.startsWith("/") ? rawUrl : "/messages";
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (
          typeof client.url === "string" &&
          client.url.startsWith(self.location.origin) &&
          "focus" in client
        ) {
          await client.focus();
          if ("navigate" in client && typeof client.navigate === "function") {
            await client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
