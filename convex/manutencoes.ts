import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  requirePermissao,
  requireRole,
  requireSessaoMotorista,
} from "./lib/auth";
import { registrarLog } from "./lib/auditoria";
import { bloqueiosDaAcao, exigirAcaoLiberada } from "./lib/acoesDoMotorista";
import { contratoAtivoDoVeiculo, contratoCobrindo } from "./lib/comodato";
import { avancarHodometro } from "./lib/hodometro";
import { movimentacaoAbertaDoVeiculo } from "./lib/movimentacao";
import { statusOperacional } from "./lib/statusVeiculo";
import {
  DIA,
  calcularProximas,
  descreverSituacao,
  situacaoDoPlano,
  urgencia,
} from "./lib/manutencao";

// Manutenção — preventiva e corretiva.
//
// Três decisões desenham este módulo:
//
// 1. O plano preventivo é do VEÍCULO, não do contrato. O óleo vence pelo uso do
//    motor; quem estava dirigindo naquele mês não muda o intervalo. Trocar de
//    comodatário não zera a conta.
//
// 2. A comprovação (transplante v1.0, regra 7). Sob comodato o revendedor paga
//    a manutenção — mas o ativo é da empresa. Se ele trocou o óleo com um óleo
//    qualquer, o prejuízo volta para o dono do veículo, um ano depois, em forma
//    de motor. Por isso o lançamento de quem não é a empresa nasce `pendente` e
//    só um usuário do painel comprova. O motorista nunca aprova a própria.
//
// 3. `responsavelFinanceiro` vem do contrato que cobria a DATA do serviço, não
//    do contrato de hoje. Nota de oficina chega semanas depois, às vezes com o
//    comodato já encerrado — e somar aquele valor no custo da empresa é bug de
//    negócio, não de UI.

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

const tipoManutencao = v.union(
  v.literal("preventiva"),
  v.literal("corretiva"),
);

// R$ 1.000.000,00 em centavos, a mesma barreira das despesas e do
// abastecimento: não é regra de negócio, é o dedo que erra a vírgula.
const TETO_CENTAVOS = 100_000_000;

// Nenhum plano desta frota tem intervalo de 500.000 km. O teto pega o zero a
// mais, que passaria despercebido por anos — o plano simplesmente nunca
// avisaria.
const INTERVALO_KM_MAXIMO = 200_000;
const INTERVALO_DIAS_MAXIMO = 3650;

function validarValor(centavos: number): void {
  if (!Number.isInteger(centavos) || centavos <= 0) {
    throw new ConvexError("Informe o valor pago, maior que zero.");
  }
  if (centavos > TETO_CENTAVOS) {
    throw new ConvexError(
      "Valor acima do limite aceito. Confira se a vírgula está no lugar certo.",
    );
  }
}

function validarIntervalos(intervaloKm?: number, intervaloDias?: number): void {
  if (intervaloKm === undefined && intervaloDias === undefined) {
    throw new ConvexError(
      "Informe pelo menos um intervalo: a cada quantos km, a cada quantos dias, ou os dois.",
    );
  }
  if (intervaloKm !== undefined) {
    if (!Number.isInteger(intervaloKm) || intervaloKm <= 0) {
      throw new ConvexError("O intervalo em km precisa ser um número inteiro maior que zero.");
    }
    if (intervaloKm > INTERVALO_KM_MAXIMO) {
      throw new ConvexError(
        `Intervalo de ${intervaloKm.toLocaleString("pt-BR")} km. Confira o número — sobrou um zero.`,
      );
    }
  }
  if (intervaloDias !== undefined) {
    if (!Number.isInteger(intervaloDias) || intervaloDias <= 0) {
      throw new ConvexError("O intervalo em dias precisa ser um número inteiro maior que zero.");
    }
    if (intervaloDias > INTERVALO_DIAS_MAXIMO) {
      throw new ConvexError("Intervalo em dias longo demais. Confira o número.");
    }
  }
}

function descricaoValida(texto: string): string {
  const limpa = texto.trim();
  if (limpa.length < 3) {
    throw new ConvexError("Descreva o serviço feito.");
  }
  return limpa;
}

// ─────────────────────────────────────────────────────────────────────────
// Comprovação — quem precisa provar o quê
//
// Empresa pagando não tem o que comprovar a terceiro: a nota já é dela e o
// dinheiro saiu do caixa dela. Qualquer outro responsável precisa mostrar o que
// foi feito no ativo da empresa, e é isso que `pendente` cobra.
// ─────────────────────────────────────────────────────────────────────────
type Comprovacao = Doc<"manutencoes">["statusComprovacao"];

