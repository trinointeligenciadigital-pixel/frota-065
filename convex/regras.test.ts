/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  prazoDeIndicacao,
  severidadeDoPrazo,
  sugerirCondutor,
} from "./lib/multas";

const modules = import.meta.glob("./**/*.ts");

const DIA = 24 * 60 * 60 * 1000;

// As regras testadas aqui são as que quebram em silêncio num refactor: nada
// estoura, nenhum tipo reclama, e o erro só aparece meses depois — quando a
// multa chega, quando o comodato é discutido, quando o hodômetro não fecha.

// ─────────────────────────────────────────────────────────────────────────
// Cenário base: uma empresa, um veículo, dois motoristas com acesso.
// ─────────────────────────────────────────────────────────────────────────
async function cenario(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const empresaId = await ctx.db.insert("empresas", {
      nome: "065 Gelo Saborizado",
      ativo: true,
    });

    const perfilId = await ctx.db.insert("perfisPermissao", {
      empresaId,
      chave: "motorista_interno",
      nome: "Motorista interno",
      podeIniciarSaida: true,
      podeFinalizarRetorno: true,
      podeAbrirViagem: true,
      podeFazerCheckIn: true,
      podeAbastecer: true,
      podeLancarDespesa: true,
      podePreencherChecklist: true,
      podeComunicarAvaria: true,
      podeSolicitarManutencao: true,
      podeVerDocumentos: true,
      podeVerMultas: true,
      ehPadraoDoTipo: "motorista",
      ativo: true,
    });

    const veiculoId = await ctx.db.insert("veiculos", {
      empresaId,
      placa: "ABC1D23",
      tipo: "van",
      marca: "Fiat",
      modelo: "Ducato",
      ano: 2022,
      combustivel: "diesel",
      hodometroAtual: 100_000,
      status: "disponivel",
      tokenAcesso: "tok-veiculo",
      ativo: true,
    });

    async function criarMotorista(nome: string, cpf: string) {
      const motoristaId = await ctx.db.insert("motoristas", {
        empresaId,
        nome,
        cpf,
        telefone: "65999990000",
        tipo: "motorista",
        perfilId,
        pinHash: "hash",
        tentativasPin: 0,
        ativo: true,
      });
      await ctx.db.insert("permissoesVeiculo", {
        empresaId,
        motoristaId,
        veiculoId,
        ativo: true,
        concedidaPor: "clerk_admin",
      });
      return motoristaId;
    }

    const joao = await criarMotorista("João", "11111111111");
    const ana = await criarMotorista("Ana", "22222222222");

    return { empresaId, perfilId, veiculoId, joao, ana };
  });
}

async function abrirSessao(
  t: ReturnType<typeof convexTest>,
  base: { empresaId: Id<"empresas">; veiculoId: Id<"veiculos"> },
  motoristaId: Id<"motoristas">,
  token: string,
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("sessoesMotorista", {
      empresaId: base.empresaId,
      motoristaId,
      veiculoId: base.veiculoId,
      token,
      criadaEm: Date.now(),
      expiraEm: Date.now() + 12 * 60 * 60 * 1000,
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────
// Regra 6 — hodômetro nunca retrocede
// ─────────────────────────────────────────────────────────────────────────
describe("hodômetro", () => {
  test("recusa saída com hodômetro menor que o do veículo", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 99_000, // menor que os 100.000 do veículo
      }),
    ).rejects.toThrow();
  });

  test("avança o hodômetro do veículo na mesma transação", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
    });

    const veiculo = await t.run(async (ctx) => await ctx.db.get(base.veiculoId));
    expect(veiculo?.hodometroAtual).toBe(100_500);
  });

  test("recusa retorno com hodômetro menor que o da saída", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
    });

    await expect(
      t.mutation(api.movimentacoes.encerrar, {
        token: "sessao-joao",
        hodometroRetorno: 100_400,
      }),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Regra 2 — veículo em comodato não abre movimentação
// Regra 3 — um comodato ativo por revendedor
// ─────────────────────────────────────────────────────────────────────────
describe("comodato", () => {
  test("veículo com comodato ativo recusa abertura de saída", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "C-001",
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        inicioEm: Date.now() - 10 * DIA,
        hodometroEntrega: 100_000,
        status: "ativo",
        manutencaoPorConta: "comodatario",
        combustivelPorConta: "comodatario",
        multasPorConta: "comodatario",
        seguroPorConta: "empresa",
        documentacaoPorConta: "empresa",
        avariasPorConta: "comodatario",
        checkInCadaDias: 7,
        abertoPor: "clerk_admin",
      });
    });

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_500,
      }),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Regra 4 — a sessão carrega o veículo; nenhuma mutation aceita veiculoId do
