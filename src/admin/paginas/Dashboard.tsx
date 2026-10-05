import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarClock,
  Car,
  ClipboardList,
  UserX,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao } from "../../ui/primitives";
import { cn } from "@/lib/utils";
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
import { dias, plural } from "../../../convex/lib/plural";
import { revisoesVencidas as filtrarRevisoesVencidas } from "../pendencias";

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
  // O mesmo recorte que a lista de Veículos usa para contar pendências
  // (admin/pendencias.ts): uma definição de "revisão vencida", não duas.
  const revisoesVencidas = filtrarRevisoesVencidas(planosPreventivos ?? []);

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
        <StatsCard label="Veículos ativos" value={veiculos?.length} />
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
        planos={planosPreventivos ?? []}
        semVeiculo={semVeiculo}
        agora={agora}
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
  const [agora] = useState(() => Date.now());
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
// Fila do dia — junta as fontes de urgência deste painel numa lista só,
// ordenada por severidade real, não por tipo de origem. Existia uma versão
// anterior desta tela com o mesmo conteúdo repetido em três lugares (esta
// fila, cinco banners e um segundo widget "Precisa de atenção"): mesmo
// alerta, três leituras, três vezes o peso visual. Consolidado aqui.
//
// Os cinco sinais ao vivo (avaria crítica, prazo de multa, saída esquecida,
// revisão vencida, motorista sem veículo) chegam por PROP — são os mesmos
// arrays que `Dashboard` já calcula. Reaproveitar a referência, em vez de
// recalcular o filtro aqui, evita que esta fila e o resto da tela um dia
// discordem sobre o que está aberto.
//
// Todo item tem um botão de ação. Os que vieram de `alertas` ganham "Resolver"
// (dá baixa depois de confirmar); os calculados ao vivo resolvem sozinhos
// quando o dado de origem muda (a saída fecha, a revisão é feita), então o
// botão deles leva até a tela onde isso se faz.
// ─────────────────────────────────────────────────────────────────────────
const pesoSeveridadeFila: Record<"critico" | "atencao" | "info", number> = {
  critico: 0,
  atencao: 1,
  info: 2,
};

// Barra de 3px à esquerda: a severidade vai na barra e na palavra do rótulo,
// nunca num fundo atrás do texto. Informativo é cinza — só o que é
// urgente ganha cor. É um elemento próprio (e não border-l no item) para a
// linha divisória entre itens continuar cinza: a borda do item pintaria
// também o divisor.
const barraDaSeveridade = {
  critico: "bg-crit",
  atencao: "bg-warn",
  info: "bg-muted-ink/40",
} as const;

const corDoRotulo = {
  critico: "text-crit",
  atencao: "text-warn",
  info: "text-muted-ink",
} as const;

type AcaoDoItem =
  | { tipo: "resolver"; alertaId: Id<"alertas"> }
  | { tipo: "ir"; rotulo: string; para: string; estado?: unknown };

type ItemFila = {
  id: string;
  severidade: "critico" | "atencao" | "info";
  // Menor = mais urgente dentro da mesma severidade. Cada fonte usa a unidade
  // que já tinha — o que se cruza de verdade aqui é a severidade; o desempate
  // por fonte é só para não deixar a ordem dentro do grupo arbitrária.
  ordemSecundaria: number;
  rotulo: string;
  mensagem: string;
  // Para onde o texto do item leva.
  href: string;
  acao: AcaoDoItem;
};

// Escala comum para o desempate dentro da mesma severidade: dias, não
// milissegundos. `geradoEm`, `registradoEm` e `iniciadaEm` são timestamps
// (~10^12); `diasRestantes` de multa e de plano preventivo são números
// pequenos (dezenas). Comparar os dois direto faria o timestamp sempre
// vencer só por ser maior em módulo — não por ser mais urgente de verdade.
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

type PlanoDaFila = {
  _id: Id<"planosPreventivos">;
  veiculoId: Id<"veiculos">;
  placa: string;
  tipoServico: string;
  texto: string;
  diasRestantes?: number;
};

