import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  ehSaidaBloqueada,
  mensagemErro,
  niveisCombustivel,
  opcoesCombustivel,
} from "../ui/labels";
import { inputParaTimestamp } from "../ui/datas";
import type { PreenchimentoDoChecklist } from "./Checklist";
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
  // O checklist de saída preenchido antes de chegar aqui, ainda NÃO gravado.
  // Viaja no mesmo rascunho para sobreviver a um recarregamento, e segue junto
  // com o pedido de saída (uma transação só no servidor).
  checklistPendente: PreenchimentoDoChecklist | null;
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
  // O checklist que acabou de ser preenchido é o motivo de estar aqui, não um
  // formulário "retomado": o aviso só fala do que o motorista já digitou aqui.
  const [retomado] = useState(() =>
    temConteudo({ ...rascunho, checklistPendente: undefined }),
  );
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
  const [checklistPendente] = useState<PreenchimentoDoChecklist | null>(
    rascunho.checklistPendente ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  // A recusa do servidor é algo que preencher de novo não resolve (veículo em
  // comodato, na oficina, CNH vencida)? Aí o formulário não tem conserto: o
  // botão de enviar vira "Voltar".
  const [recusada, setRecusada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // Hodômetro batendo com o último registrado é normal em abastecimento ou
  // manutenção, mas na saída é o sinal de que o motorista não olhou o
  // painel — daí o aviso só existir aqui, e não nos outros formulários.
  const [confirmandoHodometroIgual, setConfirmandoHodometroIgual] =
    useState(false);

  useRascunhoAuto(chaveRascunho, {
    viagem,
    destino,
    cidadeDestino,
    retornoPrevisto,
    hodometro,
    combustivel,
    fotoId,
    observacoes,
    checklistPendente,
  });

  // Sair de um formulário que o servidor não vai aceitar leva o rascunho junto:
  // senão o próximo "Iniciar saída" reabre o mesmo formulário ("Retomamos o que
  // você já tinha preenchido") com o aviso de retomada e o mesmo destino.
  function sairDoFormulario() {
    limparRascunho(chaveRascunho);
    aoCancelar();
  }

  async function enviarDeVerdade() {
    setErro(null);
    setRecusada(false);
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
        checklist: checklistPendente ?? undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir();
    } catch (err) {
      setErro(mensagemErro(err));
      setRecusada(ehSaidaBloqueada(err));
      // Qualquer erro do servidor fecha o painel de "hodômetro igual": ele
      // escondia Cancelar e Iniciar saída, e "Confirmar e continuar" só
      // reenviava o mesmo pedido para receber o mesmo erro.
      setConfirmandoHodometroIgual(false);
      setEnviando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (
      !confirmandoHodometroIgual &&
      Number(hodometro) === hodometroAtual
    ) {
      setConfirmandoHodometroIgual(true);
      return;
    }
    await enviarDeVerdade();
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <input
          type="checkbox"
          checked={viagem}
          onChange={(e) => setViagem(e.target.checked)}
          className="size-5 rounded-md border-line"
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
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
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
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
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
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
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
          onChange={(e) => {
            setHodometro(e.target.value.replace(/\D/g, ""));
            setConfirmandoHodometroIgual(false);
          }}
          inputMode="numeric"
          required
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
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
        obrigatoria
        storageId={fotoId}
        aoEnviar={setFotoId}
      />
      <p className="text-xs text-muted-ink">
        A foto do painel é obrigatória — é o registro do hodômetro e do
        combustível no momento da saída, sem depender do que foi digitado.
      </p>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">Observações</span>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      {erro &&
        (recusada ? (
          <div
            role="alert"
            className="rounded-xl border border-crit/30 bg-crit-soft px-4 py-3 text-crit"
          >
            <p className="text-sm font-semibold">A saída não foi aberta.</p>
            <p className="mt-1 text-base font-medium">{erro}</p>
          </div>
        ) : (
          <p
            role="alert"
            className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit"
          >
            {erro}
          </p>
        ))}

      {confirmandoHodometroIgual ? (
        <section className="rounded-xl border border-warn/40 bg-warn-soft p-3">
          <p className="text-sm font-semibold text-warn">
            Hodômetro igual ao do último registro
          </p>
          <p className="mt-1 text-xs text-warn">
            Confirma que o veículo não rodou nada desde então?
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmandoHodometroIgual(false)}
              className="min-h-12 flex-1 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              Corrigir hodômetro
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={enviarDeVerdade}
              className="min-h-12 flex-1 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:bg-chip disabled:text-chip-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              {enviando ? "Registrando…" : "Confirmar e continuar"}
            </button>
          </div>
        </section>
      ) : (
        <BarraFormulario
          rotuloEnviar={
            recusada ? "Voltar" : viagem ? "Abrir viagem" : "Iniciar saída"
          }
          aoClicarEnviar={recusada ? sairDoFormulario : undefined}
          enviando={enviando}
          podeEnviar={
            recusada ||
            (Boolean(destino.trim()) && Boolean(hodometro) && fotoId !== null)
          }
          // Recusado, não há trabalho a proteger: o formulário nunca será
          // aceito, então Cancelar não pergunta se pode descartar.
          temTrabalho={
            !recusada &&
            (Boolean(destino.trim()) ||
              fotoId !== null ||
              checklistPendente !== null)
          }
          aoCancelar={sairDoFormulario}
        />
      )}
    </form>
  );
}
