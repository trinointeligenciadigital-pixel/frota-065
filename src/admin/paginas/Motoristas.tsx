import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Pencil, Plus, SearchX, Users } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { formatarCpf } from "../../../convex/lib/cpf";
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
import { rotuloTipoMotorista } from "../../ui/labels";

export function Motoristas() {
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [busca, setBusca] = useState("");
  const navigate = useNavigate();
  const motoristas = useQuery(api.motoristas.listar, { incluirInativos });
  const agora = Date.now();

  // Busca client-side, mesmo raciocínio de Veiculos.tsx: nome por trecho,
  // CPF só por dígito (a pessoa digita com ou sem pontuação).
  const termo = busca.trim().toLowerCase();
  const termoCpf = busca.replace(/\D/g, "");
  const filtrados = motoristas?.filter((m) =>
    termo === ""
      ? true
      : m.nome.toLowerCase().includes(termo) ||
        (termoCpf !== "" && m.cpf.includes(termoCpf)),
  );

  const pag = usePaginacaoClient(filtrados, 10, `${termo}|${incluirInativos}`);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Motoristas"
        description="Quem entra pelo QR do veículo, com CPF e PIN."
        actions={
          <Link to="/motoristas/novo">
            <Button>
              <Plus data-icon="inline-start" />
              Novo motorista
            </Button>
          </Link>
        }
      />

      <ActionBar align="between">
        <FilterBar>
          <TableSearch value={busca} onChange={setBusca} placeholder="Nome ou CPF" />
          <CampoCheckbox
            label="Mostrar inativos"
            checked={incluirInativos}
            onCheckedChange={setIncluirInativos}
          />
        </FilterBar>
      </ActionBar>

      {motoristas === undefined ? (
        <LoadingSkeleton variant="tabela" count={5} />
      ) : motoristas.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhum motorista cadastrado."
          description="Comece cadastrando o primeiro motorista."
          action={
            <Link to="/motoristas/novo">
              <Button size="sm">Novo motorista</Button>
            </Link>
          }
        />
      ) : pag.itens && pag.itens.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={`Nenhum motorista bate com "${busca}".`}
          description="Confira a grafia ou procure pelo CPF."
          action={
            <Button variant="outline" onClick={() => setBusca("")}>
              Limpar busca
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>CPF</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Perfil</TableHead>
                <TableHead>Veículos</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="w-10"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(pag.itens ?? []).map((m) => {
                const bloqueado =
                  m.bloqueadoAte !== undefined && m.bloqueadoAte > agora;
                return (
                  <TableRow
                    key={m._id}
                    className="cursor-pointer"
                    {...linhaClicavel(() => navigate(`/motoristas/${m._id}`))}
                  >
                    <TableCell className="max-w-48 truncate font-medium text-ink">
                      {m.nome}
                    </TableCell>
                    <TableCell className="font-mono text-muted-ink">
                      {formatarCpf(m.cpf)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={m.tipo === "revendedor" ? "warning" : "info"}>
                        {rotuloTipoMotorista[m.tipo]}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-muted-ink">{m.perfilNome}</TableCell>
                    <TableCell>
                      <StatusBadge status={m.veiculosLiberados === 0 ? "critical" : "success"}>
                        {m.veiculosLiberados === 0
                          ? "sem veículo"
                          : `${m.veiculosLiberados} veículo${m.veiculosLiberados === 1 ? "" : "s"}`}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {!m.ativo && <StatusBadge status="neutral">Inativo</StatusBadge>}
                        {bloqueado && <StatusBadge status="critical">Bloqueado</StatusBadge>}
                        {m.ativo && !bloqueado && (
                          <StatusBadge status="success">Ativo</StatusBadge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <RowActions
                        acoes={[
                          {
                            rotulo: "Ver detalhes",
                            icone: Eye,
                            aoClicar: () => navigate(`/motoristas/${m._id}`),
                          },
                          {
                            rotulo: "Editar",
                            icone: Pencil,
                            aoClicar: () => navigate(`/motoristas/${m._id}/editar`),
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
