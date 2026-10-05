import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  requirePermissao,
  requireRole,
  requireSessaoMotorista,
} from "./lib/auth";
import { registrarLog } from "./lib/auditoria";

// Avaria comunicada pelo motorista — o "aconteceu agora", separado do
// checklist de rotina.
//
// `podeComunicarAvaria` existia como permissão desde o schema original (no
// perfil, nas concessões por veículo) e nunca teve mutation nem tela atrás
// dela. Este módulo fecha essa lacuna.
//
// Deliberadamente sem alerta automático no cron: alerta aqui é para prazo que
// piora sozinho com o tempo (documento, revisão, indicação de multa). Avaria é
// evento, não prazo — o mesmo raciocínio pelo qual avaria de checklist nunca
// gerou alerta. Fica visível na hora, no cartão do veículo e numa lista para o
// gestor — não precisa de cron para isso.

const gravidade = v.union(
  v.literal("leve"),
  v.literal("media"),
  v.literal("critica"),
);

const motivoEspera = v.union(
  v.literal("aguardando_peca"),
  v.literal("aguardando_oficina"),
  v.literal("aguardando_aprovacao_custo"),
  v.literal("aguardando_disponibilidade_veiculo"),
);

export const registrar = mutation({
  args: {
    token: v.string(),
    descricao: v.string(),
    gravidade,
    fotoId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(ctx, motorista._id, veiculoId, "podeComunicarAvaria");

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const descricao = args.descricao.trim();
    if (descricao.length < 5) {
      throw new ConvexError("Descreva o que aconteceu.");
    }

    const agora = Date.now();
    const avariaId = await ctx.db.insert("avarias", {
      empresaId: veiculo.empresaId,
      veiculoId,
      motoristaId: motorista._id,
      descricao,
      gravidade: args.gravidade,
      fotoId: args.fotoId,
      status: "aberta",
      registradoEm: agora,
    });

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "avarias",
      registroId: avariaId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        placa: veiculo.placa,
        gravidade: args.gravidade,
        descricao,
      },
    });

    return { avariaId };
  },
});

// clerkId → nome do usuário do painel. Só usuários (admin/gestor) tratam
// avaria — motorista não tem identidade Clerk — então não precisa do mesmo
// leque de autorTipo que `lib/auditoria.ts` resolve.
async function nomeDoUsuario(
  ctx: QueryCtx,
  clerkId: string | undefined,
): Promise<string | undefined> {
  if (!clerkId) return undefined;
  const usuario = await ctx.db
    .query("usuarios")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
    .unique();
  return usuario?.nome ?? "Usuário removido";
}

async function enriquecer(ctx: QueryCtx, itens: Doc<"avarias">[]) {
  return await Promise.all(
    itens.map(async (a) => {
      const [veiculo, motorista, responsavelNome] = await Promise.all([
        ctx.db.get(a.veiculoId),
        ctx.db.get(a.motoristaId),
        nomeDoUsuario(ctx, a.responsavelTratamento),
      ]);
      return {
        _id: a._id,
        veiculoId: a.veiculoId,
        placa: veiculo?.placa ?? "—",
        motoristaNome: motorista?.nome ?? "—",
        descricao: a.descricao,
        gravidade: a.gravidade,
        status: a.status,
        fotoUrl: await ctx.storage.getUrl(a.fotoId),
        registradoEm: a.registradoEm,
        motivoEspera: a.motivoEspera,
        motivoEsperaAtualizadoEm: a.motivoEsperaAtualizadoEm,
        responsavelTratamentoNome: responsavelNome,
        prazoResolucaoEm: a.prazoResolucaoEm,
        resolvidoEm: a.resolvidoEm,
        notaResolucao: a.notaResolucao,
      };
    }),
  );
}

export const listar = query({
  args: { apenasAbertas: v.optional(v.boolean()), limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    if (args.apenasAbertas) {
      const abertas = await ctx.db
        .query("avarias")
        .withIndex("by_empresa_status", (q) =>
          q.eq("empresaId", usuario.empresaId).eq("status", "aberta"),
        )
        .order("desc")
        .take(args.limite ?? 100);
      return await enriquecer(ctx, abertas);
    }
    const todas = await ctx.db
      .query("avarias")
      .withIndex("by_empresa_status", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 100);
    return await enriquecer(ctx, todas);
  },
});

export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos"), limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const itens = await ctx.db
      .query("avarias")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .take(args.limite ?? 20);
    return await enriquecer(ctx, itens);
  },
});

// Marca a avaria aberta como parada e por quê — capturado agora, não só no
// fechamento. É a diferença entre `notaResolucao` (explica o passado) e este
// campo (destrava o presente, porque fica visível enquanto a avaria segue
// aberta). Responsável nasce como quem chamou a mutation; o prazo é opcional,
// porque nem toda espera tem data prevista.
export const definirMotivoEspera = mutation({
  args: {
    avariaId: v.id("avarias"),
    motivo: motivoEspera,
    prazoResolucaoEm: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const avaria = await ctx.db.get(args.avariaId);
    if (!avaria || avaria.empresaId !== usuario.empresaId) {
      throw new ConvexError("Registro de avaria não encontrado.");
    }
    if (avaria.status !== "aberta") {
      throw new ConvexError("Só uma avaria aberta pode ter motivo de espera.");
    }
    if (
      args.prazoResolucaoEm !== undefined &&
      args.prazoResolucaoEm < Date.now()
    ) {
      throw new ConvexError("O prazo esperado não pode estar no passado.");
    }

    const agora = Date.now();
    await ctx.db.patch(avaria._id, {
      motivoEspera: args.motivo,
      motivoEsperaAtualizadoEm: agora,
      responsavelTratamento: usuario.clerkId,
      prazoResolucaoEm: args.prazoResolucaoEm,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "avarias",
      registroId: avaria._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { motivoEspera: avaria.motivoEspera },
      depois: {
        motivoEspera: args.motivo,
        prazoResolucaoEm: args.prazoResolucaoEm,
      },
    });
  },
});

// Baixa manual — o gestor mandou consertar e está fechando o registro. A nota
// fica gravada: é o que responde "o que foi feito" quando alguém perguntar de
// novo daqui a três meses.
export const resolver = mutation({
  args: { avariaId: v.id("avarias"), nota: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const avaria = await ctx.db.get(args.avariaId);
    if (!avaria || avaria.empresaId !== usuario.empresaId) {
      throw new ConvexError("Registro de avaria não encontrado.");
    }
    if (avaria.status === "resolvida") return;

    const agora = Date.now();
    await ctx.db.patch(avaria._id, {
      status: "resolvida",
      resolvidoEm: agora,
      resolvidoPor: usuario.clerkId,
      notaResolucao: args.nota?.trim() || undefined,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "avarias",
      registroId: avaria._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { status: "aberta" },
      depois: { status: "resolvida", nota: args.nota },
    });
  },
});
