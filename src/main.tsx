import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider, useAuth } from "@clerk/clerk-react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import "./index.css";
import App from "./App";
import { NotConfigured } from "./NotConfigured";
import { CONVEX_URL, CLERK_PUBLISHABLE_KEY, backendConfigurado } from "./env";

const root = createRoot(document.getElementById("root")!);

// Backend configurado: providers completos (Clerk + Convex autenticado por Clerk).
// Sem configuração: o app sobe puro, e a própria tela avisa o que falta.
if (backendConfigurado) {
  const convex = new ConvexReactClient(CONVEX_URL!);
  root.render(
    <StrictMode>
      <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY!}>
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <App />
        </ConvexProviderWithClerk>
      </ClerkProvider>
    </StrictMode>,
  );
} else {
  root.render(
    <StrictMode>
      <NotConfigured />
    </StrictMode>,
  );
}
