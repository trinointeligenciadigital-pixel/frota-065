import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  angulosObrigatorios,
  itensChecklistPadrao,
  mensagemErro,
  niveisCombustivel,
  rotuloAngulo,
  rotuloGravidade,
  rotuloNivelCombustivel,
} from "../ui/labels";
import { FotoCampo } from "./FotoCampo";

type Situacao = "ok" | "avaria" | "ausente";
type Gravidade = "leve" | "media" | "critica";
type Nivel = (typeof niveisCombustivel)[number];
type Tipo = "saida" | "retorno" | "entrega" | "devolucao";

type EstadoItem = {
  situacao: Situacao;
  gravidade?: Gravidade;
  observacao?: string;
};

export function MotoristaChecklist({
  token,
  tipo,
  hodometroAtual,
  movimentacaoId,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  tipo: Tipo;
  hodometroAtual: number;
  movimentacaoId?: Id<"movimentacoes">;
  aoConcluir: (avarias: number) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.checklists.registrar);
  const [hodometro, setHodometro] = useState(String(hodometroAtual));
  const [combustivel, setCombustivel] = useState<Nivel | "">("");
  const [itens, setItens] = useState<Record<string, EstadoItem>>(() =>
    Object.fromEntries(
      itensChecklistPadrao.map((i) => [i.chave, { situacao: "ok" as Situacao }]),
    ),
  );
  const [fotos, setFotos] = useState<Record<string, Id<"_storage"> | null>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Entrega e devolução de comodato exigem os 6 ângulos. Em saída e retorno de
  // uso comum a foto é opcional — a tela mostra a diferença em vez de exigir
  // sempre e treinar o motorista a fotografar o chão seis vezes.
  const exigeSeisAngulos = tipo === "entrega" || tipo === "devolucao";
  const faltando = exigeSeisAngulos
    ? angulosObrigatorios.filter((a) => !fotos[a])
    : [];

  function definirItem(chave: string, mudanca: Partial<EstadoItem>) {
    setItens((atual) => ({ ...atual, [chave]: { ...atual[chave], ...mudanca } }));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { avarias } = await registrar({
        token,
        tipo,
        movimentacaoId,
        hodometro: Number(hodometro),
        nivelCombustivel: combustivel || undefined,
        itens: itensChecklistPadrao.map((i) => ({
          chave: i.chave,
          situacao: itens[i.chave].situacao,
          gravidade:
            itens[i.chave].situacao === "ok"
              ? undefined
              : itens[i.chave].gravidade,
          observacao: itens[i.chave].observacao,
        })),
        fotos: Object.entries(fotos)
          .filter(([, id]) => id !== null)
          .map(([angulo, id]) => ({
            storageId: id as Id<"_storage">,
            angulo: angulo as (typeof angulosObrigatorios)[number],
          })),
      });
      aoConcluir(avarias);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Hodômetro (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted">Combustível</span>
        <div className="grid grid-cols-5 gap-1.5">
          {niveisCombustivel.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCombustivel(combustivel === n ? "" : n)}
              className={`rounded-lg border px-1 py-2.5 text-xs font-medium transition ${
                combustivel === n
                  ? "border-primary bg-primary text-on-primary"
                  : "border-line bg-surface text-muted"
              }`}
            >
              {rotuloNivelCombustivel[n]}
            </button>
          ))}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">Itens</h2>
        {itensChecklistPadrao.map((item) => {
          const estado = itens[item.chave];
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
                          : "bg-ground text-muted"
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
                            : "bg-ground text-muted"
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
                    className="w-full rounded-lg border border-line bg-ground px-3 py-2 text-sm text-ink placeholder:text-muted/40 focus:border-primary focus:outline-none"
                  />
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">
          Fotos{" "}
          <span className="font-normal text-muted">
            {exigeSeisAngulos ? "(as 6 são obrigatórias)" : "(opcionais)"}
          </span>
        </h2>
        {angulosObrigatorios.map((angulo) => (
          <FotoCampo
            key={angulo}
            token={token}
            rotulo={rotuloAngulo[angulo]}
            obrigatoria={exigeSeisAngulos}
            storageId={fotos[angulo] ?? null}
            aoEnviar={(id) => setFotos((f) => ({ ...f, [angulo]: id }))}
          />
        ))}
      </section>

      {faltando.length > 0 && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">
          Faltam: {faltando.map((a) => rotuloAngulo[a]).join(", ")}.
        </p>
      )}

      {erro && (
        <p className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit">
          {erro}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={aoCancelar}
          className="rounded-xl border border-line px-4 py-3.5 text-sm font-medium text-muted"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={enviando || !hodometro || faltando.length > 0}
          className="flex-1 rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary disabled:opacity-50"
        >
          {enviando ? "Registrando…" : "Registrar checklist"}
        </button>
      </div>
    </form>
  );
}
