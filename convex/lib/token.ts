// Token aleatório, não sequencial, sem dado sensível — usado no QR do veículo e
// no token de sessão do motorista. 128 bits de entropia em hexadecimal.
export function gerarToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
