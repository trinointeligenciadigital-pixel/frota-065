import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { CHAVES_PERMISSAO, requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";

// Concessão = quais veículos este motorista acessa. A ausência de registro
// significa sem acesso — nunca "acesso liberado por omissão".
//
// A tabela guarda apenas DESVIOS do perfil (`excecoes`). Nenhuma checagem lê
// flag direto daqui: quem resolve é `permissoesEfetivas` em lib/auth.ts.

const excecoesArgs = v.object({
  podeIniciarSaida: v.optional(v.boolean()),
  podeFinalizarRetorno: v.optional(v.boolean()),
  podeAbrirViagem: v.optional(v.boolean()),
  podeFazerCheckIn: v.optional(v.boolean()),
  podeAbastecer: v.optional(v.boolean()),
  podeLancarDespesa: v.optional(v.boolean()),
  podePreencherChecklist: v.optional(v.boolean()),
  podeComunicarAvaria: v.optional(v.boolean()),
  podeSolicitarManutencao: v.optional(v.boolean()),
  podeVerDocumentos: v.optional(v.boolean()),
  podeVerMultas: v.optional(v.boolean()),
});

export const porMotorista = query({
  args: { motoristaId: v.id("motoristas") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const concessoes = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
      .collect();

    return await Promise.all(
      concessoes.map(async (concessao) => {
        const veiculo = await ctx.db.get(concessao.veiculoId);
        return {
          _id: concessao._id,
          veiculoId: concessao.veiculoId,
          placa: veiculo?.placa ?? "—",
          descricao: veiculo ? `${veiculo.marca} ${veiculo.modelo}` : "—",
          veiculoAtivo: veiculo?.ativo ?? false,
          ativo: concessao.ativo,
          vigenciaInicio: concessao.vigenciaInicio,
          vigenciaFim: concessao.vigenciaFim,
          excecoes: concessao.excecoes,
        };
      }),
    );
  },
});

export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const concessoes = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
      .collect();

    return await Promise.all(
      concessoes.map(async (concessao) => {
        const motorista = await ctx.db.get(concessao.motoristaId);
        return {
          _id: concessao._id,
          motoristaId: concessao.motoristaId,
          nome: motorista?.nome ?? "—",
          tipo: motorista?.tipo ?? "motorista",
          motoristaAtivo: motorista?.ativo ?? false,
          ativo: concessao.ativo,
          vigenciaInicio: concessao.vigenciaInicio,
          vigenciaFim: concessao.vigenciaFim,
          excecoes: concessao.excecoes,
        };
      }),
    );
  },
});

// Conceder é idempotente: se já existe uma concessão para o par, ela é
// reativada em vez de duplicar. Duas linhas para o mesmo par abririam a porta
// para uma revogação que revoga só metade do acesso.
export const conceder = mutation({
  args: {
    motoristaId: v.id("motoristas"),
    veiculoId: v.id("veiculos"),
    vigenciaInicio: v.optional(v.number()),
    vigenciaFim: v.optional(v.number()),
    excecoes: v.optional(excecoesArgs),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    if (
      args.vigenciaInicio !== undefined &&
      args.vigenciaFim !== undefined &&
      args.vigenciaFim <= args.vigenciaInicio
    ) {
      throw new ConvexError("O fim da vigência precisa ser depois do início.");
    }

    const existente = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q.eq("motoristaId", motorista._id).eq("veiculoId", veiculo._id),
      )
      .first();

    if (existente) {
      await ctx.db.patch(existente._id, {
        ativo: true,
        vigenciaInicio: args.vigenciaInicio,
        vigenciaFim: args.vigenciaFim,
        excecoes: args.excecoes,
        concedidaPor: usuario.clerkId,
      });
      await registrarLog(ctx, {
        empresaId: usuario.empresaId,
        tabela: "permissoesVeiculo",
        registroId: existente._id,
        acao: "alterar",
        autorTipo: "usuario",
        autorId: usuario.clerkId,
        antes: { ativo: existente.ativo, excecoes: existente.excecoes },
        depois: { ativo: true, placa: veiculo.placa, excecoes: args.excecoes },
      });
      return { concessaoId: existente._id };
    }

    const concessaoId = await ctx.db.insert("permissoesVeiculo", {
      empresaId: usuario.empresaId,
      motoristaId: motorista._id,
      veiculoId: veiculo._id,
      excecoes: args.excecoes,
      vigenciaInicio: args.vigenciaInicio,
      vigenciaFim: args.vigenciaFim,
      ativo: true,
      concedidaPor: usuario.clerkId,
    });
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "permissoesVeiculo",
      registroId: concessaoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        motorista: motorista.nome,
        placa: veiculo.placa,
        excecoes: args.excecoes,
      },
    });
    return { concessaoId };
  },
});

// Revogar desativa; não apaga. O histórico de quem teve acesso a quê e quando é
// exatamente o que se procura quando uma multa chega meses depois.
export const revogar = mutation({
  args: { concessaoId: v.id("permissoesVeiculo") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const concessao = await ctx.db.get(args.concessaoId);
    if (!concessao || concessao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Concessão não encontrada.");
    }
    await ctx.db.patch(concessao._id, { ativo: false });

    // Sessão aberta naquele veículo morre junto — senão o acesso revogado
    // continua valendo por até 12 horas.
    const sessoes = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_motorista", (q) =>
        q.eq("motoristaId", concessao.motoristaId),
      )
      .collect();
    const agora = Date.now();
    for (const sessao of sessoes) {
      if (
        sessao.veiculoId === concessao.veiculoId &&
        sessao.encerradaEm === undefined
      ) {
        await ctx.db.patch(sessao._id, { encerradaEm: agora });
      }
    }

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "permissoesVeiculo",
      registroId: concessao._id,
      acao: "revogar_acesso",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { ativo: true },
      depois: { ativo: false },
    });
  },
});

// Permissão efetiva do par, já com o perfil resolvido e as exceções por cima.
// É o que a tela mostra ao gestor — a alternativa é ele deduzir de cabeça o
// resultado de perfil + desvio, e errar.
export const efetivaDoPar = query({
  args: { motoristaId: v.id("motoristas"), veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }
    const perfil = await ctx.db.get(motorista.perfilId);
    if (!perfil) {
      throw new ConvexError("Perfil de permissão inválido.");
    }
    const concessao = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q.eq("motoristaId", motorista._id).eq("veiculoId", args.veiculoId),
      )
      .first();

    return CHAVES_PERMISSAO.map((chave) => {
      const excecao = concessao?.excecoes?.[chave];
      return {
        chave,
        doPerfil: perfil[chave],
        excecao,
        efetiva: excecao !== undefined ? excecao : perfil[chave],
      };
    });
  },
});
