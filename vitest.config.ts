import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // convex-test roda as funções no mesmo runtime do Convex (V8 isolado), não
    // no Node: é o que faz o teste valer alguma coisa como garantia.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
    include: ["convex/**/*.test.ts"],
  },
});
