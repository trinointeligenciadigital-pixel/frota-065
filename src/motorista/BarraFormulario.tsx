import { useState } from "react";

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
}: {
  rotuloEnviar: string;
  rotuloEnviando?: string;
  enviando: boolean;
  podeEnviar: boolean;
  /** Há algo preenchido ou alguma foto enviada? Decide se o descarte pergunta. */
  temTrabalho: boolean;
  aoCancelar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);

  if (confirmando) {
    return (
      <div className="rounded-xl border border-warn/40 bg-warn-soft p-3">
        <p className="text-sm font-semibold text-warn">
          Descartar o que você preencheu?
        </p>
        <p className="mt-1 text-xs text-warn">
          As fotos já enviadas também são perdidas.
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            className="min-h-12 flex-1 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
          >
            Voltar ao formulário
          </button>
          <button
            type="button"
            onClick={aoCancelar}
            className="min-h-12 flex-1 rounded-xl border border-crit/30 bg-crit-soft px-4 text-sm font-semibold text-crit"
          >
            Descartar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => (temTrabalho ? setConfirmando(true) : aoCancelar())}
        className="min-h-12 rounded-xl border border-line px-4 text-sm font-medium text-muted"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={enviando || !podeEnviar}
        className="min-h-12 flex-1 rounded-xl bg-primary px-4 text-base font-semibold text-on-primary transition hover:bg-primary-hover disabled:opacity-50"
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
    <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
      Retomamos o que você já tinha preenchido aqui.
    </p>
  );
}
