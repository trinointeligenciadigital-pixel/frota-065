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
import { avancarHodometro } from "./lib/hodometro";
import { bloqueiosDaAcao, exigirAcaoLiberada } from "./lib/acoesDoMotorista";
import { gravarChecklist, preenchimentoChecklist } from "./lib/checklist";
import {
  movimentacaoAbertaDoMotorista,
  movimentacaoAbertaDoVeiculo,
} from "./lib/movimentacao";

const nivelCombustivel = v.union(
  v.literal("reserva"),
  v.literal("1/4"),
  v.literal("1/2"),
  v.literal("3/4"),
  v.literal("cheio"),
);

const tipoUso = v.union(v.literal("interno"), v.literal("viagem"));

// ─────────────────────────────────────────────────────────────────────────
// Fluxo do motorista — veiculoId SEMPRE da sessão, nunca do cliente (regra 4)
// ─────────────────────────────────────────────────────────────────────────

export const abrir = mutation({
  args: {
    token: v.string(),
    tipoUso,
    destino: v.string(),
    cidadeDestino: v.optional(v.string()),
    retornoPrevistoEm: v.optional(v.number()),
    hodometroSaida: v.number(),
    combustivelSaida: v.optional(nivelCombustivel),
    fotoPainelSaidaId: v.optional(v.id("_storage")),
    observacoesSaida: v.optional(v.string()),
    // O checklist de saída, preenchido ANTES e guardado no aparelho até aqui.
    // Chega junto com o pedido de saída e é gravado na mesma transação: se a
    // saída for recusada por qualquer motivo (comodato, oficina, hodômetro,
    // destino em branco, outra saída aberta), o checklist também não existe.
    // Antes ele era gravado primeiro e a saída recusada depois — sobrava no
    // banco o checklist "Saída" de uma saída que nunca aconteceu.
    checklist: v.optional(preenchimentoChecklist),
    // Legado: checklist já gravado por uma versão antiga da tela. Só é
    // vinculado se for válido; novos pedidos mandam `checklist`.
    checklistId: v.optional(v.id("checklists")),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    // Saída interna e viagem longa são permissões distintas: quem roda na
    // cidade não abre viagem de três dias por engano.
    await requirePermissao(
      ctx,
      motorista._id,
      veiculoId,
      args.tipoUso === "viagem" ? "podeAbrirViagem" : "podeIniciarSaida",
    );

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo || !veiculo.ativo) {
      throw new ConvexError("Veículo indisponível.");
    }

    // A mesma função que a tela usa para desabilitar o botão (ver
    // lib/acoesDoMotorista.ts): manutenção, comodato e — quando a chave estiver
    // ligada — CNH vencida. Recusa com TODOS os motivos, um por linha.
    exigirAcaoLiberada(
      "saida",
      await bloqueiosDaAcao(ctx, "saida", {
        motorista,
        veiculo,
        agora: Date.now(),
      }),
    );

    const destino = args.destino.trim();
    if (!destino) {
      throw new ConvexError("Informe o destino.");
    }

    const jaAberta = await movimentacaoAbertaDoVeiculo(
      ctx,
      veiculo.empresaId,
      veiculoId,
    );
    if (jaAberta) {
      const mesmoMotorista = jaAberta.motoristaId === motorista._id;
      throw new ConvexError(
        mesmoMotorista
          ? "Você já tem uma saída aberta neste veículo. Finalize o retorno antes de abrir outra."
          : "Já existe uma saída aberta neste veículo por outro motorista. Se ela foi esquecida, o admin pode encerrá-la.",
      );
    }

    // Um motorista não dirige dois veículos ao mesmo tempo. Sem esta checagem,
    // a sugestão de condutor da multa acha duas movimentações cobrindo o mesmo
    // instante e devolve "ambigua" — perdendo justamente a resposta.
    const outraAberta = await movimentacaoAbertaDoMotorista(
      ctx,
      veiculo.empresaId,
      motorista._id,
    );
    if (outraAberta) {
      const outroVeiculo = await ctx.db.get(outraAberta.veiculoId);
      throw new ConvexError(
        `Você já está com o veículo ${outroVeiculo?.placa ?? "—"} em uso. Finalize aquele retorno primeiro.`,
      );
    }

    // O checklist de saída só pode vir de quem pode preenchê-lo: a permissão de
    // sair não implica a de preencher checklist.
    if (args.checklist) {
      await requirePermissao(
        ctx,
        motorista._id,
        veiculoId,
        "podePreencherChecklist",
      );
    }

    const hodometroAntes = veiculo.hodometroAtual;
    await avancarHodometro(ctx, veiculo, args.hodometroSaida, "hodômetro de saída");

    // Regra 6a — a hora é do servidor. iniciadaEm alimenta a identificação do
    // condutor na multa; relógio de celular errado muda quem responde.
    const agora = Date.now();
    const movimentacaoId = await ctx.db.insert("movimentacoes", {
      empresaId: veiculo.empresaId,
      veiculoId,
      motoristaId: motorista._id,
      tipoUso: args.tipoUso,
      status: "aberta",
      destino,
      cidadeDestino: args.cidadeDestino?.trim() || undefined,
      iniciadaEm: agora,
      retornoPrevistoEm: args.retornoPrevistoEm,
      hodometroSaida: args.hodometroSaida,
      combustivelSaida: args.combustivelSaida,
      fotoPainelSaidaId: args.fotoPainelSaidaId,
      observacoesSaida: args.observacoesSaida?.trim() || undefined,
    });

    await ctx.db.patch(veiculo._id, {
      status: args.tipoUso === "viagem" ? "em_viagem" : "em_uso",
    });

    // Mesma transação da saída: qualquer erro daqui para cima desfaz tudo.
    if (args.checklist) {
      await gravarChecklist(ctx, {
        motorista,
        veiculo,
        tipo: "saida",
        movimentacaoId,
        hodometro: args.checklist.hodometro,
        nivelCombustivel: args.checklist.nivelCombustivel,
        itens: args.checklist.itens,
        fotos: args.checklist.fotos,
        // O checklist foi preenchido antes e o veículo acabou de avançar para
        // o hodômetro da saída: confere contra o de ANTES.
        hodometroMinimo: hodometroAntes,
      });
    }

    // Vínculo best-effort (legado): um checklist inválido (outro veículo, já
    // vinculado, tipo errado) não pode travar a saída em si — só deixa de
    // amarrar.
    if (args.checklistId) {
      const checklist = await ctx.db.get(args.checklistId);
      if (
        checklist &&
        checklist.veiculoId === veiculoId &&
        checklist.tipo === "saida" &&
        checklist.movimentacaoId === undefined
      ) {
        await ctx.db.patch(args.checklistId, { movimentacaoId });
      }
    }

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "movimentacoes",
      registroId: movimentacaoId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        placa: veiculo.placa,
        tipoUso: args.tipoUso,
        destino,
        hodometroSaida: args.hodometroSaida,
        iniciadaEm: agora,
      },
    });

    // `iniciadaEm` volta para a tela mostrar o comprovante com a hora que o
    // SERVIDOR carimbou (o relógio do celular pode estar errado).
    return { movimentacaoId, iniciadaEm: agora };
  },
});

