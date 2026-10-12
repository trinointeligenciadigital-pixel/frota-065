import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao } from "../../ui/primitives";
import { formatarData } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import { rotuloResponsavel } from "../../ui/labels";

type Responsavel = "empresa" | "comodatario" | "motorista";

// O acerto mensal, pronto pra imprimir (mesmo padrão de ComodatoTermo.tsx —
// o sistema gera o documento, quem confere é gente). Chega aqui pelo botão
// "Exportar PDF" da Análise de custo do painel, com o mesmo filtro de
// período/veículo/responsável que já estava na tela — o relatório bate com
// o que a pessoa viu antes de pedir o PDF, não com um recorte novo.
export function RelatorioMensal() {
  const [params] = useSearchParams();
  const desdeEm = Number(params.get("desdeEm"));
  const ateEm = Number(params.get("ateEm"));
  const veiculoIdParam = params.get("veiculoId") || undefined;
  const responsavelParam =
    (params.get("responsavel") as Responsavel | null) || undefined;

  const empresa = useQuery(api.empresas.atual);
  const veiculos = useQuery(api.veiculos.listar, {});
  const dados = useQuery(
    api.relatorios.painel,
    Number.isFinite(desdeEm) && Number.isFinite(ateEm)
      ? {
          desdeEm,
          ateEm,
          veiculoId: veiculoIdParam
            ? (veiculoIdParam as Id<"veiculos">)
            : undefined,
          responsavel: responsavelParam,
        }
      : "skip",
  );

  if (!Number.isFinite(desdeEm) || !Number.isFinite(ateEm)) {
    return (
      <p className="text-sm text-crit">
        Período inválido. Volte ao painel e exporte de novo pelo botão
        &quot;Exportar PDF&quot;.
      </p>
    );
  }

  const veiculoFiltrado = veiculoIdParam
    ? veiculos?.find((v) => v._id === veiculoIdParam)
    : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link to="/">
          <Botao variante="fantasma">Voltar ao painel</Botao>
        </Link>
        <Botao onClick={() => window.print()}>Exportar PDF</Botao>
      </div>

      <article className="mx-auto max-w-3xl space-y-5 rounded-xl border border-line bg-surface p-8 text-sm leading-relaxed text-ink print:border-0 print:p-0">
        <header className="space-y-1 text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide">
            Relatório de custo
          </h1>
          <p className="text-xs text-muted-ink">
            {empresa?.nome ?? "—"}
            {empresa?.cnpj ? ` · CNPJ ${empresa.cnpj}` : ""}
          </p>
          <p className="text-xs text-muted-ink">
            {formatarData(desdeEm)} a {formatarData(ateEm)}
            {veiculoFiltrado
              ? ` · ${veiculoFiltrado.placa} — ${veiculoFiltrado.marca} ${veiculoFiltrado.modelo}`
              : " · toda a frota"}
            {responsavelParam
              ? ` · por conta ${rotuloResponsavel[responsavelParam].toLowerCase()}`
              : " · todos os responsáveis"}
          </p>
        </header>

        {dados === undefined ? (
          <p className="text-sm text-muted-ink">Carregando…</p>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="font-semibold">Resumo do período</h2>
              <dl className="grid grid-cols-1 gap-4 text-center sm:grid-cols-3 print:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-ink">Custo total</dt>
                  <dd className="tabular-nums text-base font-semibold">
                    {formatarMoeda(dados.totais.geral)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Km rodados</dt>
                  <dd className="tabular-nums text-base font-semibold">
                    {dados.kmTotal.toLocaleString("pt-BR")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Custo por km</dt>
                  <dd className="tabular-nums text-base font-semibold">
                    {dados.custoPorKm != null
                      ? formatarMoeda(dados.custoPorKm)
                      : "—"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="space-y-2">
              <h2 className="font-semibold">Por mês</h2>
              <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-muted-ink">
                    <th className="py-1.5 pr-2 font-semibold uppercase tracking-[0.04em]">Mês</th>
                    <th className="py-1.5 pr-2 text-right font-semibold uppercase tracking-[0.04em]">
                      Combustível
                    </th>
                    <th className="py-1.5 pr-2 text-right font-semibold uppercase tracking-[0.04em]">
                      Manutenção
                    </th>
                    <th className="py-1.5 pr-2 text-right font-semibold uppercase tracking-[0.04em]">
                      Despesas
                    </th>
                    <th className="py-1.5 pr-2 text-right font-semibold uppercase tracking-[0.04em]">
                      Multas
                    </th>
                    <th className="py-1.5 text-right font-semibold uppercase tracking-[0.04em]">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.serie.map((m) => (
                    <tr key={m.chave} className="border-b border-line">
                      <td className="py-1.5 pr-2 font-medium">{m.rotulo}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatarMoeda(m.combustivel)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatarMoeda(m.manutencao)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatarMoeda(m.despesas)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {formatarMoeda(m.multas)}
                      </td>
                      <td className="py-1.5 text-right tabular-nums font-semibold">
                        {formatarMoeda(m.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="py-1.5 pr-2">Total do período</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {formatarMoeda(dados.totais.combustivel)}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {formatarMoeda(dados.totais.manutencao)}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {formatarMoeda(dados.totais.despesas)}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {formatarMoeda(dados.totais.multas)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatarMoeda(dados.totais.geral)}
                    </td>
                  </tr>
                </tfoot>
              </table>
              </div>
            </section>

            {dados.ranking.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-semibold">Por veículo</h2>
                <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody>
                    {dados.ranking.map((r) => (
                      <tr key={r.veiculoId} className="border-b border-line">
                        <th className="py-1.5 pr-4 font-mono font-normal text-muted-ink">
                          {r.placa}
                        </th>
                        <td className="py-1.5 text-right tabular-nums font-medium">
                          {formatarMoeda(r.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </section>
            )}
          </>
        )}

        <section className="pt-4 text-xs text-muted-ink">
          <p>Gerado pelo sistema em {formatarData(Date.now())}.</p>
        </section>
      </article>
    </div>
  );
}
