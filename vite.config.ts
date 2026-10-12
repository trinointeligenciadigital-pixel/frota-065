import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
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
      // injectManifest, não generateSW: o casco (precache) continua igual
      // (globPatterns abaixo, sob injectManifest agora), mas o service
      // worker próprio (src/sw.ts) é o que dá lugar ao push — generateSW não
      // permite "push"/"notificationclick" nenhum, só o que a lib workbox
      // já sabe fazer.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
      },
      includeAssets: [
        "favicon-64.png",
        "apple-touch-icon.png",
        "icone-192.png",
        "icone-512.png",
        "icone-maskable-512.png",
      ],
      manifest: {
        name: "065 Frota — Gestão de Frotas",
        short_name: "065 Frota",
        description:
          "Registro de uso da frota da 065 Gelo Saborizado: saída, retorno, checklist e comodato.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#0c1e29",
        theme_color: "#0c1e29",
        // "any" e "maskable" são arquivos DIFERENTES de propósito. O Android
        // recorta o maskable em círculo/squircle; se ele recebesse a arte
        // inteira sem margem, a logomarca seria decepada nas bordas — daí o
        // PNG próprio com 78% de conteúdo e a mesma cor de fundo por trás.
        icons: [
          { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "/icone-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      devOptions: {
        // Em dev o SW fica fora do caminho: HMR e service worker brigam.
        enabled: false,
      },
    }),
  ],
});
