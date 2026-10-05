import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireRole, requireSessaoMotorista } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import {
  explicarSugestao,
  prazoDeIndicacao,
  severidadeDoPrazo,
  sugerirCondutor,
} from "./lib/multas";

// Multas e o motor do prazo de indicação de condutor.
//
// Este módulo é a justificativa econômica do sistema. Sem indicar o condutor
// nos 30 dias contados da notificação (CTB art. 257 §8º), a empresa paga a
// multa DOBRADA — e o dinheiro sai do caixa por esquecimento, não por infração.

const gravidade = v.union(
  v.literal("leve"),
  v.literal("media"),
  v.literal("grave"),
  v.literal("gravissima"),
);

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

const statusRecurso = v.union(
  v.literal("nao_recorrido"),
  v.literal("em_recurso"),
  v.literal("deferido"),
  v.literal("indeferido"),
);

const statusPagamento = v.union(
  v.literal("em_aberto"),
  v.literal("pago"),
  v.literal("descontado"),
  v.literal("cancelada"),
);

// ─────────────────────────────────────────────────────────────────────────
// Lançamento
// ─────────────────────────────────────────────────────────────────────────

export const registrar = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    autoInfracao: v.string(),
    orgaoAutuador: v.string(),
    cometidaEm: v.number(),
    notificadaEm: v.number(),
    local: v.string(),
    descricao: v.string(),
    valor: v.number(), // centavos
    pontos: v.number(),
    gravidade,
    responsavelFinanceiro,
    anexoId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const autoInfracao = args.autoInfracao.trim();
    if (!autoInfracao) {
      throw new ConvexError("Informe o número do auto de infração.");
    }
    if (!Number.isInteger(args.valor) || args.valor <= 0) {
      throw new ConvexError("Informe o valor da multa.");
    }
    if (args.pontos < 0 || args.pontos > 7) {
      throw new ConvexError("Pontos na CNH vão de 0 a 7.");
    }

    const agora = Date.now();
    if (args.cometidaEm > agora) {
      throw new ConvexError("A data da infração não pode estar no futuro.");
    }
    if (args.notificadaEm < args.cometidaEm) {
      throw new ConvexError(
        "A notificação não pode ser anterior à própria infração.",
      );
    }

    // Duplicata de auto de infração é erro caro: a mesma multa indicada duas
    // vezes consome dois prazos e confunde o histórico do motorista.
    const doVeiculo = await ctx.db
      .query("multas")
      .withIndex("by_veiculo_cometida", (q) => q.eq("veiculoId", args.veiculoId))
      .collect();
    if (doVeiculo.some((m) => m.autoInfracao === autoInfracao)) {
      throw new ConvexError(
        `O auto ${autoInfracao} já está lançado para este veículo.`,
      );
    }

    // O prazo conta da NOTIFICAÇÃO. Se o gestor lançar tarde, o alerta chega
    // tarde — risco aceito e documentado na v1.2.
    const prazoIndicacaoEm = prazoDeIndicacao(args.notificadaEm);

    // A sugestão é calculada agora, com o histórico como ele está hoje. Ela
    // NÃO vira indicação: só o gestor faz isso, na mutation `indicar`.
    const sugestao = await sugerirCondutor(ctx, args.veiculoId, args.cometidaEm);

    const multaId = await ctx.db.insert("multas", {
      empresaId: usuario.empresaId,
      veiculoId: args.veiculoId,
      autoInfracao,
      orgaoAutuador: args.orgaoAutuador.trim(),
      cometidaEm: args.cometidaEm,
      local: args.local.trim(),
      descricao: args.descricao.trim(),
      valor: args.valor,
      pontos: args.pontos,
      gravidade: args.gravidade,
      notificadaEm: args.notificadaEm,
      prazoIndicacaoEm,
      motoristaSugeridoId: sugestao.motoristaSugeridoId,
      origemSugestao: sugestao.origemSugestao,
      statusIndicacao: prazoIndicacaoEm < agora ? "expirada" : "pendente",
      statusRecurso: "nao_recorrido",
      statusPagamento: "em_aberto",
      responsavelFinanceiro: args.responsavelFinanceiro,
      anexoId: args.anexoId,
      registradoPor: usuario.clerkId,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "multas",
      registroId: multaId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        placa: veiculo.placa,
        autoInfracao,
        cometidaEm: args.cometidaEm,
        notificadaEm: args.notificadaEm,
        prazoIndicacaoEm,
        origemSugestao: sugestao.origemSugestao,
        motoristaSugeridoId: sugestao.motoristaSugeridoId,
      },
    });

    return { multaId, ...sugestao };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Indicação de condutor — a única porta que grava motoristaIndicadoId
