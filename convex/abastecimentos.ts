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
import { contratoCobrindo } from "./lib/comodato";
import { avancarHodometro } from "./lib/hodometro";
import { movimentacaoAbertaDoVeiculo } from "./lib/movimentacao";

// Abastecimento — o maior custo variável da frota e o único que devolve um
// número de volta: km/l.
//
// Duas coisas decidem o desenho deste módulo:
//
// 1. `tanqueCheio`. Consumo só é calculável entre dois tanques cheios, porque
//    só aí os litros do bocal correspondem aos quilômetros do painel. Meio
//    tanque hoje e meio amanhã dá um km/l inventado — e um km/l inventado é
//    pior que nenhum, porque vira base de comparação entre motoristas.
//
// 2. `responsavelFinanceiro` (transplante v1.0). Sob comodato, o combustível
//    normalmente é do comodatário: somar esse litro no custo da empresa é bug
//    de negócio. O padrão vem de `combustivelPorConta` do contrato que cobria a
//    data — mas o campo é do lançamento, porque o combinado muda e o histórico
//    não muda junto.

const tipoCombustivel = v.union(
  v.literal("gasolina"),
  v.literal("etanol"),
  v.literal("diesel"),
  v.literal("diesel_s10"),
  v.literal("gnv"),
);

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

// R$ 1.000.000,00 em centavos, mesma barreira das despesas: não é regra de
// negócio, é o dedo que erra a vírgula.
const TETO_CENTAVOS = 100_000_000;

// Nenhum veículo desta frota tem tanque de 1.000 litros. O teto existe para
// pegar "500" digitado onde era "50,0".
const LITROS_MAXIMO = 1000;

const DIA = 24 * 60 * 60 * 1000;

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

function validarLitros(litros: number): number {
  if (!Number.isFinite(litros) || litros <= 0) {
    throw new ConvexError("Informe quantos litros foram abastecidos.");
  }
  if (litros > LITROS_MAXIMO) {
    throw new ConvexError(
      `${litros.toLocaleString("pt-BR")} litros num abastecimento só. Confira o número.`,
    );
  }
  // Bomba mede em centésimos de litro; guardar mais casas é guardar ruído.
  return Math.round(litros * 100) / 100;
}

