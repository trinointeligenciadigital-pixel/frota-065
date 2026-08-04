import { useState } from "react";
import { Botao, Cartao } from "../../ui/primitives";
import { apenasDigitos } from "../../ui/mascaras";

// O PIN aparece uma vez e só aqui. Depois disso existe apenas o hash — não há
// tela, relatório ou suporte que recupere: o caminho é redefinir.
//
// Sobre mandar por WhatsApp: o combinado do projeto é não colocar CPF e PIN na
// mesma mensagem, porque juntos eles são o acesso completo e a mensagem fica
// para sempre no aparelho de quem receber (e no de quem for adicionado ao grupo
// depois). O texto montado aqui leva o PIN e o link — o CPF o motorista já sabe
// de cor, é o dele.
export function PinProvisorio({
  pin,
  nome,
  telefone,
}: {
  pin: string;
  nome: string;
  /** Só com DDD válido o link direto abre a conversa certa. */
  telefone?: string;
}) {
  const [copiado, setCopiado] = useState<"pin" | "mensagem" | null>(null);

  const mensagem = [
    `Olá, ${nome || "tudo bem"}!`,
    "",
    `Seu PIN de acesso ao sistema da frota é: ${pin}`,
    "",
    "Para usar: aponte a câmera do celular para o QR Code colado no para-brisa do veículo, digite seu CPF e este PIN.",
    "",
    "Não compartilhe este número com ninguém.",
  ].join("\n");

  async function copiar(texto: string, qual: "pin" | "mensagem") {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(qual);
      window.setTimeout(() => setCopiado(null), 2000);
    } catch {
      // Sem permissão de área de transferência: o número está na tela.
    }
  }

  // 55 + DDD + número. Sem o país o link abre a conversa errada no aparelho de
  // quem tem contato internacional.
  const numero = apenasDigitos(telefone ?? "");
  const numeroValido = numero.length === 10 || numero.length === 11;
  const linkWhatsApp = `https://wa.me/55${numero}?text=${encodeURIComponent(mensagem)}`;

  return (
    <Cartao className="border-primary/40 bg-primary/5 p-6">
      <h2 className="text-sm font-semibold text-ink">PIN provisório</h2>
      <p className="mt-1 text-sm text-muted-ink">
        Esta é a única vez que este número aparece. Entregue a{" "}
        {nome || "o motorista"} agora.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="rounded-xl border border-line bg-surface px-6 py-3 font-mono text-2xl font-semibold tracking-[0.3em] text-ink">
          {pin}
        </div>
        <Botao variante="secundario" onClick={() => copiar(pin, "pin")}>
          {copiado === "pin" ? "Copiado" : "Copiar PIN"}
        </Botao>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {numeroValido ? (
          <a href={linkWhatsApp} target="_blank" rel="noreferrer">
            <Botao>Enviar por WhatsApp</Botao>
          </a>
        ) : (
          <Botao disabled title="Cadastre o telefone com DDD para habilitar">
            Enviar por WhatsApp
          </Botao>
        )}
        <Botao
          variante="secundario"
          onClick={() => copiar(mensagem, "mensagem")}
        >
          {copiado === "mensagem" ? "Mensagem copiada" : "Copiar mensagem"}
        </Botao>
      </div>

      {!numeroValido && (
        <p className="mt-2 text-xs text-muted-ink">
          O envio direto precisa do telefone com DDD no cadastro. Use "copiar
          mensagem" e cole onde preferir.
        </p>
      )}

      {/* A mensagem fica visível: quem envia tem que poder ler o que está
          mandando antes de mandar. */}
      <details className="mt-4">
        <summary className="cursor-pointer text-xs text-muted-ink hover:text-ink">
          Ver a mensagem
        </summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-surface p-3 text-xs text-ink">
          {mensagem}
        </pre>
      </details>

      <p className="mt-4 text-xs text-muted-ink">
        A mensagem leva o PIN e como usar — nunca o CPF. Os dois juntos, na mesma
        conversa, são o acesso completo e ficam guardados no aparelho de quem
        receber.
      </p>
    </Cartao>
  );
}
