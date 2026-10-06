import { useState } from "react";
import { useAgora } from "@/lib/agora";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { DURACAO_AVISO_MS, avisoComDesfazer } from "@/lib/avisos";
import { ArrowLeftRight, CalendarClock, ClipboardList, Fuel, TriangleAlert, Users, Wrench } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { classificarFato } from "../../../convex/lib/fila";
import { Botao, Campo } from "../../ui/primitives";
import { QRCodeImg } from "../../ui/QRCode";
import { formatarData, formatarDataHora } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import {
  ActionBar,
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  SectionCard,
  SectionHeader,
  StatsCard,
  StatusBadge,
  Timeline,
  TimelineItem,
  corParaTom,
  AlertaCard,
} from "@/components/patterns";
import {
  corSituacaoPlano,
  corStatusVeiculo,
  itensChecklistPadrao,
  mensagemErro,
  rotuloCombustivel,
  rotuloGravidade,
  rotuloMotivoEspera,
  rotuloResponsavel,
  rotuloSituacaoPlano,
  rotuloStatusMovimentacao,
  rotuloStatusVeiculo,
  rotuloTipoChecklist,
  rotuloTipoManutencao,
  rotuloTipoUso,
  rotuloTipoVeiculo,
} from "../../ui/labels";

export function VeiculoDetalhe({ papel }: { papel: "admin" | "gestor" }) {
  const { id } = useParams<{ id: string }>();
  const veiculoId = id as Id<"veiculos">;
  const veiculo = useQuery(api.veiculos.obter, { veiculoId });
  const rotacionar = useMutation(api.veiculos.rotacionarToken);
  const definirAtivo = useMutation(api.veiculos.definirAtivo);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmandoStatus, setConfirmandoStatus] = useState(false);
  const [confirmandoQr, setConfirmandoQr] = useState(false);

  if (veiculo === undefined) {
    return <LoadingSkeleton variant="pagina" />;
  }

  const linkAcesso = `${window.location.origin}/v/${veiculo.tokenAcesso}`;

  async function acao(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/veiculos"
            className="text-xs font-medium text-muted-ink hover:text-ink"
          >
            ← Veículos
          </Link>
          <div className="mt-1 flex items-center gap-3">
            {/* Token Plate exato (DESIGN.md §3): mono, 600, 1,5rem, tracking 0,05em. */}
            <h1 className="font-mono text-titulo-pagina font-semibold tracking-[0.05em]">
              {veiculo.placa}
            </h1>
            <StatusBadge status={veiculo.ativo ? corParaTom(corStatusVeiculo(veiculo.status)) : "neutral"}>
              {veiculo.ativo ? rotuloStatusVeiculo[veiculo.status] : "Inativo"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-muted-ink">
            {veiculo.marca} {veiculo.modelo} · {veiculo.ano}
          </p>
        </div>
        <Link to={`/veiculos/${veiculo._id}/editar`}>
          <Botao variante="secundario">Editar</Botao>
        </Link>
      </div>

      {erro && (
        <AlertaCard severidade="critico">{erro}</AlertaCard>
      )}

      <AlertasVeiculo veiculoId={veiculo._id} status={veiculo.status} />

      <ResumoRapido veiculoId={veiculo._id} hodometroAtual={veiculo.hodometroAtual} />

      {/* items-start: cada cartão tem a altura do próprio conteúdo. Esticados
          à altura do QR, o "Dados" ficava com um vazio embaixo quando os campos
          sem valor saíram. */}
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard title="Dados" className="lg:col-span-2">
          {veiculo.fotoUrl && (
            <img
              src={veiculo.fotoUrl}
              alt={`Veículo de placa ${veiculo.placa}`}
              className="mb-4 max-h-56 w-full rounded-lg object-cover"
            />
          )}
          {/* Campo sem valor não aparece: um "—" ocupa linha e diz que falta,
              mas não deixa fazer nada a respeito. Em vez disso, um link
              discreto leva ao formulário quando falta alguma coisa. */}
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
            <Dado rotulo="Tipo" valor={rotuloTipoVeiculo[veiculo.tipo]} />
            <Dado
              rotulo="Combustível"
              valor={rotuloCombustivel[veiculo.combustivel]}
            />
            {veiculo.cor && <Dado rotulo="Cor" valor={veiculo.cor} />}
            {veiculo.renavam && <Dado rotulo="RENAVAM" valor={veiculo.renavam} />}
            {veiculo.chassi && <Dado rotulo="Chassi" valor={veiculo.chassi} />}
            {veiculo.cidadeBase && (
              <Dado rotulo="Cidade base" valor={veiculo.cidadeBase} />
            )}
          </dl>
          {(!veiculo.cor ||
            !veiculo.renavam ||
            !veiculo.chassi ||
            !veiculo.cidadeBase) && (
            <Link
              to={`/veiculos/${veiculo._id}/editar`}
              className="mt-4 inline-block rounded-md text-xs font-medium text-muted-ink underline underline-offset-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              Completar dados
            </Link>
          )}
          {veiculo.observacoes && (
            <p className="mt-4 rounded-lg bg-chip p-3 text-sm text-ink">
              {veiculo.observacoes}
            </p>
          )}
        </SectionCard>

        <SectionCard title="QR de acesso" className="flex flex-col items-center gap-3 text-center">
          <div className="rounded-lg bg-white p-3">
            <QRCodeImg texto={linkAcesso} tamanho={180} />
          </div>
          <p className="break-all text-center font-mono text-legenda text-muted-ink">
            {linkAcesso}
          </p>
          {/* A etiqueta impressa é o que vai para o para-brisa. Sai daqui com
              a marca da empresa e a placa, para ninguém colar o adesivo no
              carro errado. */}
          <Link to={`/veiculos/${veiculo._id}/qr`} className="w-full">
            <Botao className="w-full">Imprimir etiqueta</Botao>
          </Link>
          <Botao
            variante="secundario"
            className="w-full"
            disabled={ocupado}
            onClick={() => setConfirmandoQr(true)}
          >
            Rotacionar QR
          </Botao>
          <p className="text-center text-legenda text-muted-ink">
            Rotacionar invalida o adesivo antigo.
          </p>
          <ConfirmDialog
            aberto={confirmandoQr}
            aoMudar={setConfirmandoQr}
            titulo={`Rotacionar o QR de ${veiculo.placa}?`}
            descricao="O adesivo que está no veículo para de funcionar na hora e precisa ser impresso e trocado."
            textoConfirmar="Rotacionar"
            destrutivo
            ocupado={ocupado}
            aoConfirmar={() => {
              setConfirmandoQr(false);
              void acao(() =>
                rotacionar({ veiculoId: veiculo._id }).then(() =>
                  toast.success(
                    "QR rotacionado. Imprima a nova etiqueta e troque o adesivo.",
                    { duration: DURACAO_AVISO_MS },
                  ),
                ),
              );
            }}
          />
        </SectionCard>
      </div>

      <HistoricoMovimentacoes veiculoId={veiculo._id} />

      <Combustivel veiculoId={veiculo._id} />

      <Manutencao veiculoId={veiculo._id} />

      <AvariasDoVeiculo veiculoId={veiculo._id} />

      <ChecklistsDoVeiculo veiculoId={veiculo._id} />

      <SectionHeader title="Administração" className="pt-2" />

      <div className="grid gap-4 lg:grid-cols-2">
        {veiculo.ativo && (
          <ParadaDeManutencao veiculoId={veiculo._id} status={veiculo.status} />
        )}

        {papel === "admin" && (
          <AjusteHodometro
            veiculoId={veiculo._id}
            hodometroAtual={veiculo.hodometroAtual}
          />
        )}
      </div>

      <QuemAcessa veiculoId={veiculo._id} />

      {papel === "admin" && (
        <SectionCard>
          <ActionBar align="between">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                {veiculo.ativo ? "Inativar veículo" : "Reativar veículo"}
              </h2>
              <p className="text-xs text-muted-ink">
                {veiculo.ativo
                  ? "Remove o veículo da operação sem apagar o histórico."
                  : "Devolve o veículo à operação."}
              </p>
            </div>
            <Botao
              variante={veiculo.ativo ? "perigo" : "secundario"}
              disabled={ocupado}
              onClick={() =>
                veiculo.ativo
                  ? setConfirmandoStatus(true)
                  : acao(() =>
                      definirAtivo({ veiculoId: veiculo._id, ativo: true }).then(() =>
                        avisoComDesfazer("Veículo reativado.", () =>
                          definirAtivo({ veiculoId: veiculo._id, ativo: false }),
                        ),
                      ),
                    )
              }
            >
              {veiculo.ativo ? "Inativar" : "Reativar"}
            </Botao>
          </ActionBar>

          <ConfirmDialog
            aberto={confirmandoStatus}
            aoMudar={setConfirmandoStatus}
            titulo={`Inativar ${veiculo.placa}?`}
            descricao="O veículo sai das listas de operação e deixa de receber saídas, mas o histórico continua acessível e ele pode ser reativado depois."
            textoConfirmar="Inativar"
            destrutivo
            ocupado={ocupado}
            aoConfirmar={() => {
              setConfirmandoStatus(false);
              void acao(() =>
                definirAtivo({ veiculoId: veiculo._id, ativo: false }).then(() =>
                  avisoComDesfazer("Veículo inativado.", () =>
                    definirAtivo({ veiculoId: veiculo._id, ativo: true }),
                  ),
                ),
              );
            }}
          />
        </SectionCard>
      )}
    </div>
  );
}