function comprovacaoInicial(
  responsavel: Doc<"manutencoes">["responsavelFinanceiro"],
  temComprovante: boolean,
  peloGestor: boolean,
): Comprovacao {
  if (responsavel === "empresa") return "dispensada";
  // Gestor lançando com a nota na mão já é a conferência acontecendo: exigir
  // que ele aprove no clique seguinte o que acabou de digitar olhando o papel
  // só ensina a aprovar sem olhar.
  if (peloGestor && temComprovante) return "comprovada";
  return "pendente";
}

// ─────────────────────────────────────────────────────────────────────────
// Planos preventivos
// ─────────────────────────────────────────────────────────────────────────

async function planoDoVeiculo(
  ctx: QueryCtx | MutationCtx,
  planoId: Id<"planosPreventivos">,
  veiculoId: Id<"veiculos">,
): Promise<Doc<"planosPreventivos">> {
  const plano = await ctx.db.get(planoId);
  if (!plano || plano.veiculoId !== veiculoId) {
    throw new ConvexError("Plano preventivo não encontrado para este veículo.");
  }
  return plano;
}

export const criarPlano = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    tipoServico: v.string(),
    intervaloKm: v.optional(v.number()),
    intervaloDias: v.optional(v.number()),
    // Quando a última execução é conhecida, o ciclo começa dela. Quando não é
    // — o caso comum de frota que nunca teve controle — começa de hoje e do
    // hodômetro de hoje. Plano sem âncora não avisa nada, e um plano que não
    // avisa é pior que nenhum: dá a sensação de que está coberto.
    ultimaEmKm: v.optional(v.number()),
    ultimaEmData: v.optional(v.number()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const tipoServico = args.tipoServico.trim();
    if (tipoServico.length < 3) {
      throw new ConvexError("Dê um nome ao serviço (ex.: troca de óleo).");
    }
    validarIntervalos(args.intervaloKm, args.intervaloDias);

    if (
      args.ultimaEmKm !== undefined &&
      (!Number.isInteger(args.ultimaEmKm) || args.ultimaEmKm < 0)
    ) {
      throw new ConvexError("Informe o hodômetro da última execução em km inteiros.");
    }

    const agora = Date.now();
    const ultimaEmKm = args.ultimaEmKm ?? veiculo.hodometroAtual;
    const ultimaEmData = args.ultimaEmData ?? agora;

    const contrato = await contratoAtivoDoVeiculo(ctx, args.veiculoId);
    const responsavel =
      args.responsavelFinanceiro ?? contrato?.manutencaoPorConta ?? "empresa";

    const proximas = calcularProximas({
      intervaloKm: args.intervaloKm,
      intervaloDias: args.intervaloDias,
      ultimaEmKm,
      ultimaEmData,
    });

    const planoId = await ctx.db.insert("planosPreventivos", {
      empresaId: usuario.empresaId,
      veiculoId: args.veiculoId,
      tipoServico,
      intervaloKm: args.intervaloKm,
      intervaloDias: args.intervaloDias,
      ultimaEmKm,
      ultimaEmData,
      ...proximas,
      responsavelFinanceiro: responsavel,
      ativo: true,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "planosPreventivos",
      registroId: planoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        veiculo: veiculo.placa,
        tipoServico,
        intervaloKm: args.intervaloKm,
        intervaloDias: args.intervaloDias,
        ...proximas,
        responsavelFinanceiro: responsavel,
      },
    });

    return { planoId, ...proximas };
  },
});

