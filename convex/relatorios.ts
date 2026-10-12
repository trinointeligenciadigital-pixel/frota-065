import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireRole } from "./lib/auth";

// Os números do painel, em série temporal.
//
// Uma query só para todos os gráficos, e não uma por gráfico: o filtro de
// período e de veículo tem que valer para tudo que está abaixo dele na tela. Se
// cada gráfico buscasse o seu, dois deles discordariam durante a recarga — e um
// painel que se contradiz é pior que um painel vazio.
//
// A regra do dinheiro vale aqui como em todo lugar: `responsavelFinanceiro`
// separa o que é custo DA EMPRESA do que é conta do comodatário. O filtro
// padrão é "empresa", porque é a única soma que responde "quanto a frota me
// custou".

const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

// Chave "2026-08" e rótulo "ago/26". A chave ordena; o rótulo é lido. Ambos em
// America/Cuiaba, o mesmo fuso das telas — usar UTC jogaria o lançamento das
// 21h de 31/07 para agosto.
const FUSO = "America/Cuiaba";

function mesDe(ms: number): { chave: string; rotulo: string } {
  const data = new Date(ms);
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(data);
  const ano = partes.find((p) => p.type === "year")?.value ?? "0000";
  const mes = partes.find((p) => p.type === "month")?.value ?? "00";
  const rotulo = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    month: "short",
    year: "2-digit",
  })
    .format(data)
    .replace(".", "");
  return { chave: `${ano}-${mes}`, rotulo };
}

