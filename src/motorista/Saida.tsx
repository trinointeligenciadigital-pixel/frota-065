import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mensagemErro, niveisCombustivel, opcoesCombustivel } from "../ui/labels";
import { inputParaTimestamp } from "../ui/datas";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Nivel = (typeof niveisCombustivel)[number];

type Rascunho = {
  viagem: boolean;
  destino: string;
  cidadeDestino: string;
  retornoPrevisto: string;
  hodometro: string;
  combustivel: Nivel | "";
  fotoId: Id<"_storage"> | null;
  observacoes: string;
};

// Saída do veículo. Mobile-first: o hodômetro é o campo que importa e vem
// grande, com o valor atual do veículo à vista para conferência.
export function MotoristaSaida({
  token,
  hodometroAtual,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroAtual: number;
  chaveRascunho: string;
  aoConcluir: () => void;
  aoCancelar: () => void;
}) {
  const abrir = useMutation(api.movimentacoes.abrir);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [viagem, setViagem] = useState(rascunho.viagem ?? false);
  const [destino, setDestino] = useState(rascunho.destino ?? "");
  const [cidadeDestino, setCidadeDestino] = useState(
    rascunho.cidadeDestino ?? "",
  );
  const [retornoPrevisto, setRetornoPrevisto] = useState(
    rascunho.retornoPrevisto ?? "",
  );
  const [hodometro, setHodometro] = useState(
    rascunho.hodometro ?? String(hodometroAtual),
  );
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
    viagem,
    destino,
    cidadeDestino,
    retornoPrevisto,
    hodometro,
    combustivel,
    fotoId,
    observacoes,
  });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await abrir({
        token,
        tipoUso: viagem ? "viagem" : "interno",
        destino,
        cidadeDestino: cidadeDestino || undefined,
        retornoPrevistoEm: viagem
          ? inputParaTimestamp(retornoPrevisto)
          : undefined,
        hodometroSaida: Number(hodometro),
        combustivelSaida: combustivel || undefined,
        fotoPainelSaidaId: fotoId ?? undefined,
        observacoesSaida: observacoes || undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir();
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <input
          type="checkbox"
          checked={viagem}
          onChange={(e) => setViagem(e.target.checked)}
          className="size-5 rounded border-line"
        />
        <span>
          <span className="block text-sm font-medium text-ink">
            É viagem longa
          </span>
          <span className="block text-xs text-muted-ink">
            Marque se vai pernoitar fora ou sair da região.
          </span>
        </span>
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Destino <span className="text-crit">*</span>
        </span>
        <input
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
          required
          placeholder="Ex.: entrega rota centro"
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      {viagem && (
        <>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-ink">
              Cidade de destino
            </span>
            <input
              value={cidadeDestino}
              onChange={(e) => setCidadeDestino(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-ink">
              Retorno previsto
            </span>
            <input
              type="date"
              value={retornoPrevisto}
              onChange={(e) => setRetornoPrevisto(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </label>
        </>
      )}

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Hodômetro de saída (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted-ink">
          Último registrado: {hodometroAtual.toLocaleString("pt-BR")} km. Não
          pode ser menor.
        </span>
      </label>

      <Segmentado
        rotulo="Combustível"
        opcoes={opcoesCombustivel}
        valor={combustivel}
        aoMudar={setCombustivel}
        permiteLimpar
      />

      <FotoCampo
        token={token}
        rotulo="Foto do painel"
        storageId={fotoId}
        aoEnviar={setFotoId}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">Observações</span>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      {erro && (
        <p role="alert" className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit">
          {erro}
        </p>
      )}

      <BarraFormulario
        rotuloEnviar={viagem ? "Abrir viagem" : "Iniciar saída"}
        enviando={enviando}
        podeEnviar={Boolean(destino.trim()) && Boolean(hodometro)}
        temTrabalho={Boolean(destino.trim()) || fotoId !== null}
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