function FilaUnica({
  avariasCriticas,
  prazoCritico,
  esquecidas,
  revisoesVencidas,
  planos,
  semVeiculo,
  agora,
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
  revisoesVencidas: PlanoDaFila[];
  planos: PlanoDaFila[];
  semVeiculo: { _id: Id<"motoristas">; nome: string }[];
  agora: number;
}) {
  const alertasGerais = useQuery(api.alertas.listar, { agora });
  const carregando = alertasGerais === undefined;
  const resolver = useMutation(api.alertas.resolver);
  // Não existe "desfazer resolvido" na UI — por isso a confirmação em duas
  // etapas, em vez do botão disparar na hora. Só um item confirma por vez.
  const [confirmando, setConfirmando] = useState<Id<"alertas"> | null>(null);

  const itens = useMemo<ItemFila[]>(() => {
    if (!alertasGerais) return [];
    const lista: ItemFila[] = [];
    const planoPorId = new Map(planos.map((p) => [p._id as string, p]));

    const registrarServico = (p: PlanoDaFila): AcaoDoItem => ({
      tipo: "ir",
      rotulo: "Registrar serviço",
      para: "/manutencao",
      estado: {
        registrarServico: {
          veiculoId: p.veiculoId,
          planoId: p._id,
          tipoServico: p.tipoServico,
        },
      },
    });

    for (const a of alertasGerais) {
      if (TIPOS_COM_FAIXA_PROPRIA.has(a.tipo)) continue;
      const diasDesdeGeracao = (Date.now() - a.geradoEm) / DIA_MS_FILA;

      // O plano da "revisão próxima" tem o veículo: a ação certa é registrar o
      // serviço, não só dar baixa no aviso.
      const plano =
        a.tipo === "preventiva_vencendo"
          ? planoPorId.get(a.referenciaId)
          : undefined;

      lista.push({
        id: `alerta:${a._id}`,
        severidade: a.severidade,
        ordemSecundaria: -diasDesdeGeracao,
        // A CNH nasce como "vencendo" e vira "vencida": o rótulo acompanha.
        rotulo:
          a.tipo === "cnh_vencendo" && a.severidade === "critico"
            ? "CNH vencida"
            : (rotuloTipoAlerta[a.tipo] ?? a.tipo),
        // A mensagem já vem do servidor na voz do gestor, com o nome de quem
        // é o problema — nada a acrescentar aqui.
        mensagem: a.mensagem,
        href:
          a.referenciaTabela === "motoristas" ||
          a.referenciaTabela === "contratosComodato"
            ? `${hrefPorReferencia[a.referenciaTabela]}/${a.referenciaId}`
            : (hrefPorReferencia[a.referenciaTabela] ?? "/"),
        acao: plano
          ? registrarServico(plano)
          : { tipo: "resolver", alertaId: a._id },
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
        acao: { tipo: "ir", rotulo: "Tratar avaria", para: "/avarias" },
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
        href: `/multas/${m._id}`,
        acao: {
          tipo: "ir",
          rotulo: "Indicar condutor",
          para: `/multas/${m._id}`,
        },
      });
    }

    for (const m of esquecidas) {
      const horas = Math.floor((Date.now() - m.iniciadaEm) / (60 * 60 * 1000));
      lista.push({
        id: `movimentacao:${m._id}`,
        // Mesmo corte do cron (crons.ts): acima de 96h vira crítico, não só
        // atenção — a mesma leitura de "há quanto tempo isso está aberto" que
        // o resto do sistema já usa.
        severidade: horas > 96 ? "critico" : "atencao",
        ordemSecundaria: -(horas / 24),
        rotulo: "Saída esquecida",
        mensagem: `${m.placa} — ${m.motoristaNome}, aberta há ${plural(horas, "hora")}`,
        href: "/movimentacoes",
        acao: { tipo: "ir", rotulo: "Encerrar saída", para: "/movimentacoes" },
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
        acao: registrarServico(p),
      });
    }

    for (const m of semVeiculo) {
      lista.push({
        id: `motorista:${m._id}`,
        severidade: "atencao",
        ordemSecundaria: 0,
        rotulo: "Sem veículo liberado",
        mensagem: m.nome,
        href: `/motoristas/${m._id}`,
        acao: {
          tipo: "ir",
          rotulo: "Liberar veículo",
          para: `/motoristas/${m._id}`,
        },
      });
    }

    return lista.sort(
      (x, y) =>
        pesoSeveridadeFila[x.severidade] - pesoSeveridadeFila[y.severidade] ||
        x.ordemSecundaria - y.ordemSecundaria,
    );
  }, [alertasGerais, planos, avariasCriticas, prazoCritico, esquecidas, revisoesVencidas, semVeiculo]);

  const visiveis = itens.slice(0, 10);

  return (
    <SectionCard
      title="Fila do dia"
      description="O que pede ação hoje, do mais urgente para o menos."
      action={
        itens.length > 0 && (
          <span className="text-xs text-muted-ink">
            {plural(itens.length, "item", "itens")}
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
          <ul className="divide-y divide-line">
            {visiveis.map((item, indice) => (
              <ItemDaFila
                key={item.id}
                item={item}
                // O primeiro é o que a pessoa faria se só desse tempo de
                // fazer um: maior que os demais.
                destaque={indice === 0}
                confirmando={
                  item.acao.tipo === "resolver" &&
                  confirmando === item.acao.alertaId
                }
                aoPedirConfirmacao={() => {
                  if (item.acao.tipo === "resolver") {
                    setConfirmando(item.acao.alertaId);
                  }
                }}
                aoCancelar={() => setConfirmando(null)}
                aoConfirmar={() => {
                  if (item.acao.tipo !== "resolver") return;
                  const alertaId = item.acao.alertaId;
                  setConfirmando(null);
                  void resolver({ alertaId });
                }}
              />
            ))}
          </ul>
          {itens.length > visiveis.length && (
            <p className="mt-3 text-xs text-muted-ink">
              e mais {itens.length - visiveis.length}.
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}

function ItemDaFila({
  item,
  destaque,
  confirmando,
  aoPedirConfirmacao,
  aoCancelar,
  aoConfirmar,
}: {
  item: ItemFila;
  destaque: boolean;
  confirmando: boolean;
  aoPedirConfirmacao: () => void;
  aoCancelar: () => void;
  aoConfirmar: () => void;
}) {
  const navigate = useNavigate();
  const { acao } = item;

  return (
    <li
      className={cn(
        // Celular: empilhado — rótulo, mensagem e, por último, o botão na
        // largura toda do item. Lado a lado, o botão espremia o rótulo numa
        // coluna de duas palavras por linha. Daí em diante: linha só.
        "relative flex flex-col gap-2.5 pr-1 pl-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-2",
        destaque ? "py-4" : "py-3",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-0 w-[3px] rounded-full",
          destaque ? "inset-y-3" : "inset-y-2.5",
          barraDaSeveridade[item.severidade],
        )}
      />
      <Link
        to={item.href}
        className="min-w-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:flex-1"
      >
        <span
          className={cn(
            "block text-xs font-semibold",
            corDoRotulo[item.severidade],
          )}
        >
          {item.rotulo}
        </span>
        <span
          className={cn(
            "mt-0.5 block text-ink",
            destaque ? "text-base font-semibold" : "text-sm",
          )}
        >
          {item.mensagem}
        </span>
      </Link>

      {acao.tipo === "ir" ? (
        <Botao
          variante="secundario"
          className="w-full shrink-0 px-3 py-2 text-xs sm:w-auto sm:py-1.5"
          onClick={() => navigate(acao.para, { state: acao.estado })}
        >
          {acao.rotulo}
        </Botao>
      ) : confirmando ? (
        <span className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="w-full text-xs font-medium text-ink sm:w-auto">
            Marcar resolvido?
          </span>
          <Botao
            variante="secundario"
            className="px-2.5 py-1 text-xs"
            onClick={aoConfirmar}
          >
            Sim
          </Botao>
          <Botao
            variante="fantasma"
            className="px-2.5 py-1 text-xs"
            onClick={aoCancelar}
          >
            Cancelar
          </Botao>
        </span>
      ) : (
        <Botao
          variante="secundario"
          className="w-full shrink-0 px-3 py-2 text-xs sm:w-auto sm:py-1.5"
          onClick={aoPedirConfirmacao}
        >
          Resolver
        </Botao>
      )}
    </li>
  );
}
