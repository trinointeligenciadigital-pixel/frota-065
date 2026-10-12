import { useId, useState } from "react";
import { AlertaCard } from "@/components/patterns";

/**
 * Monta a lista do "Falta: …" a partir de pares [está faltando?, rótulo]. Cada
 * formulário escreve a condição ao lado do nome do campo — a mesma que decide
 * `podeEnviar` — e a barra só mostra o que de fato falta.
 */
export function faltandoDe(itens: [faltando: boolean, rotulo: string][]): string[] {
  return itens.filter(([falta]) => falta).map(([, rotulo]) => rotulo);
}

// A barra final de todo formulário do motorista: cancelar à esquerda, concluir
// à direita. Era copiada em cinco telas, e nas cinco o "Cancelar" ficava a 8px
// do botão principal, na zona onde o polegar cai ao reposicionar o aparelho —
// apagando fotos já enviadas sem perguntar nada.
//
// Agora o descarte é uma pergunta, e só quando existe trabalho a perder. Quem
// abriu a tela sem preencher nada continua saindo com um toque só: confirmação
// em cima de nada é ruído, e ruído ensina o usuário a confirmar sem ler.
//
// O botão de enviar bloqueado diz POR QUÊ, em texto, logo acima dele ("Falta:
// destino, foto do hodômetro."). Antes ele só ficava cinza: na bomba de
// combustível o motorista tocava, nada acontecia, e ele caçava asteriscos pela
// tela. É aria-disabled, não disabled: continua na ordem do Tab e o leitor de
// tela lê o motivo.
export function BarraFormulario({
  rotuloEnviar,
  rotuloEnviando = "Registrando…",
  enviando,
  podeEnviar,
  faltando,
  temTrabalho,
  aoCancelar,
  aoClicarEnviar,
}: {
  rotuloEnviar: string;
  rotuloEnviando?: string;
  enviando: boolean;
  podeEnviar: boolean;
  /** O que impede o envio, por extenso. Aparece acima do botão enquanto `podeEnviar` for falso. */
  faltando?: string[];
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
  const idFalta = useId();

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
            className="min-h-12 flex-1 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink foco-toque"
          >
            Voltar ao formulário
          </button>
          <button
            type="button"
            onClick={aoCancelar}
            className="min-h-12 flex-1 rounded-lg border border-crit/30 bg-crit-soft px-4 text-sm font-semibold text-crit foco-toque"
          >
            Descartar
          </button>
        </div>
      </AlertaCard>
    );
  }

  const impedido = enviando || !podeEnviar;
  const mostrarFalta = !podeEnviar && !enviando && (faltando?.length ?? 0) > 0;

  return (
    <div className="space-y-2">
      {mostrarFalta && (
        <p id={idFalta} className="text-sm text-muted-ink">
          <span className="font-semibold text-ink">Falta:</span>{" "}
          {faltando!.join(", ")}.
        </p>
      )}
      <div className="flex gap-2">
        {/* foco-toque: contorno carvão de 2px, só para navegação por teclado,
            sem o círculo residual que o toque deixa em iOS/Android. */}
        <button
          type="button"
          onClick={() => (temTrabalho ? setConfirmando(true) : aoCancelar())}
          className="min-h-12 rounded-lg border border-line px-4 text-sm font-medium text-muted-ink foco-toque"
        >
          Cancelar
        </button>
        {/* Bloqueado vira cinza neutro com contorno — não amarelo apagado, que
            sob sol forte ainda lê como "o botão de sempre" — e o ouro fica
            reservado pra quando a ação está mesmo liberada. */}
        <button
          type={aoClicarEnviar ? "button" : "submit"}
          onClick={(e) => {
            if (impedido) {
              // Impede também o envio por Enter dentro de um campo (o navegador
              // dispara um clique neste botão).
              e.preventDefault();
              return;
            }
            aoClicarEnviar?.();
          }}
          aria-disabled={impedido || undefined}
          aria-describedby={mostrarFalta ? idFalta : undefined}
          className="min-h-12 flex-1 rounded-lg border border-transparent bg-primary px-4 text-base font-semibold text-on-primary transition hover:bg-primary-hover aria-disabled:cursor-not-allowed aria-disabled:border-muted-ink/40 aria-disabled:bg-chip aria-disabled:text-chip-ink aria-disabled:hover:bg-chip foco-toque"
        >
          {enviando ? rotuloEnviando : rotuloEnviar}
        </button>
      </div>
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
