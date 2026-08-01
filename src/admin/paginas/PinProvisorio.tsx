import { useState } from "react";
import { Botao, Cartao } from "../../ui/primitives";

// O PIN aparece uma vez e só aqui. Depois disso existe apenas o hash — não há
// tela, relatório ou suporte que recupere: o caminho é redefinir.
export function PinProvisorio({ pin, nome }: { pin: string; nome: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(pin);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sem permissão de área de transferência: o número está na tela.
    }
  }

  return (
    <Cartao className="border-primary/40 bg-primary/5 p-6">
      <h2 className="text-sm font-semibold text-ink">PIN provisório</h2>
      <p className="mt-1 text-sm text-muted">
        Entregue a {nome || "o motorista"} pessoalmente. Esta é a única vez que
        este número aparece.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="rounded-xl border border-line bg-surface px-6 py-3 font-mono text-3xl font-semibold tracking-[0.3em] text-ink">
          {pin}
        </div>
        <Botao variante="secundario" onClick={copiar}>
          {copiado ? "Copiado" : "Copiar"}
        </Botao>
      </div>
      <p className="mt-4 text-xs text-muted">
        Não mande por grupo de mensagens junto com o CPF: os dois juntos são o
        acesso completo.
      </p>
    </Cartao>
  );
}
