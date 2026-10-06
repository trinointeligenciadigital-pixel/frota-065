import { useMemo } from "react";
import { useAgora } from "@/lib/agora";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  Car,
  ClipboardList,
  UserX,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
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
  rotuloTipoDocumento,
  rotuloTipoManutencao,
  corStatusVeiculo,
} from "../../ui/labels";
import { formatarData, janelaMeses } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import { dias } from "../../../convex/lib/plural";
import { FilaDoDia } from "../FilaDoDia";

export function Dashboard() {
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });
  const despesas = useQuery(api.despesas.listar, { limite: 20 });
  const combustivel = useQuery(api.abastecimentos.listar, { limite: 20 });
  const manutencao = useQuery(api.manutencoes.listar, { limite: 20 });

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

      {/* Resumo da frota — quatro números que decidem o dia. 2×2 no celular e
          no tablet; quatro na mesma linha no desktop (com cinco, o último
          ficava sozinho numa terceira linha). */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard label="Veículos ativos" value={veiculos?.length} />
        <StatsCard
          label="Disponíveis"
          value={porStatus.get("disponivel") ?? (veiculos ? 0 : undefined)}
        />
        <StatsCard label="Em rua agora" value={abertas?.length} />
        <StatsCard label="Motoristas" value={motoristas?.length} />
      </div>

      <FilaDoDia />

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
                <span className="tabular-nums text-base font-semibold text-ink">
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
                  <span className="tabular-nums font-medium text-ink">{qtd}</span>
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
                  <div className="tabular-nums text-2xl font-semibold text-ink">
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
                    <span className="shrink-0 tabular-nums font-medium">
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
                  <div className="tabular-nums text-2xl font-semibold text-ink">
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
                    <span className="shrink-0 tabular-nums font-medium">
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
                  <div className="tabular-nums text-2xl font-semibold text-ink">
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
                    <span className="shrink-0 tabular-nums font-medium">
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
//
// Só o que AINDA NÃO venceu, nos próximos 30 dias. O que já passou do prazo é
// a Fila do dia (acima) — repetir aqui era o mesmo fato com dois pesos.
// ─────────────────────────────────────────────────────────────────────────

const JANELA_VENCIMENTOS_DIAS = 30;

function ProximosVencimentos() {
  const agora = useAgora();
  const documentos = useQuery(api.documentos.listar, { agora });
  const planos = useQuery(api.manutencoes.planos, { agora });
  const multas = useQuery(api.multas.listar, { agora, apenasPendentes: true });

  if (documentos === undefined || planos === undefined || multas === undefined) {
    return <LoadingSkeleton variant="row" count={4} />;
  }

  const naJanela = (diasRestantes: number | undefined) =>
    diasRestantes !== undefined &&
    diasRestantes >= 0 &&
    diasRestantes <= JANELA_VENCIMENTOS_DIAS;

  const itensDocs = documentos
    .filter((d) => d.situacao === "vencendo" && naJanela(d.diasRestantes))
    .sort((a, b) => a.diasRestantes - b.diasRestantes)
    .slice(0, 3);
  // "proxima" já é o aviso do próprio plano (por km ou por data); um plano
  // ainda em dia mas com a data dentro de 30 dias também entra. Vencido, não.
  const itensPlanos = planos
    .filter(
      (p) =>
        p.status === "proxima" ||
        (p.status !== "vencida" && naJanela(p.diasRestantes)),
    )
    .slice(0, 3);
  const itensMultas = multas
    .filter((m) => m.severidade !== "expirado" && naJanela(m.diasRestantes))
    .sort((a, b) => a.diasRestantes - b.diasRestantes)
    .slice(0, 3);

  if (itensDocs.length === 0 && itensPlanos.length === 0 && itensMultas.length === 0) {
    return (
      <EmptyState
        variant="inline"
        icon={CalendarClock}
        title={`Nada vence nos próximos ${JANELA_VENCIMENTOS_DIAS} dias.`}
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
          <StatusBadge status="warning">
            {d.diasRestantes === 0 ? "vence hoje" : `em ${dias(d.diasRestantes)}`}
          </StatusBadge>
        </li>
      ))}
      {itensPlanos.map((p) => (
        <li key={p._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/manutencao" className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
            {p.tipoServico} · {p.placa}
          </Link>
          <StatusBadge status="warning">{p.texto}</StatusBadge>
        </li>
      ))}
      {itensMultas.map((m) => (
        <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/multas" className="min-w-0 truncate rounded text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50">
            Indicar condutor · {m.placa}
          </Link>
          <StatusBadge status={m.severidade === "critico" ? "critical" : "warning"}>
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
        />
      </div>
    </SectionCard>
  );
}
