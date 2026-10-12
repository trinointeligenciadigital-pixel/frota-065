import { useState } from "react";
import { useMutation } from "convex/react";
import { useUser } from "@clerk/clerk-react";
import { api } from "../../convex/_generated/api";
import { Botao, Campo, Cartao } from "../ui/primitives";
import { mensagemErro } from "../ui/labels";

// Primeira execução: não há empresa. Este usuário Clerk a cria e vira admin.
export function Bootstrap() {
  const { user } = useUser();
  const bootstrap = useMutation(api.empresas.bootstrap);
  const [nomeEmpresa, setNomeEmpresa] = useState("065 Gelo Saborizado");
  const [cnpj, setCnpj] = useState("");
  const [nomeAdmin, setNomeAdmin] = useState(user?.fullName ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await bootstrap({
        nomeEmpresa,
        cnpj: cnpj || undefined,
        nomeAdmin,
      });
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-full place-items-center bg-ground px-6 py-12 text-ink">
      <Cartao className="w-full max-w-md p-6">
        <h1 className="text-xl font-semibold">Configuração inicial</h1>
        <p className="mt-1 text-sm text-muted-ink">
          Crie a empresa. Você será o administrador, e os perfis de motorista e
          revendedor nascem junto.
        </p>
        <form onSubmit={enviar} className="mt-5 space-y-4">
          <Campo
            label="Nome da empresa"
            value={nomeEmpresa}
            onChange={(e) => setNomeEmpresa(e.target.value)}
            required
          />
          <Campo
            label="CNPJ (opcional)"
            value={cnpj}
            onChange={(e) => setCnpj(e.target.value)}
          />
          <Campo
            label="Seu nome"
            value={nomeAdmin}
            onChange={(e) => setNomeAdmin(e.target.value)}
            required
          />
          {erro && <p className="text-sm text-crit">{erro}</p>}
          <Botao type="submit" className="w-full" disabled={enviando}>
            {enviando ? "Criando…" : "Criar empresa"}
          </Botao>
        </form>
      </Cartao>
    </div>
  );
}
