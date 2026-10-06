import { useState } from "react";
import { useAgora } from "@/lib/agora";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Gavel, Plus } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import {
  PageHeader,
  ActionBar,
  FilterBar,
  FilterPills,
  TablePagination,
  RowActions,
  StatsCard,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  type StatusTone,
  AlertaCard,
} from "@/components/patterns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { usePaginacaoClient } from "@/lib/paginacao";
import { linhaClicavel } from "@/lib/linha-clicavel";
import { formatarData } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import {
  rotuloGravidadeMulta,
  rotuloStatusIndicacao,
  rotuloStatusPagamento,
} from "../../ui/labels";

const FILTRO_PENDENTES = [
  { chave: true, rotulo: "Aguardando indicação" },
  { chave: false, rotulo: "Todas" },
] as const;

// A tela existe para uma pergunta só: qual multa vence primeiro?
//
// Sem indicar o condutor em 30 dias contados da notificação, a empresa paga a
// multa em dobro. Por isso a ordenação é por prazo, não por data de lançamento,
// e a contagem regressiva é o elemento mais pesado de cada linha.
export function Multas() {
  const [apenasPendentes, setApenasPendentes] = useState(true);
  // O relógio vem do cliente e avança de minuto em minuto: query do Convex não
  // lê relógio, senão a contagem congelaria no valor do cache.
  const agora = useAgora();
  const multas = useQuery(api.multas.listar, { agora, apenasPendentes });
  const acertoSugestao = useQuery(api.multas.taxaAcertoSugestao, {});
  const navigate = useNavigate();

  const pendentes = (multas ?? []).filter(
    (m) => m.statusIndicacao === "pendente",
  );
  const criticas = pendentes.filter((m) => m.severidade === "critico");

  const pag = usePaginacaoClient(multas, 10, apenasPendentes);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Multas"
        description="Indicação de condutor em até 30 dias da notificação (CTB art. 257 §8º). Sem indicar, a multa é paga em dobro."
        actions={
          <Link to="/multas/nova">
            <Button>
              <Plus data-icon="inline-start" />
              Lançar multa
            </Button>
          </Link>
        }
      />

      {/* Responde se o motor de sugestão de condutor está confiável — o dado
          (motoristaSugeridoId vs. motoristaIndicadoId) já existia em cada
          multa indicada, só nunca tinha sido somado. */}
      {acertoSugestao !== undefined && acertoSugestao.total > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatsCard
            label="Sugestão de condutor"
            value={`${Math.round((acertoSugestao.taxa ?? 0) * 100)}%`}
            hint={`${acertoSugestao.acertos} de ${acertoSugestao.total} indicações confirmaram a sugestão`}
          />
        </div>
      )}

      {criticas.length > 0 && (
        <AlertaCard severidade="critico">
          <strong className="font-semibold">
            {criticas.length} multa{criticas.length === 1 ? "" : "s"} com prazo
            crítico
          </strong>{" "}
          — 5 dias ou menos para indicar o condutor.
        </AlertaCard>
      )}

      <ActionBar align="between">
        <FilterBar>
          <FilterPills
            opcoes={FILTRO_PENDENTES}
            valor={apenasPendentes}
            aoMudar={setApenasPendentes}
            ariaLabel="Filtro"
          />
        </FilterBar>
      </ActionBar>

      {multas === undefined ? (
        <LoadingSkeleton variant="tabela" count={5} />
      ) : multas.length === 0 ? (
        <EmptyState
          icon={Gavel}
          title={
            apenasPendentes
              ? "Nenhuma multa aguardando indicação."
              : "Nenhuma multa lançada."
          }
          description={
            apenasPendentes
              ? "Nenhum prazo correndo contra a empresa."
              : "Lance a multa assim que a notificação chegar: o prazo de 30 dias para indicar o condutor já corre."
          }
          action={
            <Link to="/multas/nova">
              <Button>
                <Plus data-icon="inline-start" />
                Lançar multa
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa</TableHead>
                <TableHead>Infração</TableHead>
                <TableHead>Gravidade</TableHead>
                <TableHead>Indicação</TableHead>
                <TableHead>Prazo</TableHead>
                <TableHead numero>Valor</TableHead>
                <TableHead className="w-10"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(pag.itens ?? []).map((m) => {
                const pendente = m.statusIndicacao === "pendente";
                return (
                  <TableRow
                    key={m._id}
                    className="cursor-pointer"
                    {...linhaClicavel(() => navigate(`/multas/${m._id}`))}
                  >
                    <TableCell className="font-mono font-semibold tracking-wide text-ink">
                      {m.placa}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="truncate text-ink">{m.descricao}</div>
                      <div className="text-xs text-muted-ink">
                        Auto {m.autoInfracao} · {formatarData(m.cometidaEm)} ·{" "}
                        {m.pontos} pt{m.pontos === 1 ? "" : "s"} ·{" "}
                        {rotuloStatusPagamento[m.statusPagamento]}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status="neutral">
                        {rotuloGravidadeMulta[m.gravidade]}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={
                          TOM_INDICACAO[m.statusIndicacao as keyof typeof TOM_INDICACAO] ??
                          "neutral"
                        }
                      >
                        {rotuloStatusIndicacao[m.statusIndicacao]}
                      </StatusBadge>
                      {m.indicadoNome ? (
                        <div className="mt-1 text-xs text-muted-ink">{m.indicadoNome}</div>
                      ) : pendente && m.sugeridoNome ? (
                        <div className="mt-1 text-xs text-muted-ink">
                          sugestão: {m.sugeridoNome}
                        </div>
                      ) : pendente ? (
                        <div className="mt-1 text-xs text-warn">sem sugestão</div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <ContagemPrazo
                        severidade={m.severidade}
                        dias={m.diasRestantes}
                        pendente={pendente}
                        prazoEm={m.prazoIndicacaoEm}
                      />
                    </TableCell>
                    <TableCell numero className="font-medium text-ink">
                      {formatarMoeda(m.valor)}
                    </TableCell>
                    <TableCell>
                      <RowActions
                        acoes={[
                          {
                            rotulo: "Ver detalhes",
                            icone: Eye,
                            aoClicar: () => navigate(`/multas/${m._id}`),
                          },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <TablePagination
            pagina={pag.pagina}
            totalPaginas={pag.totalPaginas}
            totalItens={pag.totalItens}
            porPagina={pag.porPagina}
            aoMudar={pag.setPagina}
          />
        </div>
      )}
    </div>
  );
}

const TOM_INDICACAO: Record<string, StatusTone> = {
  indicada: "success",
  expirada: "critical",
  nao_aplicavel: "neutral",
  pendente: "warning",
};

// A contagem regressiva é o dado mais importante da linha. Cor sozinha não
// comunica: o número de dias vem escrito junto, sempre.
function ContagemPrazo({
  severidade,
  dias,
  pendente,
  prazoEm,
}: {
  severidade: string;
  dias: number;
  pendente: boolean;
  prazoEm: number;
}) {
  if (!pendente) {
    return <div className="text-xs text-muted-ink">Prazo era {formatarData(prazoEm)}</div>;
  }

  if (severidade === "expirado") {
    return (
      <div className="text-xs font-semibold text-crit">
        Vencido há {Math.abs(dias)} dia{Math.abs(dias) === 1 ? "" : "s"}
      </div>
    );
  }

  const cor =
    severidade === "critico"
      ? "text-crit"
      : severidade === "atencao"
        ? "text-warn"
        : "text-muted-ink";

  return (
    <div className={`text-xs font-semibold ${cor}`}>
      {dias === 0 ? "Vence hoje" : `${dias} dia${dias === 1 ? "" : "s"}`}
    </div>
  );
}
