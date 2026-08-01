// PIN de 6 dígitos (v1.3). São 1.000.000 de combinações — hash nenhum resolve
// isso sozinho, e é por isso que a defesa real é o rate limit (`tentativasPin` +
// `bloqueadoAte`, regra 5c). O que o hash garante é outra coisa: um vazamento do
// banco não entrega o PIN em texto, e ninguém com acesso de leitura descobre o
// PIN de um motorista.
//
// Formato armazenado em `motoristas.pinHash`: "v1:<saltHex>:<hashHex>".
// O prefixo de versão existe para trocar o algoritmo depois sem reinscrever todo
// mundo: a verificação lê o formato de cada registro.

const ITERACOES = 300;
const TAMANHO_SALT = 16;

function paraHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function deHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

// SHA-256 iterado sobre salt + PIN. Só `crypto.subtle.digest` — a API mais
// básica do Web Crypto, disponível no runtime padrão do Convex.
async function derivar(pin: string, salt: Uint8Array): Promise<string> {
  const semente = new TextEncoder().encode(pin);
  let bloco = new Uint8Array(salt.length + semente.length);
  bloco.set(salt, 0);
  bloco.set(semente, salt.length);

  for (let i = 0; i < ITERACOES; i++) {
    const digerido = await crypto.subtle.digest("SHA-256", bloco as BufferSource);
    const atual = new Uint8Array(digerido);
    // Reinjeta o salt a cada rodada: sem isso, duas contas com o mesmo PIN
    // convergiriam depois da primeira iteração.
    bloco = new Uint8Array(salt.length + atual.length);
    bloco.set(salt, 0);
    bloco.set(atual, salt.length);
  }

  const final = await crypto.subtle.digest("SHA-256", bloco as BufferSource);
  return paraHex(new Uint8Array(final));
}

export async function criarHashPin(pin: string): Promise<string> {
  const salt = new Uint8Array(TAMANHO_SALT);
  crypto.getRandomValues(salt);
  const hash = await derivar(pin, salt);
  return `v1:${paraHex(salt)}:${hash}`;
}

// Comparação em tempo constante. Sai sempre depois de percorrer a string
// inteira — comparar com === vazaria, por tempo, quantos caracteres bateram.
function iguaisEmTempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) {
    diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diferenca === 0;
}

export async function conferirPin(
  pin: string,
  armazenado: string,
): Promise<boolean> {
  const partes = armazenado.split(":");
  if (partes.length !== 3 || partes[0] !== "v1") {
    return false;
  }
  const calculado = await derivar(pin, deHex(partes[1]));
  return iguaisEmTempoConstante(calculado, partes[2]);
}

// Hash descartável, usado quando o CPF não existe. A conta é feita do mesmo
// jeito para que CPF desconhecido e PIN errado levem o mesmo tempo (regra 5b) —
// senão o formulário de login vira consulta de cadastro.
export async function conferirPinFalso(pin: string): Promise<false> {
  const salt = new Uint8Array(TAMANHO_SALT);
  crypto.getRandomValues(salt);
  await derivar(pin, salt);
  return false;
}

// Rejeita o que um motorista escolheria e um atacante tentaria primeiro.
export function validarFormatoPin(pin: string): void {
  if (!/^\d{6}$/.test(pin)) {
    throw new Error("O PIN deve ter exatamente 6 dígitos.");
  }
  if (/^(\d)\1{5}$/.test(pin)) {
    throw new Error("O PIN não pode ter todos os dígitos iguais.");
  }
  const crescente = "0123456789";
  const decrescente = "9876543210";
  if (crescente.includes(pin) || decrescente.includes(pin)) {
    throw new Error("O PIN não pode ser uma sequência.");
  }
}

// PIN provisório sorteado pelo sistema. Mostrado uma única vez ao gestor, no
// cadastro e na redefinição — nunca fica recuperável depois.
export function gerarPinProvisorio(): string {
  for (;;) {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    const pin = String(bytes[0] % 1_000_000).padStart(6, "0");
    try {
      validarFormatoPin(pin);
      return pin;
    } catch {
      // Sorteou 111111 ou 123456: sorteia de novo.
    }
  }
}
