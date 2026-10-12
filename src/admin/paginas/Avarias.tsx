import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, CampoData, Cartao, Selecao } from "../../ui/primitives";
import {
  PageHeader,
  FilterBar,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  type StatusTone,
  AlertaCard,
} from "@/components/patterns";
import { Button } from "@/components/ui/button";
import { formatarData, formatarDataHora, inputParaTimestamp } from "../../ui/datas";
import {
  mensagemErro,
  opcoesMotivoEspera,
  rotuloGravidade,
  rotuloMotivoEspera,
} from "../../ui/labels";

// Avaria comunicada pelo motorista — o "aconteceu agora".
//
// `podeComunicarAvaria` existia como permissão desde o cadastro de perfil e
// nunca teve tela do lado do gestor: o motorista batia o carro, o registro
// ficava só no banco. Esta tela é o outro lado do formulário do motorista —
// a mesma foto obrigatória, a mesma gravidade, agora com o botão de baixa.
//
// Fica como lista de cartões, não <table>: cada linha carrega foto e — ao
// resolver — um formulário inline. As duas coisas não cabem numa célula sem
// quebrar a interação de baixa que já existia.
export function Avarias() {
  const [apenasAbertas, setApenasAbertas] = useState(true);
  const avarias = useQuery(api.avarias.listar, { apenasAbertas });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Avarias"
        description="O que o motorista comunicou na hora — não o checklist de rotina."
      />

      <FilterBar>
        <Button variant="outline" size="sm" onClick={() => setApenasAbertas((v) => !v)}>
          {apenasAbertas ? "Ver todas" : "Ver só abertas"}
        </Button>
      </FilterBar>

      {avarias === undefined ? (
        <LoadingSkeleton variant="block" count={2} />
      ) : avarias.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={apenasAbertas ? "Nenhuma avaria em aberto." : "Nenhuma avaria comunicada ainda."}
          description={
            apenasAbertas
              ? "Quando um motorista comunicar uma avaria pelo QR do veículo, ela aparece aqui."
              : "As avarias comunicadas pelos motoristas ficam registradas aqui, com foto."
          }
          action={
            apenasAbertas ? (
              <Button variant="outline" onClick={() => setApenasAbertas(false)}>
                Ver todas
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {avarias.map((a) => (
            <LinhaAvaria key={a._id} avaria={a} />
          ))}
        </div>
      )}
    </div>
  );
}

type Avaria = {
  _id: Id<"avarias">;
  veiculoId: Id<"veiculos">;
  placa: string;
  motoristaNome: string;
  descricao: string;
  gravidade: string;
  status: string;
  fotoUrl: string | null;
  registradoEm: number;
  motivoEspera?: string;
  motivoEsperaAtualizadoEm?: number;
  responsavelTratamentoNome?: string;
  prazoResolucaoEm?: number;
  resolvidoEm?: number;
  notaResolucao?: string;
};

const TOM_GRAVIDADE: Record<string, StatusTone> = {
  critica: "critical",
  media: "warning",
  leve: "neutral",
};

