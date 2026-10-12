import { useEffect, useRef, useState } from "react";
import { useConvexConnectionState } from "convex/react";
import { Wifi, WifiOff } from "lucide-react";
import { AlertaCard } from "@/components/patterns";

// Sinal fraco é a condição normal na estrada, não a exceção (PRODUCT.md). Sem
// esta linha, a queda do WebSocket era silêncio: o painel congelava no último
// estado e um "Verificando o veículo…" ficava na tela para sempre, sem dizer
// que o problema era a conexão e não o veículo.
//
// A verdade vem do WebSocket do Convex, não de `navigator.onLine` — o aparelho
// pode estar "online" num 4G que não entrega nada.

// Quedas curtas (troca de antena, túnel de 1s) se resolvem sozinhas: avisar
// cada uma faria a linha piscar e ensinaria o motorista a ignorá-la.
const TOLERANCIA_MS = 2500;
// O "sinal de volta" fica o mesmo tempo de um aviso (DESIGN.md, 4s).
const VOLTOU_MS = 4000;

export function EstadoDaConexao() {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const [semSinal, setSemSinal] = useState(false);
  const [voltou, setVoltou] = useState(false);
  const avisou = useRef(false);

  useEffect(() => {
    if (!isWebSocketConnected) {
      const id = setTimeout(() => {
        avisou.current = true;
        setVoltou(false);
        setSemSinal(true);
      }, TOLERANCIA_MS);
      return () => clearTimeout(id);
    }
    setSemSinal(false);
    // Só confirma a volta de uma queda que chegou a ser anunciada.
    if (!avisou.current) return;
    avisou.current = false;
    setVoltou(true);
    const id = setTimeout(() => setVoltou(false), VOLTOU_MS);
    return () => clearTimeout(id);
  }, [isWebSocketConnected]);

  // A região viva existe sempre, com altura zero quando está tudo bem: o leitor
  // de tela só anuncia mudança dentro de uma região que já estava na página.
  // Grudada no topo porque a queda pode vir com o motorista no fim da tela ou
  // no meio de um formulário — é lá que ele precisa saber que nada vai sair.
  return (
    <div
      role="status"
      className="sticky top-0 z-20 mx-auto max-w-md px-5"
    >
      {semSinal ? (
        <div className="bg-ground pt-3 pb-1">
          <AlertaCard severidade="atencao" icone={WifiOff} role={null}>
            <strong className="font-semibold">Sem sinal.</strong>{" "}
            {hasEverConnected
              ? "Você está vendo o último estado recebido, e nada é enviado até a conexão voltar."
              : "Esperando conexão para carregar o veículo."}
          </AlertaCard>
        </div>
      ) : voltou ? (
        <div className="bg-ground pt-3 pb-1">
          <AlertaCard severidade="informativo" icone={Wifi} role={null}>
            <strong className="font-semibold">Sinal de volta.</strong> O
            painel voltou a atualizar.
          </AlertaCard>
        </div>
      ) : null}
    </div>
  );
}
