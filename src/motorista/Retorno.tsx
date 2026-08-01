import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  mensagemErro,
  niveisCombustivel,
  rotuloNivelCombustivel,
} from "../ui/labels";
import { FotoCampo } from "./FotoCampo";

type Nivel = (typeof niveisCombustivel)[number];

export function MotoristaRetorno({
  token,
  hodometroSaida,
  hodometroAtual,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroSaida: number;
  hodometroAtual: number;
  aoConcluir: (kmPercorridos: number) => void;
  aoCancelar: () => void;
}) {
  const encerrar = useMutation(api.movimentacoes.encerrar);
  const [hodometro, setHodometro] = useState("");
  const [combustivel, setCombustivel] = useState<Nivel | "">("");
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(null);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const valor = Number(hodometro);
  // Prévia do que vai ser gravado. O motorista confere o número de km antes de
  // confirmar, em vez de descobrir depois que digitou um dígito a mais.
  const km = hodometro && valor >= hodometroSaida ? valor - hodometroSaida : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { kmPercorridos } = await encerrar({
        token,
        hodometroRetorno: valor,
        combustivelRetorno: combustivel || undefined,
        fotoPainelRetornoId: fotoId ?? undefined,
        observacoesRetorno: observacoes || undefined,
      });
      aoConcluir(kmPercorridos);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Hodômetro de retorno (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          autoFocus
          placeholder={String(Math.max(hodometroSaida, hodometroAtual))}
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink placeholder:text-muted/30 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted">
          Saída: {hodometroSaida.toLocaleString("pt-BR")} km.
          {km !== null && (
            <strong className="ml-1 text-ink">
              {km.toLocaleString("pt-BR")} km percorridos.
            </strong>
          )}
        </span>
      </label>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Combustível na volta
        </span>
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

      <FotoCampo
        token={token}
        rotulo="Foto do painel"
        storageId={fotoId}
        aoEnviar={setFotoId}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Aconteceu algo na viagem?
        </span>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          placeholder="Avaria, barulho, pneu, multa…"
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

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
          disabled={enviando || !hodometro}
          className="flex-1 rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary disabled:opacity-50"
        >
          {enviando ? "Registrando…" : "Finalizar retorno"}
        </button>
      </div>
    </form>
  );
}