// ─────────────────────────────────────────────────────────────────────────

export const indicar = mutation({
  args: {
    multaId: v.id("multas"),
    motoristaId: v.id("motoristas"),
    // O gestor precisa dizer que conferiu. Não é burocracia: é o registro de
    // que uma pessoa assumiu a decisão de transferir pontos para outra.
    confirmo: v.boolean(),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    if (!args.confirmo) {
      throw new ConvexError("A indicação exige confirmação explícita.");
    }

    const multa = await ctx.db.get(args.multaId);
    if (!multa || multa.empresaId !== usuario.empresaId) {
      throw new ConvexError("Multa não encontrada.");
    }
    if (multa.statusIndicacao === "indicada") {
      throw new ConvexError("Esta multa já teve o condutor indicado.");
    }
    if (multa.statusIndicacao === "nao_aplicavel") {
      throw new ConvexError(
        "Esta multa está marcada como sem indicação aplicável.",
      );
    }

    const motorista = await ctx.db.get(args.motoristaId);
    if (!motorista || motorista.empresaId !== usuario.empresaId) {
      throw new ConvexError("Motorista não encontrado.");
    }

    const agora = Date.now();
    // Prazo vencido não impede o registro — a empresa ainda quer saber quem
    // dirigia, e o histórico é o que responde na próxima. Mas o status conta a
    // verdade: foi indicada fora do prazo.
    const expirada = multa.prazoIndicacaoEm < agora;

    await ctx.db.patch(multa._id, {
      motoristaIndicadoId: args.motoristaId,
      indicadaEm: agora,
      indicadaPor: usuario.clerkId,
      statusIndicacao: "indicada",
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "multas",
      registroId: multa._id,
      acao: "indicar_condutor",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        statusIndicacao: multa.statusIndicacao,
        motoristaSugeridoId: multa.motoristaSugeridoId,
        origemSugestao: multa.origemSugestao,
      },
      depois: {
        motoristaIndicadoId: args.motoristaId,
        motoristaIndicadoNome: motorista.nome,
        indicadaEm: agora,
        // Se o gestor indicou alguém diferente do sugerido, isso fica gravado.
        // É o dado que mostra se a sugestão automática está acertando.
        divergiuDaSugestao:
          multa.motoristaSugeridoId !== undefined &&
          multa.motoristaSugeridoId !== args.motoristaId,
        foraDoPrazo: expirada,
      },
    });

    return { foraDoPrazo: expirada };
  },
});

// Multa que não comporta indicação (infração do próprio veículo, sem condutor
// identificável: estacionamento irregular, falta de licenciamento).
export const marcarNaoAplicavel = mutation({
  args: { multaId: v.id("multas"), motivo: v.string() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const multa = await ctx.db.get(args.multaId);
    if (!multa || multa.empresaId !== usuario.empresaId) {
      throw new ConvexError("Multa não encontrada.");
    }
    if (multa.statusIndicacao === "indicada") {
      throw new ConvexError("Esta multa já teve o condutor indicado.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError("Descreva por que não cabe indicação.");
    }

    await ctx.db.patch(multa._id, { statusIndicacao: "nao_aplicavel" });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "multas",
      registroId: multa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { statusIndicacao: multa.statusIndicacao },
      depois: { statusIndicacao: "nao_aplicavel", motivo },
    });
  },
});

