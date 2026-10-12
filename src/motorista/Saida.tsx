import { useId, useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  ehSaidaBloqueada,
  mensagemErro,
  niveisCombustivel,
  opcoesCombustivel,
  rotuloNivelCombustivel,
} from "../ui/labels";
import { inputParaTimestamp } from "../ui/datas";
import {
  hodometroAbaixoDoMinimo,
  MensagemHodometroMinimo,
  type PreenchimentoDoChecklist,
} from "./Checklist";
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
  // O motorista corrigiu a leitura (hodômetro/combustível) neste passo? Sem
  // isto, um valor antigo do rascunho vence o do checklist refeito.
  leituraCorrigida: boolean;
};

// Passo 2 de 2 da saída: o destino. O que o checklist (passo 1) já perguntou —
// hodômetro, combustível e a foto do hodômetro — não se pergunta de novo: vem
// do checklist, em um resumo que o motorista pode corrigir. Antes este
// formulário repetia os três campos, e cada repetição empurrava quem tem pressa
// para digitar qualquer coisa só para passar.
//
// Sem checklist pendente (rascunho antigo, caminho que não passou pelo passo 1)
// o formulário continua pedindo a leitura inteira, como sempre pediu.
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
  /** A hora é a que o servidor carimbou; pode faltar numa versão antiga do servidor. */
  aoConcluir: (resultado: { hodometro: number; iniciadaEm?: number }) => void;
  aoCancelar: () => void;
}) {
  const abrir = useMutation(api.movimentacoes.abrir);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [checklistPendente] = useState<PreenchimentoDoChecklist | null>(
    rascunho.checklistPendente ?? null,
  );
  const daChecklist = checklistPendente !== null;
  const [leituraCorrigida, setLeituraCorrigida] = useState(
    rascunho.leituraCorrigida ?? false,
  );
  // O checklist que acabou de ser preenchido é o motivo de estar aqui, não um
  // formulário "retomado": o aviso só fala do que o motorista já digitou aqui.
  const [retomado] = useState(() =>
    daChecklist
      ? temConteudo({
          viagem: rascunho.viagem,
          destino: rascunho.destino,
          cidadeDestino: rascunho.cidadeDestino,
          retornoPrevisto: rascunho.retornoPrevisto,
          observacoes: rascunho.observacoes,
        })
      : temConteudo({ ...rascunho, checklistPendente: undefined }),
  );
  const [viagem, setViagem] = useState(rascunho.viagem ?? false);
  const [destino, setDestino] = useState(rascunho.destino ?? "");
  const [cidadeDestino, setCidadeDestino] = useState(
    rascunho.cidadeDestino ?? "",
  );
  const [retornoPrevisto, setRetornoPrevisto] = useState(
    rascunho.retornoPrevisto ?? "",
  );
  const [hodometro, setHodometro] = useState(() =>
    checklistPendente && !(rascunho.leituraCorrigida ?? false)
      ? String(checklistPendente.hodometro)
      : (rascunho.hodometro ?? ""),
  );
  const [combustivel, setCombustivel] = useState<Nivel | "">(() =>
    checklistPendente && !(rascunho.leituraCorrigida ?? false)
      ? (checklistPendente.nivelCombustivel ?? "")
      : (rascunho.combustivel ?? ""),
  );
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(
    rascunho.fotoId ?? null,
  );
  // A foto do painel é a do hodômetro que o checklist já exigiu — a mesma
  // evidência, tirada a mesma hora; pedir outra era o item mais caro do
  // formulário repetido.
  const fotoDoChecklist =
    checklistPendente?.fotos.find((f) => f.angulo === "hodometro")?.storageId ??
    null;
  const fotoPainelId = daChecklist ? fotoDoChecklist : fotoId;
  const [corrigindo, setCorrigindo] = useState(false);
  const [observacoes, setObservacoes] = useState(rascunho.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  // A recusa do servidor é algo que preencher de novo não resolve (veículo em
  // comodato, na oficina, CNH vencida)? Aí o formulário não tem conserto: o
  // botão de enviar vira "Voltar".
  const [recusada, setRecusada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const idMensagemHodometro = `${useId()}-hodometro`;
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
    leituraCorrigida,
  });

  // Sair de um formulário que o servidor não vai aceitar leva o rascunho junto:
  // senão o próximo "Iniciar saída" reabre o mesmo formulário ("Retomamos o que
  // você já tinha preenchido") com o aviso de retomada e o mesmo destino.
  function sairDoFormulario() {
    limparRascunho(chaveRascunho);
    aoCancelar();
  }

  // Editar a leitura responde ao erro que o servidor deu sobre ela: a mensagem
  // antiga não pode ficar na tela falando de um número que já mudou. A recusa
  // que nenhum campo resolve (comodato, oficina, CNH) fica.
  function limparErroDaLeitura() {
    if (!recusada) setErro(null);
  }

  function mudarHodometro(valor: string) {
    setHodometro(valor.replace(/\D/g, ""));
    setLeituraCorrigida(true);
    setConfirmandoHodometroIgual(false);
    limparErroDaLeitura();
  }

  async function enviarDeVerdade() {
    setErro(null);
    setRecusada(false);
    setEnviando(true);
    try {
      const resultado = await abrir({
        token,
        tipoUso: viagem ? "viagem" : "interno",
        destino,
        cidadeDestino: cidadeDestino || undefined,
        retornoPrevistoEm: viagem
          ? inputParaTimestamp(retornoPrevisto)
          : undefined,
        hodometroSaida: Number(hodometro),
        combustivelSaida: combustivel || undefined,
        fotoPainelSaidaId: fotoPainelId ?? undefined,
        observacoesSaida: observacoes || undefined,
        // O checklist leva a mesma leitura da saída, inclusive se foi corrigida
        // aqui: um número só, nos dois registros.
        checklist: checklistPendente
          ? {
              ...checklistPendente,
              hodometro: Number(hodometro),
              nivelCombustivel: combustivel || undefined,
            }
          : undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir({
        hodometro: Number(hodometro),
        iniciadaEm: (resultado as { iniciadaEm?: number } | undefined)
          ?.iniciadaEm,
      });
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

  const campoDestino = (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">
        Destino <span className="text-crit">*</span>
      </span>
      <input
        value={destino}
        onChange={(e) => setDestino(e.target.value)}
        required
        placeholder="Ex.: entrega rota centro"
        className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted-ink foco-campo"
      />
    </label>
  );

  const blocoViagem = (
    <>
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

      {viagem && (
        <>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-ink">
              Cidade de destino
            </span>
            <input
              value={cidadeDestino}
              onChange={(e) => setCidadeDestino(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink foco-campo"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-ink">
              Retorno previsto
            </span>
            <input
              type="date"
              value={retornoPrevisto}
              onChange={(e) => setRetornoPrevisto(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink foco-campo"
            />
          </label>
        </>
      )}
    </>
  );

  const hodometroAbaixo = hodometroAbaixoDoMinimo(hodometro, hodometroAtual);

  const campoHodometro = (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">
        Hodômetro de saída (km) <span className="text-crit">*</span>
      </span>
      <input
        value={hodometro}
        onChange={(e) => mudarHodometro(e.target.value)}
        inputMode="numeric"
        required
        placeholder={String(hodometroAtual)}
        aria-invalid={hodometroAbaixo}
        aria-describedby={idMensagemHodometro}
        className={`w-full rounded-lg border bg-surface px-4 py-3 text-center tabular-nums text-2xl text-ink placeholder:text-muted-ink foco-campo ${hodometroAbaixo ? "border-crit" : "border-line"}`}
      />
      <MensagemHodometroMinimo
        id={idMensagemHodometro}
        abaixo={hodometroAbaixo}
        minimo={hodometroAtual}
      />
    </label>
  );

  const campoCombustivel = (
    <Segmentado
      rotulo="Combustível"
      opcoes={opcoesCombustivel}
      valor={combustivel}
      aoMudar={(v) => {
        setCombustivel(v);
        setLeituraCorrigida(true);
        limparErroDaLeitura();
      }}
      permiteLimpar
    />
  );

  const campoObservacoes = (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">
        Observações <span className="font-normal">(opcional)</span>
      </span>
      <textarea
        value={observacoes}
        onChange={(e) => setObservacoes(e.target.value)}
        rows={2}
        className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink foco-campo"
      />
    </label>
  );

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      {daChecklist ? (
        <>
          {campoDestino}
          {blocoViagem}

          {/* A leitura vem do checklist. Só pede de novo quem a corrige. */}
          <section className="rounded-card border border-line/70 bg-surface p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink">
                  Leitura do checklist
                </h2>
                <p className="mt-1 tabular-nums text-xl font-semibold text-ink">
                  {Number(hodometro).toLocaleString("pt-BR")} km
                </p>
                <p className="mt-0.5 text-sm text-muted-ink">
                  Combustível{" "}
                  {combustivel ? rotuloNivelCombustivel[combustivel] : "não informado"}
                  {" · "}
                  {fotoPainelId ? "foto do hodômetro enviada" : "sem foto do hodômetro"}
                </p>
              </div>
              {!corrigindo && (
                <button
                  type="button"
                  onClick={() => setCorrigindo(true)}
                  className="min-h-11 shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink foco-toque"
                >
                  Corrigir
                </button>
              )}
            </div>

            {corrigindo && (
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                {campoHodometro}
                {campoCombustivel}
                <button
                  type="button"
                  onClick={() => setCorrigindo(false)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink foco-toque"
                >
                  Pronto
                </button>
              </div>
            )}
          </section>

          {campoObservacoes}
        </>
      ) : (
        <>
          {blocoViagem}
          {campoDestino}
          {campoHodometro}
          {campoCombustivel}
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
          {campoObservacoes}
        </>
      )}

      {erro &&
        (recusada ? (
          <AlertaCard
            severidade="critico"
            role="alert"
            titulo="A saída não foi aberta."
          >
            <span className="whitespace-pre-line">{erro}</span>
          </AlertaCard>
        ) : (
          <AlertaCard severidade="critico" role="alert">
            {erro}
          </AlertaCard>
        ))}

      {confirmandoHodometroIgual ? (
        <AlertaCard severidade="atencao" compacto role="alert">
          <p className="text-sm font-semibold text-ink">
            Hodômetro igual ao do último registro
          </p>
          <p className="mt-1 text-xs text-ink">
            Confirma que o veículo não rodou nada desde então?
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmandoHodometroIgual(false);
                setCorrigindo(true);
              }}
              className="min-h-12 flex-1 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink foco-toque"
            >
              Corrigir hodômetro
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={enviarDeVerdade}
              className="min-h-12 flex-1 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:bg-chip disabled:text-chip-ink foco-toque"
            >
              {enviando ? "Registrando…" : "Confirmar e continuar"}
            </button>
          </div>
        </AlertaCard>
      ) : (
        <BarraFormulario
          rotuloEnviar={
            recusada ? "Voltar" : viagem ? "Abrir viagem" : "Iniciar saída"
          }
          aoClicarEnviar={recusada ? sairDoFormulario : undefined}
          enviando={enviando}
          podeEnviar={
            recusada ||
            (Boolean(destino.trim()) &&
              Boolean(hodometro) &&
              !hodometroAbaixo &&
              fotoPainelId !== null)
          }
          faltando={faltandoDe([
            [!destino.trim(), "destino"],
            [!hodometro, "hodômetro"],
            [
              hodometroAbaixo,
              `hodômetro de pelo menos ${hodometroAtual.toLocaleString("pt-BR")} km`,
            ],
            [
              fotoPainelId === null,
              daChecklist ? "foto do hodômetro (do checklist)" : "foto do painel",
            ],
          ])}
          // Recusado, não há trabalho a proteger: o formulário nunca será
          // aceito, então Cancelar não pergunta se pode descartar.
          temTrabalho={
            !recusada &&
            (Boolean(destino.trim()) ||
              fotoPainelId !== null ||
              checklistPendente !== null)
          }
          aoCancelar={sairDoFormulario}
        />
      )}
    </form>
  );
}