// Resumo rápido — os quatro números que respondem "está tudo bem com este
// carro?" sem abrir nenhuma seção abaixo. As mesmas queries que Manutencao,
// AvariasDoVeiculo e Combustivel já fazem — o Convex deduplica a assinatura,
// então repetir a chamada aqui não dobra o tráfego.
function ResumoRapido({
  veiculoId,
  hodometroAtual,
}: {
  veiculoId: Id<"veiculos">;
  hodometroAtual: number;
}) {
  const agora = useAgora();
  const avarias = useQuery(api.avarias.porVeiculo, { veiculoId, limite: 5 });
  const planos = useQuery(api.manutencoes.planosDoVeiculo, { veiculoId, agora });
  const combustivel = useQuery(api.abastecimentos.porVeiculo, {
    veiculoId,
    limite: 10,
  });

  const avariasAbertas = avarias?.filter((a) => a.status === "aberta").length;
  const proximaRevisao = (planos ?? [])
    .filter((p) => p.ativo)
    .sort((a, b) => a.ordem - b.ordem)[0];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <StatsCard label="Hodômetro" value={`${hodometroAtual.toLocaleString("pt-BR")} km`} />
      <StatsCard
        label="Avarias abertas"
        value={avariasAbertas}
        emphasized={Boolean(avariasAbertas && avariasAbertas > 0)}
      />
      <StatsCard
        label="Próxima revisão"
        value={proximaRevisao ? proximaRevisao.tipoServico : planos === undefined ? undefined : "—"}
        hint={proximaRevisao?.texto}
      />
      <StatsCard
        label="Consumo médio"
        value={
          combustivel?.consumoMedio !== undefined
            ? `${combustivel.consumoMedio.toLocaleString("pt-BR")} km/l`
            : combustivel === undefined
              ? undefined
              : "—"
        }
      />
    </div>
  );
}

