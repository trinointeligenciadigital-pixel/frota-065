import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { CarregandoTela } from "../ui/primitives";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { Login } from "./Login";
import { Bootstrap } from "./Bootstrap";
import { SemAcesso } from "./SemAcesso";
import { Pendente } from "./Pendente";
import { Shell } from "./Shell";

export function AdminApp() {
  return (
    <TooltipProvider delay={300}>
      <AuthLoading>
        <div className="min-h-full bg-ground">
          <CarregandoTela texto="Verificando acesso…" />
        </div>
      </AuthLoading>
      <Unauthenticated>
        <Login />
      </Unauthenticated>
      <Authenticated>
        <AdminAutenticado />
      </Authenticated>
      {/* rico grafite sobre folha, sem confete: o toast é texto de estado,
          não celebração — mesmo vocabulário do resto do sistema. */}
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}

function AdminAutenticado() {
  const eu = useQuery(api.usuarios.eu);

  if (eu === undefined) {
    return (
      <div className="min-h-full bg-ground">
        <CarregandoTela />
      </div>
    );
  }

  switch (eu.estado) {
    case "bootstrap":
      return <Bootstrap />;
    case "sem_acesso":
      return <SemAcesso email={eu.email} />;
    case "pendente":
      return <Pendente />;
    case "ativo":
      return <Shell usuario={eu.usuario} empresa={eu.empresa ?? null} />;
    default:
      return (
        <div className="min-h-full bg-ground">
          <CarregandoTela />
        </div>
      );
  }
}
