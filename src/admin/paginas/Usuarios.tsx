import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Botao, Cartao, Selo } from "../../ui/primitives";
import { mensagemErro } from "../../ui/labels";

export function Usuarios({
  papel,
  meuId,
}: {
  papel: "admin" | "gestor";
  meuId: Id<"usuarios">;
}) {
  const usuarios = useQuery(api.usuarios.listar);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Usuários</h1>
        <p className="text-sm text-muted">
          Administradores e gestores do painel.
        </p>
      </div>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      {usuarios === undefined ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <div className="space-y-3">
          {usuarios.map((u) => (
            <LinhaUsuario
              key={u._id}
              usuario={u}
              podeGerenciar={papel === "admin"}
              ehVoce={u._id === meuId}
              onErro={setErro}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function LinhaUsuario({
  usuario,
  podeGerenciar,
  ehVoce,
  onErro,
}: {
  usuario: Doc<"usuarios">;
  podeGerenciar: boolean;
  ehVoce: boolean;
  onErro: (m: string) => void;
}) {
  const ativar = useMutation(api.usuarios.ativar);
  const definirPapel = useMutation(api.usuarios.definirPapel);
  const inativar = useMutation(api.usuarios.inativar);
  const [ocupado, setOcupado] = useState(false);

  async function acao(fn: () => Promise<unknown>) {
    setOcupado(true);
    try {
      await fn();
    } catch (err) {
      onErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-ink">
            {usuario.nome}
          </span>
          {ehVoce && <Selo>você</Selo>}
        </div>
        <div className="truncate text-xs text-muted">
          {usuario.email || "sem e-mail"}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Selo cor={usuario.papel === "admin" ? "verde" : "azul"}>
          {usuario.papel === "admin" ? "Administrador" : "Gestor"}
        </Selo>
        <Selo cor={usuario.ativo ? "verde" : "amarelo"}>
          {usuario.ativo ? "Ativo" : "Pendente"}
        </Selo>

        {podeGerenciar && (
          <div className="flex items-center gap-2">
            {!usuario.ativo ? (
              <Botao
                variante="secundario"
                disabled={ocupado}
                onClick={() =>
                  acao(() =>
                    ativar({ usuarioId: usuario._id, papel: usuario.papel }),
                  )
                }
              >
                Ativar
              </Botao>
            ) : (
              <>
                <select
                  className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
                  value={usuario.papel}
                  disabled={ocupado || ehVoce}
                  onChange={(e) =>
                    acao(() =>
                      definirPapel({
                        usuarioId: usuario._id,
                        papel: e.target.value as "admin" | "gestor",
                      }),
                    )
                  }
                >
                  <option value="admin">Administrador</option>
                  <option value="gestor">Gestor</option>
                </select>
                {!ehVoce && (
                  <Botao
                    variante="perigo"
                    disabled={ocupado}
                    onClick={() =>
                      acao(() => inativar({ usuarioId: usuario._id }))
                    }
                  >
                    Inativar
                  </Botao>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Cartao>
  );
}