// Só o que pede decisão agora — avaria crítica, revisão vencida ou o carro já
// parado. O resto já está contado no Resumo rápido; isto é só o que muda o
// que fazer hoje.
function AlertasVeiculo({
  veiculoId,
  status,
}: {
  veiculoId: Id<"veiculos">;
  status: string;
}) {
  const agora = useAgora();
  const avarias = useQuery(api.avarias.porVeiculo, { veiculoId, limite: 5 });
  const planos = useQuery(api.manutencoes.planosDoVeiculo, { veiculoId, agora });

  const criticas = (avarias ?? []).filter(
    (a) => a.status === "aberta" && a.gravidade === "critica",
  );
  const vencidas = (planos ?? []).filter((p) => p.ativo && p.status === "vencida");

  if (status !== "manutencao" && criticas.length === 0 && vencidas.length === 0) {
    return null;
  }

  // A gravidade de cada banner vem da mesma régua da Fila do dia
  // (convex/lib/fila.ts): o que é crítico lá é crítico aqui.
  const gravidadeParado = classificarFato({ tipo: "veiculo_parado" })!.severidade;
  const gravidadeAvaria = classificarFato({
    tipo: "avaria_critica",
    diasEmAberto: 0,
  })!.severidade;
  const gravidadeRevisao = classificarFato({
    tipo: "revisao",
    vencida: true,
  })!.severidade;

  return (
    <div className="space-y-2">
      {status === "manutencao" && (
        <AlertaCard severidade={gravidadeParado}>
          <strong className="font-semibold">Parado para manutenção</strong> —
          ninguém abre saída nem recebe este veículo em comodato agora.
        </AlertaCard>
      )}
      {criticas.length > 0 && (
        <AlertaCard severidade={gravidadeAvaria}>
          <strong className="font-semibold">
            {criticas.length} avaria{criticas.length === 1 ? "" : "s"} crítica
            {criticas.length === 1 ? "" : "s"} em aberto
          </strong>
        </AlertaCard>
      )}
      {vencidas.length > 0 && (
        <AlertaCard severidade={gravidadeRevisao}>
          <strong className="font-semibold">
            {vencidas.length} revisão{vencidas.length === 1 ? "" : "ões"} vencida
            {vencidas.length === 1 ? "" : "s"}
          </strong>{" "}
          — {vencidas.map((p) => p.tipoServico).join(", ")}.
        </AlertaCard>
      )}
    </div>
  );
}

