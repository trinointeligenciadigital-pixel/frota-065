import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { mensagemErro } from "../../ui/labels";

export function Usuarios({
  papel,
  meuId,
}: {
  papel: "admin" | "gestor";
  meuId: Id<"usuarios">;
}) {
  const usuarios = useQuery(api.usuarios.listar);
  const convite = useQuery(api.usuarios.conviteDisponivel);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Usuários</h1>
        <p className="text-sm text-muted-ink">
          Administradores e gestores do painel. O motorista não entra por aqui —
          ele usa o QR do veículo com CPF e PIN.
        </p>
      </div>

      {papel === "admin" && <ComoEntrar podeConvidar={convite?.disponivel} />}

      {erro && <p className="text-sm text-crit">{erro}</p>}

      {usuarios === undefined ? (
        <p className="text-sm text-muted-ink">Carregando…</p>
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

// Não existe "criar usuário" neste sistema, e isso é decisão, não falta: quem
// entra no painel precisa antes existir no Clerk, senão o painel viraria dono de
// senha, reset por e-mail e sessão — tudo que a decisão v1.2 tirou de escopo.
//
// O que faltava era isto estar escrito em algum lugar. Sem o texto, o gestor
// procura um botão que nunca vai existir.
function ComoEntrar({ podeConvidar }: { podeConvidar: boolean | undefined }) {
  const convidar = useAction(api.usuarios.convidar);
  const [aberto, setAberto] = useState(false);
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const urlDoPainel = window.location.origin;

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-semibold text-ink">
        Como alguém vira usuário do painel
      </h2>
      <ol className="mt-3 space-y-1.5 text-sm text-muted-ink">
        <li>
          <span className="font-medium text-ink">1.</span> A pessoa abre o
          endereço do painel e entra com o e-mail dela.
        </li>
        <li>
          <span className="font-medium text-ink">2.</span> Ela pede acesso e
          aparece nesta lista como <Selo cor="amarelo">Pendente</Selo>.
        </li>
        <li>
          <span className="font-medium text-ink">3.</span> Você ativa e escolhe
          se ela é administrador ou gestor.
        </li>
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-chip px-3 py-1.5 font-mono text-xs text-chip-ink">
          {urlDoPainel}
        </code>
        <Botao
          variante="secundario"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(urlDoPainel);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            } catch {
              setErro("Não foi possível copiar. Selecione o endereço à mão.");
            }
          }}
        >
          {copiado ? "Copiado" : "Copiar endereço"}
        </Botao>

        {podeConvidar && !aberto && (
          <Botao onClick={() => setAberto(true)}>Convidar por e-mail</Botao>
        )}
      </div>

      {podeConvidar === false && (
        <p className="mt-3 text-xs text-muted-ink">
          O convite automático por e-mail está desligado. Para ligar, defina{" "}
          <span className="font-mono">CLERK_SECRET_KEY</span> nas variáveis do
          deployment do Convex.
        </p>
      )}

      {aberto && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Campo
            label="E-mail de quem vai receber o convite"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEnviado(null);
            }}
            placeholder="nome@empresa.com.br"
            hint="O convite dá acesso ao login, não ao sistema: ela ainda vai aparecer aqui como pendente para você liberar."
          />
          {erro && <p className="text-sm text-crit">{erro}</p>}
          {enviado && (
            <p className="text-sm text-ok">Convite enviado para {enviado}.</p>
          )}
          <div className="flex gap-2">
            <Botao
              disabled={ocupado || !email.trim()}
              onClick={async () => {
                setErro(null);
                setEnviado(null);
                setOcupado(true);
                try {
                  const r = await convidar({ email, urlDoPainel });
                  setEnviado(r.email);
                  setEmail("");
                } catch (err) {
                  setErro(mensagemErro(err));
                } finally {
                  setOcupado(false);
                }
              }}
            >
              {ocupado ? "Enviando…" : "Enviar convite"}
            </Botao>
            <Botao variante="secundario" onClick={() => setAberto(false)}>
              Fechar
            </Botao>
          </div>
        </div>
      )}
    </Cartao>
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
        <div className="truncate text-xs text-muted-ink">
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
