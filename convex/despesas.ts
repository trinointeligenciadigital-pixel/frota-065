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
import { movimentacaoAbertaDoMotorista } from "./lib/movimentacao";

// Despesa de viagem — pedágio, almoço, hotel, estacionamento, lavagem.
//
// O campo que carrega o sistema aqui é `responsavelFinanceiro` (transplante
// v1.0): sem ele o painel soma pedágio pago pelo comodatário junto com o custo
// da empresa e o número mente. Ele mora no LANÇAMENTO, não no contrato, porque
// o combinado muda com o tempo e o histórico não pode mudar junto.

const categoria = v.union(
  v.literal("pedagio"),
  v.literal("alimentacao"),
  v.literal("hospedagem"),
  v.literal("estacionamento"),
  v.literal("lavagem"),
  v.literal("outro"),
);

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

// R$ 1.000.000,00 em centavos. Não é regra de negócio — é a barreira contra o
// dedo que erra a vírgula e lança um pedágio de cem mil reais.
const TETO_CENTAVOS = 100_000_000;

function validarValor(centavos: number): void {
  if (!Number.isInteger(centavos) || centavos <= 0) {
    throw new ConvexError("Informe um valor maior que zero.");
  }
  if (centavos > TETO_CENTAVOS) {
    throw new ConvexError(
      "Valor acima do limite aceito. Confira se a vírgula está no lugar certo.",
    );
  }
}

// "Outro" sem descrição é linha que ninguém consegue conferir depois.
function validarDescricao(
  cat: Doc<"despesasViagem">["categoria"],
  descricao: string | undefined,
): string | undefined {
  const texto = descricao?.trim() || undefined;
  if (cat === "outro" && !texto) {
    throw new ConvexError("Descreva a despesa quando a categoria for Outro.");
  }
  return texto;
}

// ─────────────────────────────────────────────────────────────────────────
// Fluxo do motorista — veiculoId SEMPRE da sessão, nunca do cliente (regra 4)
// ─────────────────────────────────────────────────────────────────────────

// A despesa se pendura numa movimentação aberta do próprio motorista. Lançar
// despesa solta, sem viagem, deixaria o custo sem placa e sem km — e é
// justamente o cruzamento com a movimentação que responde "gastou nessa
// viagem?" quando o acerto chega.
//
// Quem responde "qual é a minha aberta" é `lib/movimentacao`, pelo conjunto das
// abertas da empresa: pelo índice do motorista, esta leitura crescia com o
// histórico dele e a tela do painel a executa a cada abertura.

export const registrar = mutation({
  args: {
    token: v.string(),
    categoria,
    valor: v.number(), // centavos
    descricao: v.optional(v.string()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    comprovanteId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(ctx, motorista._id, veiculoId, "podeLancarDespesa");

    validarValor(args.valor);
    const descricao = validarDescricao(args.categoria, args.descricao);

    const aberta = await movimentacaoAbertaDoMotorista(
      ctx,
      motorista.empresaId,
      motorista._id,
    );
    if (!aberta) {
      throw new ConvexError(
        "Você não tem saída aberta. Registre a saída antes de lançar despesa.",
      );
    }
    // A sessão é de outro veículo: o QR lido não é o do carro em que a viagem
    // está aberta. Amarrar a despesa assim mesmo colocaria o custo na placa
    // errada.
    if (aberta.veiculoId !== veiculoId) {
      throw new ConvexError(
        "Sua saída aberta é de outro veículo. Entre pelo QR do veículo da viagem.",
      );
    }

    // Regra 6a — a hora é do servidor.
    const agora = Date.now();
    const despesaId = await ctx.db.insert("despesasViagem", {
      empresaId: aberta.empresaId,
      movimentacaoId: aberta._id,
      veiculoId: aberta.veiculoId,
      motoristaId: motorista._id,
      categoria: args.categoria,
      descricao,
      valor: args.valor,
      dataEm: agora,
      // Quem lança de dentro da viagem só declara duas coisas: a empresa
      // reembolsa, ou o gasto é dele. "comodatario" é classificação de
      // contrato — decisão do gestor, não do celular na estrada.
      responsavelFinanceiro:
        args.responsavelFinanceiro === "motorista" ? "motorista" : "empresa",
      comprovanteId: args.comprovanteId,
      registradoPor: motorista._id,
    });

    await registrarLog(ctx, {
      empresaId: aberta.empresaId,
      tabela: "despesasViagem",
      registroId: despesaId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        movimentacaoId: aberta._id,
        categoria: args.categoria,
        valor: args.valor,
        dataEm: agora,
      },
    });

    return { despesaId };
  },
});

