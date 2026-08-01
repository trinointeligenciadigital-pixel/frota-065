// CPF é o login do motorista. Guardado sempre normalizado (só dígitos), porque
// a mesma pessoa digita com ponto, sem ponto, com traço — e o índice
// `by_empresa_cpf` precisa de uma forma só.

export function normalizarCpf(cpf: string): string {
  return cpf.replace(/\D/g, "");
}

// Dígitos verificadores. Não impede CPF de terceiro, mas barra erro de digitação
// no cadastro — que, no login, viraria "PIN incorreto" sem explicação.
export function cpfValido(cpf: string): boolean {
  const digitos = normalizarCpf(cpf);
  if (digitos.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digitos)) return false;

  for (const posicao of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < posicao; i++) {
      soma += Number(digitos[i]) * (posicao + 1 - i);
    }
    const resto = (soma * 10) % 11;
    const esperado = resto === 10 ? 0 : resto;
    if (esperado !== Number(digitos[posicao])) return false;
  }
  return true;
}

export function formatarCpf(cpf: string): string {
  const d = normalizarCpf(cpf);
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}
