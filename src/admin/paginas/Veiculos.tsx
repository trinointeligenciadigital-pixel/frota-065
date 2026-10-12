import { useMemo, useState } from "react";
import { useAgora } from "@/lib/agora";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Car, Eye, Pencil, Plus, QrCode, SearchX, ShieldCheck } from "lucide-react";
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
import { plural } from "../../../convex/lib/plural";
import { pendenciasPorVeiculo } from "../pendencias";
import {
  corStatusVeiculo,
  rotuloCombustivel,
  rotuloStatusVeiculo,
  rotuloTipoVeiculo,
} from "../../ui/labels";

export function Veiculos() {
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [soComPendencia, setSoComPendencia] = useState(false);
  const [busca, setBusca] = useState("");
  const navigate = useNavigate();
  const veiculos = useQuery(api.veiculos.listar, { incluirInativos });

  // A saúde de cada carro vem das MESMAS fontes da Fila do dia do Painel —
  // revisões vencidas e alertas de documento e comprovação — e da mesma
  // definição (admin/pendencias.ts). Sem pílula enquanto carrega: um "0"
  // piscando antes do número real diria que o carro está bem.
  const agora = useAgora();
  const planos = useQuery(api.manutencoes.planos, { agora });
  const alertas = useQuery(api.alertas.listar, { agora });
  const pendencias = useMemo(
    () => (planos && alertas ? pendenciasPorVeiculo(planos, alertas) : undefined),
    [planos, alertas],
  );

  // Busca client-side: a frota tem poucos veículos hoje, não vale infra de
  // busca no servidor por isto. Placa, marca e modelo — o que alguém digita
  // de cabeça, sem abrir cada cartão pra conferir.
  const termo = busca.trim().toLowerCase();
  const filtrados = veiculos?.filter(
    (v) =>
      (termo === "" ||
        v.placa.toLowerCase().includes(termo) ||
        v.marca.toLowerCase().includes(termo) ||
        v.modelo.toLowerCase().includes(termo)) &&
      (!soComPendencia || (pendencias?.get(v._id) ?? 0) > 0),
  );

  const pag = usePaginacaoClient(
    filtrados,
    10,
    `${termo}|${incluirInativos}|${soComPendencia}`,
  );

  // A tabela (a partir de 640px) e os cards (abaixo disso) mostram o mesmo
  // carro com as mesmas ações e as mesmas pílulas: definidas aqui, uma vez.
  type Veiculo = NonNullable<typeof veiculos>[number];
  const acoesDe = (v: Veiculo) => [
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
  ];
  const pilulasDe = (v: Veiculo) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusBadge
        status={v.ativo ? corParaTom(corStatusVeiculo(v.status)) : "neutral"}
      >
        {v.ativo ? rotuloStatusVeiculo[v.status] : "Inativo"}
      </StatusBadge>
      {(pendencias?.get(v._id) ?? 0) > 0 && (
        <StatusBadge status="critical">
          {plural(pendencias?.get(v._id) ?? 0, "pendência")}
        </StatusBadge>
      )}
    </div>
  );

  return (
    <div className="space-y-8">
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
        {/* Busca e os dois filtros numa linha só no desktop. No celular a busca
            ocupa a linha inteira e os filtros descem juntos para a de baixo. */}
        <FilterBar className="w-full gap-x-4">
          <TableSearch
            value={busca}
            onChange={setBusca}
            placeholder="Placa, marca ou modelo"
            className="max-w-none sm:w-80 sm:max-w-xs"
          />
          <CampoCheckbox
            label="Mostrar inativos"
            checked={incluirInativos}
            onCheckedChange={setIncluirInativos}
          />
          <CampoCheckbox
            label="Com pendência"
            checked={soComPendencia}
            onCheckedChange={setSoComPendencia}
          />
        </FilterBar>
      </ActionBar>

      {veiculos === undefined ? (
        <LoadingSkeleton variant="tabela" count={5} cartoesNoCelular />
      ) : veiculos.length === 0 ? (
        <EmptyState
          icon={Car}
          title="Nenhum veículo cadastrado."
          description="Comece cadastrando o primeiro veículo da frota."
          action={
            <Link to="/veiculos/novo">
              <Button size="sm">Novo veículo</Button>
            </Link>
          }
        />
      ) : pag.itens && pag.itens.length === 0 ? (
        <EmptyState
          icon={termo === "" && soComPendencia ? ShieldCheck : SearchX}
          title={
            termo === "" && soComPendencia
              ? "Nenhum veículo com pendência."
              : `Nenhum veículo bate com "${busca}".`
          }
          description={
            termo === "" && soComPendencia
              ? "Documento, revisão e avaria em dia em toda a frota."
              : "Confira a placa ou tente a marca e o modelo."
          }
          action={
            <Button
              variant="outline"
              onClick={() => {
                setBusca("");
                setSoComPendencia(false);
              }}
            >
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {/* Celular: um card por veículo. A tabela rolava de lado e escondia o
              Status — justamente o que se procura numa lista de frota. Toque
              no card abre o detalhe. */}
          <ul className="space-y-2 sm:hidden">
            {(pag.itens ?? []).map((v) => (
              <li key={v._id}>
                <div
                  {...linhaClicavel(() => navigate(`/veiculos/${v._id}`))}
                  className="cartao-clicavel flex items-start justify-between gap-3 rounded-card border border-line/70 bg-surface p-4 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="font-mono text-base font-semibold tracking-wide text-ink">
                      {v.placa}
                    </div>
                    <div className="truncate text-sm text-muted-ink">
                      {v.marca} {v.modelo} · {v.ano}
                    </div>
                    {pilulasDe(v)}
                  </div>
                  <RowActions acoes={acoesDe(v)} />
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa</TableHead>
                <TableHead>Veículo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Combustível</TableHead>
                <TableHead numero>Hodômetro</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10"><span className="sr-only">Ações</span></TableHead>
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
                  <TableCell numero className="text-muted-ink">
                    {v.hodometroAtual.toLocaleString("pt-BR")} km
                  </TableCell>
                  <TableCell>{pilulasDe(v)}</TableCell>
                  <TableCell>
                    <RowActions acoes={acoesDe(v)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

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
