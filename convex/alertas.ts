import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireRole, requireSessaoMotorista } from "./lib/auth";
import { mensagemParaGestor } from "./lib/alertas";
import { prazoCheckIn, ultimoCheckIn } from "./lib/comodato";

// Alertas gerados por rotina.
//
// A tabela existia desde o schema e nunca foi usada. A pergunta que ela responde
// e nenhuma outra tela responde: "o que vai me morder esta semana?" — hoje isso
// está espalhado entre a lista de multas, a de documentos e o cartão do
// comodato, e ninguém abre as três de manhã.
//
// Regra de vida do alerta: ele é gerado pela rotina, resolvido quando o fato
// que o originou deixa de valer, e nunca duplicado. A chave de deduplicação é
// (tipo, referenciaTabela, referenciaId) enquanto não estiver resolvido.

const severidadeOrdem: Record<string, number> = {
  critico: 0,
  atencao: 1,
  info: 2,
};

async function enriquecer(
  ctx: QueryCtx,
  alertas: Doc<"alertas">[],
  agora: number | undefined,
) {
  return await Promise.all(
    alertas.map(async (a) => {
      const motorista = a.motoristaId ? await ctx.db.get(a.motoristaId) : null;

      // Check-in atrasado: o texto do gestor precisa do contrato e do atraso de
      // hoje, não do que o cron gravou de madrugada.
      let contratoNumero: string | undefined;
      let diasAtrasoCheckIn: number | undefined;
      if (a.tipo === "checkin_atrasado" && agora !== undefined) {
        const contrato = await ctx.db.get(
          a.referenciaId as Id<"contratosComodato">,
        );
        if (contrato) {
          const ultimo = await ultimoCheckIn(ctx, contrato._id);
          contratoNumero = contrato.numero;
          diasAtrasoCheckIn = prazoCheckIn(
            contrato,
            ultimo?.registradoEm,
            agora,
          ).diasAtraso;
        }
      }

      // De qual veículo é o alerta, quando é de um veículo: a lista de Veículos
      // conta as pendências de cada carro a partir destas mesmas linhas, em vez
      // de refazer a conta de "o que está vencido" por conta própria.
      let veiculoId: Id<"veiculos"> | undefined;
      if (a.referenciaTabela === "documentos") {
        veiculoId = (await ctx.db.get(a.referenciaId as Id<"documentos">))
          ?.veiculoId;
      } else if (a.referenciaTabela === "manutencoes") {
        veiculoId = (await ctx.db.get(a.referenciaId as Id<"manutencoes">))
          ?.veiculoId;
      } else if (a.referenciaTabela === "planosPreventivos") {
        veiculoId = (await ctx.db.get(a.referenciaId as Id<"planosPreventivos">))
          ?.veiculoId;
      }

      return {
        _id: a._id,
        tipo: a.tipo,
        severidade: a.severidade,
        veiculoId,
        // Na voz de quem lê a fila (o gestor). O texto gravado, na voz do
        // motorista, segue intacto no banco e no push.
        mensagem: mensagemParaGestor({
          tipo: a.tipo,
          mensagem: a.mensagem,
          motoristaNome: motorista?.nome,
          cnhValidade: motorista?.cnhValidade,
          contratoNumero,
          diasAtrasoCheckIn,
          agora,
        }),
        referenciaTabela: a.referenciaTabela,
        referenciaId: a.referenciaId,
        destinatario: a.destinatario,
        motoristaNome: motorista?.nome,
        geradoEm: a.geradoEm,
        resolvidoEm: a.resolvidoEm,
      };
    }),
  );
}

export const listar = query({
  args: {
    incluirResolvidos: v.optional(v.boolean()),
    limite: v.optional(v.number()),
    // Relógio do cliente, para o texto "vence em N dias" sair com a conta de
    // hoje — query não lê relógio.
    agora: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const alertas = await ctx.db
      .query("alertas")
      .withIndex("by_empresa_gerado", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 100);

    const visiveis = args.incluirResolvidos
      ? alertas
      : alertas.filter((a) => a.resolvidoEm === undefined);

    const enriquecidos = await enriquecer(ctx, visiveis, args.agora);
    // Crítico primeiro, depois o mais recente. É a ordem em que o gestor
    // resolveria se estivesse lendo a lista em voz alta.
    return enriquecidos.sort(
      (a, b) =>
        (severidadeOrdem[a.severidade] ?? 9) - (severidadeOrdem[b.severidade] ?? 9) ||
        b.geradoEm - a.geradoEm,
    );
  },
});

// Os alertas do próprio motorista: CNH vencendo, check-in atrasado. A matriz de
// acesso é explícita — ele lê só os de destinatario "motorista" e com o
// motoristaId dele.
export const meus = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return [];
    }
    const { motorista } = contexto;

    const alertas = await ctx.db
      .query("alertas")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
      .order("desc")
      .take(20);

    return alertas
      .filter(
        (a) => a.destinatario === "motorista" && a.resolvidoEm === undefined,
      )
      .map((a) => ({
        _id: a._id,
        tipo: a.tipo,
        severidade: a.severidade,
        mensagem: a.mensagem,
        geradoEm: a.geradoEm,
      }));
  },
});

// Baixa manual. O gestor resolveu por fora (pagou a guia, falou com o
// motorista) e o alerta não deve seguir cobrando.
export const resolver = mutation({
  args: { alertaId: v.id("alertas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const alerta = await ctx.db.get(args.alertaId);
    if (!alerta || alerta.empresaId !== usuario.empresaId) {
      throw new ConvexError("Alerta não encontrado.");
    }
    if (alerta.resolvidoEm !== undefined) return;
    await ctx.db.patch(alerta._id, { resolvidoEm: Date.now() });
  },
});

export const contagem = query({
  args: {},
  handler: async (ctx) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const alertas = await ctx.db
      .query("alertas")
      .withIndex("by_empresa_gerado", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(200);
    const abertos = alertas.filter((a) => a.resolvidoEm === undefined);
    return {
      total: abertos.length,
      criticos: abertos.filter((a) => a.severidade === "critico").length,
      atencao: abertos.filter((a) => a.severidade === "atencao").length,
    };
  },
});
