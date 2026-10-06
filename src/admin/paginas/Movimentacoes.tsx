import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeftRight } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao } from "../../ui/primitives";
import {
  PageHeader,
  FilterBar,
  FilterPills,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  type StatusTone,
  AlertaCard,
} from "@/components/patterns";
import { formatarDataHora } from "../../ui/datas";
import {
  mensagemErro,
  rotuloNivelCombustivel,
  rotuloStatusMovimentacao,
  rotuloTipoUso,
} from "../../ui/labels";
import { DespesasDaMovimentacao } from "../DespesasDaMovimentacao";

const HORAS_36 = 36 * 60 * 60 * 1000;

const FILTRO_ABERTAS = [
  { chave: true, rotulo: "Em aberto" },
  { chave: false, rotulo: "Histórico" },
] as const;

// Fica como lista de cartões, não <table>: cada linha pode abrir despesas da
// viagem OU o formulário de encerramento administrativo (dois campos + texto
// explicativo) inline — nenhum dos dois cabe numa célula sem quebrar a
// interação que já existia.
export function Movimentacoes({ papel }: { papel: "admin" | "gestor" }) {
  const [apenasAbertas, setApenasAbertas] = useState(true);
  const movimentacoes = useQuery(api.movimentacoes.listar, { apenasAbertas });
  const agora = Date.now();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Movimentações"
        description="Saídas, retornos e viagens longas da frota."
      />

      <FilterBar>
        <FilterPills
          opcoes={FILTRO_ABERTAS}
          valor={apenasAbertas}
          aoMudar={setApenasAbertas}
          ariaLabel="Filtro"
        />
      </FilterBar>

      {movimentacoes === undefined ? (
        <LoadingSkeleton variant="block" count={3} />
      ) : movimentacoes.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title={
            apenasAbertas
              ? "Nenhuma movimentação em aberto."
              : "Nenhuma movimentação registrada ainda."
          }
          description={
            apenasAbertas
              ? "Toda a frota está na garagem."
              : "A saída é aberta pelo motorista ao ler o QR do veículo."
          }
          action={
            apenasAbertas ? (
              <Button variant="outline" onClick={() => setApenasAbertas(false)}>
                Ver todas
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {movimentacoes.map((m) => (
            <LinhaMovimentacao
              key={m._id}
              movimentacao={m}
              papel={papel}
              agora={agora}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type Movimentacao = {
  _id: Id<"movimentacoes">;
  veiculoId: Id<"veiculos">;
  status: "aberta" | "encerrada" | "encerrada_pelo_admin";
  tipoUso: "interno" | "viagem";
  destino: string;
  cidadeDestino?: string;
  iniciadaEm: number;
  encerradaEm?: number;
  retornoPrevistoEm?: number;
  hodometroSaida: number;
  hodometroRetorno?: number;
  combustivelSaida?: string;
  combustivelRetorno?: string;
  observacoesSaida?: string;
  observacoesRetorno?: string;
  motivoEncerramentoAdmin?: string;
  placa: string;
  veiculoDescricao: string;
  motoristaNome: string;
  kmPercorridos?: number;
};

const TOM_STATUS_MOV = (status: string, esquecida: boolean): StatusTone =>
  status === "aberta"
    ? esquecida
      ? "warning"
      : "info"
    : status === "encerrada_pelo_admin"
      ? "critical"
      : "success";

function LinhaMovimentacao({
  movimentacao: m,
  papel,
  agora,
}: {
  movimentacao: Movimentacao;
  papel: "admin" | "gestor";
  agora: number;
}) {
  const encerrarPeloAdmin = useMutation(api.movimentacoes.encerrarPeloAdmin);
  const [abrindoEncerramento, setAbrindoEncerramento] = useState(false);
  const [mostrarDespesas, setMostrarDespesas] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [hodometro, setHodometro] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Movimentação aberta há mais de 36h é o caso que o encerramento
  // administrativo existe para resolver: o motorista esqueceu de dar retorno.
  const esquecida = m.status === "aberta" && agora - m.iniciadaEm > HORAS_36;

  return (
    <Cartao className={`p-5 transition hover:border-primary/30 ${esquecida ? "border-warn/40" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${m.veiculoId}`}
              className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
            >
              {m.placa}
            </Link>
            <StatusBadge status={TOM_STATUS_MOV(m.status, esquecida)}>
              {rotuloStatusMovimentacao[m.status]}
            </StatusBadge>
            <StatusBadge status="neutral">{rotuloTipoUso[m.tipoUso]}</StatusBadge>
          </div>
          <p className="mt-1 text-sm text-ink">
            {m.destino}
            {m.cidadeDestino ? ` · ${m.cidadeDestino}` : ""}
          </p>
          <p className="text-xs text-muted-ink">
            {m.motoristaNome} · {m.veiculoDescricao}
          </p>
        </div>

        {papel === "admin" && m.status === "aberta" && (
          <Botao
            variante={esquecida ? "perigo" : "secundario"}
            onClick={() => setAbrindoEncerramento((v) => !v)}
          >
            {abrindoEncerramento ? "Cancelar" : "Encerrar"}
          </Botao>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-ink">Saída</dt>
          <dd>{formatarDataHora(m.iniciadaEm)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-ink">Retorno</dt>
          <dd>{m.encerradaEm ? formatarDataHora(m.encerradaEm) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-ink">Hodômetro</dt>
          <dd>
            {m.hodometroSaida.toLocaleString("pt-BR")}
            {m.hodometroRetorno !== undefined
              ? ` → ${m.hodometroRetorno.toLocaleString("pt-BR")}`
              : " → —"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-ink">Percorrido</dt>
          <dd>
            {m.kmPercorridos !== undefined
              ? `${m.kmPercorridos.toLocaleString("pt-BR")} km`
              : "—"}
          </dd>
        </div>
      </dl>

      {(m.combustivelSaida || m.combustivelRetorno) && (
        <p className="mt-2 text-xs text-muted-ink">
          Combustível:{" "}
          {m.combustivelSaida
            ? rotuloNivelCombustivel[m.combustivelSaida]
            : "—"}{" "}
          →{" "}
          {m.combustivelRetorno
            ? rotuloNivelCombustivel[m.combustivelRetorno]
            : "—"}
        </p>
      )}

      {(m.observacoesSaida || m.observacoesRetorno) && (
        <div className="mt-3 space-y-1.5">
          {m.observacoesSaida && (
            <p className="rounded-lg bg-chip p-2.5 text-xs text-ink">
              <span className="font-medium">Saída:</span> {m.observacoesSaida}
            </p>
          )}
          {m.observacoesRetorno && (
            <p className="rounded-lg bg-chip p-2.5 text-xs text-ink">
              <span className="font-medium">Retorno:</span>{" "}
              {m.observacoesRetorno}
            </p>
          )}
        </div>
      )}

      {m.motivoEncerramentoAdmin && (
        <AlertaCard severidade="critico" compacto className="mt-3">
          <span className="font-medium">Encerrada pelo admin:</span>{" "}
          {m.motivoEncerramentoAdmin}
        </AlertaCard>
      )}

      {/* A consulta das despesas só sai quando o gestor pede: são poucos
          cartões na tela, mas cada um abriria uma subscrição própria. */}
      <div className="mt-4 border-t border-line pt-3">
        <button
          onClick={() => setMostrarDespesas((v) => !v)}
          className="text-xs font-medium text-muted-ink hover:text-ink"
        >
          {mostrarDespesas ? "Ocultar despesas" : "Despesas da viagem"}
        </button>
        {mostrarDespesas && (
          <div className="mt-3">
            <DespesasDaMovimentacao movimentacaoId={m._id} papel={papel} />
          </div>
        )}
      </div>

      {esquecida && !abrindoEncerramento && (
        <p className="mt-3 text-xs text-warn">
          Aberta há mais de 36 horas — pode ser retorno esquecido.
        </p>
      )}

      {abrindoEncerramento && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-xs text-muted-ink">
            O encerramento administrativo fica registrado com o seu nome e o
            motivo em logsAuditoria. O hodômetro é opcional: encerrar sem ele é
            melhor que inventar um número.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              label="Motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Motorista esqueceu de dar retorno"
            />
            <Campo
              label="Hodômetro de retorno (opcional)"
              value={hodometro}
              onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
            />
          </div>
          {erro && <p className="text-sm text-crit">{erro}</p>}
          <Botao
            variante="perigo"
            disabled={ocupado || motivo.trim().length < 5}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await encerrarPeloAdmin({
                  movimentacaoId: m._id,
                  motivo,
                  hodometroRetorno: hodometro ? Number(hodometro) : undefined,
                });
                setAbrindoEncerramento(false);
                setMotivo("");
                setHodometro("");
              } catch (err) {
                setErro(mensagemErro(err));
              } finally {
                setOcupado(false);
              }
            }}
          >
            Encerrar administrativamente
          </Botao>
        </div>
      )}
    </Cartao>
  );
}
