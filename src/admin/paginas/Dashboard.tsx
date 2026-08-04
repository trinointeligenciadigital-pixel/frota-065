import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Cartao } from "../../ui/primitives";
import {
  responsaveisFinanceiros,
  rotuloCategoriaDespesa,
  rotuloResponsavel,
  rotuloStatusVeiculo,
  rotuloTipoAlerta,
  rotuloTipoManutencao,
} from "../../ui/labels";
import { formatarData } from "../../ui/datas";
import { formatarMoeda, formatarMoedaCompacta } from "../../ui/moeda";
import {
  BarrasHorizontais,
  ColunasEmpilhadas,
  CORES_SERIE,
  Grafico,
  LinhaTemporal,
  TabelaDoGrafico,
} from "../../ui/graficos";

type Responsavel = (typeof responsaveisFinanceiros)[number];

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

  const porStatus = new Map<string, number>();
  for (const v of veiculos ?? []) {
    porStatus.set(v.status, (porStatus.get(v.status) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <p className="text-sm text-muted-ink">Visão geral da frota.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Metrica
          rotulo="Veículos ativos"
          valor={veiculos?.length}
          destaque
        />
        <Metrica
          rotulo="Disponíveis"
          valor={porStatus.get("disponivel") ?? (veiculos ? 0 : undefined)}
        />
        <Metrica rotulo="Em rua agora" valor={abertas?.length} />
        <Metrica rotulo="Motoristas" valor={motoristas?.length} />
        <Metrica
          rotulo="Usuários"
          valor={usuarios?.filter((u) => u.ativo).length}
        />
      </div>

      <Alertas />

      <Analise />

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

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Frota por status</h2>
          <Link
            to="/veiculos"
            className="text-xs font-medium text-ink hover:text-muted-ink"
          >
            Ver veículos →
          </Link>
        </div>
        {veiculos === undefined ? (
          <p className="mt-4 text-sm text-muted-ink">Carregando…</p>
        ) : porStatus.size === 0 ? (
          <p className="mt-4 text-sm text-muted-ink">
            Nenhum veículo cadastrado ainda.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {[...porStatus.entries()].map(([status, qtd]) => (
              <li
                key={status}
                className="flex items-center justify-between text-sm"
              >
                <span className="text-ink">
                  {rotuloStatusVeiculo[status] ?? status}
                </span>
                <span className="font-medium text-ink">{qtd}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Despesas de viagem — últimos lançamentos
          </h2>
          <Link
            to="/movimentacoes"
            className="text-xs font-medium text-ink hover:text-muted-ink"
          >
            Ver movimentações →
          </Link>
        </div>

        {despesas === undefined ? (
          <p className="mt-4 text-sm text-muted-ink">Carregando…</p>
        ) : despesas.itens.length === 0 ? (
          <p className="mt-4 text-sm text-muted-ink">
            Nenhuma despesa de viagem lançada ainda.
          </p>
        ) : (
          <>
            {/* O total em destaque é só o da empresa. Somar junto o que o
                comodatário e o motorista pagaram daria um número maior e
                errado — é decisão de negócio, não de layout. */}
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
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
                <li
                  key={d._id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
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
      </Cartao>

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Combustível — últimos abastecimentos
          </h2>
          <Link
            to="/abastecimentos"
            className="text-xs font-medium text-ink hover:text-muted-ink"
          >
            Ver abastecimentos →
          </Link>
        </div>

        {combustivel === undefined ? (
          <p className="mt-4 text-sm text-muted-ink">Carregando…</p>
        ) : combustivel.itens.length === 0 ? (
          <p className="mt-4 text-sm text-muted-ink">
            Nenhum abastecimento registrado ainda.
          </p>
        ) : (
          <>
            {/* Mesmo princípio das despesas: o destaque é o que a EMPRESA
                pagou. O litro do comodatário é custo dele. */}
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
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
                <li
                  key={a._id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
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
      </Cartao>

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Manutenção — últimos serviços
          </h2>
          <Link
            to="/manutencao"
            className="text-xs font-medium text-ink hover:text-muted-ink"
          >
            Ver manutenção →
          </Link>
        </div>

        {manutencao === undefined ? (
          <p className="mt-4 text-sm text-muted-ink">Carregando…</p>
        ) : manutencao.itens.length === 0 ? (
          <p className="mt-4 text-sm text-muted-ink">
            Nenhuma manutenção registrada ainda.
          </p>
        ) : (
          <>
            {/* Mesmo princípio das despesas e do combustível: o destaque é o
                que a EMPRESA pagou. A oficina do comodatário é custo dele —
                mas a comprovação é problema da empresa, porque o carro é dela. */}
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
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
                <li
                  key={m._id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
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
      </Cartao>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Análise — para onde o dinheiro foi e o que o litro está rendendo.
//
// Os cartões acima respondem "o que está acontecendo agora". Isto responde a
// outra pergunta, que nenhuma lista responde: "está melhorando ou piorando?".
// Só uma série temporal responde isso, e é por isso que aqui tem gráfico e não
// mais uma tabela.
//
// Os filtros ficam numa linha só, acima de tudo que eles recortam. Filtro
// dentro do cartão do gráfico faz dois gráficos discordarem na mesma tela.
// ─────────────────────────────────────────────────────────────────────────

const PERIODOS = [
  { chave: "3", rotulo: "3 meses", meses: 3 },
  { chave: "6", rotulo: "6 meses", meses: 6 },
  { chave: "12", rotulo: "12 meses", meses: 12 },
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

function Analise() {
  const [meses, setMeses] = useState<3 | 6 | 12>(6);
  const [veiculoId, setVeiculoId] = useState("");
  // "empresa" é o padrão porque é a única soma que responde "quanto a frota me
  // custou" — o litro do comodatário não sai deste caixa.
  const [responsavel, setResponsavel] = useState<Responsavel | "">("empresa");

  const veiculos = useQuery(api.veiculos.listar, {});

  const janela = useMemo(() => {
    const ate = new Date();
    const desde = new Date(ate.getFullYear(), ate.getMonth() - (meses - 1), 1);
    return { desdeEm: desde.getTime(), ateEm: ate.getTime() };
  }, [meses]);

  const bruto = useQuery(api.relatorios.painel, {
    ...janela,
    veiculoId: veiculoId ? (veiculoId as Id<"veiculos">) : undefined,
    responsavel: responsavel || undefined,
  });
  const { dados, carregando } = useDadosEstaveis(bruto);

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

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Análise de custo</h2>
          <p className="text-xs text-muted-ink">
            Os filtros abaixo valem para tudo nesta seção.
          </p>
        </div>
        {/* Mesmo filtro desta tela vira o relatório — quem pediu o PDF não
            recebe um recorte diferente do que estava olhando. */}
        <Link
          to={`/relatorios/mensal?${new URLSearchParams({
            desdeEm: String(janela.desdeEm),
            ateEm: String(janela.ateEm),
            ...(veiculoId ? { veiculoId } : {}),
            ...(responsavel ? { responsavel } : {}),
          }).toString()}`}
        >
          <Botao variante="secundario" className="px-2.5 py-1 text-xs">
            Exportar PDF
          </Botao>
        </Link>
      </div>

      {/* Uma linha só, acima do que ela recorta. Período primeiro: é o filtro
          que todo mundo mexe. */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Período"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          {PERIODOS.map((p) => (
            <button
              key={p.chave}
              role="radio"
              aria-checked={meses === p.meses}
              onClick={() => setMeses(p.meses)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                meses === p.meses
                  ? "bg-primary text-on-primary"
                  : "text-muted-ink hover:text-ink"
              }`}
            >
              {p.rotulo}
            </button>
          ))}
        </div>

        <select
          aria-label="Veículo"
          value={veiculoId}
          onChange={(e) => setVeiculoId(e.target.value)}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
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
          className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        >
          <option value="">Todos os responsáveis</option>
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              Por conta {rotuloResponsavel[r].toLowerCase()}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Cartao className="p-4">
          <div className="text-xs text-muted-ink">
            Custo no período
            {responsavel && ` · ${rotuloResponsavel[responsavel].toLowerCase()}`}
          </div>
          <div className="mt-1 text-2xl font-semibold text-ink">
            {formatarMoeda(dados?.totais.geral ?? 0)}
          </div>
        </Cartao>
        <Cartao className="p-4">
          <div className="text-xs text-muted-ink">Km rodados</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-ink">
            {(dados?.kmTotal ?? 0).toLocaleString("pt-BR")}
          </div>
        </Cartao>
        <Cartao className="p-4">
          <div className="text-xs text-muted-ink">Custo por km</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-ink">
            {dados?.custoPorKm != null ? formatarMoeda(dados.custoPorKm) : "—"}
          </div>
        </Cartao>
      </div>

      <Grafico
        titulo="Custo por mês"
        descricao="Empilhado por categoria. Passe o ponteiro num mês para ver a composição."
        series={SERIES_CUSTO}
        carregando={carregando}
        vazio={semCusto ? "Nenhum custo lançado neste período." : undefined}
      >
        <ColunasEmpilhadas
          series={SERIES_CUSTO}
          pontos={pontosCusto}
          formatarValor={formatarMoedaCompacta}
          formatarDetalhe={formatarMoeda}
          rotuloEixo="Custo por mês, por categoria"
        />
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
      </Grafico>

      <div className="grid gap-4 lg:grid-cols-2">
        <Grafico
          titulo="Consumo médio"
          descricao="Km por litro, entre tanques cheios. Mês sem medição quebra a linha em vez de inventar o ponto."
          carregando={carregando}
          vazio={
            semConsumo
              ? "Sem medição no período: o km/l precisa de dois abastecimentos com tanque cheio."
              : undefined
          }
        >
          <LinhaTemporal
            pontos={pontosConsumo}
            rotuloSerie="Consumo"
            formatarValor={(v) => `${v.toLocaleString("pt-BR")} km/l`}
          />
          <TabelaDoGrafico
            colunas={["Mês", "Km/l", "Km rodados"]}
            linhas={(dados?.serie ?? []).map((m) => [
              m.rotulo,
              m.consumoKmL === null ? "—" : m.consumoKmL.toLocaleString("pt-BR"),
              m.km.toLocaleString("pt-BR"),
            ])}
          />
        </Grafico>

        <Grafico
          titulo="Custo por veículo"
          descricao="Soma do período, do mais caro para o mais barato."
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
      </div>
    </section>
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
    return <div className="h-24 animate-pulse rounded-xl bg-chip" />;
  }
  if (alertas.length === 0) return null;

  return (
    <Cartao className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Precisa de atenção</h2>
        <span className="text-xs text-muted-ink">
          {alertas.length} {alertas.length === 1 ? "item" : "itens"}
        </span>
      </div>

      <ul className="mt-3 space-y-2">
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
    </Cartao>
  );
}

function Metrica({
  rotulo,
  valor,
  destaque = false,
}: {
  rotulo: string;
  valor: number | undefined;
  destaque?: boolean;
}) {
  return (
    <Cartao className="p-4">
      <div className="text-xs text-muted-ink">{rotulo}</div>
      <div
        className={`mt-1 text-2xl font-semibold ${
          destaque ? "text-primary" : "text-ink"
        }`}
      >
        {valor === undefined ? "—" : valor}
      </div>
    </Cartao>
  );
}