// Os meses do intervalo, inclusive os vazios. Sem isso o gráfico "pula" o mês
// em que nada foi lançado, e a linha do tempo passa a mentir sobre o ritmo.
function mesesDoIntervalo(desdeEm: number, ateEm: number) {
  const meses: { chave: string; rotulo: string }[] = [];
  const cursor = new Date(desdeEm);
  cursor.setDate(1);
  cursor.setHours(12, 0, 0, 0);
  const limite = new Date(ateEm);

  while (cursor.getTime() <= limite.getTime() && meses.length < 36) {
    const m = mesDe(cursor.getTime());
    if (!meses.some((x) => x.chave === m.chave)) meses.push(m);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return meses;
}

type Filtros = {
  desdeEm: number;
  ateEm: number;
  veiculoId?: Id<"veiculos">;
  responsavel?: "empresa" | "comodatario" | "motorista";
};

function passaNoFiltro(
  filtros: Filtros,
  item: { veiculoId: Id<"veiculos">; responsavelFinanceiro: string },
): boolean {
  if (filtros.veiculoId && item.veiculoId !== filtros.veiculoId) return false;
  if (filtros.responsavel && item.responsavelFinanceiro !== filtros.responsavel) {
    return false;
  }
  return true;
}

export const painel = query({
  args: {
    desdeEm: v.number(),
    ateEm: v.number(),
    veiculoId: v.optional(v.id("veiculos")),
    // Vazio = todos. O padrão da tela é "empresa"; aqui não se assume nada.
    responsavel: v.optional(responsavelFinanceiro),
  },
  handler: async (ctx, args) => {
    const usuario = await requireRole(ctx, ["admin", "gestor"]);
    const filtros: Filtros = args;
    const empresaId = usuario.empresaId;

    // Todas as leituras são faixas por índice (empresa + data). Nenhuma varre a
    // tabela inteira para depois filtrar em memória.
    const [abastecimentos, manutencoes, despesas, multas, movimentacoes] =
      await Promise.all([
        ctx.db
          .query("abastecimentos")
          .withIndex("by_empresa_data", (q) =>
            q
              .eq("empresaId", empresaId)
              .gte("dataEm", args.desdeEm)
              .lte("dataEm", args.ateEm),
          )
          .collect(),
        ctx.db
          .query("manutencoes")
          .withIndex("by_empresa_data", (q) =>
            q
              .eq("empresaId", empresaId)
              .gte("dataEm", args.desdeEm)
              .lte("dataEm", args.ateEm),
          )
          .collect(),
        ctx.db
          .query("despesasViagem")
          .withIndex("by_empresa_data", (q) =>
            q
              .eq("empresaId", empresaId)
              .gte("dataEm", args.desdeEm)
              .lte("dataEm", args.ateEm),
          )
          .collect(),
        ctx.db
          .query("multas")
          .withIndex("by_empresa_cometida", (q) =>
            q
              .eq("empresaId", empresaId)
              .gte("cometidaEm", args.desdeEm)
              .lte("cometidaEm", args.ateEm),
          )
          .collect(),
        ctx.db
          .query("movimentacoes")
          .withIndex("by_empresa_inicio", (q) =>
            q
              .eq("empresaId", empresaId)
              .gte("iniciadaEm", args.desdeEm)
              .lte("iniciadaEm", args.ateEm),
          )
          .collect(),
      ]);

    const meses = mesesDoIntervalo(args.desdeEm, args.ateEm);
    const porMes = new Map(
      meses.map((m) => [
        m.chave,
        {
          ...m,
          combustivel: 0,
          manutencao: 0,
          despesas: 0,
          multas: 0,
          // Consumo é média dos abastecimentos MEDIDOS do mês (dois tanques
          // cheios). Somar os não medidos como zero puxaria o km/l para baixo.
          somaConsumo: 0,
          medicoes: 0,
          km: 0,
        },
      ]),
    );

    const totais = { combustivel: 0, manutencao: 0, despesas: 0, multas: 0 };
    const porVeiculo = new Map<Id<"veiculos">, number>();

    function lancar(
      veiculoId: Id<"veiculos">,
      dataEm: number,
      categoria: "combustivel" | "manutencao" | "despesas" | "multas",
      valor: number,
    ) {
      const mes = porMes.get(mesDe(dataEm).chave);
      if (mes) mes[categoria] += valor;
      totais[categoria] += valor;
      porVeiculo.set(veiculoId, (porVeiculo.get(veiculoId) ?? 0) + valor);
    }

    for (const a of abastecimentos) {
      if (!passaNoFiltro(filtros, a)) continue;
      lancar(a.veiculoId, a.dataEm, "combustivel", a.valorTotal);
      if (a.consumoKmL !== undefined) {
        const mes = porMes.get(mesDe(a.dataEm).chave);
        if (mes) {
          mes.somaConsumo += a.consumoKmL;
          mes.medicoes += 1;
        }
      }
    }

    for (const m of manutencoes) {
      if (!passaNoFiltro(filtros, m)) continue;
      lancar(m.veiculoId, m.dataEm, "manutencao", m.valor ?? 0);
    }

    for (const d of despesas) {
      if (!passaNoFiltro(filtros, d)) continue;
      lancar(d.veiculoId, d.dataEm, "despesas", d.valor);
    }

    for (const multa of multas) {
      if (!passaNoFiltro(filtros, multa)) continue;
      // Multa cancelada ou com recurso deferido não é custo — é susto.
      if (multa.statusPagamento === "cancelada") continue;
      if (multa.statusRecurso === "deferido") continue;
      lancar(multa.veiculoId, multa.cometidaEm, "multas", multa.valor);
    }

    let kmTotal = 0;
    for (const mov of movimentacoes) {
      if (filtros.veiculoId && mov.veiculoId !== filtros.veiculoId) continue;
      if (mov.hodometroRetorno === undefined) continue;
      const km = mov.hodometroRetorno - mov.hodometroSaida;
      if (km <= 0) continue;
      kmTotal += km;
      const mes = porMes.get(mesDe(mov.iniciadaEm).chave);
      if (mes) mes.km += km;
    }

    const placas = new Map<Id<"veiculos">, string>();
    for (const veiculoId of porVeiculo.keys()) {
      const veiculo = await ctx.db.get(veiculoId);
      if (veiculo) placas.set(veiculoId, veiculo.placa);
    }

    const serie = meses.map((m) => {
      const dados = porMes.get(m.chave)!;
      return {
        chave: m.chave,
        rotulo: m.rotulo,
        combustivel: dados.combustivel,
        manutencao: dados.manutencao,
        despesas: dados.despesas,
        multas: dados.multas,
        total:
          dados.combustivel + dados.manutencao + dados.despesas + dados.multas,
        km: dados.km,
        consumoKmL:
          dados.medicoes > 0
            ? Math.round((dados.somaConsumo / dados.medicoes) * 100) / 100
            : null,
      };
    });

    const geral =
      totais.combustivel + totais.manutencao + totais.despesas + totais.multas;

    return {
      serie,
      totais: { ...totais, geral },
      kmTotal,
      // Custo por km só existe se houve km rodado no período. Dividir por zero
      // devolveria Infinity para a tela formatar.
      custoPorKm: kmTotal > 0 ? Math.round(geral / kmTotal) : null,
      ranking: [...porVeiculo.entries()]
        .map(([veiculoId, valor]) => ({
          veiculoId,
          placa: placas.get(veiculoId) ?? "—",
          valor,
        }))
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 8),
    };
  },
});
