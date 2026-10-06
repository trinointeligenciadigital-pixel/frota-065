import { toast } from "sonner";
import { mensagemErro } from "@/ui/labels";

// Quanto um aviso fica na tela. Quatro segundos dão tempo de ler uma frase e de
// alcançar o "Desfazer"; mais que isso empilha avisos em cima do formulário.
export const DURACAO_AVISO_MS = 4000;

/**
 * Aviso de sucesso com "Desfazer", para ação que tem volta (inativar/reativar,
 * ativar/desativar acesso, ajuste que se corrige com outro ajuste). `desfazer`
 * roda a ação inversa — a MESMA mutation que a tela já usa, não uma segunda
 * regra. Ação sem volta (rotacionar QR) usa toast.success comum, sem o botão.
 */
export function avisoComDesfazer(
  mensagem: string,
  desfazer: () => Promise<unknown>,
) {
  toast.success(mensagem, {
    duration: DURACAO_AVISO_MS,
    action: {
      label: "Desfazer",
      onClick: () => {
        desfazer()
          .then(() => toast.success("Desfeito.", { duration: DURACAO_AVISO_MS }))
          .catch((erro) => toast.error(mensagemErro(erro)));
      },
    },
  });
}