export const atualizarSituacao = mutation({
  args: {
    multaId: v.id("multas"),
    statusRecurso: v.optional(statusRecurso),
    statusPagamento: v.optional(statusPagamento),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const multa = await ctx.db.get(args.multaId);
    if (!multa || multa.empresaId !== usuario.empresaId) {
      throw new ConvexError("Multa não encontrada.");
    }

    const depois = {
      statusRecurso: args.statusRecurso ?? multa.statusRecurso,
      statusPagamento: args.statusPagamento ?? multa.statusPagamento,
      responsavelFinanceiro:
        args.responsavelFinanceiro ?? multa.responsavelFinanceiro,
    };
    await ctx.db.patch(multa._id, depois);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "multas",
      registroId: multa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        statusRecurso: multa.statusRecurso,
        statusPagamento: multa.statusPagamento,
        responsavelFinanceiro: multa.responsavelFinanceiro,
      },
      depois,
    });
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Leitura
// ─────────────────────────────────────────────────────────────────────────

async function enriquecer(ctx: QueryCtx, multas: Doc<"multas">[], agora: number) {
  return await Promise.all(
    multas.map(async (m) => {
      const [veiculo, sugerido, indicado] = await Promise.all([
        ctx.db.get(m.veiculoId),
        m.motoristaSugeridoId ? ctx.db.get(m.motoristaSugeridoId) : null,
        m.motoristaIndicadoId ? ctx.db.get(m.motoristaIndicadoId) : null,
      ]);
      const { severidade, diasRestantes } = severidadeDoPrazo(
        m.prazoIndicacaoEm,
        agora,
      );
      return {
        ...m,
        placa: veiculo?.placa ?? "—",
        veiculoDescricao: veiculo ? `${veiculo.marca} ${veiculo.modelo}` : "—",
        sugeridoNome: sugerido?.nome,
        indicadoNome: indicado?.nome,
        explicacaoSugestao: explicarSugestao(
          m.origemSugestao ?? "nenhuma",
          sugerido?.nome,
        ),
        severidade,
        diasRestantes,
      };
    }),
  );
}