function HistoricoMovimentacoes({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const historico = useQuery(api.movimentacoes.porVeiculo, { veiculoId });

  return (
    <SectionCard title="Últimas movimentações">
      {historico === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : historico.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={ArrowLeftRight}
          title="Nenhuma saída registrada neste veículo."
          description="As saídas abertas pelos motoristas aparecem aqui."
        />
      ) : (
        <Timeline>
          {historico.map((m) => (
            <TimelineItem
              key={m._id}
              icon={ArrowLeftRight}
              tone={
                m.status === "aberta"
                  ? "info"
                  : m.status === "encerrada_pelo_admin"
                    ? "critical"
                    : "success"
              }
              title={
                <span className="flex items-center gap-2">
                  <span className="truncate">{m.destino}</span>
                  <StatusBadge
                    status={
                      m.status === "aberta"
                        ? "info"
                        : m.status === "encerrada_pelo_admin"
                          ? "critical"
                          : "success"
                    }
                  >
                    {rotuloStatusMovimentacao[m.status]}
                  </StatusBadge>
                </span>
              }
              meta={
                m.kmPercorridos !== undefined
                  ? `${m.kmPercorridos.toLocaleString("pt-BR")} km`
                  : "em curso"
              }
            >
              <div className="text-xs text-muted-ink">
                {m.motoristaNome} · {rotuloTipoUso[m.tipoUso]} ·{" "}
                {formatarDataHora(m.iniciadaEm)}
              </div>
            </TimelineItem>
          ))}
        </Timeline>
      )}
    </SectionCard>
  );
}