function LinhaAvaria({ avaria: a }: { avaria: Avaria }) {
  const resolver = useMutation(api.avarias.resolver);
  const [resolvendo, setResolvendo] = useState(false);
  const [nota, setNota] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [definindoMotivo, setDefinindoMotivo] = useState(false);

  const aberta = a.status === "aberta";
  const temEspera = aberta && a.motivoEspera !== undefined;

  return (
    <Cartao
      className={`p-4 transition hover:border-primary/30 ${
        aberta && a.gravidade === "critica" ? "border-crit/40" : ""
      }`}
    >
      <div className="flex flex-wrap gap-4">
        {a.fotoUrl && (
          <img
            src={a.fotoUrl}
            alt="Foto da avaria"
            className="h-24 w-24 shrink-0 rounded-lg object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${a.veiculoId}`}
              className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
            >
              {a.placa}
            </Link>
            <StatusBadge status={TOM_GRAVIDADE[a.gravidade] ?? "neutral"}>
              {rotuloGravidade[a.gravidade] ?? a.gravidade}
            </StatusBadge>
            <StatusBadge status={aberta ? "warning" : "success"}>
              {aberta ? "Aberta" : "Resolvida"}
            </StatusBadge>
          </div>
          <p className="mt-1.5 text-sm text-ink">{a.descricao}</p>
          <p className="mt-1 text-xs text-muted-ink">
            {a.motoristaNome} · {formatarDataHora(a.registradoEm)}
          </p>

          {/* Visível enquanto a avaria segue aberta — não só depois de
              resolvida. É a diferença entre "parada" e "em andamento" que a
              lista crua não dava. */}
          {temEspera && (
            <AlertaCard severidade="atencao" compacto className="mt-2">
              <strong className="font-semibold">
                {rotuloMotivoEspera[a.motivoEspera!] ?? a.motivoEspera}
              </strong>
              {a.responsavelTratamentoNome
                ? ` — com ${a.responsavelTratamentoNome}`
                : ""}
              {a.prazoResolucaoEm
                ? ` · previsão ${formatarData(a.prazoResolucaoEm)}`
                : ""}
            </AlertaCard>
          )}

          {!aberta && a.resolvidoEm && (
            <p className="mt-1 text-xs text-ok">
              Resolvida em {formatarDataHora(a.resolvidoEm)}
              {a.notaResolucao ? ` — ${a.notaResolucao}` : ""}
            </p>
          )}
        </div>

        {aberta && (
          <div className="flex shrink-0 flex-col gap-2">
            <Botao
              variante="secundario"
              onClick={() => {
                setDefinindoMotivo((v) => !v);
                setResolvendo(false);
              }}
            >
              {definindoMotivo
                ? "Cancelar"
                : temEspera
                  ? "Atualizar motivo"
                  : "Marcar em espera"}
            </Botao>
            <Botao
              variante="secundario"
              onClick={() => {
                setResolvendo((v) => !v);
                setDefinindoMotivo(false);
              }}
            >
              {resolvendo ? "Cancelar" : "Marcar resolvida"}
            </Botao>
          </div>
        )}
      </div>

      {definindoMotivo && (
        <FormMotivoEspera
          avariaId={a._id}
          onConcluir={() => setDefinindoMotivo(false)}
        />
      )}

      {resolvendo && (
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <Campo
            label="O que foi feito (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Levado à oficina, reparo feito em 05/08"
          />
          {erro && <p className="text-sm text-crit">{erro}</p>}
          <Botao
            disabled={ocupado}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await resolver({ avariaId: a._id, nota: nota || undefined });
                setResolvendo(false);
                setNota("");
              } catch (err) {
                setErro(mensagemErro(err));
              } finally {
                setOcupado(false);
              }
            }}
          >
            Confirmar resolução
          </Botao>
        </div>
      )}
    </Cartao>
  );
}

// Motivo capturado no momento da espera, não no fechamento — separado do
// formulário de resolução de propósito, porque são dois momentos diferentes
// do mesmo registro e a avaria pode passar pelo motivo várias vezes antes de
// ser resolvida (peça chegou, agora aguarda a oficina ter vaga).
function FormMotivoEspera({
  avariaId,
  onConcluir,
}: {
  avariaId: Id<"avarias">;
  onConcluir: () => void;
}) {
  const definirMotivo = useMutation(api.avarias.definirMotivoEspera);
  const [motivo, setMotivo] = useState("");
  const [prazo, setPrazo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <div className="mt-4 space-y-2 border-t border-line pt-4">
      <Selecao
        label="Por que está parada"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
      >
        <option value="">Selecione…</option>
        {opcoesMotivoEspera.map((o) => (
          <option key={o.chave} value={o.chave}>
            {o.rotulo}
          </option>
        ))}
      </Selecao>
      <CampoData
        label="Previsão de resolução (opcional)"
        value={prazo}
        onChange={(e) => setPrazo(e.target.value)}
      />
      {erro && <p className="text-sm text-crit">{erro}</p>}
      <Botao
        disabled={ocupado || !motivo}
        onClick={async () => {
          setErro(null);
          setOcupado(true);
          try {
            await definirMotivo({
              avariaId,
              motivo: motivo as
                | "aguardando_peca"
                | "aguardando_oficina"
                | "aguardando_aprovacao_custo"
                | "aguardando_disponibilidade_veiculo",
              prazoResolucaoEm: inputParaTimestamp(prazo),
            });
            onConcluir();
          } catch (err) {
            setErro(mensagemErro(err));
          } finally {
            setOcupado(false);
          }
        }}
      >
        Salvar motivo
      </Botao>
    </div>
  );
}
