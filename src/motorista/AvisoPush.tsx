import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { VAPID_PUBLIC_KEY } from "../env";

// Aviso proativo — documento vencendo, CNH vencendo, check-in de comodato
// atrasado — sem o motorista precisar abrir o painel pra descobrir. A
// permissão do navegador é dele, não do sistema: o cartão só aparece se o
// aparelho sabe fazer push e ninguém decidiu ainda (concedida ou negada, o
// cartão some — insistir depois de "não" é o tipo de nagging que este
// produto rejeita por escrito).
export function AvisoPush({ token }: { token: string }) {
  const [suportado, setSuportado] = useState(false);
  const [permissao, setPermissao] = useState<NotificationPermission | null>(
    null,
  );
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvarInscricao = useMutation(api.push.salvarInscricao);

  useEffect(() => {
    const ok =
      VAPID_PUBLIC_KEY !== undefined &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSuportado(ok);
    if (ok) setPermissao(Notification.permission);
  }, []);

  if (!suportado || permissao !== "default") return null;

  async function ativar() {
    setErro(null);
    setOcupado(true);
    try {
      const resultado = await Notification.requestPermission();
      setPermissao(resultado);
      if (resultado !== "granted") return;

      const registro = await navigator.serviceWorker.ready;
      const inscricao = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: paraChaveAplicacao(VAPID_PUBLIC_KEY!),
      });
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
    } catch {
      setErro("Não foi possível ativar. Tente de novo em instantes.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Avisos no celular</h2>
          <p className="mt-0.5 text-xs text-muted-ink">
            Documento vencendo, CNH e check-in atrasado — sem precisar abrir
            o app pra saber.
          </p>
        </div>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void ativar()}
          className="shrink-0 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-on-primary transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:bg-chip disabled:text-chip-ink disabled:hover:bg-chip focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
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