// Consumo deste veículo. Aqui a pergunta é de manutenção, não de custo: km/l
// que despenca é sintoma mecânico antes de ser conta alta — e o número só
// existe entre dois tanques cheios.
function Combustivel({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const dados = useQuery(api.abastecimentos.porVeiculo, {
    veiculoId,
    limite: 10,
  });

  return (
    <SectionCard
      title="Combustível"
      action={
        dados && dados.consumoMedio !== undefined ? (
          <span className="tabular-nums text-sm text-ink">
            média {dados.consumoMedio.toLocaleString("pt-BR")} km/l
            {dados.custoPorKmMedio !== undefined && (
              <span className="text-muted-ink">
                {" "}
                · {formatarMoeda(Math.round(dados.custoPorKmMedio))} por km
              </span>
            )}
          </span>
        ) : undefined
      }
    >
      {dados === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : dados.itens.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={Fuel}
          title="Nenhum abastecimento registrado neste veículo."
          description="Os abastecimentos lançados pelo motorista aparecem aqui."
        />
      ) : (
        <Timeline>
          {dados.itens.map((a) => (
            <TimelineItem
              key={a._id}
              icon={Fuel}
              tone="neutral"
              title={
                <span className="flex items-center gap-2">
                  <span>
                    {a.litros.toLocaleString("pt-BR")} L ·{" "}
                    {formatarMoeda(a.valorTotal)}
                  </span>
                  {!a.tanqueCheio && <StatusBadge status="neutral">Parcial</StatusBadge>}
                </span>
              }
              meta={
                a.consumoKmL !== undefined
                  ? `${a.consumoKmL.toLocaleString("pt-BR")} km/l`
                  : "sem medida"
              }
            >
              <div className="text-xs text-muted-ink">
                {formatarData(a.dataEm)} · {a.motoristaNome} ·{" "}
                {a.hodometro.toLocaleString("pt-BR")} km · por conta{" "}
                {rotuloResponsavel[a.responsavelFinanceiro]?.toLowerCase()}
              </div>
            </TimelineItem>
          ))}
        </Timeline>
      )}
    </SectionCard>
  );
}

