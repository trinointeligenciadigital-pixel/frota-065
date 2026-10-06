import { useState } from "react";
import { useAgora } from "@/lib/agora";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, FileSignature, Plus } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import {
  PageHeader,
  ActionBar,
  FilterBar,
  FilterPills,
  TablePagination,
  RowActions,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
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

const FILTRO_ATIVOS = [
  { chave: true, rotulo: "Ativos" },
  { chave: false, rotulo: "Histórico" },
] as const;

export function Comodatos() {
  const [apenasAtivos, setApenasAtivos] = useState(true);
  // O relógio é do cliente: a query não lê hora, senão o atraso do check-in
  // congela no valor do cache.
  const agora = useAgora();
  const contratos = useQuery(api.comodatos.listar, { agora, apenasAtivos });
  const navigate = useNavigate();

  const pag = usePaginacaoClient(contratos, 10, apenasAtivos);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Comodatos"
        description="Veículos entregues a revendedores. Quem está em comodato não abre saída — presta check-in periódico."
        actions={
          <Link to="/comodatos/novo">
            <Button>
              <Plus data-icon="inline-start" />
              Novo comodato
            </Button>
          </Link>
        }
      />

      <ActionBar align="between">
        <FilterBar>
          <FilterPills
            opcoes={FILTRO_ATIVOS}
            valor={apenasAtivos}
            aoMudar={setApenasAtivos}
            ariaLabel="Filtro"
          />
        </FilterBar>
      </ActionBar>

      {contratos === undefined ? (
        <LoadingSkeleton variant="tabela" count={5} />
      ) : contratos.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title={
            apenasAtivos
              ? "Nenhum comodato ativo."
              : "Nenhum contrato de comodato registrado ainda."
          }
          description={
            apenasAtivos
              ? "Toda a frota está no uso comum. Mostre todos para ver os contratos encerrados."
              : "O comodato entrega um veículo a um motorista por um período, com checklist de entrega e de devolução."
          }
          action={
            <Link to="/comodatos/novo">
              <Button>
                <Plus data-icon="inline-start" />
                Novo comodato
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contrato</TableHead>
                <TableHead>Motorista</TableHead>
                <TableHead>Veículo</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Check-in</TableHead>
                <TableHead>Entrega</TableHead>
                <TableHead>{"Fim previsto / devolução"}</TableHead>
                <TableHead numero>Km rodados</TableHead>
                <TableHead className="w-10"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(pag.itens ?? []).map((c) => (
                <TableRow
                  key={c._id}
                  className="cursor-pointer"
                  {...linhaClicavel(() => navigate(`/comodatos/${c._id}`))}
                >
                  <TableCell>
                    <div className="font-mono font-semibold tracking-wide text-ink">
                      {c.placa}
                    </div>
                    <div className="text-xs text-muted-ink">{c.numero}</div>
                  </TableCell>
                  <TableCell className="max-w-40 truncate text-ink">
                    {c.motoristaNome}
                  </TableCell>
                  <TableCell className="max-w-40 truncate text-muted-ink">
                    {c.veiculoDescricao}
                    {c.cidadeOperacao && (
                      <div className="truncate text-xs">{c.cidadeOperacao}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={c.status === "ativo" ? "warning" : "neutral"}>
                      {c.status === "ativo" ? "Ativo" : "Encerrado"}
                    </StatusBadge>
                    {!c.temTermoAssinado && c.status === "ativo" && (
                      <div className="mt-1 flex items-center gap-1 text-xs text-muted-ink">
                        <FileSignature className="size-3" />
                        termo pendente
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {c.status === "ativo" ? (
                      c.diasAtrasoCheckIn > 0 ? (
                        <StatusBadge status="critical">
                          atrasado {c.diasAtrasoCheckIn}d
                        </StatusBadge>
                      ) : (
                        <span className="text-xs text-muted-ink">
                          {formatarData(c.proximoCheckInEm)}
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-muted-ink">
                        {c.ultimoCheckInEm ? formatarData(c.ultimoCheckInEm) : "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-ink">{formatarData(c.inicioEm)}</TableCell>
                  <TableCell className="text-muted-ink">
                    {c.status === "ativo"
                      ? formatarData(c.fimPrevistoEm)
                      : formatarData(c.encerradoEm)}
                  </TableCell>
                  <TableCell numero className="text-muted-ink">
                    {c.kmRodados !== undefined ? `${c.kmRodados.toLocaleString("pt-BR")} km` : "—"}
                  </TableCell>
                  <TableCell>
                    <RowActions
                      acoes={[
                        {
                          rotulo: "Abrir contrato",
                          icone: Eye,
                          aoClicar: () => navigate(`/comodatos/${c._id}`),
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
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
