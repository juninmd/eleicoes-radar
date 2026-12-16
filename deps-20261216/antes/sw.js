// Service worker of the push notices. The push carries no text: it only wakes this worker, which asks the server for the latest event.
// It does no caching and never intercepts page requests.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function caixaDaPauta() {
  try {
    const sub = await self.registration.pushManager?.getSubscription();
    if (!sub) return [];
    const r = await fetch("/api/pauta/caixa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }), cache: "no-store" });
    const lista = r.ok ? (await r.json()).avisos : [];
    return Array.isArray(lista) ? lista.filter((a) => a && typeof a.titulo === "string" && typeof a.texto === "string" && typeof a.id === "string") : [];
  } catch { return []; } // offline or an old server: the normal path below still shows something
}

self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    // An agenda alert wakes only the subscribers who follow the bill, and its text waits in their mailbox on the server.
    const avisos = await caixaDaPauta();
    if (avisos.length) {
      for (const a of avisos) await self.registration.showNotification(a.titulo, { body: a.texto, tag: a.id, lang: "pt-BR", timestamp: a.t, data: { url: "/#camara" } }).catch(() => {});
      return;
    }
    let ev = null;
    try {
      const r = await fetch("/api/aovivo/ultimo", { cache: "no-store" });
      if (r.ok) ev = await r.json();
    } catch { /* offline: the generic text below */ }
    // A browser demands a visible notification for every push, so there is always one.
    const titulo = ev?.titulo || "Radar do Voto";
    const base = { body: ev?.texto || "Há novidade na apuração. Abra o Radar para ver.", tag: ev?.id || "radar", lang: "pt-BR", data: { url: "/#aovivo" } };
    const cartao = typeof ev?.cartao === "string" && ev.cartao.startsWith("/api/aovivo/cartao.png?") ? ev.cartao : null;
    try {
      await self.registration.showNotification(titulo, {
        ...base,
        ...(cartao ? { image: cartao } : {}), // browsers that cannot show a banner (Firefox, Safari) simply ignore it
        vibrate: [90, 50, 90],
        renotify: true, // if the same event is pushed twice it replaces itself and still alerts
        timestamp: ev?.t || Date.now(),
        actions: [{ action: "abrir", title: "Abrir a apuração" }],
      });
    } catch {
      await self.registration.showNotification(titulo, base); // a browser that rejects an option must still show the notice
    }
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const aberta = abertas.find((c) => new URL(c.url).origin === self.location.origin);
    if (aberta) {
      await aberta.focus();
      try { await aberta.navigate(e.notification.data?.url || "/"); } catch { /* a tab this worker does not control: it is already focused */ }
      return;
    }
    await self.clients.openWindow(e.notification.data?.url || "/");
  })());
});
