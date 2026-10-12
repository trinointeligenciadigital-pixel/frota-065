import { defineConfig, devices } from "@playwright/test";

// e2e do caminho crítico: QR do veículo → CPF + PIN → painel. É o único
// fluxo que, se quebrar, tira o motorista da estrada — os 41 testes de
// convex-test cobrem as regras de negócio, não a tela de verdade.
export default defineConfig({
  testDir: "./e2e",
  // Backend real (deployment dev do Convex, não mock): workers em paralelo
  // abrem várias conexões de WebSocket ao mesmo tempo contra o mesmo
  // deployment e a query inicial (`veiculoDoQr`) fica pendurada em
  // "Abrindo…" por tempo demais em algum worker. A suíte é pequena — não
  // vale a instabilidade.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
