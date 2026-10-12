"use node";

// Só este arquivo roda em Node — é o único lugar que precisa da lib
// `web-push` (assinatura VAPID) e não pode rodar no runtime padrão do
// Convex. O resto (ler/gravar inscrição) fica em push.ts, no runtime normal.

import webpush from "web-push";
import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT;

const avisoMotorista = v.object({
  motoristaId: v.id("motoristas"),
  tipo: v.string(),
  mensagem: v.string(),
});

// Chamado pela rotina diária de alertas (crons.ts) com a lista de avisos que
// acabaram de nascer ou piorar — não reenvia o que só teve a contagem
// regressiva atualizada (ver comentário em criarAlerta, crons.ts).
export const enviarNotificacoes = internalAction({
  args: { avisos: v.array(avisoMotorista) },
  handler: async (ctx, args) => {
    if (args.avisos.length === 0) return { enviadas: 0, expiradas: 0 };
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
      console.warn(
        "Push desativado: faltam VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT nas env vars do Convex.",
      );
      return { enviadas: 0, expiradas: 0 };
    }

    webpush.setVapidDetails(
      VAPID_SUBJECT,
      VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY,
    );

    let enviadas = 0;
    let expiradas = 0;

    for (const aviso of args.avisos) {
      const inscricoes = await ctx.runQuery(
        internal.push.inscricoesDoMotorista,
        { motoristaId: aviso.motoristaId },
      );

      for (const inscricao of inscricoes) {
        try {
          await webpush.sendNotification(
            {
              endpoint: inscricao.endpoint,
              keys: { p256dh: inscricao.p256dh, auth: inscricao.auth },
            },
            JSON.stringify({
              titulo: "Frota 065",
              corpo: aviso.mensagem,
              tipo: aviso.tipo,
            }),
          );
          enviadas++;
        } catch (erro) {
          // 404/410 = o navegador cancelou a inscrição do lado dele (app
          // desinstalado, permissão revogada) — o serviço de push não avisa
          // isso de outro jeito, só rejeitando o próximo envio.
          const status = (erro as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await ctx.runMutation(internal.push.removerPorEndpoint, {
              endpoint: inscricao.endpoint,
            });
            expiradas++;
          } else {
            console.error("Falha ao enviar push:", erro);
          }
        }
      }
    }

    return { enviadas, expiradas };
  },
});