function arredondar(valor: number, casas: number): number {
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

// ─────────────────────────────────────────────────────────────────────────
// Consumo — calculado contra o abastecimento ANTERIOR do mesmo veículo.
//
// Os três derivados nascem juntos e nunca são digitados: número calculado que
// alguém pode editar é número que não serve de comparação.
// ─────────────────────────────────────────────────────────────────────────
type Derivados = {
  kmPercorridos?: number;
  consumoKmL?: number;
  custoPorKm?: number;
};

function calcularDerivados(
  anterior: Doc<"abastecimentos"> | null,
  atual: {
    hodometro: number;
    litros: number;
    valorTotal: number;
    tanqueCheio: boolean;
  },
): Derivados {
  // Primeiro abastecimento do veículo no sistema: não há de onde medir.
  if (!anterior) return {};

  const kmPercorridos = atual.hodometro - anterior.hodometro;
  if (kmPercorridos <= 0) return {};

  // Km rodados valem sempre — é leitura de painel menos leitura de painel.
  // Consumo e custo por km, não: sem os dois tanques cheios o denominador
  // mede um pedaço do trajeto contra os litros de outro.
  if (!anterior.tanqueCheio || !atual.tanqueCheio) return { kmPercorridos };

  return {
    kmPercorridos,
    consumoKmL: arredondar(kmPercorridos / atual.litros, 2),
    custoPorKm: arredondar(atual.valorTotal / kmPercorridos, 2),
  };
}

async function anteriorDe(
  ctx: QueryCtx | MutationCtx,
  veiculoId: Id<"veiculos">,
  dataEm: number,
  exceto?: Id<"abastecimentos">,
): Promise<Doc<"abastecimentos"> | null> {
  const candidatos = await ctx.db
    .query("abastecimentos")
    .withIndex("by_veiculo_data", (q) =>
      q.eq("veiculoId", veiculoId).lt("dataEm", dataEm),
    )
    .order("desc")
    .take(2);
  return candidatos.find((a) => a._id !== exceto) ?? null;
}

async function posteriorDe(
  ctx: QueryCtx | MutationCtx,
  veiculoId: Id<"veiculos">,
  dataEm: number,
  exceto?: Id<"abastecimentos">,
): Promise<Doc<"abastecimentos"> | null> {
  const candidatos = await ctx.db
    .query("abastecimentos")
    .withIndex("by_veiculo_data", (q) =>
      q.eq("veiculoId", veiculoId).gt("dataEm", dataEm),
    )
    .order("asc")
    .take(2);
  return candidatos.find((a) => a._id !== exceto) ?? null;
}

// A nota fiscal que chega no papel entra com data velha, no meio da série. O
// consumo do abastecimento SEGUINTE foi calculado contra o que era o anterior
// naquele momento — e deixou de ser. Sem este recálculo, um lançamento
// retroativo deixa para trás um km/l que não fecha com nada.
async function recalcularSeguinte(
  ctx: MutationCtx,
  veiculoId: Id<"veiculos">,
  dataEm: number,
  ignorar?: Id<"abastecimentos">,
): Promise<void> {
  const seguinte = await posteriorDe(ctx, veiculoId, dataEm, ignorar);
  if (!seguinte) return;

  const anterior = await anteriorDe(ctx, veiculoId, seguinte.dataEm, ignorar);
  const derivados = calcularDerivados(anterior, seguinte);

  // `undefined` em patch apaga o campo: se o seguinte deixou de ter base de
  // cálculo, o km/l velho tem que sumir em vez de ficar mentindo.
  await ctx.db.patch(seguinte._id, {
    kmPercorridos: derivados.kmPercorridos,
    consumoKmL: derivados.consumoKmL,
    custoPorKm: derivados.custoPorKm,
  });
}

// ─────────────────────────────────────────────────────────────────────────
// Fluxo do motorista — veiculoId SEMPRE da sessão, nunca do cliente (regra 4)
// ─────────────────────────────────────────────────────────────────────────

export const registrar = mutation({
  args: {
    token: v.string(),
    hodometro: v.number(),
    litros: v.number(),
    valorTotal: v.number(), // centavos
    tipoCombustivel,
    tanqueCheio: v.boolean(),
    posto: v.optional(v.string()),
    porMinhaConta: v.optional(v.boolean()),
    notaFiscalId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { motorista, veiculoId } = await requireSessaoMotorista(
      ctx,
      args.token,
    );
    await requirePermissao(ctx, motorista._id, veiculoId, "podeAbastecer");

    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo) throw new ConvexError("Veículo não encontrado.");

    // Veículo em comodato: só o comodatário lança. A mesma função que a tela
    // usa para desabilitar o botão (lib/acoesDoMotorista.ts).
    exigirAcaoLiberada(
      "abastecimento",
      await bloqueiosDaAcao(ctx, "abastecimento", {
        motorista,
        veiculo,
        agora: Date.now(),
      }),
    );

    const litros = validarLitros(args.litros);
    validarValor(args.valorTotal);

    // Regra 6 — o hodômetro do abastecimento é leitura de painel como qualquer
    // outra: não retrocede e avança o veículo na mesma transação.
    await avancarHodometro(
      ctx,
      veiculo,
      args.hodometro,
      "hodômetro do abastecimento",
    );

    // Regra 6a — a hora é do servidor.
    const agora = Date.now();
    const contrato = await contratoCobrindo(ctx, veiculoId, agora);

    // Sob comodato quem responde pelo combustível é o contrato, e o revendedor
    // não é perguntado: para ele "comodatário" e "minha conta" são a mesma
    // pessoa com contas diferentes, e a pergunta produziria classificação
    // errada. Sem contrato, ele declara um fato — quem pagou.
    const responsavel = contrato
      ? contrato.combustivelPorConta
      : args.porMinhaConta
        ? ("motorista" as const)
        : ("empresa" as const);

    // A movimentação aberta amarra o abastecimento à viagem, quando existe.
    // Opcional de propósito: veículo em comodato abastece sem movimentação
    // nenhuma, e exigir uma travaria o revendedor.
    const abertaDoVeiculo = await movimentacaoAbertaDoVeiculo(
      ctx,
      veiculo.empresaId,
      veiculoId,
    );
    // Só amarra se for a viagem DELE: o carro pode estar com uma saída aberta
    // por outra pessoa, e pendurar o abastecimento naquela viagem colocaria o
    // custo na conta de quem não abasteceu.
    const aberta =
      abertaDoVeiculo?.motoristaId === motorista._id ? abertaDoVeiculo : null;

    const anterior = await anteriorDe(ctx, veiculoId, agora);
    const derivados = calcularDerivados(anterior, {
      hodometro: args.hodometro,
      litros,
      valorTotal: args.valorTotal,
      tanqueCheio: args.tanqueCheio,
    });

    const abastecimentoId = await ctx.db.insert("abastecimentos", {
      empresaId: veiculo.empresaId,
      veiculoId,
      motoristaId: motorista._id,
      movimentacaoId: aberta?._id,
      contratoId: contrato?._id,
      dataEm: agora,
      hodometro: args.hodometro,
      litros,
      valorTotal: args.valorTotal,
      tipoCombustivel: args.tipoCombustivel,
      posto: args.posto?.trim() || undefined,
      tanqueCheio: args.tanqueCheio,
      responsavelFinanceiro: responsavel,
      notaFiscalId: args.notaFiscalId,
      ...derivados,
      registradoPor: motorista._id,
    });

    await registrarLog(ctx, {
      empresaId: veiculo.empresaId,
      tabela: "abastecimentos",
      registroId: abastecimentoId,
      acao: "criar",
      autorTipo: "motorista",
      autorId: motorista._id,
      depois: {
        veiculoId,
        hodometro: args.hodometro,
        litros,
        valorTotal: args.valorTotal,
        tanqueCheio: args.tanqueCheio,
        responsavelFinanceiro: responsavel,
        dataEm: agora,
      },
    });

    return {
      abastecimentoId,
      responsavelFinanceiro: responsavel,
      ...derivados,
    };
  },
});

