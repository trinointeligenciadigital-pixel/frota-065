import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  mensagemErro,
  niveisCombustivel,
  rotuloNivelCombustivel,
} from "../ui/labels";
import { inputParaTimestamp } from "../ui/datas";
import { FotoCampo } from "./FotoCampo";

type Nivel = (typeof niveisCombustivel)[number];

// Saída do veículo. Mobile-first: o hodômetro é o campo que importa e vem
// grande, com o valor atual do veículo à vista para conferência.
export function MotoristaSaida({
  token,
  hodometroAtual,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroAtual: number;
  aoConcluir: () => void;
  aoCancelar: () => void;
}) {
  const abrir = useMutation(api.movimentacoes.abrir);
  const [viagem, setViagem] = useState(false);
  const [destino, setDestino] = useState("");
  const [cidadeDestino, setCidadeDestino] = useState("");
  const [retornoPrevisto, setRetornoPrevisto] = useState("");
  const [hodometro, setHodometro] = useState(String(hodometroAtual));
  const [combustivel, setCombustivel] = useState<Nivel | "">("");
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(null);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await abrir({
        token,
        tipoUso: viagem ? "viagem" : "interno",
        destino,
        cidadeDestino: cidadeDestino || undefined,
        retornoPrevistoEm: viagem
          ? inputParaTimestamp(retornoPrevisto)
          : undefined,
        hodometroSaida: Number(hodometro),
        combustivelSaida: combustivel || undefined,
        fotoPainelSaidaId: fotoId ?? undefined,
        observacoesSaida: observacoes || undefined,
      });
      aoConcluir();
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <label className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <input
          type="checkbox"
          checked={viagem}
          onChange={(e) => setViagem(e.target.checked)}
          className="size-5 rounded border-line"
        />
        <span>
          <span className="block text-sm font-medium text-ink">
            É viagem longa
          </span>
          <span className="block text-xs text-muted">
            Marque se vai pernoitar fora ou sair da região.
          </span>
        </span>
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Destino <span className="text-crit">*</span>
        </span>
        <input
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
          required
          placeholder="Ex.: entrega rota centro"
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      {viagem && (
        <>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">
              Cidade de destino
            </span>
            <input
              value={cidadeDestino}
              onChange={(e) => setCidadeDestino(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">
              Retorno previsto
            </span>
            <input
              type="date"
              value={retornoPrevisto}
              onChange={(e) => setRetornoPrevisto(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </label>
        </>
      )}

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">
          Hodômetro de saída (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted">
          Último registrado: {hodometroAtual.toLocaleString("pt-BR")} km. Não
          pode ser menor.
        </span>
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

      <FotoCampo
        token={token}
        rotulo="Foto do painel"
        storageId={fotoId}
        aoEnviar={setFotoId}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">Observações</span>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          rows={2}
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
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
          disabled={enviando || !destino.trim() || !hodometro}
          className="flex-1 rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary disabled:opacity-50"
        >
          {enviando ? "Registrando…" : viagem ? "Abrir viagem" : "Iniciar saída"}
        </button>
      </div>
    </form>
  );
}
