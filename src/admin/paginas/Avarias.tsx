import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { formatarDataHora } from "../../ui/datas";
import { mensagemErro, rotuloGravidade } from "../../ui/labels";

// Avaria comunicada pelo motorista — o "aconteceu agora".
//
// `podeComunicarAvaria` existia como permissão desde o cadastro de perfil e
// nunca teve tela do lado do gestor: o motorista batia o carro, o registro
// ficava só no banco. Esta tela é o outro lado do formulário do motorista —
// a mesma foto obrigatória, a mesma gravidade, agora com o botão de baixa.
export function Avarias() {
  const [apenasAbertas, setApenasAbertas] = useState(true);
  const avarias = useQuery(api.avarias.listar, { apenasAbertas });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Avarias</h1>
          <p className="text-sm text-muted-ink">
            O que o motorista comunicou na hora — não o checklist de rotina.
          </p>
        </div>
        <Botao
          variante="secundario"
          onClick={() => setApenasAbertas((v) => !v)}
        >
          {apenasAbertas ? "Ver todas" : "Ver só abertas"}
        </Botao>
      </div>

      {avarias === undefined ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : avarias.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          {apenasAbertas
            ? "Nenhuma avaria em aberto."
            : "Nenhuma avaria comunicada ainda."}
        </Cartao>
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

function LinhaAvaria({ avaria: a }: { avaria: Avaria }) {
  const resolver = useMutation(api.avarias.resolver);
  const [resolvendo, setResolvendo] = useState(false);
  const [nota, setNota] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const aberta = a.status === "aberta";

  return (
    <Cartao
      className={`p-4 ${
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
            <Selo
              cor={
                a.gravidade === "critica"
                  ? "vermelho"
                  : a.gravidade === "media"
                    ? "amarelo"
                    : "cinza"
              }
            >
              {rotuloGravidade[a.gravidade] ?? a.gravidade}
            </Selo>
            <Selo cor={aberta ? "amarelo" : "verde"}>
              {aberta ? "Aberta" : "Resolvida"}
            </Selo>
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
