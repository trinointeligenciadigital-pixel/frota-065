import { useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { Botao, Cartao, Selo } from "../../ui/primitives";
import { formatarData } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import {
  rotuloGravidadeMulta,
  rotuloStatusIndicacao,
  rotuloStatusPagamento,
} from "../../ui/labels";

// A tela existe para uma pergunta só: qual multa vence primeiro?
//
// Sem indicar o condutor em 30 dias contados da notificação, a empresa paga a
// multa em dobro. Por isso a ordenação é por prazo, não por data de lançamento,
// e a contagem regressiva é o elemento mais pesado de cada linha.
export function Multas() {
  const [apenasPendentes, setApenasPendentes] = useState(true);
  // O relógio vem do cliente e avança de minuto em minuto: query do Convex não
  // lê relógio, senão a contagem congelaria no valor do cache.
  const [agora] = useState(() => Date.now());
  const multas = useQuery(api.multas.listar, { agora, apenasPendentes });

  const pendentes = (multas ?? []).filter(
    (m) => m.statusIndicacao === "pendente",
  );
  const criticas = pendentes.filter((m) => m.severidade === "critico");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Multas</h1>
          <p className="text-sm text-muted-ink">
            Indicação de condutor em até 30 dias da notificação (CTB art. 257
            §8º). Sem indicar, a multa é paga em dobro.
          </p>
        </div>
        <Link to="/multas/nova">
          <Botao>+ Lançar multa</Botao>
        </Link>
      </div>

      {criticas.length > 0 && (
        <div className="rounded-xl bg-crit-soft px-4 py-3 text-sm text-crit">
          <strong className="font-semibold">
            {criticas.length} multa{criticas.length === 1 ? "" : "s"} com prazo
            crítico
          </strong>{" "}
          — 5 dias ou menos para indicar o condutor.
        </div>
      )}

      <div className="flex gap-2">
        <Botao
          variante={apenasPendentes ? "primario" : "secundario"}
          onClick={() => setApenasPendentes(true)}
        >
          Aguardando indicação
        </Botao>
        <Botao
          variante={apenasPendentes ? "secundario" : "primario"}
          onClick={() => setApenasPendentes(false)}
        >
          Todas
        </Botao>
      </div>

      {multas === undefined ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : multas.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          {apenasPendentes
            ? "Nenhuma multa aguardando indicação. Nenhum prazo correndo contra a empresa."
            : "Nenhuma multa lançada."}
        </Cartao>
      ) : (
        <div className="space-y-3">
          {multas.map((m) => (
            <LinhaMulta key={m._id} multa={m} />
          ))}
        </div>
      )}
    </div>
  );
}

type Multa = {
  _id: string;
  autoInfracao: string;
  descricao: string;
  cometidaEm: number;
  prazoIndicacaoEm: number;
  valor: number;
  pontos: number;
  gravidade: string;
  placa: string;
  statusIndicacao: string;
  statusPagamento: string;
  severidade: "expirado" | "critico" | "atencao" | "normal";
  diasRestantes: number;
  sugeridoNome?: string;
  indicadoNome?: string;
};

function LinhaMulta({ multa: m }: { multa: Multa }) {
  const pendente = m.statusIndicacao === "pendente";

  return (
    <Link to={`/multas/${m._id}`} className="block">
      <Cartao
        className={`p-5 transition hover:border-primary/40 ${
          pendente && m.severidade === "critico" ? "border-crit/40" : ""
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-semibold tracking-wider">
                {m.placa}
              </span>
              <Selo
                cor={
                  m.statusIndicacao === "indicada"
                    ? "verde"
                    : m.statusIndicacao === "expirada"
                      ? "vermelho"
                      : m.statusIndicacao === "nao_aplicavel"
                        ? "cinza"
                        : "amarelo"
                }
              >
                {rotuloStatusIndicacao[m.statusIndicacao]}
              </Selo>
              <Selo>{rotuloGravidadeMulta[m.gravidade]}</Selo>
            </div>
            <p className="mt-1 text-sm text-ink">{m.descricao}</p>
            <p className="text-xs text-muted-ink">
              Auto {m.autoInfracao} · infração em {formatarData(m.cometidaEm)} ·{" "}
              {m.pontos} ponto{m.pontos === 1 ? "" : "s"} ·{" "}
              {rotuloStatusPagamento[m.statusPagamento]}
            </p>
          </div>

          <div className="text-right">
            <div className="font-mono text-lg font-semibold">
              {formatarMoeda(m.valor)}
            </div>
            <ContagemPrazo
              severidade={m.severidade}
              dias={m.diasRestantes}
              pendente={pendente}
              prazoEm={m.prazoIndicacaoEm}
            />
          </div>
        </div>

        {m.indicadoNome ? (
          <p className="mt-3 border-t border-line pt-3 text-xs text-muted-ink">
            Condutor indicado:{" "}
            <span className="font-medium text-ink">{m.indicadoNome}</span>
          </p>
        ) : pendente && m.sugeridoNome ? (
          <p className="mt-3 border-t border-line pt-3 text-xs text-muted-ink">
            Sugestão a confirmar:{" "}
            <span className="font-medium text-ink">{m.sugeridoNome}</span>
          </p>
        ) : pendente ? (
          <p className="mt-3 border-t border-line pt-3 text-xs text-warn">
            Sem sugestão — o sistema não achou quem estava com o veículo.
          </p>
        ) : null}
      </Cartao>
    </Link>
  );
}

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
    return (
      <div className="mt-1 text-xs text-muted-ink">
        Prazo era {formatarData(prazoEm)}
      </div>
    );
  }

  if (severidade === "expirado") {
    return (
      <div className="mt-1 text-xs font-semibold text-crit">
        Prazo vencido há {Math.abs(dias)} dia{Math.abs(dias) === 1 ? "" : "s"}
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
    <div className={`mt-1 text-xs font-semibold ${cor}`}>
      {dias === 0
        ? "Vence hoje"
        : `${dias} dia${dias === 1 ? "" : "s"} para indicar`}
    </div>
  );
}