// O que o motorista precisa ver antes de abastecer: o hodômetro que o sistema
// tem, o último abastecimento e o consumo que ele mesmo produziu. É a parte do
// painel que entrega algo para ELE — sem isso o app é só cobrança.
export const meus = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return null;
    }
    const { veiculoId } = contexto;

    const recentes = await ctx.db
      .query("abastecimentos")
      .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", veiculoId))
      .order("desc")
      .take(5);

    const comConsumo = recentes.filter((a) => a.consumoKmL !== undefined);
    const consumoMedio =
      comConsumo.length > 0
        ? arredondar(
            comConsumo.reduce((s, a) => s + (a.consumoKmL ?? 0), 0) /
              comConsumo.length,
            2,
          )
        : undefined;

    return {
      consumoMedio,
      itens: recentes.map((a) => ({
        _id: a._id,
        dataEm: a.dataEm,
        hodometro: a.hodometro,
        litros: a.litros,
        valorTotal: a.valorTotal,
        tanqueCheio: a.tanqueCheio,
        consumoKmL: a.consumoKmL,
        posto: a.posto,
        responsavelFinanceiro: a.responsavelFinanceiro,
      })),
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Painel do gestor
// ─────────────────────────────────────────────────────────────────────────

// Soma separada por responsável. Somar tudo junto é bug de negócio, não de UI:
// o que a empresa gastou de combustível é só a fatia "empresa".
function somarPorResponsavel(itens: Doc<"abastecimentos">[]) {
  const totais = { empresa: 0, comodatario: 0, motorista: 0 };
  for (const a of itens) totais[a.responsavelFinanceiro] += a.valorTotal;
  return totais;
}

function resumir(itens: Doc<"abastecimentos">[]) {
  const comConsumo = itens.filter((a) => a.consumoKmL !== undefined);
  const comCusto = itens.filter((a) => a.custoPorKm !== undefined);
  return {
    totais: somarPorResponsavel(itens),
    litros: arredondar(
      itens.reduce((s, a) => s + a.litros, 0),
      2,
    ),
    // Média só entre os que têm o número: incluir os inconfiáveis como zero
    // puxaria o km/l da frota para baixo e ninguém entenderia por quê.
    consumoMedio:
      comConsumo.length > 0
        ? arredondar(
            comConsumo.reduce((s, a) => s + (a.consumoKmL ?? 0), 0) /
              comConsumo.length,
            2,
          )
        : undefined,
    custoPorKmMedio:
      comCusto.length > 0
        ? arredondar(
            comCusto.reduce((s, a) => s + (a.custoPorKm ?? 0), 0) /
              comCusto.length,
            2,
          )
        : undefined,
    medidos: comConsumo.length,
  };
}

async function enriquecer(
  ctx: QueryCtx,
  itens: Doc<"abastecimentos">[],
): Promise<
  (Doc<"abastecimentos"> & { placa: string; motoristaNome: string })[]
> {
  return await Promise.all(
    itens.map(async (a) => {
      const [veiculo, motorista] = await Promise.all([
        ctx.db.get(a.veiculoId),
        a.motoristaId ? ctx.db.get(a.motoristaId) : Promise.resolve(null),
      ]);
      return {
        ...a,
        placa: veiculo?.placa ?? "—",
        motoristaNome: motorista?.nome ?? "Lançado pelo painel",
      };
    }),
  );
}

// Análise de combustível é comparação: este mês contra o passado, este veículo
// contra a frota, o que a empresa pagou contra o que o comodatário pagou. Sem
// recorte, a lista é um extrato — dá para conferir um lançamento, não para
// enxergar um consumo que piorou.
//
// O período entra pelo índice (faixa em `dataEm`); veículo, motorista e
// responsável filtram o que veio. Nesta escala é a divisão certa: recortar por
// veículo dentro do índice exigiria varrer o histórico inteiro dele para depois
// cortar por data.
export const listar = query({
  args: {
    desdeEm: v.optional(v.number()),
    ateEm: v.optional(v.number()),
    veiculoId: v.optional(v.id("veiculos")),
    motoristaId: v.optional(v.id("motoristas")),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    // "parcial" e "cheio" mudam o que o km/l significa; separar os dois é o
    // recorte que explica uma média que desabou.
    apenasTanqueCheio: v.optional(v.boolean()),
    limite: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);

    const recentes = await ctx.db
      .query("abastecimentos")
      .withIndex("by_empresa_data", (q) => {
        const daEmpresa = q.eq("empresaId", usuario.empresaId);
        if (args.desdeEm !== undefined && args.ateEm !== undefined) {
          return daEmpresa.gte("dataEm", args.desdeEm).lte("dataEm", args.ateEm);
        }
        if (args.desdeEm !== undefined) return daEmpresa.gte("dataEm", args.desdeEm);
        if (args.ateEm !== undefined) return daEmpresa.lte("dataEm", args.ateEm);
        return daEmpresa;
      })
      .order("desc")
      .take(args.limite ?? 50);

    const filtrados = recentes.filter((a) => {
      if (args.veiculoId && a.veiculoId !== args.veiculoId) return false;
      if (args.motoristaId && a.motoristaId !== args.motoristaId) return false;
      if (
        args.responsavelFinanceiro &&
        a.responsavelFinanceiro !== args.responsavelFinanceiro
      ) {
        return false;
      }
      if (args.apenasTanqueCheio && !a.tanqueCheio) return false;
      return true;
    });

    return {
      itens: await enriquecer(ctx, filtrados),
      ...resumir(filtrados),
      // Quantos o período trouxe antes do recorte: é o que explica uma lista
      // curta sem o gestor achar que o filtro comeu lançamento.
      totalNoPeriodo: recentes.length,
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
      .query("abastecimentos")
      .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", args.veiculoId))
      .order("desc")
      .take(args.limite ?? 20);

    return { itens: await enriquecer(ctx, recentes), ...resumir(recentes) };
  },
});

// Lançamento pelo painel: a nota que chegou no papel, dias depois. A data vem
// do cliente porque o abastecimento é antigo — e a diferença entre `dataEm`
// (quando abasteceu) e `_creationTime` (quando digitou) fica no próprio
// registro, para quem for conferir.
export const registrarPeloGestor = mutation({
  args: {
    veiculoId: v.id("veiculos"),
    motoristaId: v.optional(v.id("motoristas")),
    dataEm: v.optional(v.number()),
    hodometro: v.number(),
    litros: v.number(),
    valorTotal: v.number(),
    tipoCombustivel,
    tanqueCheio: v.boolean(),
    posto: v.optional(v.string()),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    notaFiscalId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const veiculo = await ctx.db.get(args.veiculoId);
    if (!veiculo || veiculo.empresaId !== usuario.empresaId) {
      throw new ConvexError("Veículo não encontrado.");
    }

    const litros = validarLitros(args.litros);
    validarValor(args.valorTotal);

    const agora = Date.now();
    const dataEm = args.dataEm ?? agora;
    if (dataEm > agora + DIA) {
      throw new ConvexError("A data do abastecimento não pode estar no futuro.");
    }

    const anterior = await anteriorDe(ctx, args.veiculoId, dataEm);
    const seguinte = await posteriorDe(ctx, args.veiculoId, dataEm);

    // Duas situações diferentes, e tratá-las igual quebra uma das duas:
    //
    // - Lançamento corrente (nada depois dele, data de hoje): é leitura atual
    //   de painel. Vale a regra 6 inteira — não retrocede e avança o veículo.
    // - Lançamento retroativo: a leitura é histórica e quase sempre MENOR que
    //   o hodômetro de hoje. Exigir que fosse maior tornaria impossível lançar
    //   a nota que chegou atrasada. Aqui o que se valida é a janela entre os
    //   vizinhos, e o veículo não é tocado.
    const corrente = !seguinte && dataEm > agora - DIA;
    if (corrente) {
      await avancarHodometro(
        ctx,
        veiculo,
        args.hodometro,
        "hodômetro do abastecimento",
      );
    } else {
      // Sem o teto de salto que a regra 6 aplica ao lançamento corrente: entre
      // dois abastecimentos de meses atrás a diferença passa de 5.000 km com
      // facilidade, e o que limita o valor aqui são os próprios vizinhos.
      if (!Number.isInteger(args.hodometro) || args.hodometro < 0) {
        throw new ConvexError("Informe o hodômetro em quilômetros inteiros.");
      }
      const piso = anterior?.hodometro ?? 0;
      const teto = seguinte?.hodometro ?? veiculo.hodometroAtual;
      if (args.hodometro < piso) {
        throw new ConvexError(
          `O hodômetro informado (${args.hodometro.toLocaleString("pt-BR")} km) é menor que o do abastecimento anterior (${piso.toLocaleString("pt-BR")} km). Confira a data.`,
        );
      }
      if (args.hodometro > teto) {
        throw new ConvexError(
          `O hodômetro informado (${args.hodometro.toLocaleString("pt-BR")} km) é maior que o registrado depois desta data (${teto.toLocaleString("pt-BR")} km). Confira a data.`,
        );
      }
    }

    if (args.motoristaId) {
      const motorista = await ctx.db.get(args.motoristaId);
      if (!motorista || motorista.empresaId !== usuario.empresaId) {
        throw new ConvexError("Motorista não encontrado.");
      }
    }

    // O contrato que cobria a DATA do abastecimento, não o de hoje.
    const contrato = await contratoCobrindo(ctx, args.veiculoId, dataEm);
    const responsavel =
      args.responsavelFinanceiro ?? contrato?.combustivelPorConta ?? "empresa";

    const derivados = calcularDerivados(anterior, {
      hodometro: args.hodometro,
      litros,
      valorTotal: args.valorTotal,
      tanqueCheio: args.tanqueCheio,
    });

    const abastecimentoId = await ctx.db.insert("abastecimentos", {
      empresaId: usuario.empresaId,
      veiculoId: args.veiculoId,
      motoristaId: args.motoristaId,
      contratoId: contrato?._id,
      dataEm,
      hodometro: args.hodometro,
      litros,
      valorTotal: args.valorTotal,
      tipoCombustivel: args.tipoCombustivel,
      posto: args.posto?.trim() || undefined,
      tanqueCheio: args.tanqueCheio,
      responsavelFinanceiro: responsavel,
      notaFiscalId: args.notaFiscalId,
      ...derivados,
      registradoPor: usuario.clerkId,
    });

    await recalcularSeguinte(ctx, args.veiculoId, dataEm);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "abastecimentos",
      registroId: abastecimentoId,
      acao: "criar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      depois: {
        veiculoId: args.veiculoId,
        dataEm,
        hodometro: args.hodometro,
        litros,
        valorTotal: args.valorTotal,
        tanqueCheio: args.tanqueCheio,
        responsavelFinanceiro: responsavel,
      },
    });

    return { abastecimentoId, ...derivados };
  },
});

