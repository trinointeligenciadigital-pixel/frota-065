import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao, Selo } from "../../ui/primitives";
import { formatarData, formatarDataHora } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import {
  mensagemErro,
  responsaveisFinanceiros,
  rotuloGravidadeMulta,
  rotuloOrigemSugestao,
  rotuloResponsavel,
  rotuloStatusIndicacao,
  rotuloStatusPagamento,
  rotuloStatusRecurso,
  statusPagamentoOpcoes,
  statusRecursoOpcoes,
} from "../../ui/labels";
import { HistoricoDoRegistro } from "../Auditoria";

export function MultaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [agora] = useState(() => Date.now());
  const dados = useQuery(api.multas.obter, {
    multaId: id as Id<"multas">,
    agora,
  });

  if (dados === undefined) {
    return <div className="h-64 animate-pulse rounded-xl bg-chip" />;
  }

  const { multa: m, candidatos } = dados;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${m.veiculoId}`}
              className="font-mono text-2xl font-semibold tracking-wider hover:text-primary"
            >
              {m.placa}
            </Link>
            <Selo
              cor={
                m.statusIndicacao === "indicada"
                  ? "verde"
                  : m.statusIndicacao === "expirada"
                    ? "vermelho"
                    : m.statusIndicacao === "nao_aplicavel"
                      ? "cinza"
                      : "amarelo"
              }
            >
              {rotuloStatusIndicacao[m.statusIndicacao]}
            </Selo>
          </div>
          <p className="mt-1 text-sm text-muted-ink">
            Auto {m.autoInfracao} · {m.orgaoAutuador}
          </p>
        </div>
        <Botao variante="secundario" onClick={() => navigate("/multas")}>
          Voltar
        </Botao>
      </div>

      <PainelPrazo multa={m} />

      <Cartao className="p-5">
        <h2 className="text-sm font-semibold">A infração</h2>
        <p className="mt-2 text-sm text-ink">{m.descricao}</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-ink">Cometida em</dt>
            <dd>{formatarDataHora(m.cometidaEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Local</dt>
            <dd>{m.local}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Gravidade</dt>
            <dd>
              {rotuloGravidadeMulta[m.gravidade]} · {m.pontos} ponto
              {m.pontos === 1 ? "" : "s"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Valor</dt>
            <dd className="font-mono font-semibold">{formatarMoeda(m.valor)}</dd>
          </div>
        </dl>
      </Cartao>

      {m.statusIndicacao === "pendente" || m.statusIndicacao === "expirada" ? (
        <Indicacao multa={m} candidatos={candidatos} />
      ) : m.motoristaIndicadoId ? (
        <Cartao className="p-5">
          <h2 className="text-sm font-semibold">Condutor indicado</h2>
          <p className="mt-2 text-lg font-medium text-ink">{m.indicadoNome}</p>
          <p className="mt-1 text-xs text-muted-ink">
            Indicado em {formatarDataHora(m.indicadaEm)}
            {m.cienciaConfirmadaEm
              ? ` · ciência confirmada pelo motorista em ${formatarData(m.cienciaConfirmadaEm)}`
              : " · aguardando o motorista dar ciência no app"}
          </p>
        </Cartao>
      ) : (
        <Cartao className="p-5 text-sm text-muted-ink">
          Esta multa foi marcada como sem indicação aplicável.
        </Cartao>
      )}

      <Situacao multa={m} />

      <Cartao className="p-5">
        <h2 className="text-sm font-semibold">Histórico desta multa</h2>
        <p className="mt-1 text-xs text-muted-ink">
          Quem lançou, quem indicou, o que mudou e quando. Não pode ser editado
          nem apagado.
        </p>
        <div className="mt-3">
          <HistoricoDoRegistro tabela="multas" registroId={m._id} />
        </div>
      </Cartao>
    </div>
  );
}

type MultaDetalhada = {
  _id: Id<"multas">;
  veiculoId: Id<"veiculos">;
  autoInfracao: string;
  orgaoAutuador: string;
  descricao: string;
  local: string;
  cometidaEm: number;
  notificadaEm?: number;
  prazoIndicacaoEm: number;
  valor: number;
  pontos: number;
  gravidade: string;
  placa: string;
  statusIndicacao: string;
  statusRecurso: string;
  statusPagamento: string;
  responsavelFinanceiro: string;
  severidade: "expirado" | "critico" | "atencao" | "normal";
  diasRestantes: number;
  origemSugestao?: string;
  motoristaSugeridoId?: Id<"motoristas">;
  motoristaIndicadoId?: Id<"motoristas">;
  sugeridoNome?: string;
  indicadoNome?: string;
  explicacaoSugestao: string;
  indicadaEm?: number;
  cienciaConfirmadaEm?: number;
};

// O prazo é o que a tela precisa gritar. Em dias, escrito, com a consequência
// dita por extenso — "expirado" sozinho não diz que a empresa vai pagar dobrado.
function PainelPrazo({ multa: m }: { multa: MultaDetalhada }) {
  if (m.statusIndicacao === "indicada" || m.statusIndicacao === "nao_aplicavel") {
    return null;
  }

  if (m.severidade === "expirado") {
    return (
      <div className="rounded-xl bg-crit-soft px-4 py-3 text-sm text-crit">
        <strong className="font-semibold">
          Prazo vencido há {Math.abs(m.diasRestantes)} dia
          {Math.abs(m.diasRestantes) === 1 ? "" : "s"}.
        </strong>{" "}
        O prazo de 30 dias contados da notificação ({formatarData(m.notificadaEm)}
        ) terminou em {formatarData(m.prazoIndicacaoEm)}. Sem indicação no prazo,
        a multa é cobrada em dobro da empresa. Indicar agora ainda registra quem
        dirigia, para o histórico.
      </div>
    );
  }

  const classe =
    m.severidade === "critico"
      ? "bg-crit-soft text-crit"
      : m.severidade === "atencao"
        ? "bg-warn-soft text-warn"
        : "bg-info-soft text-info";

  return (
    <div className={`rounded-xl px-4 py-3 text-sm ${classe}`}>
      <strong className="font-semibold">
        {m.diasRestantes === 0
          ? "Último dia para indicar o condutor."
          : `${m.diasRestantes} dia${m.diasRestantes === 1 ? "" : "s"} para indicar o condutor.`}
      </strong>{" "}
      Prazo até {formatarData(m.prazoIndicacaoEm)}, contado da notificação em{" "}
      {formatarData(m.notificadaEm)}. Passando disso, a multa é paga em dobro.
    </div>
  );
}

function Indicacao({
  multa: m,
  candidatos,
}: {
  multa: MultaDetalhada;
  candidatos: { _id: Id<"motoristas">; nome: string; tipo: string }[];
}) {
  const indicar = useMutation(api.multas.indicar);
  const marcarNaoAplicavel = useMutation(api.multas.marcarNaoAplicavel);
  const [escolhido, setEscolhido] = useState<string>(
    m.motoristaSugeridoId ?? "",
  );
  const [confirmo, setConfirmo] = useState(false);
  const [motivoNA, setMotivoNA] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const ambigua = m.origemSugestao === "ambigua";
  const divergiu =
    escolhido !== "" &&
    m.motoristaSugeridoId !== undefined &&
    escolhido !== m.motoristaSugeridoId;

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-semibold">Indicação de condutor</h2>

      {/* A sugestão vem com a justificativa. Sugestão sem explicação vira
          confirmação no automático — que é exatamente o que não pode acontecer
          quando o efeito é transferir pontos na CNH de alguém. */}
      <div
        className={`mt-3 rounded-lg px-3 py-2.5 text-sm ${
          ambigua || !m.motoristaSugeridoId
            ? "bg-warn-soft text-warn"
            : "bg-chip text-chip-ink"
        }`}
      >
        <div className="text-xs font-medium uppercase tracking-wide opacity-70">
          {rotuloOrigemSugestao[m.origemSugestao ?? "nenhuma"]}
        </div>
        <p className="mt-1">{m.explicacaoSugestao}</p>
      </div>

      <div className="mt-4 space-y-3">
        <Selecao
          label="Condutor a indicar"
          value={escolhido}
          onChange={(e) => {
            setEscolhido(e.target.value);
            setConfirmo(false);
          }}
        >
          <option value="">Escolha quem dirigia</option>
          {candidatos.map((c) => (
            <option key={c._id} value={c._id}>
              {c.nome}
              {c._id === m.motoristaSugeridoId ? " (sugerido)" : ""}
            </option>
          ))}
        </Selecao>

        {candidatos.length === 0 && (
          <p className="text-xs text-warn">
            Nenhum motorista tem acesso liberado a este veículo. Libere o acesso
            no cadastro do motorista para poder indicá-lo.
          </p>
        )}

        {divergiu && (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            Você está indicando alguém diferente do sugerido. Isso é registrado
            em logsAuditoria — é assim que se descobre se a sugestão automática
            está errando.
          </p>
        )}

        <label className="flex items-start gap-2 rounded-lg bg-ground p-3 text-sm">
          <input
            type="checkbox"
            checked={confirmo}
            onChange={(e) => setConfirmo(e.target.checked)}
            className="mt-0.5 size-4 rounded border-line"
          />
          <span>
            Confirmo que conferi quem estava com o veículo em{" "}
            {formatarDataHora(m.cometidaEm)}.
            <span className="mt-0.5 block text-xs text-muted-ink">
              A indicação transfere os {m.pontos} ponto
              {m.pontos === 1 ? "" : "s"} para a CNH dessa pessoa. Não é
              reversível pelo sistema.
            </span>
          </span>
        </label>

        {erro && <p className="text-sm text-crit">{erro}</p>}

        <div className="flex flex-wrap gap-2">
          <Botao
            disabled={ocupado || !escolhido || !confirmo}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await indicar({
                  multaId: m._id,
                  motoristaId: escolhido as Id<"motoristas">,
                  confirmo: true,
                });
              } catch (err) {
                setErro(mensagemErro(err));
              } finally {
                setOcupado(false);
              }
            }}
          >
            Indicar condutor
          </Botao>
          <Botao
            variante="secundario"
            onClick={() => setMotivoNA(motivoNA === null ? "" : null)}
          >
            {motivoNA === null ? "Não cabe indicação" : "Cancelar"}
          </Botao>
        </div>

        {motivoNA !== null && (
          <div className="space-y-2 border-t border-line pt-3">
            <p className="text-xs text-muted-ink">
              Use para infração sem condutor identificável — estacionamento
              irregular, falta de licenciamento. O prazo para de correr.
            </p>
            <Campo
              label="Por que não cabe indicação"
              value={motivoNA}
              onChange={(e) => setMotivoNA(e.target.value)}
              placeholder="Estacionamento irregular com o veículo parado na garagem"
            />
            <Botao
              variante="secundario"
              disabled={ocupado || motivoNA.trim().length < 5}
              onClick={async () => {
                setErro(null);
                setOcupado(true);
                try {
                  await marcarNaoAplicavel({
                    multaId: m._id,
                    motivo: motivoNA,
                  });
                  setMotivoNA(null);
                } catch (err) {
                  setErro(mensagemErro(err));
                } finally {
                  setOcupado(false);
                }
              }}
            >
              Marcar como sem indicação
            </Botao>
          </div>
        )}
      </div>
    </Cartao>
  );
}

function Situacao({ multa: m }: { multa: MultaDetalhada }) {
  const atualizar = useMutation(api.multas.atualizarSituacao);
  const [erro, setErro] = useState<string | null>(null);

  async function mudar(campo: string, valor: string) {
    setErro(null);
    try {
      await atualizar({ multaId: m._id, [campo]: valor } as never);
    } catch (err) {
      setErro(mensagemErro(err));
    }
  }

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-semibold">Situação</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Selecao
          label="Recurso"
          value={m.statusRecurso}
          onChange={(e) => mudar("statusRecurso", e.target.value)}
        >
          {statusRecursoOpcoes.map((s) => (
            <option key={s} value={s}>
              {rotuloStatusRecurso[s]}
            </option>
          ))}
        </Selecao>
        <Selecao
          label="Pagamento"
          value={m.statusPagamento}
          onChange={(e) => mudar("statusPagamento", e.target.value)}
        >
          {statusPagamentoOpcoes.map((s) => (
            <option key={s} value={s}>
              {rotuloStatusPagamento[s]}
            </option>
          ))}
        </Selecao>
        <Selecao
          label="Quem paga"
          value={m.responsavelFinanceiro}
          onChange={(e) => mudar("responsavelFinanceiro", e.target.value)}
        >
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>
      </div>
      {erro && <p className="mt-3 text-sm text-crit">{erro}</p>}
    </Cartao>
  );
}
