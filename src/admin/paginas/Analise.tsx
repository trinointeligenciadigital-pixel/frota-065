import { useEffect, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, classesControleSolto } from "../../ui/primitives";
import {
  ActionBar,
  FilterBar,
  FilterPills,
  PageHeader,
  SectionCard,
  StatsCard,
} from "@/components/patterns";
import { cn } from "@/lib/utils";
import { responsaveisFinanceiros, rotuloResponsavel } from "../../ui/labels";
import { janelaMeses } from "../../ui/datas";
import { formatarMoeda, formatarMoedaCompacta } from "../../ui/moeda";
import { plural } from "../../../convex/lib/plural";
import {
  BarrasHorizontais,
  ColunasEmpilhadas,
  CORES_SERIE,
  Grafico,
  LinhaTemporal,
  TabelaDoGrafico,
} from "../../ui/graficos";

type Responsavel = (typeof responsaveisFinanceiros)[number];

// A área analítica — para onde o dinheiro foi, o que o litro está rendendo,
// quanto a frota rodou e se está melhorando ou piorando. Uma tela própria,
// não uma seção do painel: o painel responde "o que está acontecendo agora",
// isto responde "qual é a tendência".
//
// Os filtros ficam numa linha só, acima de tudo que eles recortam. Filtro
// dentro do cartão do gráfico faz dois gráficos discordarem na mesma tela.
export function Analise() {
  const [meses, setMeses] = useState<3 | 6 | 12>(6);
  const [veiculoId, setVeiculoId] = useState("");
  // "empresa" é o padrão porque é a única soma que responde "quanto a frota me
  // custou" — o litro do comodatário não sai deste caixa.
  const [responsavel, setResponsavel] = useState<Responsavel | "">("empresa");

  const veiculos = useQuery(api.veiculos.listar, {});

  const janela = useMemo(() => janelaMeses(meses), [meses]);

  const filtro = {
    veiculoId: veiculoId ? (veiculoId as Id<"veiculos">) : undefined,
    responsavel: responsavel || undefined,
  };

  const bruto = useQuery(api.relatorios.painel, { ...janela, ...filtro });
  const { dados, carregando } = useDadosEstaveis(bruto);

  // O período imediatamente anterior, de mesma duração: é com ele que cada KPI
  // diz se subiu ou desceu. Mesma query, recorte deslocado — nenhuma tabela
  // nova.
  const anteriorJanela = useMemo(() => {
    const duracao = janela.ateEm - janela.desdeEm;
    return { desdeEm: janela.desdeEm - duracao, ateEm: janela.desdeEm - 1 };
  }, [janela.desdeEm, janela.ateEm]);
  const anterior = useQuery(api.relatorios.painel, { ...anteriorJanela, ...filtro });

  const pontosCusto = (dados?.serie ?? []).map((m) => ({
    rotulo: m.rotulo,
    valores: {
      combustivel: m.combustivel,
      manutencao: m.manutencao,
      despesas: m.despesas,
      multas: m.multas,
    },
  }));
  const semCusto = dados !== undefined && dados.totais.geral === 0;
  const pontosConsumo = (dados?.serie ?? []).map((m) => ({
    rotulo: m.rotulo,
    valor: m.consumoKmL,
  }));
  const semConsumo =
    dados !== undefined && pontosConsumo.every((p) => p.valor === null);
  const pontosKm = (dados?.serie ?? []).map((m) => ({
    rotulo: m.rotulo,
    valor: m.km,
  }));
  const semKm = dados !== undefined && dados.kmTotal === 0;

  const veiculosAtivos = (veiculos ?? []).filter((v) => v.ativo).length;
  const custoMedioPorVeiculo =
    dados && veiculosAtivos > 0 ? dados.totais.geral / veiculosAtivos : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Análise"
        description="Custos, consumo e quilometragem da frota ao longo do tempo."
        actions={
          <Link
            to={`/relatorios/mensal?${new URLSearchParams({
              desdeEm: String(janela.desdeEm),
              ateEm: String(janela.ateEm),
              ...(veiculoId ? { veiculoId } : {}),
              ...(responsavel ? { responsavel } : {}),
            }).toString()}`}
          >
            <Botao variante="secundario">Exportar PDF</Botao>
          </Link>
        }
      />

      {/* Uma linha só, acima do que ela recorta. Período primeiro: é o filtro
          que todo mundo mexe. */}
      <ActionBar align="between">
        <FilterBar>
          <FilterPills opcoes={PERIODOS} valor={meses} aoMudar={setMeses} ariaLabel="Período" />

          <select
            aria-label="Veículo"
            value={veiculoId}
            onChange={(e) => setVeiculoId(e.target.value)}
            className={classesControleSolto}
          >
            <option value="">Toda a frota</option>
            {(veiculos ?? []).map((v) => (
              <option key={v._id} value={v._id}>
                {v.placa} — {v.marca} {v.modelo}
              </option>
            ))}
          </select>

          <select
            aria-label="Quem paga"
            value={responsavel}
            onChange={(e) => setResponsavel(e.target.value as Responsavel | "")}
            className={classesControleSolto}
          >
            <option value="">Todos os responsáveis</option>
            {responsaveisFinanceiros.map((r) => (
              <option key={r} value={r}>
                Por conta {rotuloResponsavel[r].toLowerCase()}
              </option>
            ))}
          </select>
        </FilterBar>
      </ActionBar>

      {/* KPIs */}
      {/* 2×2 desde o celular: empilhados em largura total, os quatro KPIs
          empurravam os gráficos para três telas abaixo. */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard
          label={
            <>
              Custo no período
              {responsavel && ` · ${rotuloResponsavel[responsavel].toLowerCase()}`}
            </>
          }
          value={dados ? formatarMoeda(dados.totais.geral) : undefined}
          hint={
            <Variacao
              atual={dados?.totais.geral}
              anterior={anterior?.totais.geral}
              contexto="custo"
            />
          }
        />
        <StatsCard
          label="Km rodados"
          value={dados ? (dados.kmTotal ?? 0).toLocaleString("pt-BR") : undefined}
          hint={
            <Variacao
              atual={dados?.kmTotal}
              anterior={anterior?.kmTotal}
              contexto="neutro"
            />
          }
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
          hint={
            <Variacao
              atual={dados?.custoPorKm}
              anterior={anterior?.custoPorKm}
              contexto="custo"
            />
          }
        />
        <StatsCard
          label="Custo médio por veículo"
          value={
            custoMedioPorVeiculo !== undefined
              ? formatarMoeda(custoMedioPorVeiculo)
              : dados && veiculos
                ? "—"
                : undefined
          }
          hint={
            veiculosAtivos > 0
              ? plural(veiculosAtivos, "veículo ativo", "veículos ativos")
              : undefined
          }
        />
      </div>

      {/* Custos */}
      <SectionCard title="Custos" description="Empilhado por categoria, por mês.">
        <Grafico
          titulo="Custo por mês"
          descricao="Passe o ponteiro num mês para ver a composição."
          series={SERIES_CUSTO}
          carregando={carregando}
          vazio={semCusto ? "Nenhum custo lançado neste período." : undefined}
          mesesComDado={dados?.serie.filter((m) => m.total > 0).length}
          tabela={
            <TabelaDoGrafico
              colunas={["Mês", "Combustível", "Manutenção", "Despesas", "Multas", "Total"]}
              linhas={(dados?.serie ?? []).map((m) => [
                m.rotulo,
                formatarMoeda(m.combustivel),
                formatarMoeda(m.manutencao),
                formatarMoeda(m.despesas),
                formatarMoeda(m.multas),
                formatarMoeda(m.total),
              ])}
            />
          }
        >
          <ColunasEmpilhadas
            series={SERIES_CUSTO}
            pontos={pontosCusto}
            formatarValor={formatarMoedaCompacta}
            formatarDetalhe={formatarMoeda}
            rotuloEixo="Custo por mês, por categoria"
          />
        </Grafico>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Consumo */}
        <SectionCard title="Consumo" description="Km por litro, entre tanques cheios.">
          <Grafico
            titulo="Consumo médio"
            descricao="Mês sem medição quebra a linha em vez de inventar o ponto."
            carregando={carregando}
            vazio={
              semConsumo
                ? "Sem medição no período: o km/l precisa de dois abastecimentos com tanque cheio."
                : undefined
            }
            mesesComDado={dados?.serie.filter((m) => m.consumoKmL !== null).length}
            somenteAviso
            tabela={
              <TabelaDoGrafico
                colunas={["Mês", "Km/l", "Km rodados"]}
                linhas={(dados?.serie ?? []).map((m) => [
                  m.rotulo,
                  m.consumoKmL === null ? "—" : m.consumoKmL.toLocaleString("pt-BR"),
                  m.km.toLocaleString("pt-BR"),
                ])}
              />
            }
          >
            <LinhaTemporal
              pontos={pontosConsumo}
              rotuloSerie="Consumo"
              formatarValor={(v) => `${v.toLocaleString("pt-BR")} km/l`}
            />
          </Grafico>
        </SectionCard>

        {/* Km */}
        <SectionCard title="Km" description="Quilometragem rodada, por mês.">
          <Grafico
            titulo="Km por mês"
            descricao="Soma de todas as saídas encerradas no mês."
            carregando={carregando}
            vazio={semKm ? "Nenhuma saída com retorno registrado neste período." : undefined}
            mesesComDado={dados?.serie.filter((m) => m.km > 0).length}
            somenteAviso
            tabela={
              <TabelaDoGrafico
                colunas={["Mês", "Km rodados"]}
                linhas={(dados?.serie ?? []).map((m) => [m.rotulo, m.km.toLocaleString("pt-BR")])}
              />
            }
          >
            <LinhaTemporal
              pontos={pontosKm}
              cor={CORES_SERIE[1]}
              rotuloSerie="Km rodados"
              formatarValor={(v) => `${v.toLocaleString("pt-BR")} km`}
            />
          </Grafico>
        </SectionCard>
      </div>

      {/* Top custos */}
      <SectionCard title="Top custos" description="Soma do período, do mais caro para o mais barato, por veículo.">
        <Grafico
          titulo="Custo por veículo"
          carregando={carregando}
          vazio={
            dados && dados.ranking.length === 0
              ? "Nenhum custo lançado neste período."
              : undefined
          }
        >
          <BarrasHorizontais
            itens={(dados?.ranking ?? []).map((r) => ({
              rotulo: r.placa,
              valor: r.valor,
            }))}
            formatarValor={formatarMoeda}
          />
        </Grafico>
      </SectionCard>
    </div>
  );
}