// Reclassificar é a correção que mais acontece: o motorista abastece o veículo
// de comodato e o lançamento nasce "empresa" porque o contrato ainda não estava
// aberto no sistema. Mudar quem paga é mudar quanto alguém deve — o log guarda
// o antes.
//
// `tanqueCheio` entra aqui porque marcar errado é o outro erro comum, e ele
// invalida o consumo dos dois lados da série.
export const reclassificar = mutation({
  args: {
    abastecimentoId: v.id("abastecimentos"),
    responsavelFinanceiro: v.optional(responsavelFinanceiro),
    valorTotal: v.optional(v.number()),
    litros: v.optional(v.number()),
    tanqueCheio: v.optional(v.boolean()),
    posto: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const registro = await ctx.db.get(args.abastecimentoId);
    if (!registro || registro.empresaId !== usuario.empresaId) {
      throw new ConvexError("Abastecimento não encontrado.");
    }

    if (args.valorTotal !== undefined) validarValor(args.valorTotal);
    const litros =
      args.litros !== undefined ? validarLitros(args.litros) : registro.litros;

    const atual = {
      hodometro: registro.hodometro,
      litros,
      valorTotal: args.valorTotal ?? registro.valorTotal,
      tanqueCheio: args.tanqueCheio ?? registro.tanqueCheio,
    };
    const anterior = await anteriorDe(
      ctx,
      registro.veiculoId,
      registro.dataEm,
      registro._id,
    );
    const derivados = calcularDerivados(anterior, atual);

    const depois = {
      ...atual,
      responsavelFinanceiro:
        args.responsavelFinanceiro ?? registro.responsavelFinanceiro,
      posto:
        args.posto !== undefined ? args.posto.trim() || undefined : registro.posto,
      kmPercorridos: derivados.kmPercorridos,
      consumoKmL: derivados.consumoKmL,
      custoPorKm: derivados.custoPorKm,
    };

    await ctx.db.patch(registro._id, depois);
    // Trocar `tanqueCheio` ou os litros muda a base do abastecimento seguinte.
    await recalcularSeguinte(ctx, registro.veiculoId, registro.dataEm);

    await registrarLog(ctx, {
      empresaId: usuario.empresaId,
      tabela: "abastecimentos",
      registroId: registro._id,
      acao: "alterar",
      autorTipo: "usuario",
      autorId: usuario.clerkId,
      antes: {
        litros: registro.litros,
        valorTotal: registro.valorTotal,
        tanqueCheio: registro.tanqueCheio,
        responsavelFinanceiro: registro.responsavelFinanceiro,
        consumoKmL: registro.consumoKmL,
      },
      depois,
    });
  },
});

