import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { LucideProvider } from "lucide-react";
import "./index.css";
import { NotConfigured } from "./NotConfigured";
import { backendConfigurado } from "./env";

// Duas raízes, dois pacotes.
//
// Antes o app era um bundle só: quem lia o QR no para-brisa baixava o SDK do
// Clerk, as vinte telas do painel e a biblioteca de QR Code antes de conseguir
// digitar o PIN. Sinal fraco na estrada é condição prevista deste produto, não
// exceção — então a divisão é por raiz, decidida pela URL antes de qualquer
// provider subir.
//
// A escolha é feita uma vez, no carregamento da página, e não muda depois: cada
// raiz tem o seu próprio router e não existe link de um lado para o outro.
const RaizMotorista = lazy(() => import("./motorista/RaizMotorista"));
const RaizAdmin = lazy(() => import("./admin/RaizAdmin"));

const ehRotaDoMotorista = window.location.pathname.startsWith("/v/");

const root = createRoot(document.getElementById("root")!);

// Backend configurado: sobe a raiz da vez. Sem configuração: o app sobe puro, e
// a própria tela avisa o que falta.
root.render(
  <StrictMode>
    {/* Um só conjunto de ícones (Lucide): 18px, traço 1,75. Quem precisar de
        outro tamanho o diz na própria classe. */}
    <LucideProvider size={18} strokeWidth={1.75}>
      {backendConfigurado ? (
        <Suspense fallback={<Abrindo escuro={ehRotaDoMotorista} />}>
          {ehRotaDoMotorista ? <RaizMotorista /> : <RaizAdmin />}
        </Suspense>
      ) : (
        <NotConfigured />
      )}
    </LucideProvider>
  </StrictMode>,
);

// O fallback do motorista nasce no carvão do cabeçalho dele, não no papel do
// painel: trocar de cor no meio do carregamento parece falha.
function Abrindo({ escuro }: { escuro: boolean }) {
  return (
    <div
      className={`grid min-h-full place-items-center text-sm ${
        escuro ? "bg-rail text-rail-muted" : "bg-ground text-muted-ink"
      }`}
    >
      Abrindo…
    </div>
  );
}
