import type { Id } from "../../convex/_generated/dataModel";
import { AlertaCard } from "@/components/patterns";
import {
  angulosObrigatorios,
  itensChecklistPadrao,
  niveisCombustivel,
  rotuloAngulo,
  rotuloGravidade,
  rotuloNivelCombustivel,
} from "../ui/labels";
import { EnvioArquivo } from "./EnvioArquivo";

type Situacao = "ok" | "avaria" | "ausente";
type Gravidade = "leve" | "media" | "critica";
type Nivel = (typeof niveisCombustivel)[number];
type Angulo = (typeof angulosObrigatorios)[number];

type EstadoItem = {
  situacao: Situacao;
  gravidade?: Gravidade;
  observacao?: string;
};

export type ValorChecklist = {
  hodometro: string;
  nivelCombustivel: Nivel | "";
  itens: Record<string, EstadoItem>;
  fotos: Record<string, Id<"_storage"> | null>;
};

export function checklistVazio(hodometroSugerido: number): ValorChecklist {
  return {
    hodometro: String(hodometroSugerido),
    nivelCombustivel: "",
    itens: Object.fromEntries(
      itensChecklistPadrao.map((i) => [i.chave, { situacao: "ok" as Situacao }]),
    ),
    fotos: {},
  };
}

export function angulosFaltando(valor: ValorChecklist): Angulo[] {
  return angulosObrigatorios.filter((a) => !valor.fotos[a]);
}

// Traduz o estado da tela para o formato que a mutation espera. Fica aqui e não
// na página porque entrega e devolução usam exatamente o mesmo desenho — e
// divergir os dois é como uma devolução acaba aceitando menos que a entrega.
export function paraMutation(valor: ValorChecklist) {
  return {
    hodometro: Number(valor.hodometro),
    nivelCombustivel: valor.nivelCombustivel || undefined,
    itens: itensChecklistPadrao.map((i) => ({
      chave: i.chave,
      situacao: valor.itens[i.chave].situacao,
      gravidade:
        valor.itens[i.chave].situacao === "ok"
          ? undefined
          : valor.itens[i.chave].gravidade,
      observacao: valor.itens[i.chave].observacao,
    })),
    fotos: Object.entries(valor.fotos)
      .filter(([, id]) => id !== null)
      .map(([angulo, id]) => ({
        storageId: id as Id<"_storage">,
        angulo: angulo as Angulo,
      })),
  };
}

export function ChecklistComodato({
  valor,
  aoMudar,
  hodometroAtual,
}: {
  valor: ValorChecklist;
  aoMudar: (v: ValorChecklist) => void;
  hodometroAtual: number;
}) {
  const faltando = angulosFaltando(valor);

  function definirItem(chave: string, mudanca: Partial<EstadoItem>) {
    aoMudar({
      ...valor,
      itens: {
        ...valor.itens,
        [chave]: { ...valor.itens[chave], ...mudanca },
      },
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">
            Hodômetro (km) <span className="text-crit">*</span>
          </span>
          <input
            value={valor.hodometro}
            onChange={(e) =>
              aoMudar({ ...valor, hodometro: e.target.value.replace(/\D/g, "") })
            }
            inputMode="numeric"
            required
            className="h-11 w-full rounded-controle border border-line bg-surface px-3 tabular-nums text-lg md:h-10 text-ink outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary"
          />
          <span className="text-xs text-muted-ink">
            Atual do veículo: {hodometroAtual.toLocaleString("pt-BR")} km
          </span>
        </label>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">Combustível</span>
          <div className="grid grid-cols-5 gap-1.5">
            {niveisCombustivel.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() =>
                  aoMudar({
                    ...valor,
                    nivelCombustivel: valor.nivelCombustivel === n ? "" : n,
                  })
                }
                className={`rounded-lg border px-1 py-2 text-xs font-medium transition ${
                  valor.nivelCombustivel === n
                    ? "border-primary bg-primary text-on-primary"
                    : "border-line bg-surface text-muted-ink"
                }`}
              >
                {rotuloNivelCombustivel[n]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">Estado do veículo</h3>
        {itensChecklistPadrao.map((item) => {
          const estado = valor.itens[item.chave];
          return (
            <div
              key={item.chave}
              className="rounded-xl border border-line bg-surface p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ink">{item.rotulo}</span>
                <div className="flex gap-1">
                  {(["ok", "avaria", "ausente"] as Situacao[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => definirItem(item.chave, { situacao: s })}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                        estado.situacao === s
                          ? s === "ok"
                            ? "bg-ok-soft text-ok"
                            : "bg-crit-soft text-crit"
                          : "bg-ground text-muted-ink"
                      }`}
                    >
                      {s === "ok" ? "OK" : s === "avaria" ? "Avaria" : "Falta"}
                    </button>
                  ))}
                </div>
              </div>

              {estado.situacao !== "ok" && (
                <div className="mt-2 space-y-2">
                  <div className="flex gap-1">
                    {(["leve", "media", "critica"] as Gravidade[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => definirItem(item.chave, { gravidade: g })}
                        className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                          estado.gravidade === g
                            ? "bg-warn-soft text-warn"
                            : "bg-ground text-muted-ink"
                        }`}
                      >
                        {rotuloGravidade[g]}
                      </button>
                    ))}
                  </div>
                  <input
                    value={estado.observacao ?? ""}
                    onChange={(e) =>
                      definirItem(item.chave, { observacao: e.target.value })
                    }
                    placeholder="O que houve?"
                    className="w-full rounded-lg border border-line bg-ground px-3 py-2 text-sm text-ink placeholder:text-muted-ink/40 outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">
          Fotos{" "}
          <span className="font-normal text-muted-ink">
            (as 6 são obrigatórias)
          </span>
        </h3>
        <p className="text-xs text-muted-ink">
          É a única defesa na hora de discutir avaria. Sem as seis, o sistema não
          aceita o registro.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {angulosObrigatorios.map((angulo) => (
            <EnvioArquivo
              key={angulo}
              rotulo={rotuloAngulo[angulo]}
              obrigatorio
              camera
              storageId={valor.fotos[angulo] ?? null}
              aoEnviar={(id) =>
                aoMudar({ ...valor, fotos: { ...valor.fotos, [angulo]: id } })
              }
            />
          ))}
        </div>
      </section>

      {faltando.length > 0 && (
        <AlertaCard severidade="atencao" compacto>
          Faltam: {faltando.map((a) => rotuloAngulo[a]).join(", ")}.
        </AlertaCard>
      )}
    </div>
  );
}
