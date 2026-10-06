import { useRef, useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

// Foto tirada na hora, do celular direto para o storage do Convex.
//
// Risco documentado: sinal fraco na estrada. Aqui isso aparece como falha
// explícita com botão de tentar de novo — nunca como upload silencioso que o
// motorista acha que deu certo. O rascunho local (o próprio arquivo escolhido)
// fica na memória do componente para o retry não exigir tirar a foto de novo.
export function FotoCampo({
  token,
  rotulo,
  obrigatoria = false,
  storageId,
  aoEnviar,
}: {
  token: string;
  rotulo: string;
  obrigatoria?: boolean;
  storageId: Id<"_storage"> | null;
  aoEnviar: (id: Id<"_storage"> | null) => void;
}) {
  const gerarUrl = useMutation(api.arquivos.urlDeUploadMotorista);
  const inputRef = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [arquivoPendente, setArquivoPendente] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File) {
    setErro(null);
    setEnviando(true);
    try {
      const url = await gerarUrl({ token });
      const resposta = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": arquivo.type },
        body: arquivo,
      });
      if (!resposta.ok) {
        throw new Error(`Falha no envio (${resposta.status})`);
      }
      const { storageId: novoId } = (await resposta.json()) as {
        storageId: Id<"_storage">;
      };
      aoEnviar(novoId);
      setArquivoPendente(null);
    } catch {
      setErro("Não foi possível enviar a foto. Verifique o sinal e tente de novo.");
      setArquivoPendente(arquivo);
    } finally {
      setEnviando(false);
    }
  }

  function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setPrevia(URL.createObjectURL(arquivo));
    void enviar(arquivo);
  }

  const enviada = storageId !== null;

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink">
          {rotulo}
          {obrigatoria && <span className="ml-1 text-crit">*</span>}
        </span>
        {enviada && (
          <span className="rounded-full bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
            enviada
          </span>
        )}
      </div>

      {previa && (
        <img
          src={previa}
          alt={rotulo}
          className="mt-2 h-32 w-full rounded-lg object-cover"
        />
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => escolher(e.target.files?.[0])}
      />

      <div className="mt-2 flex gap-2">
        {/* min-h-12 (48px) é o piso da escala de toque do DESIGN.md. Este
            botão captura a prova que sobrevive a uma disputa — era o único
            controle do fluxo do motorista abaixo do piso (media 42px). */}
        <button
          type="button"
          disabled={enviando}
          onClick={() => inputRef.current?.click()}
          className="min-h-12 flex-1 rounded-lg border border-line px-3 py-3.5 text-sm font-medium text-ink disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          {enviando ? "Enviando…" : enviada ? "Trocar foto" : "Tirar foto"}
        </button>
        {enviada && !enviando && (
          <button
            type="button"
            onClick={() => {
              aoEnviar(null);
              setPrevia(null);
            }}
            className="min-h-12 rounded-lg px-3 py-3.5 text-sm text-muted-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            Remover
          </button>
        )}
      </div>

      {erro && (
        <AlertaCard
          severidade="critico"
          compacto
          className="mt-2"
          // Botão de verdade e de 44px: o link sublinhado dentro da frase tinha
          // a altura de uma linha de texto, ~20px, para tocar com o polegar.
          acao={
            arquivoPendente ? (
              <button
                type="button"
                onClick={() => void enviar(arquivoPendente)}
                className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Tentar de novo
              </button>
            ) : undefined
          }
        >
          {erro}
        </AlertaCard>
      )}
    </div>
  );
}