const PERIODOS = [
  { chave: 3, rotulo: "3 meses" },
  { chave: 6, rotulo: "6 meses" },
  { chave: 12, rotulo: "12 meses" },
] as const;

const SERIES_CUSTO = [
  { chave: "combustivel", rotulo: "Combustível", cor: CORES_SERIE[0] },
  { chave: "manutencao", rotulo: "Manutenção", cor: CORES_SERIE[1] },
  { chave: "despesas", rotulo: "Despesas de viagem", cor: CORES_SERIE[2] },
  { chave: "multas", rotulo: "Multas", cor: CORES_SERIE[3] },
];

// Mantém o último resultado enquanto o novo não chega: o gráfico segura o
// quadro em opacidade reduzida em vez de sumir e empurrar a página para cima.
function useDadosEstaveis<T>(dados: T | undefined) {
  const [ultimo, setUltimo] = useState<T | undefined>(dados);
  useEffect(() => {
    if (dados !== undefined) setUltimo(dados);
  }, [dados]);
  return { dados: dados ?? ultimo, carregando: dados === undefined };
}

// ─────────────────────────────────────────────────────────────────────────
// Variação contra o período anterior, dentro do próprio KPI. Responde "estamos
// gastando mais ou menos que antes?" sem repetir o número num bloco à parte.
// Sem período anterior comparável (sem dado, ou base zero) não mostra nada: um
// "—" ou um aviso ali só ocuparia lugar dizendo que não há o que dizer.
// ─────────────────────────────────────────────────────────────────────────

function Variacao({
  atual,
  anterior,
  contexto,
}: {
  atual: number | null | undefined;
  anterior: number | null | undefined;
  contexto: "custo" | "neutro";
}) {
  if (
    atual === null ||
    atual === undefined ||
    anterior === null ||
    anterior === undefined ||
    anterior === 0
  ) {
    return null;
  }

  const delta = ((atual - anterior) / anterior) * 100;
  const subiu = delta > 0.5;
  const desceu = delta < -0.5;
  const Icone = subiu ? TrendingUp : desceu ? TrendingDown : Minus;
  // Pra custo, "bom" é descer. Km rodado não tem lado certo — é só informativo.
  const cor =
    contexto === "neutro" || (!subiu && !desceu)
      ? "text-muted-ink"
      : (contexto === "custo" ? desceu : subiu)
        ? "text-ok"
        : "text-crit";

  return (
    <span className={cn("inline-flex items-center gap-1", cor)}>
      <Icone className="size-3" aria-hidden="true" />
      {subiu ? "+" : desceu ? "−" : ""}
      {Math.abs(delta).toFixed(0)}% vs período anterior
    </span>
  );
}
