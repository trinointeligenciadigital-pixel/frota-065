import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { MotoristaEntrada } from "./Entrada";
import { MarcaDaEmpresa } from "../ui/MarcaDaEmpresa";
import { CONVEX_URL } from "../env";

// A raiz do fluxo do motorista, separada da do painel de propósito.
//
// Sem Clerk. O motorista não passa por provedor de identidade nenhum: ele entra
// com CPF + PIN e a sessão dele viaja como argumento das mutations. Carregar o
// SDK do Clerk aqui seria baixar autenticação que este lado do app nunca usa —
// no aparelho de quem está na estrada, com o sinal que a estrada tem.
const convex = new ConvexReactClient(CONVEX_URL!);

export default function RaizMotorista() {
  return (
    <ConvexProvider client={convex}>
      <MarcaDaEmpresa />
      <BrowserRouter>
        <Routes>
          <Route path="/v/:token" element={<MotoristaEntrada />} />
        </Routes>
      </BrowserRouter>
    </ConvexProvider>
  );
}