export const encerrar = mutation({
  args: {
    token: v.string(),
    hodometroRetorno: v.number(),
    combustivelRetorno: v.optional(nivelCombustivel),
    fotoPainelRetornoId: v.optional(v.id("_storage")),
    observacoesRetorno: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(ctx, motorista._id, veiculoId, "podeFinalizarRetorno");

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const aberta = await movimentacaoAbertaDoVeiculo(
      ctx,
      veiculo.empresaId,
      veiculoId,
    );
    if (!aberta) {
      throw new ConvexError("Não há saída aberta neste veículo.");
    }
    // Quem abriu é quem fecha. Retorno lançado por terceiro apagaria o rastro
    // de quem estava dirigindo — e é esse rastro que responde pela multa.
    if (aberta.motoristaId !== motorista._id) {
      throw new ConvexError(
        "Esta saída foi aberta por outro motorista. Só o admin pode encerrá-la.",
      );
    }

    if (args.hodometroRetorno < aberta.hodometroSaida) {
      throw new ConvexError(
        `O hodômetro de retorno (${args.hodometroRetorno.toLocaleString("pt-BR")} km) é menor que o da saída (${aberta.hodometroSaida.toLocaleString("pt-BR")} km).`,
      );
    }
    await avancarHodometro(
      ctx,
      veiculo,
      args.hodometroRetorno,
      "hodômetro de retorno",
    );

    const agora = Date.now();
    await ctx.db.patch(aberta._id, {
      status: "encerrada",
      encerradaEm: agora,
      hodometroRetorno: args.hodometroRetorno,
      combustivelRetorno: args.combustivelRetorno,
      fotoPainelRetornoId: args.fotoPainelRetornoId,
      observacoesRetorno: args.observacoesRetorno?.trim() || undefined,
    });
    await ctx.db.patch(veiculo._id, { status: "disponivel" });

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "movimentacoes",
      registroId: aberta._id,
      acao: "alterar",
      autorTipo: "motorista",
      autorId: motorista._id,
      antes: { status: "aberta", encerradaEm: undefined },
      depois: {
        status: "encerrada",
        encerradaEm: agora,
        hodometroRetorno: args.hodometroRetorno,
        kmPercorridos: args.hodometroRetorno - aberta.hodometroSaida,
      },
    });

    return {
      kmPercorridos: args.hodometroRetorno - aberta.hodometroSaida,
      // A hora que o servidor carimbou, para o comprovante na tela.
      encerradaEm: agora,
    };
  },
});

