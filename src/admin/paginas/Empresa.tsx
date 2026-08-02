import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Botao, Campo, Cartao } from "../../ui/primitives";
import { mensagemErro } from "../../ui/labels";
import { apenasDigitos, mascararCnpj } from "../../ui/mascaras";

export function Empresa({ papel }: { papel: "admin" | "gestor" }) {
  const empresa = useQuery(api.empresas.atual);
  const atualizar = useMutation(api.empresas.atualizar);
  const podeEditar = papel === "admin";

  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (empresa) {
      setNome(empresa.nome);
      setCnpj(mascararCnpj(empresa.cnpj ?? ""));
    }
  }, [empresa]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    setEnviando(true);
    try {
      await atualizar({ nome, cnpj: apenasDigitos(cnpj) || undefined });
      setSalvo(true);
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Empresa</h1>
        <p className="text-sm text-muted">Dados da organização.</p>
      </div>

      <Cartao className="p-6">
        {empresa === undefined ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : (
          <form onSubmit={enviar} className="space-y-4">
            <Campo
              label="Nome"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                setSalvo(false);
              }}
              disabled={!podeEditar}
              required
            />
            <Campo
              label="CNPJ (opcional)"
              placeholder="00.000.000/0000-00"
              inputMode="numeric"
              value={cnpj}
              onChange={(e) => {
                setCnpj(mascararCnpj(e.target.value));
                setSalvo(false);
              }}
              disabled={!podeEditar}
            />
            {erro && <p className="text-sm text-crit">{erro}</p>}
            {salvo && <p className="text-sm text-ok">Salvo.</p>}
            {podeEditar && (
              <Botao type="submit" disabled={enviando}>
                {enviando ? "Salvando…" : "Salvar"}
              </Botao>
            )}
            {!podeEditar && (
              <p className="text-xs text-muted">
                Somente administradores editam os dados da empresa.
              </p>
            )}
          </form>
        )}
      </Cartao>
    </div>
  );
}