export const atualizarPlano = mutation({
  args: {
    planoId: v.id("planosPreventivos"),
    tipoServico: v.optional(v.string()),
    intervaloKm: v.optional(v.number()),
    intervaloDias: v.optional(v.number()),
    ultimaEmKm: v.optional(v.number()),
    ultimaEmData: v.optional(v.number()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    // Sem intervalo em km — ou sem intervalo em dias — o plano passa a contar
    // só pelo outro lado. `limparIntervaloKm` existe porque `undefined` no
    // argumento significa "não mexer", e não "apagar".
    limparIntervaloKm: v.optional(v.boolean()),
    limparIntervaloDias: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const plano = await ctx.db.get(args.planoId);
    if (!plano || plano.empresaId !== usuario.empresaId) {
      throw new ConvexError("Plano preventivo não encontrado.");
    }

    const intervaloKm = args.limparIntervaloKm
      ? undefined
      : (args.intervaloKm ?? plano.intervaloKm);
    const intervaloDias = args.limparIntervaloDias
      ? undefined
      : (args.intervaloDias ?? plano.intervaloDias);
    validarIntervalos(intervaloKm, intervaloDias);

    const ultimaEmKm = args.ultimaEmKm ?? plano.ultimaEmKm;
    const ultimaEmData = args.ultimaEmData ?? plano.ultimaEmData;
    const proximas = calcularProximas({
      intervaloKm,
      intervaloDias,
      ultimaEmKm,
      ultimaEmData,
    });

    const depois = {
      tipoServico: args.tipoServico?.trim() || plano.tipoServico,
      intervaloKm,
      intervaloDias,
      ultimaEmKm,
      ultimaEmData,
      ...proximas,
      responsavelFinanceiro:
        args.responsavelFinanceiro ?? plano.responsavelFinanceiro,
    };
    await ctx.db.patch(plano._id, depois);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "planosPreventivos",
      registroId: plano._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        intervaloKm: plano.intervaloKm,
        intervaloDias: plano.intervaloDias,
        proximaEmKm: plano.proximaEmKm,
        proximaEmData: plano.proximaEmData,
        responsavelFinanceiro: plano.responsavelFinanceiro,
      },
      depois,
    });
  },
});

// Inativar, não apagar: as manutenções já feitas apontam para o plano, e o
// histórico de "quando este veículo trocou óleo" é o que responde a discussão
// de garantia. Plano inativo some da lista de cobrança e nada mais.
export const definirPlanoAtivo = mutation({
  args: { planoId: v.id("planosPreventivos"), ativo: v.boolean() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const plano = await ctx.db.get(args.planoId);
    if (!plano || plano.empresaId !== usuario.empresaId) {
      throw new ConvexError("Plano preventivo não encontrado.");
    }
    if (plano.ativo === args.ativo) return;

    await ctx.db.patch(plano._id, { ativo: args.ativo });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "planosPreventivos",
      registroId: plano._id,
      acao: args.ativo ? "alterar" : "inativar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { ativo: plano.ativo },
      depois: { ativo: args.ativo, tipoServico: plano.tipoServico },
    });
  },
});

// O ciclo fecha aqui: a preventiva feita reancora o plano no hodômetro e na
// data do serviço, e os próximos alvos saem do intervalo.
//
// Lançamento retroativo não empurra o plano para trás. A nota que chega hoje,
// de um serviço de três meses atrás, não pode desfazer a troca que aconteceu
// no mês passado e já reancorou o ciclo.
async function reancorarPlano(
  ctx: MutationCtx,
  plano: Doc<"planosPreventivos">,
  hodometro: number,
  dataEm: number,
): Promise<void> {
  if (plano.ultimaEmData !== undefined && plano.ultimaEmData > dataEm) return;

  const proximas = calcularProximas({
    intervaloKm: plano.intervaloKm,
    intervaloDias: plano.intervaloDias,
    ultimaEmKm: hodometro,
    ultimaEmData: dataEm,
  });
  await ctx.db.patch(plano._id, {
    ultimaEmKm: hodometro,
    ultimaEmData: dataEm,
    ...proximas,
  });
}

// ─────────────────────────────────────────────────────────────────────────
// Fluxo do motorista — veiculoId SEMPRE da sessão, nunca do cliente (regra 4)
//
// A permissão se chama `podeSolicitarManutencao`, mas o que a tela faz é
// registrar o serviço já feito: é o comodatário que levou o carro na oficina e
// pagou. Pedir autorização antes é conversa de WhatsApp; o que o sistema
// precisa guardar é o que foi feito, com quanto, em qual hodômetro e com qual
// comprovante.
// ─────────────────────────────────────────────────────────────────────────

