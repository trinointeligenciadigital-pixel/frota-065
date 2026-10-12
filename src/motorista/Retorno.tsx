import { useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mensagemErro, niveisCombustivel, opcoesCombustivel } from "../ui/labels";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario, faltandoDe } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Nivel = (typeof niveisCombustivel)[number];

type Rascunho = {
  hodometro: string;
  combustivel: Nivel | "";
  fotoId: Id<"_storage"> | null;
  observacoes: string;
};

export function MotoristaRetorno({
  token,
  hodometroSaida,
  hodometroAtual,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroSaida: number;
  hodometroAtual: number;
  chaveRascunho: string;
  /** A hora é a que o servidor carimbou; pode faltar numa versão antiga do servidor. */
  aoConcluir: (kmPercorridos: number, encerradaEm?: number) => void;
  aoCancelar: () => void;
}) {
  const encerrar = useMutation(api.movimentacoes.encerrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [hodometro, setHodometro] = useState(rascunho.hodometro ?? "");
  const [combustivel, setCombustivel] = useState<Nivel | "">(
    rascunho.combustivel ?? "",
  );
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(
    rascunho.fotoId ?? null,
  );
  const [observacoes, setObservacoes] = useState(rascunho.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, {
    hodometro,
    combustivel,
    fotoId,
    observacoes,
  });

  const valor = Number(hodometro);
  // Prévia do que vai ser gravado. O motorista confere o número de km antes de
  // confirmar, em vez de descobrir depois que digitou um dígito a mais.
  const km = hodometro && valor >= hodometroSaida ? valor - hodometroSaida : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { kmPercorridos, encerradaEm } = await encerrar({
        token,
        hodometroRetorno: valor,
        combustivelRetorno: combustivel || undefined,
        fotoPainelRetornoId: fotoId ?? undefined,
        observacoesRetorno: observacoes || undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir(kmPercorridos, encerradaEm);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-ink">
          Hodômetro de retorno (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          autoFocus
          placeholder={String(Math.max(hodometroSaida, hodometroAtual))}
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center tabular-nums text-2xl text-ink placeholder:text-muted-ink foco-campo"
        />
        <span className="text-xs text-muted-ink">
          Saída: {hodometroSaida.toLocaleString("pt-BR")} km.
          {km !== null && (
            <strong className="ml-1 text-ink">
              {km.toLocaleString("pt-BR")} km percorridos.
            </strong>
          )}
        </span>
      </label>

      {/* Obrigatórios como na saída: sem o nível e a foto da volta, a
          diferença de combustível da viagem é a palavra de um contra o outro. */}
      <Segmentado
        rotulo="Combustível na volta"
        opcoes={opcoesCombustivel}
        valor={combustivel}
        aoMudar={setCombustivel}
        obrigatorio
      />

      <FotoCampo
        token={token}
        rotulo="Foto do painel"
        obrigatoria
        storageId={fotoId}
        aoEnviar={setFotoId}
      />

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-ink">
          Aconteceu algo na viagem?
        </span>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          placeholder="Avaria, barulho, pneu, multa…"
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink foco-campo"
        />
      </label>

      {erro && (
        <AlertaCard severidade="critico" role="alert">
          {erro}
        </AlertaCard>
      )}

      <BarraFormulario
        rotuloEnviar="Finalizar retorno"
        enviando={enviando}
        podeEnviar={Boolean(hodometro) && Boolean(combustivel) && fotoId !== null}
        faltando={faltandoDe([
          [!hodometro, "hodômetro"],
          [!combustivel, "combustível na volta"],
          [fotoId === null, "foto do painel"],
        ])}
        temTrabalho={Boolean(hodometro) || Boolean(combustivel) || fotoId !== null}
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