// `agora` vem do cliente: query não lê relógio, senão a contagem regressiva
// congela no valor do cache.
export const listar = query({
  args: {
    agora: v.number(),
    apenasPendentes: v.optional(v.boolean()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    if (args.apenasPendentes) {
      const pendentes = await ctx.db
        .query("multas")
        .withIndex("by_empresa_indicacao", (q) =>
          q.eq("empresaId", usuario.empresaId).eq("statusIndicacao", "pendente"),
        )
        .collect();
      const enriquecidas = await enriquecer(ctx, pendentes, args.agora);
      // Quem vence primeiro aparece primeiro. É a única ordenação que importa
      // nesta tela.
      return enriquecidas.sort((a, b) => a.prazoIndicacaoEm - b.prazoIndicacaoEm);
    }

    const recentes = await ctx.db
      .query("multas")
      .withIndex("by_empresa_prazo", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 100);
    return await enriquecer(ctx, recentes, args.agora);
  },
});

export const obter = query({
  args: { multaId: v.id("multas"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const multa = await ctx.db.get(args.multaId);
    if (!multa || multa.empresaId !== usuario.empresaId) {
      throw new ConvexError("Multa não encontrada.");
    }
    const [enriquecida] = await enriquecer(ctx, [multa], args.agora);

    // Para o seletor de condutor: quem tem acesso a este veículo.
    const concessoes = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", multa.veiculoId))
      .collect();
    const candidatos = (
      await Promise.all(
        concessoes
          .filter((c) => c.ativo)
          .map(async (c) => await ctx.db.get(c.motoristaId)),
      )
    )
      .filter((m): m is Doc<"motoristas"> => m !== null && m.ativo)
      .map((m) => ({ _id: m._id, nome: m.nome, tipo: m.tipo }));

    return { multa: enriquecida, candidatos };
  },
});

export const porVeiculo = query({
  args: { veiculoId: v.id("veiculos"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const multas = await ctx.db
      .query("multas")
      .withIndex("by_veiculo_cometida", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .take(20);
    return await enriquecer(ctx, multas, args.agora);
  },
});

// A sugestão de condutor está acertando?
//
// `motoristaSugeridoId` (calculado por `sugerirCondutor`, em lib/multas.ts) e
// `motoristaIndicadoId` (só gravado por confirmação explícita do gestor, em
// `indicar`) já são campos de primeira classe na própria multa — não é preciso
// reconstruir isso a partir do JSON solto de `logsAuditoria`, que existe para
// auditoria de "quem fez o quê", não para leitura estruturada.
//
// Só entram na conta as multas onde o sistema de fato sugeriu alguém: sem
// sugestão (origemSugestao "nenhuma" ou "ambigua"), não há acerto nem erro
// para medir — contar como erro puniria o motor por ter sido honesto que não
// sabia.
export const taxaAcertoSugestao = query({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const indicadas = await ctx.db
      .query("multas")
      .withIndex("by_empresa_indicacao", (q) =>
        q.eq("empresaId", usuario.empresaId).eq("statusIndicacao", "indicada"),
      )
      .order("desc")
      .take(args.limite ?? 200);

    const comSugestao = indicadas.filter(
      (m) => m.motoristaSugeridoId !== undefined,
    );
    const acertos = comSugestao.filter(
      (m) => m.motoristaSugeridoId === m.motoristaIndicadoId,
    ).length;

    return {
      total: comSugestao.length,
      acertos,
      taxa: comSugestao.length > 0 ? acertos / comSugestao.length : null,
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Fluxo do motorista — lê só as indicadas a ele, e confirma ciência
// ─────────────────────────────────────────────────────────────────────────

export const minhas = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista, veiculoId } = contexto;

    // Permissão de ver multas é do perfil. Sem ela, a tela nem existe.
    const concessao = await ctx.db
      .query("permissoesVeiculo")
      .withIndex("by_motorista_veiculo", (q) =>
        q.eq("motoristaId", motorista._id).eq("veiculoId", veiculoId),
      )
      .first();
    if (!concessao || !concessao.ativo) return null;
    const perfil = await ctx.db.get(motorista.perfilId);
    const podeVer =
      concessao.excecoes?.podeVerMultas ?? perfil?.podeVerMultas ?? false;
    if (!podeVer) return null;

    const indicadas = await ctx.db
      .query("multas")
      .withIndex("by_motorista_indicado", (q) =>
        q.eq("motoristaIndicadoId", motorista._id),
      )
      .order("desc")
      .take(20);

    return await Promise.all(
      indicadas.map(async (m) => {
        const veiculo = await ctx.db.get(m.veiculoId);
        return {
          _id: m._id,
          autoInfracao: m.autoInfracao,
          descricao: m.descricao,
          local: m.local,
          cometidaEm: m.cometidaEm,
          valor: m.valor,
          pontos: m.pontos,
          gravidade: m.gravidade,
          placa: veiculo?.placa ?? "—",
          responsavelFinanceiro: m.responsavelFinanceiro,
          cienciaConfirmadaEm: m.cienciaConfirmadaEm,
        };
      }),
    );
  },
});

export const confirmarCiencia = mutation({
  args: { token: v.string(), multaId: v.id("multas") },
  handler: async (ctx, args) => {
    const { motorista } = await requireSessaoMotorista(ctx, args.token);
    const multa = await ctx.db.get(args.multaId);
    if (!multa || multa.motoristaIndicadoId !== motorista._id) {
      throw new ConvexError("Esta multa não está indicada a você.");
    }
    if (multa.cienciaConfirmadaEm !== undefined) return;

    const agora = Date.now();
    await ctx.db.patch(multa._id, { cienciaConfirmadaEm: agora });

    await registrarLog(ctx, {
      empresaId: multa.empresaId,
      tabela: "multas",
      registroId: multa._id,
      acao: "alterar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: { cienciaConfirmadaEm: agora, autoInfracao: multa.autoInfracao },
    });
  },
});
