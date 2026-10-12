import { useState } from "react";
import { useMutation } from "convex/react";
import { useUser, SignOutButton } from "@clerk/clerk-react";
import { api } from "../../convex/_generated/api";
import { Botao, Campo, Cartao } from "../ui/primitives";
import { mensagemErro } from "../ui/labels";

// Usuário autenticado no Clerk, mas sem registro na empresa. Pode pedir acesso;
// nasce inativo até um admin liberar.
export function SemAcesso({ email }: { email: string }) {
  const { user } = useUser();
  const solicitar = useMutation(api.usuarios.solicitarAcesso);
  const [nome, setNome] = useState(user?.fullName ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await solicitar({ nome });
      setEnviado(true);
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-full place-items-center bg-ground px-6 py-12 text-ink">
      <Cartao className="w-full max-w-md p-6">
        {enviado ? (
          <div className="space-y-3 text-center">
            <h1 className="text-xl font-semibold">Solicitação enviada</h1>
            <p className="text-sm text-muted-ink">
              Um administrador precisa liberar seu acesso. Você será avisado
              quando estiver ativo.
            </p>
            <SignOutButton>
              <Botao variante="secundario" className="w-full">
                Sair
              </Botao>
            </SignOutButton>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Solicitar acesso</h1>
            <p className="mt-1 text-sm text-muted-ink">
              {email || "Sua conta"} ainda não tem acesso a esta empresa.
            </p>
            <form onSubmit={enviar} className="mt-5 space-y-4">
              <Campo
                label="Seu nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
              {erro && <p className="text-sm text-crit">{erro}</p>}
              <Botao type="submit" className="w-full" disabled={enviando}>
                {enviando ? "Enviando…" : "Solicitar acesso"}
              </Botao>
              <SignOutButton>
                <Botao variante="fantasma" className="w-full" type="button">
                  Sair
                </Botao>
              </SignOutButton>
            </form>
          </>
        )}
      </Cartao>
    </div>
  );
}