// @deprecated — só para o app já instalado. O painel do motorista é um PWA com
// cache: quem ainda roda a versão anterior chama ESTA função, e removê-la antes
// de todos atualizarem derrubaria o painel deles. É derivada da MESMA regra
// (acoesMotorista.bloqueios → saida), não uma segunda cópia; devolve o primeiro
// motivo ou null, como antes. Remover alguns dias depois do deploy do frontend.
export const bloqueioDeSaidaDaSessao = query({
  args: { token: v.string(), agora: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const veiculo = await ctx.db.get(contexto.veiculoId);
    if (!veiculo) return null;
    const bloqueios = await bloqueiosDaAcao(ctx, "saida", {
      motorista: contexto.motorista,
      veiculo,
      agora: args.agora,
    });
    return bloqueios[0] ?? null;
  },
});

// A movimentação aberta do veículo da sessão — é o que decide se o painel do
// motorista mostra "Iniciar saída" ou "Finalizar retorno".
export const minhaAberta = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista, veiculoId } = contexto;
    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) return null;

    const aberta = await movimentacaoAbertaDoVeiculo(
      ctx,
      veiculo.empresaId,
      veiculoId,
    );
    if (!aberta) return null;

    return {
      _id: aberta._id,
      tipoUso: aberta.tipoUso,
      destino: aberta.destino,
      cidadeDestino: aberta.cidadeDestino,
      iniciadaEm: aberta.iniciadaEm,
      retornoPrevistoEm: aberta.retornoPrevistoEm,
      hodometroSaida: aberta.hodometroSaida,
      combustivelSaida: aberta.combustivelSaida,
      observacoesSaida: aberta.observacoesSaida,
      // Aberta por outra pessoa: o painel precisa dizer isso, não sumir com o
      // botão sem explicação.
      minha: aberta.motoristaId === motorista._id,
    };
  },
});