// Revisões e serviços deste veículo. A pergunta aqui é a do pátio: este carro
// está em dia para rodar? — e ela se responde pelo plano, não pela última nota.
function Manutencao({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const agora = useAgora();
  const planos = useQuery(api.manutencoes.planosDoVeiculo, {
    veiculoId,
    agora,
  });
  const servicos = useQuery(api.manutencoes.porVeiculo, {
    veiculoId,
    limite: 8,
  });

  const ativos = (planos ?? []).filter((p) => p.ativo);

  return (
    <SectionCard
      title="Manutenção"
      action={
        <Link to="/manutencao" className="text-xs font-medium text-ink hover:text-muted-ink">
          Ver manutenção →
        </Link>
      }
    >
      {planos === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : ativos.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={CalendarClock}
          title="Nenhum plano preventivo para este veículo."
          description="Crie um plano em Manutenção para ser avisado antes da próxima revisão."
          action={
            <Link to="/manutencao">
              <Botao variante="secundario">Ir para Manutenção</Botao>
            </Link>
          }
        />
      ) : (
        <ul className="space-y-2">
          {ativos.map((p) => (
            <li
              key={p._id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <span className="text-ink">{p.tipoServico}</span>
                <StatusBadge status={corParaTom(corSituacaoPlano(p.status))}>
                  {rotuloSituacaoPlano[p.status] ?? p.status}
                </StatusBadge>
              </span>
              <span className="text-xs text-muted-ink">
                {p.texto}
                {p.proximaEmKm !== undefined && (
                  <> · alvo {p.proximaEmKm.toLocaleString("pt-BR")} km</>
                )}
                {p.proximaEmData !== undefined && (
                  <> · até {formatarData(p.proximaEmData)}</>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {servicos && servicos.itens.length > 0 && (
        <Timeline className="mt-4 border-t-0 pt-4">
          {servicos.itens.map((m) => (
            <TimelineItem
              key={m._id}
              icon={Wrench}
              tone={m.tipo === "preventiva" ? "info" : "warning"}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span>{m.descricao}</span>
                  <StatusBadge status={m.tipo === "preventiva" ? "info" : "warning"}>
                    {rotuloTipoManutencao[m.tipo]}
                  </StatusBadge>
                  {m.statusComprovacao === "pendente" && (
                    <StatusBadge status="warning">Aguardando comprovante</StatusBadge>
                  )}
                </span>
              }
              meta={m.valor !== undefined ? formatarMoeda(m.valor) : "—"}
            >
              <div className="text-xs text-muted-ink">
                {formatarData(m.dataEm)} · {m.hodometro.toLocaleString("pt-BR")} km
                {m.oficina ? ` · ${m.oficina}` : ""} · por conta{" "}
                {rotuloResponsavel[m.responsavelFinanceiro]?.toLowerCase()}
              </div>
            </TimelineItem>
          ))}
        </Timeline>
      )}
    </SectionCard>
  );
}

// Avarias comunicadas pelo motorista — o "aconteceu agora", separado do
// checklist de rotina. Fica só leitura aqui; a baixa acontece na lista geral,
// onde dá para ver todos os veículos de uma vez.
function AvariasDoVeiculo({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const avarias = useQuery(api.avarias.porVeiculo, { veiculoId, limite: 5 });
  const abertas = (avarias ?? []).filter((a) => a.status === "aberta");

  if (avarias !== undefined && avarias.length === 0) return null;

  return (
    <SectionCard
      title="Avarias comunicadas"
      action={
        <Link to="/avarias" className="text-xs font-medium text-ink hover:text-muted-ink">
          Ver todas →
        </Link>
      }
    >
      {avarias === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : (
        <Timeline>
          {avarias.map((a) => (
            <TimelineItem
              key={a._id}
              icon={TriangleAlert}
              tone={
                a.gravidade === "critica"
                  ? "critical"
                  : a.gravidade === "media"
                    ? "warning"
                    : "neutral"
              }
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate">{a.descricao}</span>
                  <StatusBadge
                    status={
                      a.gravidade === "critica"
                        ? "critical"
                        : a.gravidade === "media"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {rotuloGravidade[a.gravidade] ?? a.gravidade}
                  </StatusBadge>
                  {a.status === "aberta" && <StatusBadge status="warning">Aberta</StatusBadge>}
                </span>
              }
            >
              {a.fotoUrl && (
                <img
                  src={a.fotoUrl}
                  alt="Foto da avaria"
                  className="mt-1.5 h-12 w-12 shrink-0 rounded-lg object-cover"
                />
              )}
              <div className="text-xs text-muted-ink">
                {a.motoristaNome} · {formatarData(a.registradoEm)}
              </div>
              {a.status === "aberta" && a.motivoEspera && (
                <AlertaCard severidade="atencao" compacto className="mt-1.5">
                  <strong className="font-semibold">
                    {rotuloMotivoEspera[a.motivoEspera] ?? a.motivoEspera}
                  </strong>
                  {a.responsavelTratamentoNome
                    ? ` — com ${a.responsavelTratamentoNome}`
                    : ""}
                  {a.prazoResolucaoEm
                    ? ` · previsão ${formatarData(a.prazoResolucaoEm)}`
                    : ""}
                </AlertaCard>
              )}
            </TimelineItem>
          ))}
        </Timeline>
      )}

      {abertas.length === 0 && avarias && avarias.length > 0 && (
        <p className="mt-2 text-xs text-muted-ink">
          Nenhuma em aberto no momento.
        </p>
      )}
    </SectionCard>
  );
}

// Rótulo dos 8 itens fixos do checklist — o mesmo conjunto usado no formulário
// do motorista e no checklist de comodato do admin (`itensChecklistPadrao`).
const rotuloItemChecklist: Record<string, string> = Object.fromEntries(
  itensChecklistPadrao.map((i) => [i.chave, i.rotulo]),
);

// Checklists de saída/retorno/entrega/devolução. Antes desta tela, só o
// checklist de comodato tinha onde aparecer (no contrato) — o de uso comum, e
// a avaria que o motorista marcava nele, ficava só no banco.
function ChecklistsDoVeiculo({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const checklists = useQuery(api.checklists.porVeiculo, {
    veiculoId,
    limite: 5,
  });
  // Janela mais larga que a timeline mostrada (8 checklists, não 5) — é o
  // que permite ver a mesma chave voltando a aparecer entre registros que a
  // lista curta já cortou.
  const recorrencias = useQuery(api.checklists.recorrencias, { veiculoId });

  if (checklists !== undefined && checklists.length === 0) return null;

  return (
    <SectionCard title="Últimos checklists">
      {/* Sinal que a timeline crua não dá: o mesmo item voltando a ser
          marcado em checklists sucessivos, não só o último registro isolado. */}
      {recorrencias !== undefined && recorrencias.length > 0 && (
        <div className="mb-3 space-y-1.5">
          {recorrencias.map((r) => (
            <AlertaCard
              key={r.chave}
              compacto
              severidade={r.gravidadeMaisAlta === "critica" ? "critico" : "atencao"}
            >
              <strong className="font-semibold">
                {rotuloItemChecklist[r.chave] ?? r.chave}
              </strong>{" "}
              reportado em {r.ocorrencias} dos últimos {r.totalChecklists}{" "}
              checklists — última vez em {formatarData(r.ultimaEm)}.
            </AlertaCard>
          ))}
        </div>
      )}

      {checklists === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : (
        <Timeline>
          {checklists.map((c) => {
            const itensComAvaria = c.itens.filter((i) => i.situacao !== "ok");
            return (
              <TimelineItem
                key={c._id}
                icon={ClipboardList}
                tone={c.avarias > 0 ? "critical" : "neutral"}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge status="neutral">
                      {rotuloTipoChecklist[c.tipo] ?? c.tipo}
                    </StatusBadge>
                    <span>{c.hodometro.toLocaleString("pt-BR")} km</span>
                    {c.avarias > 0 && (
                      <StatusBadge status="critical">
                        {c.avarias} item{c.avarias === 1 ? "" : "ns"} marcado
                        {c.avarias === 1 ? "" : "s"}
                      </StatusBadge>
                    )}
                  </span>
                }
              >
                <div className="text-xs text-muted-ink">
                  {c.motoristaNome} · {formatarDataHora(c.registradoEm)}
                  {c.fotos.length > 0 &&
                    ` · ${c.fotos.length} foto${c.fotos.length === 1 ? "" : "s"}`}
                </div>
                {itensComAvaria.length > 0 && (
                  <AlertaCard severidade="critico" compacto className="mt-1.5">
                    <ul className="space-y-0.5 text-xs">
                      {itensComAvaria.map((i) => (
                        <li key={i.chave}>
                          {i.chave}
                          {i.gravidade ? ` (${i.gravidade})` : ""}
                          {i.observacao ? ` — ${i.observacao}` : ""}
                        </li>
                      ))}
                    </ul>
                  </AlertaCard>
                )}
              </TimelineItem>
            );
          })}
        </Timeline>
      )}
    </SectionCard>
  );
}

// O veículo parado na oficina. Sem esta porta, o status "manutencao" era
// inalcançável: `movimentacoes.abrir` e `comodatos.abrir` já o recusavam, mas
// nada no sistema o gravava — e o carro sem freio continuava liberado para sair.
function ParadaDeManutencao({
  veiculoId,
  status,
}: {
  veiculoId: Id<"veiculos">;
  status: string;
}) {
  const parar = useMutation(api.manutencoes.pararVeiculo);
  const liberar = useMutation(api.manutencoes.liberarVeiculo);
  const [motivo, setMotivo] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const parado = status === "manutencao";

  async function executar(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
      setAbrindo(false);
      setMotivo("");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <SectionCard className={parado ? "border-warn/40" : undefined}>
      <ActionBar align="between">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            {parado ? "Veículo parado para manutenção" : "Parar para manutenção"}
          </h2>
          <p className="text-xs text-muted-ink">
            {parado
              ? "Enquanto estiver parado, ninguém abre saída nem recebe este veículo em comodato."
              : "Bloqueia saída e entrega em comodato até você liberar. Use quando o carro ficar na oficina."}
          </p>
        </div>
        {parado ? (
          <Botao
            disabled={ocupado}
            onClick={() => executar(() => liberar({ veiculoId }))}
          >
            Liberar da oficina
          </Botao>
        ) : (
          <Botao variante="secundario" onClick={() => setAbrindo((v) => !v)}>
            {abrindo ? "Cancelar" : "Parar veículo"}
          </Botao>
        )}
      </ActionBar>

      {erro && (
        <AlertaCard severidade="critico" className="mt-3">{erro}</AlertaCard>
      )}

      {abrindo && !parado && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Campo
            label="O que o veículo tem"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Embreagem patinando, foi para a oficina"
          />
          <Botao
            variante="perigo"
            disabled={ocupado || motivo.trim().length < 5}
            onClick={() => executar(() => parar({ veiculoId, motivo }))}
          >
            Marcar como parado
          </Botao>
        </div>
      )}
    </SectionCard>
  );
}

// Regra 6 — a porta de saída para o erro de digitação. Sem ela, um hodômetro
// lançado alto demais rejeita todo lançamento seguinte e trava o veículo.
function AjusteHodometro({
  veiculoId,
  hodometroAtual,
}: {
  veiculoId: Id<"veiculos">;
  hodometroAtual: number;
}) {
  const ajustar = useMutation(api.movimentacoes.ajustarHodometro);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(String(hodometroAtual));
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <SectionCard>
      <ActionBar align="between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Ajustar hodômetro</h2>
          <p className="text-xs text-muted-ink">
            Atual: {hodometroAtual.toLocaleString("pt-BR")} km. Use em erro de
            digitação, painel trocado ou hodômetro substituído.
          </p>
        </div>
        <Botao variante="secundario" onClick={() => setAberto((v) => !v)}>
          {aberto ? "Cancelar" : "Ajustar"}
        </Botao>
      </ActionBar>

      {aberto && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              label="Novo hodômetro (km)"
              value={valor}
              onChange={(e) => setValor(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
            />
            <Campo
              label="Motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Erro de digitação na saída de ontem"
            />
          </div>
          {erro && (
            <AlertaCard severidade="critico">{erro}</AlertaCard>
          )}
          <Botao
            disabled={ocupado || !valor || motivo.trim().length < 5}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await ajustar({
                  veiculoId,
                  hodometroAtual: Number(valor),
                  motivo,
                });
                avisoComDesfazer("Hodômetro ajustado e registrado no log.", () =>
                  ajustar({
                    veiculoId,
                    hodometroAtual,
                    motivo: "Ajuste desfeito logo após ser feito",
                  }),
                );
                setAberto(false);
                setMotivo("");
              } catch (err) {
                setErro(mensagemErro(err));
              } finally {
                setOcupado(false);
              }
            }}
          >
            Salvar ajuste
          </Botao>
        </div>
      )}
    </SectionCard>
  );
}

// Quem consegue abrir o QR deste veículo. A liberação em si se faz na tela do
// motorista; aqui é a visão inversa, que é a que se procura quando a pergunta é
// "quem podia estar com este carro".
function QuemAcessa({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const acessos = useQuery(api.acessos.porVeiculo, { veiculoId });
  const liberados = (acessos ?? []).filter((a) => a.ativo);

  return (
    <SectionCard title="Quem tem acesso">
      {acessos === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : liberados.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={Users}
          title="Ninguém liberado."
          description="Libere pelo cadastro do motorista."
        />
      ) : (
        <ul className="flex flex-wrap gap-2">
          {liberados.map((a) => (
            <li key={a._id}>
              <Link
                to={`/motoristas/${a.motoristaId}`}
                className="inline-flex items-center gap-2 rounded-full bg-chip px-3 py-1 text-sm text-chip-ink transition hover:bg-ground"
              >
                {a.nome}
                {!a.motoristaAtivo && (
                  <span className="text-xs text-crit">inativo</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-ink">{rotulo}</dt>
      <dd className="text-ink">{valor}</dd>
    </div>
  );
}
