import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { mensagemErro, permissoesEmOrdem, rotuloPermissao } from "../../ui/labels";

type Permissoes = Record<(typeof permissoesEmOrdem)[number], boolean>;

const VAZIO: Permissoes = {
  podeIniciarSaida: false,
  podeFinalizarRetorno: false,
  podeAbrirViagem: false,
  podeFazerCheckIn: false,
  podePreencherChecklist: false,
  podeAbastecer: false,
  podeLancarDespesa: false,
  podeComunicarAvaria: false,
  podeSolicitarManutencao: false,
  podeVerDocumentos: false,
  podeVerMultas: false,
};

export function Perfis() {
  const perfis = useQuery(api.perfis.listar, { incluirInativos: true });
  const [criando, setCriando] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Perfis de permissão
          </h1>
          <p className="text-sm text-muted">
            O perfil diz o que a pessoa pode fazer; o cadastro do motorista diz
            em quais veículos. Editar um perfil muda todos que estão nele.
          </p>
        </div>
        <Botao onClick={() => setCriando((v) => !v)}>
          {criando ? "Cancelar" : "+ Novo perfil"}
        </Botao>
      </div>

      {criando && <NovoPerfil aoTerminar={() => setCriando(false)} />}

      {perfis === undefined ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <div className="space-y-4">
          {perfis.map((perfil) => (
            <PerfilEditor key={perfil._id} perfil={perfil} />
          ))}
        </div>
      )}
    </div>
  );
}

function GradePermissoes({
  valores,
  aoAlternar,
}: {
  valores: Permissoes;
  aoAlternar: (chave: keyof Permissoes, valor: boolean) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {permissoesEmOrdem.map((chave) => (
        <label
          key={chave}
          className="flex items-center gap-2 rounded-lg bg-ground px-3 py-2 text-sm"
        >
          <input
            type="checkbox"
            checked={valores[chave]}
            onChange={(e) => aoAlternar(chave, e.target.checked)}
            className="size-4 rounded border-line"
          />
          {rotuloPermissao[chave]}
        </label>
      ))}
    </div>
  );
}

function NovoPerfil({ aoTerminar }: { aoTerminar: () => void }) {
  const criar = useMutation(api.perfis.criar);
  const [nome, setNome] = useState("");
  const [valores, setValores] = useState<Permissoes>(VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <Cartao className="space-y-4 p-5">
      <Campo
        label="Nome do perfil"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        placeholder="Ex.: Motorista de viagem longa"
      />
      <GradePermissoes
        valores={valores}
        aoAlternar={(chave, valor) =>
          setValores((v) => ({ ...v, [chave]: valor }))
        }
      />
      {erro && <p className="text-sm text-crit">{erro}</p>}
      <div className="flex gap-3">
        <Botao
          disabled={ocupado || !nome.trim()}
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await criar({ nome, ...valores });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Criar perfil
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </Cartao>
  );
}

function PerfilEditor({
  perfil,
}: {
  perfil: Doc<"perfisPermissao"> & { motoristasVinculados: number };
}) {
  const atualizar = useMutation(api.perfis.atualizar);
  const definirAtivo = useMutation(api.perfis.definirAtivo);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(perfil.nome);
  const [valores, setValores] = useState<Permissoes>(() => extrair(perfil));
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function cancelar() {
    setNome(perfil.nome);
    setValores(extrair(perfil));
    setErro(null);
    setEditando(false);
  }

  return (
    <Cartao className={`p-5 ${perfil.ativo ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-medium text-ink">{perfil.nome}</h2>
            {perfil.ehPadraoDoTipo && <Selo cor="azul">Padrão do sistema</Selo>}
            {!perfil.ativo && <Selo>Inativo</Selo>}
          </div>
          <p className="mt-1 text-xs text-muted">
            <span className="font-mono">{perfil.chave}</span> ·{" "}
            {perfil.motoristasVinculados === 0
              ? "nenhum motorista"
              : `${perfil.motoristasVinculados} motorista${perfil.motoristasVinculados === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="flex gap-2">
          {!editando && (
            <Botao variante="secundario" onClick={() => setEditando(true)}>
              Editar
            </Botao>
          )}
          {!perfil.ehPadraoDoTipo && (
            <Botao
              variante={perfil.ativo ? "perigo" : "secundario"}
              disabled={ocupado}
              onClick={async () => {
                setErro(null);
                setOcupado(true);
                try {
                  await definirAtivo({
                    perfilId: perfil._id as Id<"perfisPermissao">,
                    ativo: !perfil.ativo,
                  });
                } catch (err) {
                  setErro(mensagemErro(err));
                } finally {
                  setOcupado(false);
                }
              }}
            >
              {perfil.ativo ? "Desativar" : "Reativar"}
            </Botao>
          )}
        </div>
      </div>

      {editando ? (
        <div className="mt-4 space-y-4">
          <Campo
            label="Nome do perfil"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
          <GradePermissoes
            valores={valores}
            aoAlternar={(chave, valor) =>
              setValores((v) => ({ ...v, [chave]: valor }))
            }
          />
          {perfil.motoristasVinculados > 0 && (
            <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">
              Isto muda o que {perfil.motoristasVinculados} motorista
              {perfil.motoristasVinculados === 1 ? "" : "s"} pode
              {perfil.motoristasVinculados === 1 ? "" : "m"} fazer, em todos os
              veículos liberados.
            </p>
          )}
          {erro && <p className="text-sm text-crit">{erro}</p>}
          <div className="flex gap-3">
            <Botao
              disabled={ocupado}
              onClick={async () => {
                setErro(null);
                setOcupado(true);
                try {
                  await atualizar({
                    perfilId: perfil._id as Id<"perfisPermissao">,
                    nome,
                    ...valores,
                  });
                  setEditando(false);
                } catch (err) {
                  setErro(mensagemErro(err));
                } finally {
                  setOcupado(false);
                }
              }}
            >
              Salvar
            </Botao>
            <Botao variante="secundario" onClick={cancelar}>
              Cancelar
            </Botao>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {permissoesEmOrdem.filter((c) => perfil[c]).length === 0 ? (
            <span className="text-xs text-muted">Nenhuma permissão.</span>
          ) : (
            permissoesEmOrdem
              .filter((c) => perfil[c])
              .map((chave) => (
                <Selo key={chave} cor="verde">
                  {rotuloPermissao[chave]}
                </Selo>
              ))
          )}
        </div>
      )}
      {!editando && erro && <p className="mt-3 text-sm text-crit">{erro}</p>}
    </Cartao>
  );
}

function extrair(perfil: Doc<"perfisPermissao">): Permissoes {
  const valores = { ...VAZIO };
  for (const chave of permissoesEmOrdem) {
    valores[chave] = perfil[chave];
  }
  return valores;
}
