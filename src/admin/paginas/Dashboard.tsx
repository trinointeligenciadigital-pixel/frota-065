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

      <Alertas />

      {avariasCriticas.length > 0 && (
        <Link
          to="/avarias"
          className="block rounded-xl bg-crit-soft px-4 py-3 text-sm text-crit transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {avariasCriticas.length} avaria
            {avariasCriticas.length === 1 ? " crítica" : "s críticas"} em
            aberto
          </strong>{" "}
          — {avariasCriticas
            .slice(0, 3)
            .map((a) => a.placa)
            .join(", ")}
          {avariasCriticas.length > 3
            ? ` e mais ${avariasCriticas.length - 3}`
            : ""}
          . Ver →
        </Link>
      )}

      {prazoCritico.length > 0 && (
        <Link
          to="/multas"
          className="block rounded-xl bg-crit-soft px-4 py-3 text-sm text-crit transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {prazoCritico.length} multa{prazoCritico.length === 1 ? "" : "s"} sem
            condutor indicado
            {prazoCritico.some((m) => m.severidade === "expirado")
              ? " — prazo já vencido em alguma"
              : " e com 5 dias ou menos de prazo"}
          </strong>{" "}
          — sem indicar, a empresa paga em dobro. Ver →
        </Link>
      )}

      {esquecidas.length > 0 && (
        <Link
          to="/movimentacoes"
          className="block rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {esquecidas.length} saída{esquecidas.length === 1 ? "" : "s"} aberta
            {esquecidas.length === 1 ? "" : "s"} há mais de 36 horas
          </strong>{" "}
          — provável retorno esquecido. Ver →
        </Link>
      )}

      {revisoesVencidas.length > 0 && (
        <Link
          to="/manutencao"
          className="block rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {revisoesVencidas.length} revis
            {revisoesVencidas.length === 1 ? "ão vencida" : "ões vencidas"}
          </strong>{" "}
          — {revisoesVencidas
            .slice(0, 3)
            .map((p) => `${p.placa} (${p.tipoServico})`)
            .join(", ")}
          {revisoesVencidas.length > 3
            ? ` e mais ${revisoesVencidas.length - 3}`
            : ""}
          . Ver →
        </Link>
      )}

      {semVeiculo.length > 0 && (
        <Link
          to="/motoristas"
          className="block rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {semVeiculo.length} motorista{semVeiculo.length === 1 ? "" : "s"} sem
            veículo liberado
          </strong>{" "}
          — ao ler o QR, {semVeiculo.length === 1 ? "ele" : "eles"} não
          consegue{semVeiculo.length === 1 ? "" : "m"} entrar. Liberar →
        </Link>
      )}

      {/* Widgets executivos — cada um lê uma query que o resto do app já usa;
          nenhum dado novo, só um lugar novo pra olhar pra ele. */}
      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          title="Últimas movimentações"
          action={
            <Link to="/movimentacoes" className="text-xs font-medium text-ink hover:text-muted-ink">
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
            <Link to="/veiculos" className="text-xs font-medium text-ink hover:text-muted-ink">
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
                    className="min-w-0 truncate text-ink hover:text-muted-ink"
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
            <Link to="/motoristas" className="text-xs font-medium text-ink hover:text-muted-ink">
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
                        className="min-w-0 truncate text-ink hover:text-muted-ink"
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
            <Link to="/movimentacoes" className="text-xs font-medium text-ink hover:text-muted-ink">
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
            <Link to="/manutencao" className="text-xs font-medium text-ink hover:text-muted-ink">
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
            <Link to="/abastecimentos" className="text-xs font-medium text-ink hover:text-muted-ink">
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
            className="min-w-0 truncate text-ink hover:text-muted-ink"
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
          <Link to="/documentos" className="min-w-0 truncate text-ink hover:text-muted-ink">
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
          <Link to="/manutencao" className="min-w-0 truncate text-ink hover:text-muted-ink">
            {p.tipoServico} · {p.placa}
          </Link>
          <StatusBadge status={p.status === "vencida" ? "critical" : "warning"}>
            {p.texto}
          </StatusBadge>
        </li>
      ))}
      {itensMultas.map((m) => (
        <li key={m._id} className="flex items-center justify-between gap-3 text-sm">
          <Link to="/multas" className="min-w-0 truncate text-ink hover:text-muted-ink">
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
        <Link to="/analise" className="text-xs font-medium text-ink hover:text-muted-ink">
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
// Alerta resolvido some da lista. Fila que nunca esvazia é fila que se aprende
// a ignorar, e aí o alerta que importa passa junto.
//
// Três tipos deste cron já têm faixa própria mais embaixo nesta tela —
// revisão vencida, prazo de multa crítico e saída esquecida — calculada ao
// vivo direto da tabela de origem, não de um registro que pode ficar
// resolvido enquanto o problema de verdade continua. Mostrar os dois ao
// mesmo tempo criava duas listas de "precisa de atenção" que podiam
// dessincronizar: resolver aqui não limpava a faixa, e vice-versa. Aqui só
// os tipos sem faixa própria — documento, CNH, check-in de comodato,
// comprovação pendente.
const TIPOS_COM_FAIXA_PROPRIA = new Set([
  "preventiva_vencida",
  "multa_prazo_nic",
  "multa_prazo_expirado",
  "movimentacao_aberta_demais",
]);

function Alertas() {
  const todos = useQuery(api.alertas.listar, {});
  const alertas = useMemo(
    () => todos?.filter((a) => !TIPOS_COM_FAIXA_PROPRIA.has(a.tipo)),
    [todos],
  );
  const resolver = useMutation(api.alertas.resolver);
  // Não existe "desfazer resolvido" na UI — por isso a confirmação em duas
  // etapas, em vez do botão disparar na hora. Só um item confirma por vez.
  const [confirmando, setConfirmando] = useState<Id<"alertas"> | null>(null);

  if (alertas === undefined) {
    return <LoadingSkeleton variant="block" />;
  }

  return (
    <SectionCard
      title="Precisa de atenção"
      action={
        alertas.length > 0 && (
          <span className="text-xs text-muted-ink">
            {alertas.length} {alertas.length === 1 ? "item" : "itens"}
          </span>
        )
      }
    >
      {alertas.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={ClipboardList}
          title="Tudo em dia."
          description="Nenhum item pedindo atenção agora."
        />
      ) : (
        <>
          <ul className="space-y-2">
            {alertas.slice(0, 8).map((a) => (
              <li
                key={a._id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm ${
                  a.severidade === "critico"
                    ? "bg-crit-soft text-crit"
                    : a.severidade === "atencao"
                      ? "bg-warn-soft text-warn"
                      : "bg-info-soft text-info"
                }`}
              >
                <span className="min-w-0">
                  {/* A palavra do tipo vem junto da cor, sempre. */}
                  <span className="font-semibold">
                    {rotuloTipoAlerta[a.tipo] ?? a.tipo}
                  </span>
                  <span className="ml-2">{a.mensagem}</span>
                  {a.motoristaNome && (
                    <span className="ml-1 opacity-80">({a.motoristaNome})</span>
                  )}
                </span>

                {confirmando === a._id ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-medium">Marcar resolvido?</span>
                    <Botao
                      variante="secundario"
                      className="px-2.5 py-1 text-xs"
                      onClick={() => {
                        setConfirmando(null);
                        void resolver({ alertaId: a._id });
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
                    className="shrink-0 px-2.5 py-1 text-xs"
                    onClick={() => setConfirmando(a._id)}
                  >
                    Resolver
                  </Botao>
                )}
              </li>
            ))}
          </ul>

          {alertas.length > 8 && (
            <p className="mt-2 text-xs text-muted-ink">
              e mais {alertas.length - 8}.
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}
