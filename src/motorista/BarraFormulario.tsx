import { useState } from "react";
import { AlertaCard } from "@/components/patterns";

// A barra final de todo formulário do motorista: cancelar à esquerda, concluir
// à direita. Era copiada em cinco telas, e nas cinco o "Cancelar" ficava a 8px
// do botão principal, na zona onde o polegar cai ao reposicionar o aparelho —
// apagando fotos já enviadas sem perguntar nada.
//
// Agora o descarte é uma pergunta, e só quando existe trabalho a perder. Quem
// abriu a tela sem preencher nada continua saindo com um toque só: confirmação
// em cima de nada é ruído, e ruído ensina o usuário a confirmar sem ler.
export function BarraFormulario({
  rotuloEnviar,
  rotuloEnviando = "Registrando…",
  enviando,
  podeEnviar,
  temTrabalho,
  aoCancelar,
  aoClicarEnviar,
}: {
  rotuloEnviar: string;
  rotuloEnviando?: string;
  enviando: boolean;
  podeEnviar: boolean;
  /** Há algo preenchido ou alguma foto enviada? Decide se o descarte pergunta. */
  temTrabalho: boolean;
  aoCancelar: () => void;
  /**
   * Quando informado, o botão principal deixa de enviar o formulário e só
   * chama isto — é o "Voltar" de uma recusa que preencher de novo não resolve.
   */
  aoClicarEnviar?: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);

  if (confirmando) {
    return (
      <AlertaCard severidade="atencao" compacto>
        <p className="text-sm font-semibold text-ink">
          Descartar o que você preencheu?
        </p>
        <p className="mt-1 text-xs text-ink">
          As fotos já enviadas também são perdidas.
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            className="min-h-12 flex-1 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            Voltar ao formulário
          </button>
          <button
            type="button"
            onClick={aoCancelar}
            className="min-h-12 flex-1 rounded-lg border border-crit/30 bg-crit-soft px-4 text-sm font-semibold text-crit focus:outline-none focus-visible:ring-2 focus-visible:ring-crit/50"
          >
            Descartar
          </button>
        </div>
      </AlertaCard>
    );
  }

  return (
    <div className="flex gap-2">
      {/* focus-visible, não focus: só marca o anel para navegação por
          teclado, sem o círculo residual que o toque deixa em iOS/Android. A
          mesma regra vale nos três botões deste arquivo — Cancelar, Enviar,
          e os dois da confirmação de descarte acima. */}
      <button
        type="button"
        onClick={() => (temTrabalho ? setConfirmando(true) : aoCancelar())}
        className="min-h-12 rounded-lg border border-line px-4 text-sm font-medium text-muted-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        Cancelar
      </button>
      {/* Desabilitado vira cinza neutro, não amarelo apagado — sob sol forte
          um amarelo com opacidade reduzida ainda lê como "o botão de sempre",
          e o ouro fica reservado pra quando a ação está mesmo liberada. */}
      <button
        type={aoClicarEnviar ? "button" : "submit"}
        onClick={aoClicarEnviar}
        disabled={enviando || !podeEnviar}
        className="min-h-12 flex-1 rounded-lg bg-primary px-4 text-base font-semibold text-on-primary transition hover:bg-primary-hover disabled:bg-chip disabled:text-chip-ink disabled:hover:bg-chip focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        {enviando ? rotuloEnviando : rotuloEnviar}
      </button>
    </div>
  );
}

// Aviso de que a tela voltou com o que já tinha sido preenchido. Sem ele, o
// motorista acha que o formulário veio errado e apaga tudo na mão.
export function AvisoRascunho({ visivel }: { visivel: boolean }) {
  if (!visivel) return null;
  return (
    <AlertaCard severidade="informativo" compacto>
      Retomamos o que você já tinha preenchido aqui.
    </AlertaCard>
  );
}
