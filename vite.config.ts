import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PWA — decisão v1.2: o fluxo do motorista é mobile-first e instalável.
    //
    // O service worker guarda o CASCO do app (HTML, JS, CSS, ícones), nunca
    // resposta de API. Isso é deliberado: a decisão registrada é "sem fila
    // offline; ação sem sinal é bloqueada com aviso claro". Cachear dado do
    // Convex faria o motorista ver hodômetro velho e achar que está atual —
    // pior que a tela dizendo que não deu.
    //
    // O ganho real é o primeiro carregamento na estrada: o casco vem do disco
    // e só os dados viajam pela rede.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icone.svg"],
      manifest: {
        name: "Frota 065",
        short_name: "Frota 065",
        description:
          "Registro de uso da frota da 065 Gelo Saborizado: saída, retorno, checklist e comodato.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#0c1e29",
        theme_color: "#0c1e29",
        icons: [
          {
            src: "/icone.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
          {
            src: "/icone.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Só os artefatos do build. Nada de rota de API aqui.
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        // O endpoint do Convex nunca passa pelo service worker: sem dado
        // operacional servido de cache.
        navigateFallbackDenylist: [/^\/api/],
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        // Em dev o SW fica fora do caminho: HMR e service worker brigam.
        enabled: false,
      },
    }),
  ],
});
