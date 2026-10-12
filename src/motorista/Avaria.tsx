import { useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mensagemErro, opcoesGravidade } from "../ui/labels";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario, faltandoDe } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Gravidade = "leve" | "media" | "critica";

type Rascunho = {
  descricao: string;
  gravidade: Gravidade | "";
  fotoId: Id<"_storage"> | null;
};

// Comunicar avaria — o "aconteceu agora", separado do checklist de rotina.
//
// `podeComunicarAvaria` é a permissão que existia desde o cadastro de perfil e
// nunca teve tela: batida, porta que não fecha, pneu furado. O motorista não
// espera a próxima saída para registrar — é por isso que este botão não
// depende de saída aberta nem de checklist nenhum.
export function MotoristaAvaria({
  token,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  chaveRascunho: string;
  aoConcluir: () => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.avarias.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [descricao, setDescricao] = useState(rascunho.descricao ?? "");
  // Sem gravidade marcada de início: "Leve" já escolhido virava resposta de
  // quem não parou para avaliar o dano.
  const [gravidade, setGravidade] = useState<Gravidade | "">(
    rascunho.gravidade ?? "",
  );
  const [fotoId, setFotoId] = useState<Id<"_storage"> | null>(
    rascunho.fotoId ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, { descricao, gravidade, fotoId });

  const podeEnviar =
    descricao.trim().length >= 5 && gravidade !== "" && fotoId !== null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!podeEnviar || !fotoId) return;
    setErro(null);
    setEnviando(true);
    try {
      await registrar({
        token,
        descricao: descricao.trim(),
        gravidade,
        fotoId,
      });
      limparRascunho(chaveRascunho);
      aoConcluir();
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-ink">
          O que aconteceu <span className="text-crit">*</span>
        </span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          required
          rows={4}
          placeholder="Ex.: bati o para-choque traseiro estacionando, arranhão de uns 20cm"
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink foco-campo"
        />
      </label>

      <Segmentado
        rotulo="Gravidade"
        opcoes={opcoesGravidade}
        valor={gravidade}
        aoMudar={(g) => setGravidade(g as Gravidade | "")}
        tom="alerta"
      />

      <FotoCampo
        token={token}
        rotulo="Foto"
        obrigatoria
        storageId={fotoId}
        aoEnviar={setFotoId}
      />
      <p className="text-xs text-muted-ink">
        A foto é obrigatória — é o que evita a conversa "eu falei que já tinha
        aquele arranhão" três meses depois.
      </p>

      {erro && (
        <AlertaCard severidade="critico" role="alert">
          {erro}
        </AlertaCard>
      )}

      <BarraFormulario
        rotuloEnviar="Comunicar avaria"
        rotuloEnviando="Enviando…"
        enviando={enviando}
        podeEnviar={podeEnviar}
        faltando={faltandoDe([
          [descricao.trim().length < 5, "o que aconteceu"],
          [gravidade === "", "gravidade"],
          [fotoId === null, "foto"],
        ])}
        temTrabalho={descricao.trim().length > 0 || fotoId !== null}
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
