import { useMemo } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { Route } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { plural } from "../../convex/lib/plural";
import { EmptyState, LoadingSkeleton, SectionCard, StatusBadge } from "@/components/patterns";
import { useAgora } from "@/lib/agora";
import { Botao } from "../ui/primitives";
import { formatarData } from "../ui/datas";

// "Em andamento" — o que está acontecendo AGORA com a frota: as saídas abertas
// e os comodatos ativos, cada um com a ação mais provável do gestor.
//
// Não repete a Fila do dia (que é "o que pede ação"): aqui entra tudo o que está
// em curso, inclusive o que vai bem. O que vai mal sobe para o topo e ganha o
// verbo certo — "Encerrar saída" para a saída que ficou aberta há mais de 36h
// (candidata a retorno esquecido), "Cobrar check-in" para o comodato atrasado.
// O que vai bem só oferece "Ver".

const HORAS_36 = 36 * 60 * 60 * 1000;
const MAXIMO_NA_LISTA = 6;

type Item = {
  id: string;
  /** Maior = mais urgente (o que foi esquecido ou está atrasado sobe). */
  prioridade: number;
  tipo: "Saída" | "Comodato";
  placa: string;
  quem: string;
  situacao: string;
  atencao: boolean;
  href: string;
  acao: { rotulo: string; para: string };
};

function tempoDecorrido(desde: number): string {
  const horas = Math.floor((Date.now() - desde) / (60 * 60 * 1000));
  if (horas < 1) return "menos de 1 hora";
  if (horas < 48) return plural(horas, "hora");
  return plural(Math.floor(horas / 24), "dia");
}

export function EmAndamento() {
  const agora = useAgora();
  const saidas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });
  const comodatos = useQuery(api.comodatos.listar, { agora, apenasAtivos: true });
  const navigate = useNavigate();

  const itens = useMemo<Item[]>(() => {
    const lista: Item[] = [];

    for (const m of saidas ?? []) {
      const esquecida = Date.now() - m.iniciadaEm > HORAS_36;
      lista.push({
        id: `saida:${m._id}`,
        prioridade: esquecida ? 2 : 0,
        tipo: "Saída",
        placa: m.placa,
        quem: m.motoristaNome,
        situacao: `Saiu há ${tempoDecorrido(m.iniciadaEm)}${m.destino ? ` · ${m.destino}` : ""}`,
        atencao: esquecida,
        href: "/movimentacoes",
        acao: {
          rotulo: esquecida ? "Encerrar saída" : "Ver saída",
          para: "/movimentacoes",
        },
      });
    }

    for (const c of comodatos ?? []) {
      const atrasado = c.diasAtrasoCheckIn > 0;
      lista.push({
        id: `comodato:${c._id}`,
        prioridade: atrasado ? 1 : 0,
        tipo: "Comodato",
        placa: c.placa,
        quem: c.motoristaNome,
        situacao: atrasado
          ? `Check-in atrasado há ${plural(c.diasAtrasoCheckIn, "dia")}`
          : `Próximo check-in em ${formatarData(c.proximoCheckInEm)}`,
        atencao: atrasado,
        href: `/comodatos/${c._id}`,
        acao: {
          rotulo: atrasado ? "Cobrar check-in" : "Ver comodato",
          para: `/comodatos/${c._id}`,
        },
      });
    }

    return lista.sort((a, b) => b.prioridade - a.prioridade);
  }, [saidas, comodatos]);

  const carregando = saidas === undefined || comodatos === undefined;
  const visiveis = itens.slice(0, MAXIMO_NA_LISTA);

  return (
    <SectionCard
      title="Em andamento"
      description="Saídas abertas e comodatos ativos agora."
    >
      {carregando ? (
        <LoadingSkeleton variant="row" count={3} />
      ) : itens.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={Route}
          title="Nada em andamento."
          description="Nenhuma saída aberta e nenhum comodato ativo."
        />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {visiveis.map((item) => (
              <li key={item.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    to={item.href}
                    className="min-w-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    <span className="block truncate text-sm text-ink">
                      <span className="font-mono font-semibold">{item.placa}</span>
                      <span className="text-muted-ink"> · {item.quem}</span>
                    </span>
                    <span
                      className={
                        item.atencao
                          ? "mt-0.5 block text-xs font-medium text-warn"
                          : "mt-0.5 block text-xs text-muted-ink"
                      }
                    >
                      {item.situacao}
                    </span>
                  </Link>
                  <StatusBadge status={item.tipo === "Saída" ? "info" : "neutral"}>
                    {item.tipo}
                  </StatusBadge>
                </div>
                <Botao
                  variante="secundario"
                  className="w-full px-3 py-1.5 text-xs"
                  onClick={() => navigate(item.acao.para)}
                >
                  {item.acao.rotulo}
                </Botao>
              </li>
            ))}
          </ul>
          {itens.length > visiveis.length && (
            <p className="mt-3 text-xs text-muted-ink">
              e mais {itens.length - visiveis.length}.{" "}
              <Link to="/movimentacoes" className="underline underline-offset-2">
                Ver movimentações
              </Link>
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}
