import { useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatarData } from "../ui/datas";
import { formatarMoeda } from "../ui/moeda";
import {
  mensagemErro,
  rotuloGravidadeMulta,
  rotuloResponsavel,
} from "../ui/labels";

// As multas indicadas a este motorista.
//
// Isto existe do lado dele, e não só do lado da empresa, por um motivo direto:
// os pontos vão para a CNH dele. Descobrir isso pelo extrato do DETRAN meses
// depois é como se perde a confiança no sistema inteiro.
//
// A ciência é registrada com data e vira log — é o que responde "ele soube?"
// quando a conversa esquentar.
export function MotoristaMultas({
  token,
  multas,
}: {
  token: string;
  multas: {
    _id: Id<"multas">;
    autoInfracao: string;
    descricao: string;
    local: string;
    cometidaEm: number;
    valor: number;
    pontos: number;
    gravidade: string;
    placa: string;
    responsavelFinanceiro: string;
    cienciaConfirmadaEm?: number;
  }[];
}) {
  const confirmar = useMutation(api.multas.confirmarCiencia);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  if (multas.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Suas multas</h2>
        <p className="mt-2 text-sm text-muted-ink">
          Nenhuma multa indicada a você. Se alguma chegar, ela aparece aqui
          antes de virar ponto na sua CNH.
        </p>
      </section>
    );
  }

  const semCiencia = multas.filter((m) => !m.cienciaConfirmadaEm);

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Suas multas</h2>
        {semCiencia.length > 0 && (
          <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
            {semCiencia.length} sem ciência
          </span>
        )}
      </div>

      <ul className="mt-3 space-y-3">
        {multas.map((m) => (
          <li key={m._id} className="rounded-xl bg-ground p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{m.descricao}</p>
                <p className="mt-0.5 text-xs text-muted-ink">
                  <span className="font-mono">{m.placa}</span> ·{" "}
                  {formatarData(m.cometidaEm)} · {m.local}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-sm font-semibold">
                  {formatarMoeda(m.valor)}
                </div>
                <div className="text-xs text-muted-ink">
                  {m.pontos} ponto{m.pontos === 1 ? "" : "s"}
                </div>
              </div>
            </div>

            <p className="mt-2 text-xs text-muted-ink">
              {rotuloGravidadeMulta[m.gravidade]} · auto {m.autoInfracao} · paga
              por {rotuloResponsavel[m.responsavelFinanceiro]?.toLowerCase()}
            </p>

            {m.cienciaConfirmadaEm ? (
              <p className="mt-2 text-xs text-ok">
                Você deu ciência em {formatarData(m.cienciaConfirmadaEm)}.
              </p>
            ) : (
              <button
                onClick={async () => {
                  setErro(null);
                  setOcupado(m._id);
                  try {
                    await confirmar({ token, multaId: m._id });
                  } catch (err) {
                    setErro(mensagemErro(err));
                  } finally {
                    setOcupado(null);
                  }
                }}
                disabled={ocupado === m._id}
                className="mt-3 min-h-12 w-full rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                {ocupado === m._id ? "Registrando…" : "Estou ciente"}
              </button>
            )}
          </li>
        ))}
      </ul>

      {erro && (
        <AlertaCard severidade="critico" role="alert" className="mt-3">
          {erro}
        </AlertaCard>
      )}
    </section>
  );
}