// Só admin, com motivo. Abastecimento duplicado acontece (sinal ruim, botão
// apertado duas vezes) e corrigir valor não resolve duplicata. O log guarda o
// registro inteiro antes de sumir — é o que sobra dele.
export const remover = mutation({
  args: { abastecimentoId: v.id("abastecimentos"), motivo: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const registro = await ctx.db.get(args.abastecimentoId);
    if (!registro || registro.empresaId !== admin.empresaId) {
      throw new ConvexError("Abastecimento não encontrado.");
    }
    const motivo = args.motivo.trim();
    if (motivo.length < 5) {
      throw new ConvexError("Descreva o motivo da exclusão.");
    }

    await registrarLog(ctx, {
      empresaId: admin.empresaId,
      tabela: "abastecimentos",
      registroId: registro._id,
      acao: "inativar",
      autorTipo: "usuario",
      autorId: admin.clerkId,
      antes: {
        veiculoId: registro.veiculoId,
        dataEm: registro.dataEm,
        hodometro: registro.hodometro,
        litros: registro.litros,
        valorTotal: registro.valorTotal,
        responsavelFinanceiro: registro.responsavelFinanceiro,
        registradoPor: registro.registradoPor,
      },
      depois: { removido: true, motivo },
    });

    await ctx.db.delete(registro._id);
    // O seguinte media contra este. Sem o recálculo ficaria com um km/l que
    // não corresponde a nenhum par de leituras existente.
    await recalcularSeguinte(
      ctx,
      registro.veiculoId,
      registro.dataEm,
      registro._id,
    );
  },
});
