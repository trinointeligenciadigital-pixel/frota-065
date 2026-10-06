import { useRef, useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

// Envio de arquivo pelo painel — as fotos de entrega e devolução do comodato e
// o PDF do termo assinado. O upload vai direto do navegador para o storage do
// Convex; a mutation só emite a URL assinada.
//
// Mesmo desenho de falha do FotoCampo do motorista: erro aparece explícito, com
// o arquivo guardado em memória para o "tentar de novo" não exigir escolher
// tudo de novo. A entrega de um comodato acontece no pátio, e o pátio tem o
// mesmo sinal ruim da estrada.
export function EnvioArquivo({
  rotulo,
  obrigatorio = false,
  aceita = "image/*",
  camera = false,
  storageId,
  aoEnviar,
}: {
  rotulo: string;
  obrigatorio?: boolean;
  aceita?: string;
  camera?: boolean;
  storageId: Id<"_storage"> | null;
  aoEnviar: (id: Id<"_storage"> | null) => void;
}) {
  const gerarUrl = useMutation(api.arquivos.urlDeUploadPainel);
  const inputRef = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [pendente, setPendente] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File) {
    setErro(null);
    setEnviando(true);
    try {
      const url = await gerarUrl({});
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
      setPendente(null);
    } catch {
      setErro("Não foi possível enviar. Verifique a conexão e tente de novo.");
      setPendente(arquivo);
    } finally {
      setEnviando(false);
    }
  }

  function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setNomeArquivo(arquivo.name);
    setPrevia(
      arquivo.type.startsWith("image/") ? URL.createObjectURL(arquivo) : null,
    );
    void enviar(arquivo);
  }

  const enviado = storageId !== null;

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink">
          {rotulo}
          {obrigatorio && <span className="ml-1 text-crit">*</span>}
        </span>
        {enviado && (
          <span className="rounded-full bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
            enviado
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
      {!previa && enviado && nomeArquivo && (
        <p className="mt-2 truncate text-xs text-muted-ink">{nomeArquivo}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={aceita}
        {...(camera ? { capture: "environment" as const } : {})}
        className="hidden"
        onChange={(e) => escolher(e.target.files?.[0])}
      />

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={enviando}
          onClick={() => inputRef.current?.click()}
          className="flex-1 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink disabled:opacity-50"
        >
          {enviando ? "Enviando…" : enviado ? "Trocar" : "Escolher arquivo"}
        </button>
        {enviado && !enviando && (
          <button
            type="button"
            onClick={() => {
              aoEnviar(null);
              setPrevia(null);
              setNomeArquivo(null);
            }}
            className="rounded-lg px-3 py-2 text-sm text-muted-ink"
          >
            Remover
          </button>
        )}
      </div>

      {erro && (
        <AlertaCard severidade="critico" compacto className="mt-2">
          {erro}
          {pendente && (
            <button
              type="button"
              onClick={() => void enviar(pendente)}
              className="ml-2 font-semibold underline"
            >
              tentar de novo
            </button>
          )}
        </AlertaCard>
      )}
    </div>
  );
}
