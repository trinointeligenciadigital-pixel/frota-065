import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { VAPID_PUBLIC_KEY } from "../env";

// Aviso proativo — documento vencendo, CNH vencendo, check-in de comodato
// atrasado — sem o motorista precisar abrir o painel pra descobrir. A
// permissão do navegador é dele, não do sistema: o cartão só aparece se o
// aparelho sabe fazer push e as notificações AINDA NÃO ESTÃO ATIVAS. Negada,
// o cartão some — insistir depois de "não" é o tipo de nagging que este
// produto rejeita por escrito.
//
// "Ativa" é mais que permissão concedida. A inscrição precisa existir no
// aparelho e estar gravada no servidor para o motorista que está logado:
// - permissão concedida com a gravação falhando deixava o cartão sumir e o
//   aviso nunca chegar;
// - a inscrição segue o aparelho (salvarInscricao troca o dono no mesmo
//   endpoint), então um celular que mudou de mãos continuava avisando o
//   motorista anterior.
// Por isso, com a permissão concedida, a tela regrava a inscrição (é um
// upsert) uma vez por sessão e só então esconde o cartão.

// Sessões que já confirmaram a inscrição nesta aba — o painel remonta a cada
// volta de um formulário, e regravar a cada vez seria uma escrita à toa.
const sessoesSincronizadas = new Set<string>();

type Estado = "verificando" | "oculto" | "ativar";

export function AvisoPush({ token }: { token: string }) {
  const [estado, setEstado] = useState<Estado>("verificando");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvarInscricao = useMutation(api.push.salvarInscricao);

  async function gravar(inscricao: PushSubscription) {
    const chaves = inscricao.toJSON().keys;
    if (!chaves?.p256dh || !chaves.auth) {
      throw new Error("Inscrição sem as chaves esperadas.");
    }
    await salvarInscricao({
      token,
      endpoint: inscricao.endpoint,
      p256dh: chaves.p256dh,
      auth: chaves.auth,
    });
    sessoesSincronizadas.add(token);
  }

  useEffect(() => {
    let cancelado = false;
    const definir = (e: Estado) => {
      if (!cancelado) setEstado(e);
    };

    async function verificar() {
      const suportado =
        VAPID_PUBLIC_KEY !== undefined &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      if (!suportado || Notification.permission === "denied") {
        definir("oculto");
        return;
      }
      if (Notification.permission === "default") {
        definir("ativar");
        return;
      }

      // Concedida: ativa só se há inscrição de verdade. getRegistration, não
      // .ready — este resolve com "nada" quando não há service worker (dev),
      // aquele ficaria pendurado para sempre.
      try {
        const registro = await navigator.serviceWorker.getRegistration();
        const inscricao = await registro?.pushManager.getSubscription();
        if (!inscricao) {
          definir("ativar");
          return;
        }
        if (!sessoesSincronizadas.has(token)) await gravar(inscricao);
        definir("oculto");
      } catch {
        definir("ativar");
      }
    }

    void verificar();
    return () => {
      cancelado = true;
    };
    // gravar depende só de token e da mutation estável.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (estado !== "ativar") return null;

  async function ativar() {
    setErro(null);
    setOcupado(true);
    try {
      const resultado = await Notification.requestPermission();
      if (resultado === "denied") {
        setEstado("oculto");
        return;
      }
      if (resultado !== "granted") return;

      const registro = await navigator.serviceWorker.ready;
      const existente = await registro.pushManager.getSubscription();
      const inscricao =
        existente ??
        (await registro.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: paraChaveAplicacao(VAPID_PUBLIC_KEY!),
        }));
      await gravar(inscricao);
      setEstado("oculto");
    } catch {
      setErro("Não foi possível ativar. Tente de novo em instantes.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-card border border-line bg-surface px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Avisos no celular</h2>
          <p className="mt-0.5 text-xs text-muted-ink">
            CNH, documento e check-in atrasado, sem abrir o app.
          </p>
        </div>
        {/* Secundário: o ouro é da ação principal da tela. Este é um convite,
            não a tarefa do dia. */}
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void ativar()}
          className="min-h-11 shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-ground disabled:cursor-not-allowed disabled:bg-chip disabled:text-chip-ink disabled:hover:bg-chip foco-toque"
        >
          {ocupado ? "Ativando…" : "Ativar"}
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-xs text-crit">
          {erro}
        </p>
      )}
    </section>
  );
}

// A chave pública VAPID vem em base64url; a Push API exige Uint8Array —
// especificamente sobre ArrayBuffer, não o ArrayBufferLike genérico que o TS
// infere por padrão (que também aceitaria SharedArrayBuffer).
function paraChaveAplicacao(chaveBase64: string): Uint8Array<ArrayBuffer> {
  const preenchimento = "=".repeat((4 - (chaveBase64.length % 4)) % 4);
  const base64 = (chaveBase64 + preenchimento)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const bruto = window.atob(base64);
  const saida = new Uint8Array(new ArrayBuffer(bruto.length));
  for (let i = 0; i < bruto.length; i++) {
    saida[i] = bruto.charCodeAt(i);
  }
  return saida;
}
