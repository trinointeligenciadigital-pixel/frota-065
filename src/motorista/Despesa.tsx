import { useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  mensagemErro,
  opcoesCategoriaDespesa,
  type CategoriaDespesa,
} from "../ui/labels";
import { centavosParaTexto, digitosParaCentavos, formatarMoeda } from "../ui/moeda";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Rascunho = {
  categoria: CategoriaDespesa;
  centavos: number;
  descricao: string;
  porMinhaConta: boolean;
  comprovanteId: Id<"_storage"> | null;
};

// Despesa lançada na estrada: pedágio, almoço, hotel. A tela é curta porque o
// momento é ruim — pé na pista, mão no celular. Categoria em botão grande e
// valor em teclado numérico; nada de digitar vírgula.
//
// Quem paga tem só duas opções aqui. "Comodatário" é classificação de contrato,
// decisão do gestor — pedir isso ao motorista seria pedir que ele responda uma
// pergunta que não é dele.
export function MotoristaDespesa({
  token,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  chaveRascunho: string;
  aoConcluir: (valor: number) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.despesas.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [categoria, setCategoria] = useState<CategoriaDespesa>(
    rascunho.categoria ?? "pedagio",
  );
  const [centavos, setCentavos] = useState(rascunho.centavos ?? 0);
  const [descricao, setDescricao] = useState(rascunho.descricao ?? "");
  const [porMinhaConta, setPorMinhaConta] = useState(
    rascunho.porMinhaConta ?? false,
  );
  const [comprovanteId, setComprovanteId] = useState<Id<"_storage"> | null>(
    rascunho.comprovanteId ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, {
    categoria,
    centavos,
    descricao,
    porMinhaConta,
    comprovanteId,
  });

  const precisaDescricao = categoria === "outro" && !descricao.trim();

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (centavos <= 0 || precisaDescricao) return;
    setErro(null);
    setEnviando(true);
    try {
      await registrar({
        token,
        categoria,
        valor: centavos,
        descricao: descricao.trim() || undefined,
        responsavelFinanceiro: porMinhaConta ? "motorista" : "empresa",
        comprovanteId: comprovanteId ?? undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir(centavos);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <Segmentado
        rotulo="Categoria"
        opcoes={opcoesCategoriaDespesa}
        valor={categoria}
        aoMudar={(c) => setCategoria((c || "pedagio") as CategoriaDespesa)}
        colunas={2}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Valor <span className="text-crit">*</span>
        </span>
        <div className="flex items-center rounded-xl border border-line bg-surface px-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          <span className="text-lg text-muted-ink">R$</span>
          <input
            value={centavosParaTexto(centavos)}
            onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
            inputMode="numeric"
            required
            className="w-full bg-transparent py-3 text-right font-mono text-2xl text-ink focus:outline-none"
          />
        </div>
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Descrição{" "}
          {categoria === "outro" ? (
            <span className="text-crit">*</span>
          ) : (
            "(opcional)"
          )}
        </span>
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder={
            categoria === "outro"
              ? "O que foi esta despesa?"
              : "Praça do km 120, almoço em Rondonópolis…"
          }
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      <FotoCampo
        token={token}
        rotulo="Foto do comprovante"
        storageId={comprovanteId}
        aoEnviar={setComprovanteId}
      />

      <button
        type="button"
        onClick={() => setPorMinhaConta((v) => !v)}
        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
          porMinhaConta
            ? "border-line bg-surface text-ink"
            : "border-primary/40 bg-primary/5 text-ink"
        }`}
      >
        <span>
          <span className="font-medium">
            {porMinhaConta ? "Foi por minha conta" : "A empresa reembolsa"}
          </span>
          <span className="mt-0.5 block text-xs text-muted-ink">
            Toque para trocar. O gestor pode reclassificar depois.
          </span>
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
            porMinhaConta ? "bg-chip text-chip-ink" : "bg-info-soft text-info"
          }`}
        >
          {porMinhaConta ? "minha" : "empresa"}
        </span>
      </button>

      {erro && (
        <AlertaCard severidade="critico" role="alert">
          {erro}
        </AlertaCard>
      )}

      <BarraFormulario
        rotuloEnviar={`Lançar ${formatarMoeda(centavos)}`}
        rotuloEnviando="Lançando…"
        enviando={enviando}
        podeEnviar={centavos > 0 && !precisaDescricao}
        temTrabalho={centavos > 0 || comprovanteId !== null}
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
