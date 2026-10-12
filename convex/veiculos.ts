import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import {
  entradaDocumentoDoVeiculo,
  registrarDocumentosDoVeiculo,
} from "./documentos";
import { statusOperacional } from "./lib/statusVeiculo";
import { gerarToken } from "./lib/token";

const tipoVeiculo = v.union(
  v.literal("van"),
  v.literal("caminhonete"),
  v.literal("leve"),
  v.literal("caminhao"),
  v.literal("outro"),
);

const combustivel = v.union(
  v.literal("gasolina"),
  v.literal("etanol"),
  v.literal("flex"),
  v.literal("diesel"),
  v.literal("diesel_s10"),
  v.literal("gnv"),
  v.literal("eletrico"),
);

// Normaliza a placa para comparação única por empresa: sem espaço/hífen, maiúscula.
function normalizaPlaca(placa: string): string {
  return placa.replace(/[\s-]/g, "").toUpperCase();
}

export const listar = query({
  args: { incluirInativos: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const todos = await ctx.db
      .query("veiculos")
      .withIndex("by_empresa", (q) => q.eq("empresaId", usuario.empresaId))
      .collect();
    const visiveis = args.incluirInativos
      ? todos
      : todos.filter((veiculo) => veiculo.ativo);
    // A URL assinada é resolvida aqui: a lista mostra a miniatura, e reconhecer
    // o carro pela foto é mais rápido que ler sete placas parecidas.
    return await Promise.all(
      visiveis.map(async (veiculo) => ({
        ...veiculo,
        fotoUrl: veiculo.fotoId ? await ctx.storage.getUrl(veiculo.fotoId) : null,
      })),
    );
  },
});

export const obter = query({
  args: { veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const empresa = await ctx.db.get(veiculo.empresaId);
    return {
      ...veiculo,
      fotoUrl: veiculo.fotoId ? await ctx.storage.getUrl(veiculo.fotoId) : null,
      // A etiqueta do QR sai daqui com a marca da empresa impressa junto.
      empresaNome: empresa?.nome ?? "",
      empresaLogoUrl: empresa?.logoId
        ? await ctx.storage.getUrl(empresa.logoId)
        : null,
    };
  },
});

export const criar = mutation({
  args: {
    placa: v.string(),
    renavam: v.optional(v.string()),
    chassi: v.optional(v.string()),
    tipo: tipoVeiculo,
    marca: v.string(),
    modelo: v.string(),
    ano: v.number(),
    cor: v.optional(v.string()),
    combustivel: combustivel,
    hodometroAtual: v.number(),
    cidadeBase: v.optional(v.string()),
    observacoes: v.optional(v.string()),
    fotoId: v.optional(v.id("_storage")),
    temCamaraFria: v.optional(v.boolean()),
    // CRLV, licenciamento, IPVA e seguro preenchidos no próprio cadastro:
    // nascem na mesma transação do veículo, ou nenhum dos dois nasce.
    documentos: v.optional(v.array(entradaDocumentoDoVeiculo)),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const placa = normalizaPlaca(args.placa);
    if (!placa) {
      throw new ConvexError("Placa é obrigatória.");
    }
    if (args.hodometroAtual < 0) {
      throw new ConvexError("Hodômetro não pode ser negativo.");
    }

    const duplicada = await ctx.db
      .query("veiculos")
      .withIndex("by_empresa_placa", (q) =>
        q.eq("empresaId", usuario.empresaId).eq("placa", placa),
      )
      .first();
    if (duplicada) {
      throw new ConvexError(`Já existe um veículo com a placa ${placa}.`);
    }

    const veiculoId = await ctx.db.insert("veiculos", {
      empresaId: usuario.empresaId,
      placa,
      renavam: args.renavam?.trim() || undefined,
      chassi: args.chassi?.trim() || undefined,
      tipo: args.tipo,
      marca: args.marca.trim(),
      modelo: args.modelo.trim(),
      ano: args.ano,
      cor: args.cor?.trim() || undefined,
      combustivel: args.combustivel,
      hodometroAtual: args.hodometroAtual,
      cidadeBase: args.cidadeBase?.trim() || undefined,
      status: "disponivel",
      tokenAcesso: gerarToken(),
      ativo: true,
      observacoes: args.observacoes?.trim() || undefined,
      fotoId: args.fotoId,
      temCamaraFria: args.temCamaraFria || undefined,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { placa, marca: args.marca, modelo: args.modelo },
    });

    await registrarDocumentosDoVeiculo(
      ctx,
      usuario,
      veiculoId,
      args.documentos ?? [],
    );

    return { veiculoId };
  },
});

