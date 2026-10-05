import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  Car,
  ClipboardList,
  UserX,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao } from "../../ui/primitives";
import {
  PageHeader,
  SectionCard,
  StatsCard,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  corParaTom,
} from "@/components/patterns";
import {
  rotuloCategoriaDespesa,
  rotuloStatusVeiculo,
  rotuloStatusMovimentacao,
  rotuloTipoAlerta,
  rotuloTipoDocumento,
  rotuloTipoManutencao,
  corStatusVeiculo,
} from "../../ui/labels";
import { formatarData, janelaMeses } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";

export function Dashboard() {
  const veiculos = useQuery(api.veiculos.listar, {});
  const usuarios = useQuery(api.usuarios.listar);
  const motoristas = useQuery(api.motoristas.listar, {});
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });
  const despesas = useQuery(api.despesas.listar, { limite: 20 });
  const combustivel = useQuery(api.abastecimentos.listar, { limite: 20 });
  const [agora] = useState(() => Date.now());
  const multasPendentes = useQuery(api.multas.listar, {
    agora,
    apenasPendentes: true,
  });
  const manutencao = useQuery(api.manutencoes.listar, { limite: 20 });
  const planosPreventivos = useQuery(api.manutencoes.planos, { agora });
  const avariasAbertas = useQuery(api.avarias.listar, { apenasAbertas: true });

  // Avaria crítica em aberto é a única coisa deste painel que pode significar
  // "não deixa esse carro sair" — merece faixa própria, não só o cartão do
  // veículo.
  const avariasCriticas = (avariasAbertas ?? []).filter(
    (a) => a.gravidade === "critica",
  );

  // Revisão vencida é o único item deste painel que custa dinheiro em silêncio:
  // não chega boleto, chega motor.
  const revisoesVencidas = (planosPreventivos ?? []).filter(
    (p) => p.status === "vencida",
  );

  // Prazo de indicação vencendo é a única coisa neste painel que custa dinheiro
  // por inação: sem indicar em 30 dias, a multa é paga em dobro.
  const prazoCritico = (multasPendentes ?? []).filter(
    (m) => m.severidade === "critico" || m.severidade === "expirado",
  );

  // Saída aberta há mais de 36h é candidata a retorno esquecido — o caso que o
  // encerramento administrativo existe para resolver.
  const esquecidas = (abertas ?? []).filter(
    (m) => Date.now() - m.iniciadaEm > 36 * 60 * 60 * 1000,
  );

  // Motorista sem nenhum veículo liberado não consegue fazer nada ao ler o QR.
  // É o erro de cadastro mais fácil de cometer e o mais silencioso.
  const semVeiculo = (motoristas ?? []).filter(
    (m) => m.veiculosLiberados === 0,
  );

  const indisponiveis = (veiculos ?? []).filter(
    (v) => v.status === "manutencao" || v.status === "inativo",
  );

  const porStatus = new Map<string, number>();
  for (const v of veiculos ?? []) {
    porStatus.set(v.status, (porStatus.get(v.status) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Painel" description="Visão geral da frota." />

      {/* Resumo da frota */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatsCard label="Veículos ativos" value={veiculos?.length} emphasized />
        <StatsCard
          label="Disponíveis"
          value={porStatus.get("disponivel") ?? (veiculos ? 0 : undefined)}
        />
        <StatsCard label="Em rua agora" value={abertas?.length} />
        <StatsCard label="Motoristas" value={motoristas?.length} />
        <StatsCard
          label="Usuários"
          value={usuarios?.filter((u) => u.ativo).length}
        />
      </div>

      <FilaUnica
        avariasCriticas={avariasCriticas}
        prazoCritico={prazoCritico}
        esquecidas={esquecidas}
        revisoesVencidas={revisoesVencidas}
        semVeiculo={semVeiculo}
      />

      {/* Widgets executivos — cada um lê uma query que o resto do app já usa;
          nenhum dado novo, só um lugar novo pra olhar pra ele. */}
      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Últimas movimentações"
          action={
            <Link to="/movimentacoes" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver todas →
            </Link>
          }
          className="lg:col-span-2"
        >
          <UltimasMovimentacoes />
        </SectionCard>

        <SectionCard title="Próximos vencimentos">
          <ProximosVencimentos />
        </SectionCard>

        <SectionCard
          title="Veículos indisponíveis"
          action={
            <Link to="/veiculos" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver frota →
            </Link>
          }
        >
          {veiculos === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : indisponiveis.length === 0 ? (
            <EmptyState
              variant="inline"
              icon={Car}
              title="Toda a frota disponível ou em uso."
            />
          ) : (
            <ul className="space-y-2">
              {indisponiveis.slice(0, 6).map((v) => (
                <li key={v._id} className="flex items-center justify-between gap-3 text-sm">
                  <Link
                    to={`/veiculos/${v._id}`}
                    className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <span className="font-mono">{v.placa}</span> · {v.marca}{" "}
                    {v.modelo}
                  </Link>
                  <StatusBadge status={corParaTom(corStatusVeiculo(v.status))}>
                    {rotuloStatusVeiculo[v.status] ?? v.status}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Motoristas"
          action={
            <Link to="/motoristas" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver todos →
            </Link>
          }
        >
          {motoristas === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : (
            <div className="space-y-3">
              <div className="text-sm text-muted-ink">
                <span className="font-mono text-base font-semibold text-ink">
                  {motoristas.length}
                </span>{" "}
                ativos
              </div>
              {semVeiculo.length === 0 ? (
                <EmptyState
                  variant="inline"
                  icon={UserX}
                  title="Todos com veículo liberado."
                />
              ) : (
                <ul className="space-y-2">
                  {semVeiculo.slice(0, 5).map((m) => (
                    <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
                      <Link
                        to={`/motoristas/${m._id}`}
                        className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50"
                      >
                        {m.nome}
                      </Link>
                      <StatusBadge status="warning">sem veículo</StatusBadge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Frota por status">
          {veiculos === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : porStatus.size === 0 ? (
            <EmptyState
              variant="inline"
              icon={ClipboardList}
              title="Nenhum veículo cadastrado ainda."
            />
          ) : (
            <ul className="space-y-2">
              {[...porStatus.entries()].map(([status, qtd]) => (
                <li key={status} className="flex items-center justify-between gap-3 text-sm">
                  <StatusBadge status={corParaTom(corStatusVeiculo(status))}>
                    {rotuloStatusVeiculo[status] ?? status}
                  </StatusBadge>
                  <span className="font-mono font-medium text-ink">{qtd}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <ResumoCustos />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Despesas de viagem"
          description="Últimos lançamentos"
          action={
            <Link to="/movimentacoes" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver movimentações →
            </Link>
          }
        >
          {despesas === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : despesas.itens.length === 0 ? (
            <EmptyState variant="inline" title="Nenhuma despesa de viagem lançada ainda." />
          ) : (
            <>
              {/* O total em destaque é só o da empresa. Somar junto o que o
                  comodatário e o motorista pagaram daria um número maior e
                  errado — é decisão de negócio, não de layout. */}
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <div>
                  <div className="text-xs text-muted-ink">Por conta da empresa</div>
                  <div className="font-mono text-2xl font-semibold text-ink">
                    {formatarMoeda(despesas.totais.empresa)}
                  </div>
                </div>
                <div className="text-xs text-muted-ink">
                  Comodatário {formatarMoeda(despesas.totais.comodatario)} ·
                  Motorista {formatarMoeda(despesas.totais.motorista)}
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {despesas.itens.slice(0, 5).map((d) => (
                  <li key={d._id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ink">
                      <span className="font-mono">{d.placa}</span> ·{" "}
                      {rotuloCategoriaDespesa[d.categoria]}
                      <span className="text-muted-ink">
                        {" "}
                        · {d.motoristaNome} · {formatarData(d.dataEm)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-medium">
                      {formatarMoeda(d.valor)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SectionCard>

        <SectionCard
          title="Manutenção"
          description="Últimos serviços"
          action={
            <Link to="/manutencao" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver manutenção →
            </Link>
          }
        >
          {manutencao === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : manutencao.itens.length === 0 ? (
            <EmptyState variant="inline" title="Nenhuma manutenção registrada ainda." />
          ) : (
            <>
              {/* Mesmo princípio das despesas e do combustível: o destaque é o
                  que a EMPRESA pagou. A oficina do comodatário é custo dele —
                  mas a comprovação é problema da empresa, porque o carro é dela. */}
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <div>
                  <div className="text-xs text-muted-ink">Por conta da empresa</div>
                  <div className="font-mono text-2xl font-semibold text-ink">
                    {formatarMoeda(manutencao.totais.empresa)}
                  </div>
                </div>
                <div className="text-xs text-muted-ink">
                  Comodatário {formatarMoeda(manutencao.totais.comodatario)}
                  {manutencao.pendentesDeComprovacao > 0 && (
                    <>
                      {" "}
                      · {manutencao.pendentesDeComprovacao} aguardando
                      comprovante
                    </>
                  )}
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {manutencao.itens.slice(0, 5).map((m) => (
                  <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ink">
                      <span className="font-mono">{m.placa}</span> ·{" "}
                      {m.descricao}
                      <span className="text-muted-ink">
                        {" "}
                        · {rotuloTipoManutencao[m.tipo]} ·{" "}
                        {formatarData(m.dataEm)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-medium">
                      {m.valor !== undefined ? formatarMoeda(m.valor) : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SectionCard>

        <SectionCard
          title="Combustível"
          description="Últimos abastecimentos"
          action={
            <Link to="/abastecimentos" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
              Ver abastecimentos →
            </Link>
          }
          className="lg:col-span-2"
        >
          {combustivel === undefined ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : combustivel.itens.length === 0 ? (
            <EmptyState variant="inline" title="Nenhum abastecimento registrado ainda." />
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <div>
                  <div className="text-xs text-muted-ink">Por conta da empresa</div>
                  <div className="font-mono text-2xl font-semibold text-ink">
                    {formatarMoeda(combustivel.totais.empresa)}
                  </div>
                </div>
                <div className="text-xs text-muted-ink">
                  Comodatário {formatarMoeda(combustivel.totais.comodatario)}
                  {combustivel.consumoMedio !== undefined && (
                    <>
                      {" "}
                      · média{" "}
                      {combustivel.consumoMedio.toLocaleString("pt-BR")} km/l
                    </>
                  )}
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {combustivel.itens.slice(0, 5).map((a) => (
                  <li key={a._id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ink">
                      <span className="font-mono">{a.placa}</span> ·{" "}
                      {a.litros.toLocaleString("pt-BR")} L
                      <span className="text-muted-ink">
                        {" "}
                        · {a.motoristaNome} · {formatarData(a.dataEm)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-medium">
                      {formatarMoeda(a.valorTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Últimas movimentações — mesma query que a tela de Movimentações usa
// (api.movimentacoes.listar), só que sem o filtro apenasAbertas: aqui é o
// fluxo recente, aberto e encerrado junto.
// ─────────────────────────────────────────────────────────────────────────

function UltimasMovimentacoes() {
  const itens = useQuery(api.movimentacoes.listar, { limite: 6 });

  if (itens === undefined) {
    return <LoadingSkeleton variant="row" count={4} />;
  }
  if (itens.length === 0) {
    return (
      <EmptyState variant="inline" title="Nenhuma movimentação registrada ainda." />
    );
  }

  return (
    <ul className="space-y-2">
      {itens.map((m) => (
        <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
          <Link
            to={`/veiculos/${m.veiculoId}`}
            className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <span className="font-mono">{m.placa}</span> · {m.motoristaNome}
            <span className="text-muted-ink"> · {formatarData(m.iniciadaEm)}</span>
          </Link>
          <StatusBadge status={m.status === "aberta" ? "info" : "neutral"}>
            {rotuloStatusMovimentacao[m.status] ?? m.status}
          </StatusBadge>
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Próximos vencimentos — junta três filas que já existem em telas separadas
// (documentos, plano preventivo, prazo de indicação de multa) numa lista só.
// Cada fonte mantém seu próprio texto e ordenação, já calculados no backend;
// isto não inventa data nem urgência nova, só mostra as três juntas.
// ─────────────────────────────────────────────────────────────────────────

function ProximosVencimentos() {
  const [agora] = useState(() => Date.now());
  const documentos = useQuery(api.documentos.listar, { agora });
  const planos = useQuery(api.manutencoes.planos, { agora });
  const multas = useQuery(api.multas.listar, { agora, apenasPendentes: true });

  if (documentos === undefined || planos === undefined || multas === undefined) {
    return <LoadingSkeleton variant="row" count={4} />;
  }

  const itensDocs = documentos
    .filter((d) => d.situacao === "vencido" || d.situacao === "vencendo")
    .slice(0, 3);
  const itensPlanos = planos.filter((p) => p.status !== "em_dia").slice(0, 3);
  const itensMultas = multas.filter((m) => m.severidade !== "normal").slice(0, 3);

  if (itensDocs.length === 0 && itensPlanos.length === 0 && itensMultas.length === 0) {
    return (
      <EmptyState
        variant="inline"
        icon={CalendarClock}
        title="Nada vencendo nos próximos dias."
      />
    );
  }

  return (
    <ul className="space-y-2">
      {itensDocs.map((d) => (
        <li key={d._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/documentos" className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
            {rotuloTipoDocumento[d.tipo] ?? d.tipo} · {d.de}
          </Link>
          <StatusBadge status={d.situacao === "vencido" ? "critical" : "warning"}>
            {d.situacao === "vencido"
              ? `venceu há ${Math.abs(d.diasRestantes)}d`
              : `em ${d.diasRestantes}d`}
          </StatusBadge>
        </li>
      ))}
      {itensPlanos.map((p) => (
        <li key={p._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/manutencao" className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
            {p.tipoServico} · {p.placa}
          </Link>
          <StatusBadge status={p.status === "vencida" ? "critical" : "warning"}>
            {p.texto}
          </StatusBadge>
        </li>
      ))}
      {itensMultas.map((m) => (
        <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/multas" className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
            Indicar condutor · {m.placa}
          </Link>
          <StatusBadge
            status={
              m.severidade === "critico" || m.severidade === "expirado"
                ? "critical"
                : "warning"
            }
          >
            {formatarData(m.prazoIndicacaoEm)}
          </StatusBadge>
        </li>
      ))}
    </ul>
  );
}

// Resumo de custos — os três KPIs que a Análise completa também mostra,
// fixos nos últimos 6 meses por conta da empresa. Não duplica os gráficos:
// quem quer o comparativo, o filtro por veículo ou a série mensal segue o
// link. Isto é só o "está caro?" respondido sem sair do painel.
function ResumoCustos() {
  const janela = useMemo(() => janelaMeses(6), []);
  const dados = useQuery(api.relatorios.painel, {
    ...janela,
    responsavel: "empresa",
  });

  return (
    <SectionCard
      title="Custos e consumo"
      description="Últimos 6 meses, por conta da empresa."
      action={
        <Link to="/analise" className="rounded text-xs font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
          Ver análise completa →
        </Link>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <StatsCard
          label="Custo no período"
          value={dados ? formatarMoeda(dados.totais.geral) : undefined}
        />
        <StatsCard
          label="Km rodados"
          value={dados ? dados.kmTotal.toLocaleString("pt-BR") : undefined}
          mono
        />
        <StatsCard
          label="Custo por km"
          value={
            dados
              ? dados.custoPorKm != null
                ? formatarMoeda(dados.custoPorKm)
                : "—"
              : undefined
          }
          mono
        />
      </div>
    </SectionCard>
  );
}

// A lista da manhã. Antes disto, "o que vai me morder esta semana?" exigia
// abrir multas, documentos e o cartão do comodato — e ninguém abre as três.
//
// Quatro tipos de alerta do cron têm equivalente calculado AO VIVO, direto da
// tabela de origem — revisão vencida, prazo de multa crítico, saída
// esquecida — porque a linha em `alertas` pode continuar "aberta" um dia
// inteiro depois que o problema de verdade já não existe mais (o cron só
// revisita às 07h). Entram aqui pela versão ao vivo; a linha correspondente
// em `alertas` é ignorada, para não listar o mesmo fato duas vezes com
// urgência ou texto ligeiramente diferentes.
const TIPOS_COM_FAIXA_PROPRIA = new Set([
  "preventiva_vencida",
  "multa_prazo_nic",
  "multa_prazo_expirado",
  "movimentacao_aberta_demais",
]);

// ─────────────────────────────────────────────────────────────────────────
// Fila única — junta as seis fontes de urgência deste painel numa lista só,
// ordenada por severidade real, não por tipo de origem. Existia uma versão
// anterior desta tela com o mesmo conteúdo repetido em três lugares (esta
// fila, cinco banners e um segundo widget "Precisa de atenção"): mesmo
// alerta, três leituras, três vezes o peso visual. Consolidado aqui porque
// esta lista já era um superconjunto das outras duas — nada se perdeu, só
// parou de se repetir.
//
// Os cinco sinais ao vivo (avaria crítica, prazo de multa, saída esquecida,
// revisão vencida, motorista sem veículo) chegam por PROP — são os mesmos
// arrays que `Dashboard` já calcula para as faixas de destaque. Reaproveitar
// a referência, em vez de recalcular o filtro aqui, evita que esta fila e o
// resto da tela um dia discordem sobre o que está aberto.
//
// Só os itens que vieram de `alertas` (não os cinco ao vivo) carregam
// `alertaId` e por isso só eles ganham o botão "Resolver" — os outros
// resolvem sozinhos quando o dado de origem muda (a movimentação fecha, a
// revisão é feita), não por clique.
const pesoSeveridadeFila: Record<"critico" | "atencao" | "info", number> = {
  critico: 0,
  atencao: 1,
  info: 2,
};

type ItemFila = {
  id: string;
  severidade: "critico" | "atencao" | "info";
  // Menor = mais urgente dentro da mesma severidade. Cada fonte usa a unidade
  // que já tinha (dias restantes, horas em aberto, data de geração) — não
  // existe uma escala comum entre "dias de multa" e "horas de saída aberta",
  // então o que se cruza de verdade aqui é a severidade; o desempate por
  // fonte é só para não deixar a ordem dentro do mesmo grupo arbitrária.
  ordemSecundaria: number;
  rotulo: string;
  mensagem: string;
  href: string;
  // Só presente em itens vindos de `alertas` — é o que a mutation
  // `alertas.resolver` precisa, e a única razão de um item ganhar o botão
  // "Resolver" em vez de resolver sozinho quando o dado de origem muda.
  alertaId?: Id<"alertas">;
};

// Escala comum para o desempate dentro da mesma severidade: dias, não
// milissegundos. `geradoEm`, `registradoEm` e `iniciadaEm` são timestamps
// (~10^12); `diasRestantes` de multa e de plano preventivo são números
// pequenos (dezenas). Comparar os dois direto faria o timestamp sempre
// vencer só por ser maior em módulo — não por ser mais urgente de verdade.
// Convertendo tudo para "dias" antes de comparar, a ordem passa a refletir
// há quanto tempo o problema existe (ou quão vencido está o prazo), que é a
// mesma pergunta em toda fonte.
const DIA_MS_FILA = 24 * 60 * 60 * 1000;

const hrefPorReferencia: Record<string, string> = {
  documentos: "/documentos",
  motoristas: "/motoristas",
  contratosComodato: "/comodatos",
  manutencoes: "/manutencao",
  multas: "/multas",
  movimentacoes: "/movimentacoes",
  planosPreventivos: "/manutencao",
};

function FilaUnica({
  avariasCriticas,
  prazoCritico,
  esquecidas,
  revisoesVencidas,
  semVeiculo,
}: {
  avariasCriticas: {
    _id: Id<"avarias">;
    placa: string;
    descricao: string;
    registradoEm: number;
  }[];
  prazoCritico: {
    _id: Id<"multas">;
    placa: string;
    autoInfracao: string;
    diasRestantes: number;
  }[];
  esquecidas: {
    _id: Id<"movimentacoes">;
    placa: string;
    motoristaNome: string;
    iniciadaEm: number;
  }[];
  revisoesVencidas: {
    _id: Id<"planosPreventivos">;
    placa: string;
    tipoServico: string;
    texto: string;
    diasRestantes?: number;
  }[];
  semVeiculo: { _id: Id<"motoristas">; nome: string }[];
}) {
  const alertasGerais = useQuery(api.alertas.listar, {});
  const carregando = alertasGerais === undefined;
  const resolver = useMutation(api.alertas.resolver);
  // Não existe "desfazer resolvido" na UI — por isso a confirmação em duas
  // etapas, em vez do botão disparar na hora. Só um item confirma por vez.
  const [confirmando, setConfirmando] = useState<Id<"alertas"> | null>(null);

  const itens = useMemo<ItemFila[]>(() => {
    if (!alertasGerais) return [];
    const lista: ItemFila[] = [];

    for (const a of alertasGerais) {
      if (TIPOS_COM_FAIXA_PROPRIA.has(a.tipo)) continue;
      const diasDesdeGeracao = (Date.now() - a.geradoEm) / DIA_MS_FILA;
      lista.push({
        id: `alerta:${a._id}`,
        severidade: a.severidade,
        ordemSecundaria: -diasDesdeGeracao,
        rotulo: rotuloTipoAlerta[a.tipo] ?? a.tipo,
        mensagem: a.motoristaNome ? `${a.mensagem} (${a.motoristaNome})` : a.mensagem,
        href: hrefPorReferencia[a.referenciaTabela] ?? "/",
        alertaId: a._id,
      });
    }

    for (const a of avariasCriticas) {
      const diasAberta = (Date.now() - a.registradoEm) / DIA_MS_FILA;
      lista.push({
        id: `avaria:${a._id}`,
        severidade: "critico",
        ordemSecundaria: -diasAberta,
        rotulo: "Avaria crítica",
        mensagem: `${a.placa} — ${a.descricao}`,
        href: "/avarias",
      });
    }

    for (const m of prazoCritico) {
      lista.push({
        id: `multa:${m._id}`,
        severidade: "critico",
        // Já é dias — negativo quando o prazo já expirou, e por isso mais
        // urgente que um prazo que só está próximo de vencer.
        ordemSecundaria: m.diasRestantes,
        rotulo: "Indicar condutor",
        mensagem: `${m.placa} — auto ${m.autoInfracao}`,
        href: "/multas",
      });
    }

    for (const m of esquecidas) {
      const horas = Math.floor((Date.now() - m.iniciadaEm) / (60 * 60 * 1000));
      lista.push({
        id: `movimentacao:${m._id}`,
        // Mesmo corte do cron (crons.ts): acima de 96h vira crítico, não só
        // atenção — replicado aqui de propósito, é a mesma leitura de "há
        // quanto tempo isso está aberto" que o resto do sistema já usa.
        severidade: horas > 96 ? "critico" : "atencao",
        ordemSecundaria: -(horas / 24),
        rotulo: "Saída esquecida",
        mensagem: `${m.placa} — ${m.motoristaNome}, aberta há ${horas}h`,
        href: "/movimentacoes",
      });
    }

    for (const p of revisoesVencidas) {
      lista.push({
        id: `plano:${p._id}`,
        severidade: "critico",
        // Mesma convenção da multa: dias, negativo quando já venceu. Um plano
        // vencido só por km (sem `diasRestantes`) cai no meio da faixa em vez
        // de arrastar um score de escala diferente para a comparação.
        ordemSecundaria: p.diasRestantes ?? 0,
        rotulo: "Revisão vencida",
        mensagem: `${p.placa} — ${p.tipoServico}, ${p.texto}`,
        href: "/manutencao",
      });
    }

    for (const m of semVeiculo) {
      lista.push({
        id: `motorista:${m._id}`,
        severidade: "atencao",
        ordemSecundaria: 0,
        rotulo: "Sem veículo liberado",
        mensagem: m.nome,
        href: "/motoristas",
      });
    }

    return lista.sort(
      (x, y) =>
        pesoSeveridadeFila[x.severidade] - pesoSeveridadeFila[y.severidade] ||
        x.ordemSecundaria - y.ordemSecundaria,
    );
  }, [alertasGerais, avariasCriticas, prazoCritico, esquecidas, revisoesVencidas, semVeiculo]);

  return (
    <SectionCard
      title="Fila do dia"
      description="As seis fontes de urgência deste painel, cruzadas numa lista só, por severidade real."
      action={
        itens.length > 0 && (
          <span className="text-xs text-muted-ink">
            {itens.length} {itens.length === 1 ? "item" : "itens"}
          </span>
        )
      }
    >
      {carregando ? (
        <LoadingSkeleton variant="block" />
      ) : itens.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={ClipboardList}
          title="Nada pedindo atenção agora."
        />
      ) : (
        <>
          <ul className="space-y-2">
            {itens.slice(0, 10).map((item) => (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg text-sm ${
                  item.severidade === "critico"
                    ? "bg-crit-soft text-crit"
                    : item.severidade === "atencao"
                      ? "bg-warn-soft text-warn"
                      : "bg-info-soft text-info"
                }`}
              >
                <Link
                  to={item.href}
                  className="min-w-0 flex-1 rounded-md px-3 py-2.5 outline-none transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <span className="font-semibold">{item.rotulo}</span>
                  <span className="ml-2">{item.mensagem}</span>
                </Link>

                {item.alertaId &&
                  (confirmando === item.alertaId ? (
                    <span className="flex shrink-0 items-center gap-2 pr-3">
                      <span className="text-xs font-medium">
                        Marcar resolvido?
                      </span>
                      <Botao
                        variante="secundario"
                        className="px-2.5 py-1 text-xs"
                        onClick={() => {
                          setConfirmando(null);
                          void resolver({ alertaId: item.alertaId! });
                        }}
                      >
                        Sim
                      </Botao>
                      <Botao
                        variante="fantasma"
                        className="px-2.5 py-1 text-xs"
                        onClick={() => setConfirmando(null)}
                      >
                        Cancelar
                      </Botao>
                    </span>
                  ) : (
                    <Botao
                      variante="secundario"
                      className="mr-3 shrink-0 px-2.5 py-1 text-xs"
                      onClick={() => setConfirmando(item.alertaId!)}
                    >
                      Resolver
                    </Botao>
                  ))}
              </li>
            ))}
          </ul>
          {itens.length > 10 && (
            <p className="mt-2 text-xs text-muted-ink">
              e mais {itens.length - 10}.
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}