// As despesas da viagem aberta do próprio motorista. Ele precisa ver o que já
// lançou — senão lança o mesmo pedágio duas vezes achando que o primeiro falhou.
export const daMinhaViagem = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista, veiculoId } = contexto;

    const aberta = await movimentacaoAbertaDoMotorista(
      ctx,
      motorista.empresaId,
      motorista._id,
    );
    if (!aberta || aberta.veiculoId !== veiculoId) return null;

    const despesas = await ctx.db
      .query("despesasViagem")
      .withIndex("by_movimentacao", (q) => q.eq("movimentacaoId", aberta._id))
      .collect();

    return {
      movimentacaoId: aberta._id,
      itens: despesas
        .map((d) => ({
          _id: d._id,
          categoria: d.categoria,
          descricao: d.descricao,
          valor: d.valor,
          dataEm: d.dataEm,
          responsavelFinanceiro: d.responsavelFinanceiro,
          temComprovante: d.comprovanteId !== undefined,
        }))
        .sort((a, b) => b.dataEm - a.dataEm),
      total: despesas.reduce((soma, d) => soma + d.valor, 0),
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Painel do gestor
// ─────────────────────────────────────────────────────────────────────────

// Soma separada por responsável. Somar tudo junto é bug de negócio, não de UI:
// o que a empresa gastou é só a fatia "empresa".
function somarPorResponsavel(despesas: Doc<"despesasViagem">[]) {
  const totais = { empresa: 0, comodatario: 0, motorista: 0 };
  for (const d of despesas) {
    totais[d.responsavelFinanceiro] += d.valor;
  }
  return totais;
}

async function enriquecer(ctx: QueryCtx, despesas: Doc<"despesasViagem">[]) {
  return await Promise.all(
    despesas.map(async (d) => {
      const [veiculo, motorista, movimentacao] = await Promise.all([
        ctx.db.get(d.veiculoId),
        ctx.db.get(d.motoristaId),
        ctx.db.get(d.movimentacaoId),
      ]);
      return {
        ...d,
        placa: veiculo?.placa ?? "—",
        motoristaNome: motorista?.nome ?? "—",
        destino: movimentacao?.destino ?? "—",
        tipoUso: movimentacao?.tipoUso,
      };
    }),
  );
}

export const porMovimentacao = query({
  args: { movimentacaoId: v.id("movimentacoes") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const movimentacao = await ctx.db.get(args.movimentacaoId);
    if (!movimentacao || movimentacao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Movimentação não encontrada.");
    }
    const despesas = await ctx.db
      .query("despesasViagem")
      .withIndex("by_movimentacao", (q) =>
        q.eq("movimentacaoId", args.movimentacaoId),
      )
      .collect();

    const itens = await Promise.all(
      despesas
        .sort((a, b) => b.dataEm - a.dataEm)
        .map(async (d) => ({
          ...d,
          motoristaNome: (await ctx.db.get(d.motoristaId))?.nome ?? "—",
        })),
    );

    return { itens, totais: somarPorResponsavel(despesas) };
  },
});

export const listar = query({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const recentes = await ctx.db
      .query("despesasViagem")
      .withIndex("by_empresa_data", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 50);

    return {
      itens: await enriquecer(ctx, recentes),
      totais: somarPorResponsavel(recentes),
    };
  },
});

