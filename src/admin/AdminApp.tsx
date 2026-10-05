import { useState } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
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
      <PorteiroDeAcesso />
      {/* rico grafite sobre folha, sem confete: o toast é texto de estado,
          não celebração — mesmo vocabulário do resto do sistema. */}
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}

// Decide entre "verificando", login e painel.
//
// Antes eram <AuthLoading>, <Unauthenticated> e <Authenticated> lado a lado.
// O problema: o provider do Convex zera `isLoading` para true sempre que o
// token é renegociado (a função de busca do token é recriada quando a sessão
// ou a organização do Clerk muda). <Authenticated> devolve null nesse
// instante — o painel inteiro desmontava, a página perdia rolagem e estado, e
// o usuário via a tela cheia de "Verificando acesso…" sem ter feito nada.
//
// A regra agora: depois que o painel abriu uma vez, `isLoading` é só
// revalidação e a última tela continua montada. Só uma saída de verdade
// (isLoading falso e não autenticado) volta para o login.
function PorteiroDeAcesso() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const [jaEntrou, setJaEntrou] = useState(false);

  // Ajuste de estado durante a renderização (padrão documentado do React):
  // evita um render intermediário com o valor antigo.
  if (isAuthenticated && !jaEntrou) setJaEntrou(true);
  if (!isLoading && !isAuthenticated && jaEntrou) setJaEntrou(false);

  if (isAuthenticated || (isLoading && jaEntrou)) {
    return <AdminAutenticado />;
  }
  if (isLoading) {
    return (
      <div className="min-h-full bg-ground">
        <CarregandoTela texto="Verificando acesso…" />
      </div>
    );
  }
  return <Login />;
}

type Eu = FunctionReturnType<typeof api.usuarios.eu>;

function AdminAutenticado() {
  const eu = useQuery(api.usuarios.eu);

  // `eu` volta como undefined (reassinatura) ou "nao_autenticado" (servidor
  // reavaliando sem identidade) durante a renegociação do token. Nos dois
  // casos vale o último resultado real: trocar por tela cheia derrubava o
  // Shell. `usuarios.eu` só é "nao_autenticado" de verdade quando o porteiro
  // acima já mandou para o login, e aí este componente nem está montado.
  const [ultimo, setUltimo] = useState<Eu | undefined>(undefined);
  const resultadoReal =
    eu !== undefined && eu.estado !== "nao_autenticado" ? eu : undefined;
  if (resultadoReal && resultadoReal !== ultimo) setUltimo(resultadoReal);

  const atual = resultadoReal ?? ultimo;

  if (atual === undefined) {
    return (
      <div className="min-h-full bg-ground">
        <CarregandoTela />
      </div>
    );
  }

  switch (atual.estado) {
    case "bootstrap":
      return <Bootstrap />;
    case "sem_acesso":
      return <SemAcesso email={atual.email} />;
    case "pendente":
      return <Pendente />;
    case "ativo":
      return <Shell usuario={atual.usuario} empresa={atual.empresa ?? null} />;
    default:
      return (
        <div className="min-h-full bg-ground">
          <CarregandoTela />
        </div>
      );
  }
}