export const registrar = mutation({
  args: {
    token: v.string(),
    planoId: v.optional(v.id("planosPreventivos")),
    tipo: tipoManutencao,
    descricao: v.string(),
    hodometro: v.number(),
    valor: v.optional(v.number()), // centavos
    oficina: v.optional(v.string()),
    porMinhaConta: v.optional(v.boolean()),
    comprovanteId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(
      ctx,
      motorista._id,
      veiculoId,
      "podeSolicitarManutencao",
    );

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) throw new ConvexError("Veículo não encontrado.");

    // Veículo em comodato: só o comodatário lança. A mesma função que a tela
    // usa para desabilitar o botão (lib/acoesDoMotorista.ts).
    exigirAcaoLiberada(
      "manutencao",
      await bloqueiosDaAcao(ctx, "manutencao", {
        motorista,
        veiculo,
        agora: Date.now(),
      }),
    );

    const descricao = descricaoValida(args.descricao);
    if (args.valor !== undefined) validarValor(args.valor);

    // Regra 6 — hodômetro de oficina é leitura de painel como qualquer outra.
    await avancarHodometro(
      ctx,
      veiculo,
      args.hodometro,
      "hodômetro da manutenção",
    );

    // Regra 6a — a hora é do servidor.
    const agora = Date.now();
    const contrato = await contratoCobrindo(ctx, veiculoId, agora);

    // Sob comodato quem responde pela manutenção é o contrato, e o revendedor
    // não é perguntado: para ele "comodatário" e "minha conta" são a mesma
    // pessoa com contas diferentes. Sem contrato, ele declara um fato — quem
    // pagou a oficina.
    const responsavel = contrato
      ? contrato.manutencaoPorConta
      : args.porMinhaConta
        ? ("motorista" as const)
        : ("empresa" as const);

    const plano = args.planoId
      ? await planoDoVeiculo(ctx, args.planoId, veiculoId)
      : null;

    const statusComprovacao = comprovacaoInicial(
      responsavel,
      args.comprovanteId !== undefined,
      false,
    );

    const manutencaoId = await ctx.db.insert("manutencoes", {
      empresaId: veiculo.empresaId,
      veiculoId,
      contratoId: contrato?._id,
      planoId: plano?._id,
      motoristaId: motorista._id,
      tipo: args.tipo,
      descricao,
      dataEm: agora,
      hodometro: args.hodometro,
      valor: args.valor,
      oficina: args.oficina?.trim() || undefined,
      responsavelFinanceiro: responsavel,
      comprovanteId: args.comprovanteId,
      statusComprovacao,
      registradoPor: motorista._id,
    });

    if (plano) {
      await reancorarPlano(ctx, plano, args.hodometro, agora);
    }

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "manutencoes",
      registroId: manutencaoId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        veiculoId,
        tipo: args.tipo,
        descricao,
        hodometro: args.hodometro,
        valor: args.valor,
        responsavelFinanceiro: responsavel,
        statusComprovacao,
        dataEm: agora,
      },
    });

    // O plano recalculado volta para a tela: é o retorno que o motorista tem
    // por ter registrado — ele fica sabendo quando é a próxima.
    const atualizado = plano ? await ctx.db.get(plano._id) : null;
    return {
      manutencaoId,
      statusComprovacao,
      responsavelFinanceiro: responsavel,
      proximaEmKm: atualizado?.proximaEmKm,
      proximaEmData: atualizado?.proximaEmData,
    };
  },
});

