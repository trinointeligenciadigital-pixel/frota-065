/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare let self: ServiceWorkerGlobalScope;

// injectManifest, não generateSW (decisão registrada em vite.config.ts):
// generateSW não dá espaço pra "push"/"notificationclick" nenhum. O casco
// continua exatamente igual — precache do build, navegação cai no shell,
// nada de rota do Convex passando por aqui (decisão v1.2, sem fila offline).
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  new NavigationRoute(createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api/],
  }),
);

self.skipWaiting();
self.addEventListener("activate", () => {
  self.clients.claim();
});

// ── Push ────────────────────────────────────────────────────────────────
// O corpo já vem pronto do servidor (convex/pushEnvio.ts) — o service worker
// só exibe. Se o motorista não deu permissão, o navegador nunca entrega o
// evento; não tem "checar se pode" aqui dentro.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let dados: { titulo?: string; corpo?: string; tipo?: string };
  try {
    dados = event.data.json();
  } catch {
    return;
  }
  event.waitUntil(
    self.registration.showNotification(dados.titulo ?? "Frota 065", {
      body: dados.corpo ?? "",
      icon: "/icone-192.png",
      badge: "/icone-192.png",
      tag: dados.tipo,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const lista = await self.clients.matchAll({ type: "window" });
      for (const cliente of lista) {
        if ("focus" in cliente) {
          await cliente.focus();
          return;
        }
      }
      await self.clients.openWindow("/");
    })(),
  );
});