// cliente. E movimentação aberta por um não é encerrada por outro.
// ─────────────────────────────────────────────────────────────────────────
describe("sessão e autoria", () => {
  test("quem não abriu a saída não consegue encerrá-la", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await abrirSessao(t, base, base.ana, "sessao-ana");

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
    });

    await expect(
      t.mutation(api.movimentacoes.encerrar, {
        token: "sessao-ana",
        hodometroRetorno: 100_800,
      }),
    ).rejects.toThrow();
  });

  test("sessão expirada não autoriza nada", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("sessoesMotorista", {
        empresaId: base.empresaId,
        motoristaId: base.joao,
        veiculoId: base.veiculoId,
        token: "sessao-velha",
        criadaEm: Date.now() - 20 * 60 * 60 * 1000,
        expiraEm: Date.now() - 8 * 60 * 60 * 1000,
      });
    });

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-velha",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_500,
      }),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Regra 8 — checklist de entrega e devolução exige os 6 ângulos
// ─────────────────────────────────────────────────────────────────────────
describe("checklist de comodato", () => {
  test("entrega sem os 6 ângulos é rejeitada", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const fotoId = await t.run(
      async (ctx) => await ctx.storage.store(new Blob(["foto"])),
    );

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        tipo: "entrega",
        hodometro: 100_100,
        itens: [],
        fotos: [{ storageId: fotoId, angulo: "frente" }],
      }),
    ).rejects.toThrow();
  });

  test("saída de uso comum aceita checklist sem foto", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        tipo: "saida",
        hodometro: 100_100,
        itens: [{ chave: "pneus", situacao: "ok" }],
        fotos: [],
      }),
    ).resolves.toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// O motor do prazo NIC e a sugestão de condutor
// ─────────────────────────────────────────────────────────────────────────
describe("prazo de indicação (CTB art. 257 §8º)", () => {
  test("conta 30 dias da notificação, não da infração", () => {
    const infracao = Date.UTC(2026, 0, 10);
    const notificacao = Date.UTC(2026, 1, 10); // um mês depois
    expect(prazoDeIndicacao(notificacao)).toBe(notificacao + 30 * DIA);
    // O erro clássico seria contar da infração — que daria um prazo já vencido.
    expect(prazoDeIndicacao(notificacao)).toBeGreaterThan(infracao + 30 * DIA);
  });

  test("classifica atenção em 10 dias e crítico em 5", () => {
    const agora = Date.now();
    expect(severidadeDoPrazo(agora + 20 * DIA, agora).severidade).toBe("normal");
    expect(severidadeDoPrazo(agora + 9 * DIA, agora).severidade).toBe("atencao");
    expect(severidadeDoPrazo(agora + 4 * DIA, agora).severidade).toBe("critico");
    expect(severidadeDoPrazo(agora - 1 * DIA, agora).severidade).toBe("expirado");
  });
});

describe("sugestão de condutor", () => {
  test("comodato ativo na data aponta o comodatário", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const infracao = Date.now() - 5 * DIA;

    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "C-001",
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        inicioEm: Date.now() - 30 * DIA,
        hodometroEntrega: 100_000,
        status: "ativo",
        manutencaoPorConta: "comodatario",
        combustivelPorConta: "comodatario",
        multasPorConta: "comodatario",
        seguroPorConta: "empresa",
        documentacaoPorConta: "empresa",
        avariasPorConta: "comodatario",
        checkInCadaDias: 7,
        abertoPor: "clerk_admin",
      });
    });

    const sugestao = await t.run(
      async (ctx) => await sugerirCondutor(ctx, base.veiculoId, infracao),
    );
    expect(sugestao.origemSugestao).toBe("contrato_comodato");
    expect(sugestao.motoristaSugeridoId).toBe(base.ana);
  });

  test("movimentação cobrindo o instante aponta o motorista", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const infracao = Date.now() - 5 * DIA;

    await t.run(async (ctx) => {
      await ctx.db.insert("movimentacoes", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        tipoUso: "interno",
        status: "encerrada",
        destino: "Rota centro",
        iniciadaEm: infracao - 2 * 60 * 60 * 1000,
        encerradaEm: infracao + 2 * 60 * 60 * 1000,
        hodometroSaida: 100_000,
        hodometroRetorno: 100_200,
      });
    });

    const sugestao = await t.run(
      async (ctx) => await sugerirCondutor(ctx, base.veiculoId, infracao),
    );
    expect(sugestao.origemSugestao).toBe("movimentacao");
    expect(sugestao.motoristaSugeridoId).toBe(base.joao);
  });

  test("duas movimentações cobrindo o instante não sugerem ninguém", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const infracao = Date.now() - 5 * DIA;

    await t.run(async (ctx) => {
      for (const motoristaId of [base.joao, base.ana]) {
        await ctx.db.insert("movimentacoes", {
          empresaId: base.empresaId,
          veiculoId: base.veiculoId,
          motoristaId,
          tipoUso: "interno",
          status: "aberta",
          destino: "Rota",
          iniciadaEm: infracao - 60 * 60 * 1000,
          hodometroSaida: 100_000,
        });
      }
    });

    const sugestao = await t.run(
      async (ctx) => await sugerirCondutor(ctx, base.veiculoId, infracao),
    );
    // Ambígua: adivinhar aqui seria escolher um culpado.
    expect(sugestao.origemSugestao).toBe("ambigua");
    expect(sugestao.motoristaSugeridoId).toBeUndefined();
  });

  test("movimentação encerrada antes da infração não sugere", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const infracao = Date.now() - 5 * DIA;

    await t.run(async (ctx) => {
      await ctx.db.insert("movimentacoes", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        tipoUso: "interno",
        status: "encerrada",
        destino: "Rota",
        iniciadaEm: infracao - 10 * DIA,
        encerradaEm: infracao - 9 * DIA,
        hodometroSaida: 100_000,
        hodometroRetorno: 100_100,
      });
    });

    const sugestao = await t.run(
      async (ctx) => await sugerirCondutor(ctx, base.veiculoId, infracao),
    );
    expect(sugestao.origemSugestao).toBe("nenhuma");
  });
});

