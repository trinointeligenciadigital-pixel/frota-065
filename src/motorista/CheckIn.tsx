import { useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mensagemErro } from "../ui/labels";
import { FotoCampo } from "./FotoCampo";
import { AvisoRascunho, BarraFormulario } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Rascunho = {
  hodometro: string;
  fotoId: Id<"_storage"> | null;
  observacoes: string;
};

// Check-in do comodato: a obrigação periódica do comodatário. Uma tela curta de
// propósito — hodômetro, foto e pronto. Se pedisse mais, viraria a coisa que se
// deixa para depois, e o atraso do check-in é o primeiro sinal de que o carro
// saiu do radar.
export function MotoristaCheckIn({
  token,
  hodometroAtual,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroAtual: number;
  chaveRascunho: string;
  aoConcluir: (proximoEm: number) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.checkIns.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [hodometro, setHodometro] = useState(
    rascunho.hodometro ?? String(hodometroAtual),
  );
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(
    rascunho.fotoId ?? null,
  );
  const [observacoes, setObservacoes] = useState(rascunho.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, { hodometro, fotoId, observacoes });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!fotoId) return;
    setErro(null);
    setEnviando(true);
    try {
      const { proximoCheckInEm } = await registrar({
        token,
        hodometro: Number(hodometro),
        fotoHodometroId: fotoId,
        observacoes: observacoes.trim() || undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir(proximoCheckInEm);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <AlertaCard severidade="informativo">
        Informe o hodômetro de hoje e envie a foto do painel. É o que confirma
        que o veículo está com você e quanto ele rodou.
      </AlertaCard>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Hodômetro (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted-ink">
          Último registrado: {hodometroAtual.toLocaleString("pt-BR")} km
        </span>
      </label>

      <FotoCampo
        token={token}
        rotulo="Foto do hodômetro"
        obrigatoria
        storageId={fotoId}
        aoEnviar={setFotoId}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Observações (opcional)
        </span>
        <input
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          placeholder="Algo que o gestor precise saber?"
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      {erro && (
        <AlertaCard severidade="critico" role="alert">
          {erro}
        </AlertaCard>
      )}

      <BarraFormulario
        rotuloEnviar="Registrar check-in"
        enviando={enviando}
        podeEnviar={Boolean(hodometro) && fotoId !== null}
        temTrabalho={fotoId !== null || observacoes.trim() !== ""}
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />

      {!fotoId && (
        <p className="text-center text-xs text-muted-ink">
          A foto do hodômetro é obrigatória.
        </p>
      )}
    </form>
  );
}