// Lançamento pelo gestor: comprovante que chegou depois, no papel. Aqui a data
// vem do cliente porque o gasto é antigo — e a diferença entre `dataEm` (quando
// gastou) e `_creationTime` (quando digitou) fica visível no próprio registro.
export const registrarPeloGestor = mutation({
  args: {
    movimentacaoId: v.id("movimentacoes"),
    categoria,
    valor: v.number(),
    descricao: v.optional(v.string()),
    dataEm: v.optional(v.number()),
    responsavelFinanceiro,
    comprovanteId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const movimentacao = await ctx.db.get(args.movimentacaoId);
    if (!movimentacao || movimentacao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Movimentação não encontrada.");
    }

    validarValor(args.valor);
    const descricao = validarDescricao(args.categoria, args.descricao);

    const agora = Date.now();
    const dataEm = args.dataEm ?? agora;
    if (dataEm > agora + 24 * 60 * 60 * 1000) {
      throw new ConvexError("A data da despesa não pode estar no futuro.");
    }

    const despesaId = await ctx.db.insert("despesasViagem", {
      empresaId: usuario.empresaId,
      movimentacaoId: movimentacao._id,
      veiculoId: movimentacao.veiculoId,
      motoristaId: movimentacao.motoristaId,
      categoria: args.categoria,
      descricao,
      valor: args.valor,
      dataEm,
      responsavelFinanceiro: args.responsavelFinanceiro,
      comprovanteId: args.comprovanteId,
      registradoPor: usuario.clerkId,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "despesasViagem",
      registroId: despesaId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        movimentacaoId: movimentacao._id,
        categoria: args.categoria,
        valor: args.valor,
        dataEm,
        responsavelFinanceiro: args.responsavelFinanceiro,
      },
    });

    return { despesaId };
  },
});

// Reclassificar é a correção que mais acontece: o motorista lança tudo como
// "empresa" e o gestor acerta o que era do comodatário. O log guarda o antes,
// porque mudar quem paga é mudar quanto alguém deve.
export const reclassificar = mutation({
  args: {
    despesaId: v.id("despesasViagem"),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    categoria: v.optional(categoria),
    valor: v.optional(v.number()),
    descricao: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const despesa = await ctx.db.get(args.despesaId);
    if (!despesa || despesa.empresaId !== usuario.empresaId) {
      throw new ConvexError("Despesa não encontrada.");
    }

    if (args.valor !== undefined) validarValor(args.valor);
    const categoriaFinal = args.categoria ?? despesa.categoria;
    const descricao =
      args.descricao !== undefined
        ? validarDescricao(categoriaFinal, args.descricao)
        : validarDescricao(categoriaFinal, despesa.descricao);

    const depois = {
      categoria: categoriaFinal,
      valor: args.valor ?? despesa.valor,
      responsavelFinanceiro:
        args.responsavelFinanceiro ?? despesa.responsavelFinanceiro,
      descricao,
    };

    await ctx.db.patch(despesa._id, depois);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "despesasViagem",
      registroId: despesa._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        categoria: despesa.categoria,
        valor: despesa.valor,
        responsavelFinanceiro: despesa.responsavelFinanceiro,
        descricao: despesa.descricao,
      },
      depois,
    });
  },
});

// Só admin, com motivo. Lançamento duplicado acontece (sinal ruim, botão
// apertado duas vezes) e corrigir valor não resolve duplicata. O log guarda o
// registro inteiro antes de sumir — é o que sobra dele.
export const remover = mutation({
  args: { despesaId: v.id("despesasViagem"), motivo: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const despesa = await ctx.db.get(args.despesaId);
    if (!despesa || despesa.empresaId !== admin.empresaId) {
      throw new ConvexError("Despesa não encontrada.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError("Descreva o motivo da exclusão.");
    }

    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "despesasViagem",
      registroId: despesa._id,
      acao: "inativar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: {
        movimentacaoId: despesa.movimentacaoId,
        categoria: despesa.categoria,
        valor: despesa.valor,
        dataEm: despesa.dataEm,
        responsavelFinanceiro: despesa.responsavelFinanceiro,
        registradoPor: despesa.registradoPor,
      },
      depois: { removida: true, motivo },
    });

    await ctx.db.delete(despesa._id);
  },
});
