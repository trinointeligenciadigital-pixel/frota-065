import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao } from "../../ui/primitives";
import { PageHeader, FilterBar, StatusBadge, EmptyState, LoadingSkeleton, type StatusTone } from "@/components/patterns";
import { Button } from "@/components/ui/button";
import { formatarDataHora } from "../../ui/datas";
import { mensagemErro, rotuloGravidade } from "../../ui/labels";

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
    <div className="space-y-6">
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
          title={apenasAbertas ? "Nenhuma avaria em aberto." : "Nenhuma avaria comunicada ainda."}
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

  const aberta = a.status === "aberta";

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
          {!aberta && a.resolvidoEm && (
            <p className="mt-1 text-xs text-ok">
              Resolvida em {formatarDataHora(a.resolvidoEm)}
              {a.notaResolucao ? ` — ${a.notaResolucao}` : ""}
            </p>
          )}
        </div>

        {aberta && (
          <div className="shrink-0">
            <Botao
              variante="secundario"
              onClick={() => setResolvendo((v) => !v)}
            >
              {resolvendo ? "Cancelar" : "Marcar resolvida"}
            </Botao>
          </div>
        )}
      </div>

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