// O que o motorista precisa ver: quais revisões do veículo dele estão perto de
// vencer e o que já foi feito. Sem isto, a preventiva vira cobrança que só o
// gestor enxerga — e quem leva o carro na oficina é ele.
export const meus = query({
  args: { token: v.string(), agora: v.number() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { veiculoId } = contexto;

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) return null;

    const planos = await ctx.db
      .query("planosPreventivos")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculoId))
      .collect();

    const ativos = planos
      .filter((p) => p.ativo)
      .map((p) => {
        const situacao = situacaoDoPlano(p, veiculo.hodometroAtual, args.agora);
        return {
          _id: p._id,
          tipoServico: p.tipoServico,
          proximaEmKm: p.proximaEmKm,
          proximaEmData: p.proximaEmData,
          status: situacao.status,
          texto: descreverSituacao(situacao),
          ordem: urgencia(situacao),
        };
      })
      .sort((a, b) => a.ordem - b.ordem);

    const recentes = await ctx.db
      .query("manutencoes")
      .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", veiculoId))
      .order("desc")
      .take(5);

    return {
      planos: ativos,
      // A pendência de comprovação é dele: enquanto não chega a nota, o serviço
      // não está aceito pela empresa.
      itens: recentes.map((m) => ({
        _id: m._id,
        dataEm: m.dataEm,
        tipo: m.tipo,
        descricao: m.descricao,
        hodometro: m.hodometro,
        valor: m.valor,
        statusComprovacao: m.statusComprovacao,
        motivoRejeicao: m.motivoRejeicao,
        minha: m.motoristaId === contexto.motorista._id,
      })),
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Painel do gestor
// ─────────────────────────────────────────────────────────────────────────

// Soma separada por responsável. Somar tudo junto é bug de negócio: o que a
// empresa gastou de manutenção é só a fatia "empresa".
function somarPorResponsavel(itens: Doc<"manutencoes">[]) {
  const totais = { empresa: 0, comodatario: 0, motorista: 0 };
  for (const m of itens) totais[m.responsavelFinanceiro] += m.valor ?? 0;
  return totais;
}

async function enriquecer(ctx: QueryCtx, itens: Doc<"manutencoes">[]) {
  return await Promise.all(
    itens.map(async (m) => {
      const [veiculo, motorista, plano, comprovanteUrl] = await Promise.all([
        ctx.db.get(m.veiculoId),
        m.motoristaId ? ctx.db.get(m.motoristaId) : Promise.resolve(null),
        m.planoId ? ctx.db.get(m.planoId) : Promise.resolve(null),
        m.comprovanteId
          ? ctx.storage.getUrl(m.comprovanteId)
          : Promise.resolve(null),
      ]);
      return {
        ...m,
        placa: veiculo?.placa ?? "—",
        motoristaNome: motorista?.nome ?? "Lançado pelo painel",
        planoServico: plano?.tipoServico,
        // O gestor aprova "a nota" — a tela precisa mostrar a nota. Sem este
        // link, o botão "Comprovar" pedia uma conferência que não dava para
        // fazer ali. `null` = nada anexado (ou arquivo já apagado).
        comprovanteUrl,
      };
    }),
  );
}

export const listar = query({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const recentes = await ctx.db
      .query("manutencoes")
      .withIndex("by_empresa_data", (q) => q.eq("empresaId", usuario.empresaId))
      .order("desc")
      .take(args.limite ?? 50);

    // Contagem por índice próprio: a pendência que interessa pode ser mais
    // antiga que a janela dos últimos lançamentos — e é justamente a antiga que
    // preocupa.
    const pendentes = await ctx.db
      .query("manutencoes")
      .withIndex("by_empresa_comprovacao", (q) =>
        q.eq("empresaId", usuario.empresaId).eq("statusComprovacao", "pendente"),
      )
      .take(100);

    return {
      itens: await enriquecer(ctx, recentes),
      totais: somarPorResponsavel(recentes),
      pendentesDeComprovacao: pendentes.length,
      // Valor parado esperando comprovação: é o número que responde "quanto
      // ainda não foi aceito".
      valorPendente: pendentes.reduce((s, m) => s + (m.valor ?? 0), 0),
    };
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

    const recentes = await ctx.db
      .query("manutencoes")
      .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .take(args.limite ?? 20);

    return {
      itens: await enriquecer(ctx, recentes),
      totais: somarPorResponsavel(recentes),
    };
  },
});