// ─────────────────────────────────────────────────────────────────────────
// A regra que não se negocia: sugestão nunca vira indicação sozinha.
// ─────────────────────────────────────────────────────────────────────────
describe("indicação de condutor", () => {
  test("lançar a multa grava a sugestão mas nunca a indicação", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const infracao = Date.now() - 5 * DIA;

    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      await ctx.db.insert("movimentacoes", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        tipoUso: "interno",
        status: "encerrada",
        destino: "Rota",
        iniciadaEm: infracao - 60 * 60 * 1000,
        encerradaEm: infracao + 60 * 60 * 1000,
        hodometroSaida: 100_000,
        hodometroRetorno: 100_100,
      });
    });

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    const { multaId } = await comoAdmin.mutation(api.multas.registrar, {
      veiculoId: base.veiculoId,
      autoInfracao: "AB123456",
      orgaoAutuador: "DETRAN-MT",
      cometidaEm: infracao,
      notificadaEm: Date.now() - 2 * DIA,
      local: "BR-070, km 12",
      descricao: "Excesso de velocidade",
      valor: 19_520,
      pontos: 5,
      gravidade: "grave",
      responsavelFinanceiro: "empresa",
    });

    const multa = await t.run(async (ctx) => await ctx.db.get(multaId));
    expect(multa?.motoristaSugeridoId).toBe(base.joao);
    // O campo que transfere pontos continua vazio até um humano confirmar.
    expect(multa?.motoristaIndicadoId).toBeUndefined();
    expect(multa?.statusIndicacao).toBe("pendente");
  });

  test("indicar sem confirmação explícita é rejeitado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    const multaId = await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      return await ctx.db.insert("multas", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        autoInfracao: "AB999999",
        orgaoAutuador: "DETRAN-MT",
        cometidaEm: Date.now() - 5 * DIA,
        local: "BR-070",
        descricao: "Velocidade",
        valor: 19_520,
        pontos: 5,
        gravidade: "grave",
        prazoIndicacaoEm: Date.now() + 20 * DIA,
        statusIndicacao: "pendente",
        statusRecurso: "nao_recorrido",
        statusPagamento: "em_aberto",
        responsavelFinanceiro: "empresa",
        registradoPor: "clerk_admin",
      });
    });

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    await expect(
      comoAdmin.mutation(api.multas.indicar, {
        multaId,
        motoristaId: base.joao,
        confirmo: false,
      }),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Regra 1 — logsAuditoria é append-only e registra o que importa
// ─────────────────────────────────────────────────────────────────────────
describe("auditoria", () => {
  test("abrir movimentação deixa rastro com autor motorista", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
    });

    const logs = await t.run(async (ctx) =>
      ctx.db.query("logsAuditoria").collect(),
    );
    const log = logs.find((l) => l.tabela === "movimentacoes");
    expect(log).toBeDefined();
    expect(log?.acao).toBe("criar");
    expect(log?.autorTipo).toBe("motorista");
    expect(log?.autorId).toBe(base.joao);
  });
});