// O que o motorista fez — não o que ele deve.
//
// O painel dele era só cobrança: obrigação pendente e uma lista do que ainda não
// existe. O risco número um do projeto é o revendedor não adotar, e ninguém
// adota uma ferramenta que só pede. Isto devolve o trabalho dele em números que
// são dele: quantas saídas, quantos km, para onde.
//
// `desdeEm` vem do cliente de propósito: query não lê relógio (o resultado
// ficaria preso em cache com a data de ontem).
export const meuResumo = query({
  args: { token: v.string(), desdeEm: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { motorista } = contexto;

    const minhas = await ctx.db
      .query("movimentacoes")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
      .order("desc")
      .take(50);

    const noPeriodo = minhas.filter((m) => m.iniciadaEm >= args.desdeEm);
    const kmNoPeriodo = noPeriodo.reduce(
      (soma, m) =>
        m.hodometroRetorno !== undefined
          ? soma + (m.hodometroRetorno - m.hodometroSaida)
          : soma,
      0,
    );

    const ultimas = await Promise.all(
      minhas.slice(0, 3).map(async (m) => {
        const veiculo = await ctx.db.get(m.veiculoId);
        return {
          _id: m._id,
          destino: m.destino,
          tipoUso: m.tipoUso,
          iniciadaEm: m.iniciadaEm,
          encerradaEm: m.encerradaEm,
          placa: veiculo?.placa ?? "—",
          km:
            m.hodometroRetorno !== undefined
              ? m.hodometroRetorno - m.hodometroSaida
              : undefined,
        };
      }),
    );

    return {
      saidasNoPeriodo: noPeriodo.length,
      kmNoPeriodo,
      totalRegistrado: minhas.length,
      ultimas,
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Painel do gestor
// ─────────────────────────────────────────────────────────────────────────

async function enriquecer(
  ctx: QueryCtx,
  movimentacoes: Doc<"movimentacoes">[],
) {
  return await Promise.all(
    movimentacoes.map(async (m) => {
      const [veiculo, motorista] = await Promise.all([
        ctx.db.get(m.veiculoId),
        ctx.db.get(m.motoristaId),
      ]);
      return {
        ...m,
        placa: veiculo?.placa ?? "—",
        veiculoDescricao: veiculo ? `${veiculo.marca} ${veiculo.modelo}` : "—",
        motoristaNome: motorista?.nome ?? "—",
        kmPercorridos:
          m.hodometroRetorno !== undefined
            ? m.hodometroRetorno - m.hodometroSaida
            : undefined,
      };
    }),
  );
}

export const listar = query({
  args: {
    apenasAbertas: v.optional(v.boolean()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    if (args.apenasAbertas) {
      const abertas = await ctx.db
        .query("movimentacoes")
        .withIndex("by_empresa_status", (q) =>
          q.eq("empresaId", usuario.empresaId).eq("status", "aberta"),
        )
        .collect();
      return await enriquecer(ctx, abertas);
    }
    const recentes = await ctx.db
      .query("movimentacoes")
      .withIndex("by_empresa_inicio", (q) =>
        q.eq("empresaId", usuario.empresaId),
      )
      .order("desc")
      .take(args.limite ?? 50);
    return await enriquecer(ctx, recentes);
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
    const historico = await ctx.db
      .query("movimentacoes")
      .withIndex("by_veiculo_inicio", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .take(args.limite ?? 10);
    return await enriquecer(ctx, historico);
  },
});

// Encerramento administrativo de movimentação esquecida (v1.1). Só admin, com
// motivo obrigatório: é uma alteração de fato operacional feita por quem não
// estava lá, e a única defesa contra ela virar hábito é o log com justificativa.
export const encerrarPeloAdmin = mutation({
  args: {
    movimentacaoId: v.id("movimentacoes"),
    motivo: v.string(),
    hodometroRetorno: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const movimentacao = await ctx.db.get(args.movimentacaoId);
    if (!movimentacao || movimentacao.empresaId !== admin.empresaId) {
      throw new ConvexError("Movimentação não encontrada.");
    }
    if (movimentacao.status !== "aberta") {
      throw new ConvexError("Esta movimentação já está encerrada.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError(
        "Descreva o motivo do encerramento administrativo.",
      );
    }

    const veiculo = await ctx.db.get(movimentacao.veiculoId);
    if (!veiculo) {
      throw new ConvexError("Veículo não encontrado.");
    }

    // O hodômetro é opcional aqui: o admin frequentemente não sabe o número.
    // Encerrar sem ele é melhor que inventar um — e o campo fica vazio, o que
    // é a informação honesta.
    if (args.hodometroRetorno !== undefined) {
      if (args.hodometroRetorno < movimentacao.hodometroSaida) {
        throw new ConvexError(
          `O hodômetro informado é menor que o da saída (${movimentacao.hodometroSaida.toLocaleString("pt-BR")} km).`,
        );
      }
      await avancarHodometro(ctx, veiculo, args.hodometroRetorno);
    }

    const agora = Date.now();
    await ctx.db.patch(movimentacao._id, {
      status: "encerrada_pelo_admin",
      encerradaEm: agora,
      hodometroRetorno: args.hodometroRetorno,
      encerradaPeloAdminPor: admin.clerkId,
      motivoEncerramentoAdmin: motivo,
    });
    await ctx.db.patch(veiculo._id, { status: "disponivel" });

    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "movimentacoes",
      registroId: movimentacao._id,
      acao: "encerrar_admin",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: {
        status: "aberta",
        iniciadaEm: movimentacao.iniciadaEm,
        hodometroSaida: movimentacao.hodometroSaida,
      },
      depois: {
        status: "encerrada_pelo_admin",
        encerradaEm: agora,
        hodometroRetorno: args.hodometroRetorno,
        motivo,
      },
    });
  },
});

// Ajuste de hodômetro do veículo — só admin, motivo obrigatório (regra 6).
// Sem esta porta, o primeiro erro de digitação trava o veículo para sempre:
// todo lançamento seguinte seria menor que o atual e seria rejeitado.
export const ajustarHodometro = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    hodometroAtual: v.number(),
    motivo: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== admin.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError(
        "Descreva o motivo do ajuste (erro de digitação, troca de painel, etc.).",
      );
    }
    if (!Number.isInteger(args.hodometroAtual) || args.hodometroAtual < 0) {
      throw new ConvexError("Informe o hodômetro em quilômetros inteiros.");
    }

    const antes = veiculo.hodometroAtual;
    await ctx.db.patch(veiculo._id, { hodometroAtual: args.hodometroAtual });

    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: { hodometroAtual: antes },
      depois: {
        hodometroAtual: args.hodometroAtual,
        motivo,
        diferenca: args.hodometroAtual - antes,
      },
    });
  },
});