// `agora` vem do cliente: query não lê relógio (a situação do plano mudaria sem
// que a query fosse reexecutada, e o cache pararia de ser reaproveitado).
export const planos = query({
  args: {
    agora: v.number(),
    incluirInativos: v.optional(v.boolean()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const todos = args.incluirInativos
      ? await ctx.db
          .query("planosPreventivos")
          .withIndex("by_empresa_ativo", (q) =>
            q.eq("empresaId", usuario.empresaId),
          )
          .take(args.limite ?? 200)
      : await ctx.db
          .query("planosPreventivos")
          .withIndex("by_empresa_ativo", (q) =>
            q.eq("empresaId", usuario.empresaId).eq("ativo", true),
          )
          .take(args.limite ?? 200);

    const enriquecidos = await Promise.all(
      todos.map(async (p) => {
        const veiculo = await ctx.db.get(p.veiculoId);
        const hodometroAtual = veiculo?.hodometroAtual ?? 0;
        const situacao = situacaoDoPlano(p, hodometroAtual, args.agora);
        return {
          ...p,
          placa: veiculo?.placa ?? "—",
          hodometroAtual,
          status: situacao.status,
          kmRestantes: situacao.kmRestantes,
          diasRestantes: situacao.diasRestantes,
          texto: descreverSituacao(situacao),
          ordem: urgencia(situacao),
        };
      }),
    );

    // Vencida primeiro, depois a mais próxima de vencer.
    return enriquecidos.sort((a, b) => a.ordem - b.ordem);
  },
});

export const planosDoVeiculo = query({
  args: { veiculoId: v.id("veiculos"), agora: v.number() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const todos = await ctx.db
      .query("planosPreventivos")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", args.veiculoId))
      .collect();

    return todos
      .map((p) => {
        const situacao = situacaoDoPlano(p, veiculo.hodometroAtual, args.agora);
        return {
          ...p,
          hodometroAtual: veiculo.hodometroAtual,
          status: situacao.status,
          texto: descreverSituacao(situacao),
          ordem: urgencia(situacao),
        };
      })
      .sort((a, b) => a.ordem - b.ordem);
  },
});

// Lançamento pelo painel: a nota da oficina que chegou no papel, dias depois. A
// data vem do cliente porque o serviço é antigo — a diferença entre `dataEm`
// (quando foi feito) e `_creationTime` (quando foi digitado) fica no próprio
// registro, para quem for conferir.
export const registrarPeloGestor = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    motoristaId: v.optional(v.id("motoristas")),
    planoId: v.optional(v.id("planosPreventivos")),
    tipo: tipoManutencao,
    descricao: v.string(),
    dataEm: v.optional(v.number()),
    hodometro: v.number(),
    valor: v.optional(v.number()),
    oficina: v.optional(v.string()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    comprovanteId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const descricao = descricaoValida(args.descricao);
    if (args.valor !== undefined) validarValor(args.valor);

    const agora = Date.now();
    const dataEm = args.dataEm ?? agora;
    if (dataEm > agora + DIA) {
      throw new ConvexError("A data do serviço não pode estar no futuro.");
    }

    // Duas situações diferentes, e tratá-las igual quebra uma das duas:
    //
    // - Serviço de hoje: é leitura atual de painel. Vale a regra 6 inteira —
    //   não retrocede e avança o veículo.
    // - Serviço retroativo: a leitura é histórica e quase sempre MENOR que o
    //   hodômetro de hoje. Exigir que fosse maior tornaria impossível lançar a
    //   nota atrasada; o que se valida aqui é o teto do hodômetro atual.
    if (dataEm > agora - DIA) {
      await avancarHodometro(
        ctx,
        veiculo,
        args.hodometro,
        "hodômetro da manutenção",
      );
    } else {
      if (!Number.isInteger(args.hodometro) || args.hodometro < 0) {
        throw new ConvexError("Informe o hodômetro em quilômetros inteiros.");
      }
      if (args.hodometro > veiculo.hodometroAtual) {
        throw new ConvexError(
          `O hodômetro informado (${args.hodometro.toLocaleString("pt-BR")} km) é maior que o atual do veículo (${veiculo.hodometroAtual.toLocaleString("pt-BR")} km). Confira a data do serviço.`,
        );
      }
    }

    if (args.motoristaId) {
      const motorista = await ctx.db.get(args.motoristaId);
      if (!motorista || motorista.empresaId !== usuario.empresaId) {
        throw new ConvexError("Motorista não encontrado.");
      }
    }

    const plano = args.planoId
      ? await planoDoVeiculo(ctx, args.planoId, args.veiculoId)
      : null;

    // O contrato que cobria a DATA do serviço, não o de hoje.
    const contrato = await contratoCobrindo(ctx, args.veiculoId, dataEm);
    const responsavel =
      args.responsavelFinanceiro ?? contrato?.manutencaoPorConta ?? "empresa";

    const statusComprovacao = comprovacaoInicial(
      responsavel,
      args.comprovanteId !== undefined,
      true,
    );

    const manutencaoId = await ctx.db.insert("manutencoes", {
      empresaId: usuario.empresaId,
      veiculoId: args.veiculoId,
      contratoId: contrato?._id,
      planoId: plano?._id,
      motoristaId: args.motoristaId,
      tipo: args.tipo,
      descricao,
      dataEm,
      hodometro: args.hodometro,
      valor: args.valor,
      oficina: args.oficina?.trim() || undefined,
      responsavelFinanceiro: responsavel,
      comprovanteId: args.comprovanteId,
      statusComprovacao,
      aprovadoPor: statusComprovacao === "comprovada" ? usuario.clerkId : undefined,
      aprovadoEm: statusComprovacao === "comprovada" ? agora : undefined,
      registradoPor: usuario.clerkId,
    });

    if (plano) {
      await reancorarPlano(ctx, plano, args.hodometro, dataEm);
    }

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "manutencoes",
      registroId: manutencaoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        veiculoId: args.veiculoId,
        tipo: args.tipo,
        descricao,
        dataEm,
        hodometro: args.hodometro,
        valor: args.valor,
        responsavelFinanceiro: responsavel,
        statusComprovacao,
      },
    });

    return { manutencaoId, statusComprovacao };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// O veículo parado na oficina
