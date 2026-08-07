import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Pencil, Plus, QrCode } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import {
  PageHeader,
  ActionBar,
  FilterBar,
  TableSearch,
  TablePagination,
  RowActions,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  corParaTom,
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
import { CampoCheckbox } from "../../ui/primitives";
import {
  corStatusVeiculo,
  rotuloCombustivel,
  rotuloStatusVeiculo,
  rotuloTipoVeiculo,
} from "../../ui/labels";

export function Veiculos() {
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [busca, setBusca] = useState("");
  const navigate = useNavigate();
  const veiculos = useQuery(api.veiculos.listar, { incluirInativos });

  // Busca client-side: a frota tem poucos veículos hoje, não vale infra de
  // busca no servidor por isto. Placa, marca e modelo — o que alguém digita
  // de cabeça, sem abrir cada cartão pra conferir.
  const termo = busca.trim().toLowerCase();
  const filtrados = veiculos?.filter((v) =>
    termo === ""
      ? true
      : v.placa.toLowerCase().includes(termo) ||
        v.marca.toLowerCase().includes(termo) ||
        v.modelo.toLowerCase().includes(termo),
  );

  const pag = usePaginacaoClient(filtrados, 10, `${termo}|${incluirInativos}`);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Veículos"
        description="Frota cadastrada."
        actions={
          <Link to="/veiculos/novo">
            <Button>
              <Plus data-icon="inline-start" />
              Novo veículo
            </Button>
          </Link>
        }
      />

      <ActionBar align="between">
        <FilterBar>
          <TableSearch
            value={busca}
            onChange={setBusca}
            placeholder="Placa, marca ou modelo"
          />
          <CampoCheckbox
            label="Mostrar inativos"
            checked={incluirInativos}
            onCheckedChange={setIncluirInativos}
          />
        </FilterBar>
      </ActionBar>

      {veiculos === undefined ? (
        <LoadingSkeleton variant="block" count={4} />
      ) : veiculos.length === 0 ? (
        <EmptyState
          title="Nenhum veículo cadastrado."
          description="Comece cadastrando o primeiro veículo da frota."
          action={
            <Link to="/veiculos/novo">
              <Button size="sm">Novo veículo</Button>
            </Link>
          }
        />
      ) : pag.itens && pag.itens.length === 0 ? (
        <EmptyState title={`Nenhum veículo bate com "${busca}".`} />
      ) : (
        <div className="space-y-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa</TableHead>
                <TableHead>Veículo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Combustível</TableHead>
                <TableHead>Hodômetro</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(pag.itens ?? []).map((v) => (
                <TableRow
                  key={v._id}
                  className="cursor-pointer"
                  {...linhaClicavel(() => navigate(`/veiculos/${v._id}`))}
                >
                  <TableCell className="font-mono font-semibold tracking-wide text-ink">
                    {v.placa}
                  </TableCell>
                  <TableCell className="max-w-48 truncate text-ink">
                    {v.marca} {v.modelo}{" "}
                    <span className="text-muted-ink">· {v.ano}</span>
                  </TableCell>
                  <TableCell className="text-muted-ink">
                    {rotuloTipoVeiculo[v.tipo]}
                  </TableCell>
                  <TableCell className="text-muted-ink">
                    {rotuloCombustivel[v.combustivel]}
                  </TableCell>
                  <TableCell className="font-mono text-muted-ink">
                    {v.hodometroAtual.toLocaleString("pt-BR")} km
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={v.ativo ? corParaTom(corStatusVeiculo(v.status)) : "neutral"}>
                      {v.ativo ? rotuloStatusVeiculo[v.status] : "Inativo"}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <RowActions
                      acoes={[
                        {
                          rotulo: "Ver detalhes",
                          icone: Eye,
                          aoClicar: () => navigate(`/veiculos/${v._id}`),
                        },
                        {
                          rotulo: "Editar",
                          icone: Pencil,
                          aoClicar: () => navigate(`/veiculos/${v._id}/editar`),
                        },
                        {
                          rotulo: "QR code",
                          icone: QrCode,
                          aoClicar: () => navigate(`/veiculos/${v._id}/qr`),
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
