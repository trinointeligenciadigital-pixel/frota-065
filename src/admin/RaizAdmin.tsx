import { ClerkProvider, useAuth } from "@clerk/clerk-react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { BrowserRouter } from "react-router-dom";
import { AdminApp } from "./AdminApp";
import { MarcaDaEmpresa } from "../ui/MarcaDaEmpresa";
import { CLERK_PUBLISHABLE_KEY, CONVEX_URL } from "../env";

// A raiz do painel: Clerk, Convex autenticado por Clerk, e as vinte telas de
// gestão. Tudo isso vive num pacote próprio, que o celular do motorista nunca
// baixa.
const convex = new ConvexReactClient(CONVEX_URL!);

export default function RaizAdmin() {
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY!}>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <MarcaDaEmpresa />
        <BrowserRouter>
          <AdminApp />
        </BrowserRouter>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