//
// O status "manutencao" existia no schema e `movimentacoes.abrir` e
// `comodatos.abrir` já o recusavam — mas nenhuma mutation do sistema o gravava.
// As duas travas eram promessa sem cumprimento: o carro sem freio, parado na
// oficina, continuava liberado para sair.
//
// Parar e liberar são mutations separadas do registro do serviço de propósito.
// A nota da oficina chega dias depois do carro voltar; se parar dependesse de
// registrar o serviço, o veículo só seria bloqueado quando já não precisava
// mais.
// ─────────────────────────────────────────────────────────────────────────

export const pararVeiculo = mutation({
  args: { veiculoId: v.id("veiculos"), motivo: v.string() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    if (!veiculo.ativo) {
      throw new ConvexError("Veículo inativo já está fora da operação.");
    }
    if (veiculo.status === "manutencao") return;

    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError("Descreva o que o veículo tem.");
    }

    // Carro com saída aberta está na rua: marcá-lo como parado deixaria a
    // movimentação sem ninguém para dar retorno, e o retorno é o que fecha o
    // hodômetro e o rastro do condutor.
    const aberta = await movimentacaoAbertaDoVeiculo(
      ctx,
      veiculo.empresaId,
      veiculo._id,
    );
    if (aberta) {
      throw new ConvexError(
        "Este veículo tem saída aberta. Finalize o retorno antes de marcá-lo como parado.",
      );
    }

    await ctx.db.patch(veiculo._id, { status: "manutencao" });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { status: veiculo.status },
      depois: { status: "manutencao", motivo },
    });
  },
});

export const liberarVeiculo = mutation({
  args: { veiculoId: v.id("veiculos") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }
    if (veiculo.status !== "manutencao") {
      throw new ConvexError("Este veículo não está marcado como parado.");
    }

    // O status volta do fato, não do que estava guardado antes: o comodato pode
    // ter sido aberto enquanto o carro estava na oficina.
    const status = await statusOperacional(ctx, veiculo);
    await ctx.db.patch(veiculo._id, { status });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "veiculos",
      registroId: veiculo._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { status: "manutencao" },
      depois: { status },
    });

    return { status };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Comprovação — regra 7: quem registrou não aprova.
//
// `requireRole` já garante isso sozinho: o motorista não tem identidade Clerk,
// então não existe caminho em que ele chegue aqui. O ponto é que a aprovação
// mora numa mutation separada da criação — se fosse um campo editável no mesmo
// formulário, o "comprovada" viria marcado por quem lançou.
// ─────────────────────────────────────────────────────────────────────────

export const aprovarComprovacao = mutation({
  args: { manutencaoId: v.id("manutencoes") },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const manutencao = await ctx.db.get(args.manutencaoId);
    if (!manutencao || manutencao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Manutenção não encontrada.");
    }
    if (manutencao.statusComprovacao === "comprovada") return;

    const agora = Date.now();
    await ctx.db.patch(manutencao._id, {
      statusComprovacao: "comprovada",
      aprovadoPor: usuario.clerkId,
      aprovadoEm: agora,
      motivoRejeicao: undefined,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "manutencoes",
      registroId: manutencao._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { statusComprovacao: manutencao.statusComprovacao },
      depois: {
        statusComprovacao: "comprovada",
        descricao: manutencao.descricao,
        valor: manutencao.valor,
        aprovadoEm: agora,
      },
    });
  },
});