export const atualizar = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    renavam: v.optional(v.string()),
    chassi: v.optional(v.string()),
    tipo: tipoVeiculo,
    marca: v.string(),
    modelo: v.string(),
    ano: v.number(),
    cor: v.optional(v.string()),
    combustivel: combustivel,
    cidadeBase: v.optional(v.string()),
    observacoes: v.optional(v.string()),
    // `null` remove a foto; ausente mantém a que está lá.
    fotoId: v.optional(v.union(v.id("_storage"), v.null())),
    temCamaraFria: v.optional(v.boolean()),
    // CRLV, licenciamento, IPVA e seguro preenchidos no próprio cadastro:
    // nascem na mesma transação do veículo, ou nenhum dos dois nasce.
    documentos: v.optional(v.array(entradaDocumentoDoVeiculo)),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    // Placa, hodômetro, status e tokenAcesso NÃO se editam por aqui:
    // placa é chave, hodômetro tem mutation de ajuste própria (só admin, com
    // motivo), status é movido pela operação, e o token tem rotação dedicada.
    const antes = {
      tipo: veiculo.tipo,
      marca: veiculo.marca,
      modelo: veiculo.modelo,
      ano: veiculo.ano,
      combustivel: veiculo.combustivel,
      temCamaraFria: veiculo.temCamaraFria ?? false,
    };
    await ctx.db.patch(veiculo._id, {
      renavam: args.renavam?.trim() || undefined,
      chassi: args.chassi?.trim() || undefined,
      tipo: args.tipo,
      marca: args.marca.trim(),
      modelo: args.modelo.trim(),
      ano: args.ano,
      cor: args.cor?.trim() || undefined,
      combustivel: args.combustivel,
      cidadeBase: args.cidadeBase?.trim() || undefined,
      observacoes: args.observacoes?.trim() || undefined,
      // Ausente mantém; `null` remove. Sem essa distinção, salvar o cadastro
      // sem tocar na foto apagaria a foto.
      fotoId: args.fotoId === undefined ? veiculo.fotoId : (args.fotoId ?? undefined),
      // Ausente mantém, como a foto: um cliente antigo que não manda o campo
      // não desliga a câmara fria de ninguém.
      temCamaraFria:
        args.temCamaraFria === undefined
          ? veiculo.temCamaraFria
          : args.temCamaraFria || undefined,
    });
    // Trocar a imagem não deixa a antiga ocupando storage para sempre.
    if (
      args.fotoId !== undefined &&
      veiculo.fotoId &&
      veiculo.fotoId !== args.fotoId
    ) {
      await ctx.storage.delete(veiculo.fotoId);
    }
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes,
      depois: {
        tipo: args.tipo,
        marca: args.marca,
        modelo: args.modelo,
        ano: args.ano,
        combustivel: args.combustivel,
        temCamaraFria: args.temCamaraFria ?? antes.temCamaraFria,
      },
    });

    await registrarDocumentosDoVeiculo(
      ctx,
      usuario,
      veiculo._id,
      args.documentos ?? [],
    );
  },
});

// Rotaciona o token do QR — se o adesivo vazar ou o veículo trocar de dono,
// o link antigo para de abrir a tela de autenticação.
export const rotacionarToken = mutation({
  args: { veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const novoToken = gerarToken();
    await ctx.db.patch(veiculo._id, {
      tokenAcesso: novoToken,
      tokenAcessoRotacionadoEm: Date.now(),
    });
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: { tokenAcessoRotacionado: true },
    });
    return { tokenAcesso: novoToken };
  },
});

export const definirAtivo = mutation({
  args: { veiculoId: v.id("veiculos"), ativo: v.boolean() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    // Reativar recalcula o status a partir dos fatos. Restaurar o status
    // guardado devolvia o veículo como "inativo" — que é exatamente o valor
    // gravado ao inativar, e o que se queria descartar. Ele voltava operável e
    // aparecendo "Inativo" no painel até alguém abrir e fechar uma saída.
    await ctx.db.patch(veiculo._id, {
      ativo: args.ativo,
      status: args.ativo ? await statusOperacional(ctx, veiculo) : "inativo",
    });
    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: args.ativo ? "alterar" : "inativar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { ativo: veiculo.ativo },
      depois: { ativo: args.ativo },
    });
  },
});
