import { useCallback, useState } from "react";

// O CPF pode ficar lembrado no navegador; o PIN nunca (decisão v1.2).
// A sessão é guardada por veículo: o mesmo celular pode ter lido o QR de dois
// veículos diferentes, e cada token de sessão vale só para o seu.

const CHAVE_CPF = "frota065.cpf";
const prefixoSessao = (tokenVeiculo: string) => `frota065.sessao.${tokenVeiculo}`;

function ler(chave: string): string | null {
  try {
    return window.localStorage.getItem(chave);
  } catch {
    // Navegador com storage bloqueado: a sessão vira só de memória.
    return null;
  }
}

function gravar(chave: string, valor: string | null): void {
  try {
    if (valor === null) {
      window.localStorage.removeItem(chave);
    } else {
      window.localStorage.setItem(chave, valor);
    }
  } catch {
    // Silêncio proposital: não conseguir lembrar não impede de usar o sistema.
  }
}

export function useTokenSessao(tokenVeiculo: string) {
  const chave = prefixoSessao(tokenVeiculo);
  const [token, setToken] = useState<string | null>(() => ler(chave));

  const guardar = useCallback(
    (novo: string) => {
      gravar(chave, novo);
      setToken(novo);
    },
    [chave],
  );

  const limpar = useCallback(() => {
    gravar(chave, null);
    setToken(null);
  }, [chave]);

  return { token, guardar, limpar };
}

export function cpfLembrado(): string {
  return ler(CHAVE_CPF) ?? "";
}

export function lembrarCpf(cpf: string, lembrar: boolean): void {
  gravar(CHAVE_CPF, lembrar ? cpf : null);
}

// A máscara de CPF vive em ui/mascaras.ts junto com as demais. Reexportada aqui
// porque o login do motorista já a importava deste módulo.
export { mascararCpf } from "../ui/mascaras";