// Rejeitar exige motivo, e o motivo aparece para o motorista. Rejeição sem
// explicação é o tipo de coisa que faz o revendedor parar de lançar — e aí a
// manutenção passa a acontecer fora do sistema, que é o pior dos mundos.
export const rejeitarComprovacao = mutation({
  args: { manutencaoId: v.id("manutencoes"), motivo: v.string() },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const manutencao = await ctx.db.get(args.manutencaoId);
    if (!manutencao || manutencao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Manutenção não encontrada.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError(
        "Diga o que falta. O motivo aparece para quem lançou.",
      );
    }

    await ctx.db.patch(manutencao._id, {
      statusComprovacao: "rejeitada",
      aprovadoPor: usuario.clerkId,
      aprovadoEm: Date.now(),
      motivoRejeicao: motivo,
    });

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "manutencoes",
      registroId: manutencao._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: { statusComprovacao: manutencao.statusComprovacao },
      depois: { statusComprovacao: "rejeitada", motivoRejeicao: motivo },
    });
  },
});

// Reclassificar é a correção que mais acontece: o lançamento nasceu "empresa"
// porque o comodato ainda não estava aberto no sistema. Mudar quem paga é mudar
// quanto alguém deve — o log guarda o antes.
export const reclassificar = mutation({
  args: {
    manutencaoId: v.id("manutencoes"),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    valor: v.optional(v.number()),
    // `valor: undefined` significa "não mexer" — é o único jeito de o
    // argumento opcional dizer duas coisas diferentes. Sem esta flag, um valor
    // lançado errado (R$ 4.200 onde era R$ 420) não tinha como virar "sem
    // valor" de novo: só dava para trocar o número, nunca zerá-lo.
    limparValor: v.optional(v.boolean()),
    oficina: v.optional(v.string()),
    descricao: v.optional(v.string()),
    comprovanteId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const manutencao = await ctx.db.get(args.manutencaoId);
    if (!manutencao || manutencao.empresaId !== usuario.empresaId) {
      throw new ConvexError("Manutenção não encontrada.");
    }

    if (args.valor !== undefined) validarValor(args.valor);

    const responsavel =
      args.responsavelFinanceiro ?? manutencao.responsavelFinanceiro;

    // Passar a conta para a empresa apaga a cobrança de comprovação: não há a
    // quem cobrar nota do próprio caixa. O caminho inverso — de empresa para
    // comodatário — reabre a pendência, porque agora há.
    let statusComprovacao = manutencao.statusComprovacao;
    if (responsavel === "empresa" && statusComprovacao === "pendente") {
      statusComprovacao = "dispensada";
    } else if (responsavel !== "empresa" && statusComprovacao === "dispensada") {
      statusComprovacao = "pendente";
    }

    const depois = {
      responsavelFinanceiro: responsavel,
      valor: args.limparValor ? undefined : (args.valor ?? manutencao.valor),
      oficina:
        args.oficina !== undefined
          ? args.oficina.trim() || undefined
          : manutencao.oficina,
      descricao: args.descricao
        ? descricaoValida(args.descricao)
        : manutencao.descricao,
      comprovanteId: args.comprovanteId ?? manutencao.comprovanteId,
      statusComprovacao,
    };
    await ctx.db.patch(manutencao._id, depois);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "manutencoes",
      registroId: manutencao._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        responsavelFinanceiro: manutencao.responsavelFinanceiro,
        valor: manutencao.valor,
        statusComprovacao: manutencao.statusComprovacao,
      },
      depois,
    });
  },
});

// Só admin, com motivo. Serviço duplicado acontece (o motorista lança e o
// gestor lança a mesma nota), e corrigir valor não resolve duplicata. O log
// guarda o registro inteiro antes de sumir — é o que sobra dele.
//
// O plano NÃO é reancorado para trás: o serviço aconteceu de verdade, só a
// linha estava repetida. Desfazer o ciclo aqui faria a próxima revisão vencer
// antes da hora.
export const remover = mutation({
  args: { manutencaoId: v.id("manutencoes"), motivo: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const manutencao = await ctx.db.get(args.manutencaoId);
    if (!manutencao || manutencao.empresaId !== admin.empresaId) {
      throw new ConvexError("Manutenção não encontrada.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError("Descreva o motivo da exclusão.");
    }

    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "manutencoes",
      registroId: manutencao._id,
      acao: "inativar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: {
        veiculoId: manutencao.veiculoId,
        dataEm: manutencao.dataEm,
        tipo: manutencao.tipo,
        descricao: manutencao.descricao,
        hodometro: manutencao.hodometro,
        valor: manutencao.valor,
        responsavelFinanceiro: manutencao.responsavelFinanceiro,
        statusComprovacao: manutencao.statusComprovacao,
        registradoPor: manutencao.registradoPor,
      },
      depois: { removido: true, motivo },
    });

    await ctx.db.delete(manutencao._id);
  },
});
