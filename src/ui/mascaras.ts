// Máscaras de digitação dos campos de documento.
//
// Elas não existem por estética. Um CPF digitado com um dígito a menos só
// aparece na hora em que o motorista tenta entrar e não consegue; um RENAVAM
// com 10 dígitos só aparece quando o gestor precisa dele para transferir o
// veículo. A máscara mostra o formato enquanto se digita e recusa o caractere
// que não cabe ali.
//
// Todas seguem a mesma regra: recebem o que o usuário digitou, devolvem o texto
// já formatado, e nunca crescem além do tamanho legal do documento.

/** 000.000.000-00 */
export function mascararCpf(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** 00.000.000/0000-00 */
export function mascararCnpj(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/**
 * (65) 99999-9999 no celular, (65) 9999-9999 no fixo.
 * A escolha entre os dois é pelo total de dígitos, não por adivinhação do nono.
 */
export function mascararTelefone(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/**
 * ABC-1234 (antiga) ou ABC1D23 (Mercosul). As duas convivem na frota, então a
 * máscara aceita o padrão antigo com hífen e o novo sem, sem forçar um dos dois.
 */
export function mascararPlaca(valor: string): string {
  const bruto = valor
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);
  if (bruto.length <= 3) return bruto;
  // Quinto caractere é letra → Mercosul (ABC1D23), sai sem hífen.
  const mercosul = bruto.length >= 5 && /[A-Z]/.test(bruto[4]);
  if (mercosul) return bruto;
  return `${bruto.slice(0, 3)}-${bruto.slice(3)}`;
}

/** 11 dígitos, sem separador — é assim que aparece no CRLV. */
export function mascararRenavam(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 11);
}

/**
 * 17 caracteres. O chassi não usa I, O nem Q justamente para não confundir com
 * 1 e 0 — a máscara recusa as três antes que virem cadastro errado.
 */
export function mascararChassi(valor: string): string {
  return valor
    .toUpperCase()
    .replace(/[^A-HJ-NPR-Z0-9]/g, "")
    .slice(0, 17);
}

/** 00000-000 */
export function mascararCep(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

/** Registro da CNH: 11 dígitos. */
export function mascararCnh(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 11);
}

/** A, B, C, D, E e as combinações (AB, AD, AE…). */
export function mascararCategoriaCnh(valor: string): string {
  return valor
    .toUpperCase()
    .replace(/[^A-E]/g, "")
    .slice(0, 2);
}

// ─── Exibição ────────────────────────────────────────────────────────────
// O banco guarda só dígitos; a tela mostra formatado. Estas duas fecham o
// ciclo em listas e detalhes, onde não há campo de digitação.

export function exibirTelefone(valor: string | undefined): string {
  if (!valor) return "—";
  const formatado = mascararTelefone(valor);
  return formatado || valor;
}

export function exibirCnpj(valor: string | undefined): string {
  if (!valor) return "—";
  return mascararCnpj(valor);
}

/** Só os dígitos, para gravar. Toda máscara desfaz por aqui. */
export function apenasDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}
