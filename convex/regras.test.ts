/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  prazoDeIndicacao,
  severidadeDoPrazo,
  sugerirCondutor,
} from "./lib/multas";
import { situacaoDoPlano } from "./lib/manutencao";
import { bloqueiosDaAcao, textoDoBloqueio } from "./lib/acoesDoMotorista";
import { mensagemParaGestor } from "./lib/alertas";
import {
  classificarFato,
  compararNaFila,
  type FatoDaFila,
} from "./lib/fila";
import { corrigirPluralNoTexto, dias, plural } from "./lib/plural";
import { pendenciasPorVeiculo } from "../src/admin/pendencias";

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
// Saída bloqueada — UMA regra para a tela (botão desabilitado) e para a
// mutation (recusa). Se um dia divergirem, estes testes quebram.
// ─────────────────────────────────────────────────────────────────────────
describe("saída bloqueada: regra única da tela e do servidor", () => {
  async function comodatoDaAna(
    t: ReturnType<typeof convexTest>,
    base: Awaited<ReturnType<typeof cenario>>,
  ) {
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
  }

  const tentarAbrir = (t: ReturnType<typeof convexTest>) =>
    t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
    });

  test("comodato com outra pessoa: a tela e a mutation dizem a mesma coisa, com o nome", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios?.saida).toEqual([
      {
        motivo: "comodato",
        mensagem: "Veículo em comodato com Ana.",
        caminho: "Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria.",
      },
    ]);

    // A recusa é o mesmo texto (motivo + caminho) e carrega o código que a tela
    // usa para trocar "Iniciar saída" por "Voltar".
    await expect(tentarAbrir(t)).rejects.toMatchObject({
      data: {
        codigo: "SAIDA_BLOQUEADA",
        motivo: "comodato",
        mensagem: textoDoBloqueio(bloqueios!.saida[0]),
      },
    });
  });

  test("a query antiga (app instalado) devolve o primeiro motivo da MESMA regra, ou null", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const livre = await t.query(api.movimentacoes.bloqueioDeSaidaDaSessao, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(livre).toBeNull();

    await comodatoDaAna(t, base);
    await t.run(async (ctx) => {
      await ctx.db.patch(base.veiculoId, { status: "manutencao" });
    });
    const antiga = await t.query(api.movimentacoes.bloqueioDeSaidaDaSessao, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    const nova = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(antiga).toEqual(nova?.saida[0]);
    expect(antiga?.motivo).toBe("manutencao");
  });

  test("veículo parado para manutenção: bloqueia na tela e recusa na mutation", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.patch(base.veiculoId, { status: "manutencao" });
    });

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios?.saida.map((b) => b.motivo)).toEqual(["manutencao"]);

    await expect(tentarAbrir(t)).rejects.toMatchObject({
      data: {
        codigo: "SAIDA_BLOQUEADA",
        mensagem: bloqueios?.saida[0].mensagem,
      },
    });
  });

  test("veículo livre e motorista regular: nada bloqueia, e a saída abre", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios).toEqual({
      saida: [],
      abastecimento: [],
      manutencao: [],
      avaria: [],
    });
    await tentarAbrir(t);
  });

  test("CNH vencida, SOZINHA, recusa a saída com a data: a tela e o servidor dizem o mesmo e nada é gravado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    const validade = Date.now() - 40 * DIA;
    await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: validade });
    });
    // dd/mm no fuso de Cuiabá (UTC−4), como o resto do app mostra.
    const d = new Date(validade - 4 * 60 * 60 * 1000);
    const dataEsperada = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios?.saida).toEqual([
      {
        motivo: "cnh_vencida",
        mensagem: `CNH vencida em ${dataEsperada}. Procure o gestor.`,
      },
    ]);

    await expect(tentarAbrir(t)).rejects.toMatchObject({
      data: {
        codigo: "SAIDA_BLOQUEADA",
        motivo: "cnh_vencida",
        mensagem: bloqueios?.saida[0].mensagem,
      },
    });
    const movimentacoes = await t.run(
      async (ctx) => (await ctx.db.query("movimentacoes").collect()).length,
    );
    expect(movimentacoes).toBe(0);
  });

  test("CNH vencida não impede abastecer, lançar manutenção nem comunicar avaria (não é dirigir)", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: Date.now() - 40 * DIA });
    });

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios?.saida.map((b) => b.motivo)).toEqual(["cnh_vencida"]);
    expect(bloqueios?.abastecimento).toEqual([]);
    expect(bloqueios?.manutencao).toEqual([]);
    expect(bloqueios?.avaria).toEqual([]);
  });

  test("CNH vencida bloqueia, com a data; vencendo hoje ainda vale", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    // 16/09 ao meio-dia em Cuiabá (UTC−4) — como o formulário grava a data.
    const validade = Date.UTC(2026, 8, 16, 16, 0, 0);

    const resultado = await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: validade });
      const joao = (await ctx.db.get(base.joao))!;
      const veiculo = (await ctx.db.get(base.veiculoId))!;
      const consulta = async (agora: number) =>
        (
          await bloqueiosDaAcao(ctx, "saida", {
            motorista: joao,
            veiculo,
            agora,
            bloquearCnhVencida: true,
          })
        )[0] ?? null;
      return {
        // 17/09 às 17h Cuiabá (21h UTC): já passou o dia seguinte ao meio-dia.
        vencida: await consulta(Date.UTC(2026, 8, 17, 21, 0, 0)),
        // 16/09 às 15h Cuiabá: a CNH vence hoje e ainda vale hoje.
        venceHoje: await consulta(Date.UTC(2026, 8, 16, 19, 0, 0)),
      };
    });

    expect(resultado.vencida).toEqual({
      motivo: "cnh_vencida",
      mensagem: "CNH vencida em 16/09. Procure o gestor.",
    });
    expect(resultado.venceHoje).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Alerta de documento: dá baixa quando o documento volta a estar em dia.
// O caso real: o dev tinha "CRLV de QBX2A18 venceu há 52 dias" aberto ao lado
// de um CRLV com 320 dias, porque a data foi corrigida (não renovada) e a baixa
// só olhava "renovado".
// ─────────────────────────────────────────────────────────────────────────
describe("alerta de documento: baixa automática", () => {
  async function comCrlv(vencimentoEm: number) {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const documentoId = await t.run(async (ctx) => {
      return await ctx.db.insert("documentos", {
        empresaId: base.empresaId,
        escopo: "veiculo",
        veiculoId: base.veiculoId,
        tipo: "crlv",
        vencimentoEm,
        responsavelFinanceiro: "empresa",
        status: "vigente",
      });
    });
    return { t, documentoId };
  }
  const alertasDoDocumento = (
    t: ReturnType<typeof convexTest>,
    documentoId: Id<"documentos">,
  ) =>
    t.run(async (ctx) =>
      (await ctx.db.query("alertas").collect()).filter(
        (a) => a.referenciaId === documentoId,
      ),
    );

  test("vencido gera alerta; corrigir a data para o futuro e rodar o cron resolve", async () => {
    const { t, documentoId } = await comCrlv(Date.now() - 52 * DIA);

    await t.mutation(internal.crons.revisarVencimentos, {});
    const aberto = await alertasDoDocumento(t, documentoId);
    expect(aberto).toHaveLength(1);
    expect(aberto[0].tipo).toBe("documento_vencido");
    expect(aberto[0].resolvidoEm).toBeUndefined();

    // A data estava errada: quem edita não renova nada, só conserta o dado.
    await t.run(async (ctx) => {
      await ctx.db.patch(documentoId, { vencimentoEm: Date.now() + 320 * DIA });
    });
    await t.mutation(internal.crons.revisarVencimentos, {});

    const depois = await alertasDoDocumento(t, documentoId);
    expect(depois).toHaveLength(1);
    expect(depois[0].resolvidoEm).toBeDefined();
  });

  test("documento ainda vencendo mantém o alerta aberto", async () => {
    const { t, documentoId } = await comCrlv(Date.now() + 12 * DIA);

    await t.mutation(internal.crons.revisarVencimentos, {});
    await t.mutation(internal.crons.revisarVencimentos, {});

    const alertas = await alertasDoDocumento(t, documentoId);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].tipo).toBe("documento_vencendo");
    expect(alertas[0].resolvidoEm).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Veículo em comodato com OUTRA pessoa: saída, abastecimento e manutenção
// ficam bloqueados — só o comodatário lança. Avaria nunca. Uma função para a
// tela e para o servidor (lib/acoesDoMotorista.ts), com TODOS os motivos.
// ─────────────────────────────────────────────────────────────────────────
describe("ações do motorista em veículo em comodato", () => {
  async function comodatoDaAna(
    t: ReturnType<typeof convexTest>,
    base: Awaited<ReturnType<typeof cenario>>,
  ) {
    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "C-010",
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
  }

  const abastecer = (t: ReturnType<typeof convexTest>, token: string) =>
    t.mutation(api.abastecimentos.registrar, {
      token,
      hodometro: 100_100,
      litros: 40,
      valorTotal: 24_000,
      tipoCombustivel: "diesel",
      tanqueCheio: true,
    });

  const lancarManutencao = (t: ReturnType<typeof convexTest>, token: string) =>
    t.mutation(api.manutencoes.registrar, {
      token,
      tipo: "corretiva",
      descricao: "Troca das pastilhas de freio",
      hodometro: 100_100,
    });

  test("outra pessoa: saída, abastecimento e manutenção bloqueados, avaria livre — a tela e o servidor dizem o mesmo", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    expect(bloqueios?.saida.map((b) => b.motivo)).toEqual(["comodato"]);
    // Mesma mensagem e mesmo caminho nas três: a tela mostra UM bloco, não três
    // cadeados repetindo a frase.
    const doComodato = {
      motivo: "comodato",
      mensagem: "Veículo em comodato com Ana.",
      caminho: "Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria.",
    };
    expect(bloqueios?.saida).toEqual([doComodato]);
    expect(bloqueios?.abastecimento).toEqual([doComodato]);
    expect(bloqueios?.manutencao).toEqual([doComodato]);
    expect(bloqueios?.avaria).toEqual([]);

    // O servidor recusa com o mesmo texto que a tela mostra, e não grava nada.
    await expect(abastecer(t, "sessao-joao")).rejects.toMatchObject({
      data: {
        codigo: "ACAO_BLOQUEADA",
        mensagem: textoDoBloqueio(bloqueios!.abastecimento[0]),
      },
    });
    await expect(lancarManutencao(t, "sessao-joao")).rejects.toMatchObject({
      data: {
        codigo: "ACAO_BLOQUEADA",
        mensagem: textoDoBloqueio(bloqueios!.manutencao[0]),
      },
    });
    const gravado = await t.run(async (ctx) => ({
      abastecimentos: (await ctx.db.query("abastecimentos").collect()).length,
      manutencoes: (await ctx.db.query("manutencoes").collect()).length,
      hodometro: (await ctx.db.get(base.veiculoId))?.hodometroAtual,
    }));
    expect(gravado).toEqual({
      abastecimentos: 0,
      manutencoes: 0,
      hodometro: 100_000, // a recusa vem antes de avançar o hodômetro
    });
  });

  test("avaria nunca é bloqueada, mesmo em comodato de outra pessoa", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);

    const fotoId = await t.run(
      async (ctx) => await ctx.storage.store(new Blob(["foto"])),
    );
    await t.mutation(api.avarias.registrar, {
      token: "sessao-joao",
      descricao: "Retrovisor quebrado no estacionamento",
      gravidade: "leve",
      fotoId,
    });

    const avarias = await t.run(
      async (ctx) => (await ctx.db.query("avarias").collect()).length,
    );
    expect(avarias).toBe(1);
  });

  test("o comodatário lança abastecimento e manutenção normalmente", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.ana, "sessao-ana");
    await comodatoDaAna(t, base);

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-ana",
      agora: Date.now(),
    });
    expect(bloqueios?.abastecimento).toEqual([]);
    expect(bloqueios?.manutencao).toEqual([]);
    expect(bloqueios?.avaria).toEqual([]);
    // A saída continua fora do fluxo dele: o dele é o check-in.
    expect(bloqueios?.saida.map((b) => b.motivo)).toEqual(["comodato"]);

    await abastecer(t, "sessao-ana");
    await lancarManutencao(t, "sessao-ana");
    const gravado = await t.run(async (ctx) => ({
      abastecimentos: (await ctx.db.query("abastecimentos").collect()).length,
      manutencoes: (await ctx.db.query("manutencoes").collect()).length,
    }));
    expect(gravado).toEqual({ abastecimentos: 1, manutencoes: 1 });
  });

  test("sem comodato, qualquer motorista com acesso abastece e lança manutenção (nada mudou)", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await abastecer(t, "sessao-joao");
    await lancarManutencao(t, "sessao-joao");
  });

  test("vários motivos: todos aparecem, um por linha, na tela e no erro do servidor", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);
    await t.run(async (ctx) => {
      await ctx.db.patch(base.veiculoId, { status: "manutencao" });
    });

    const bloqueios = await t.query(api.acoesMotorista.bloqueios, {
      token: "sessao-joao",
      agora: Date.now(),
    });
    // Na ordem do que o motorista resolve: o que é do veículo, oficina antes de comodato.
    expect(bloqueios?.saida).toEqual([
      {
        motivo: "manutencao",
        mensagem: "Veículo parado para manutenção. Procure o gestor.",
      },
      {
        motivo: "comodato",
        mensagem: "Veículo em comodato com Ana.",
        caminho: "Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria.",
      },
    ]);

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_500,
      }),
    ).rejects.toMatchObject({
      data: {
        codigo: "SAIDA_BLOQUEADA",
        motivos: ["manutencao", "comodato"],
        mensagem:
          "Veículo parado para manutenção. Procure o gestor.\nVeículo em comodato com Ana. Saída, abastecimento e manutenção ficam com o comodatário. Você ainda pode comunicar avaria.",
      },
    });
  });

  test("os três motivos da saída (CNH, oficina, comodato) aparecem juntos, nessa ordem", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await comodatoDaAna(t, base);

    const motivos = await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: Date.now() - 40 * DIA });
      await ctx.db.patch(base.veiculoId, { status: "manutencao" });
      const joao = (await ctx.db.get(base.joao))!;
      const veiculo = (await ctx.db.get(base.veiculoId))!;
      return (
        await bloqueiosDaAcao(ctx, "saida", {
          motorista: joao,
          veiculo,
          agora: Date.now(),
          bloquearCnhVencida: true,
        })
      ).map((b) => b.motivo);
    });
    expect(motivos).toEqual(["cnh_vencida", "manutencao", "comodato"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// O checklist de saída só existe junto com a saída. O caso real: o João (CNH
// vencida) enviou o checklist de saída da RTA5E09, que estava em comodato com
// outra pessoa; o servidor gravou o checklist e só DEPOIS recusou a saída.
// Sobrou no banco "Saída · 122.780 km · João" de uma saída que não aconteceu —
// e num comodato isso é prova falsa.
// ─────────────────────────────────────────────────────────────────────────
describe("checklist de saída só existe junto com a saída", () => {
  async function comodatoDaAna(
    t: ReturnType<typeof convexTest>,
    base: Awaited<ReturnType<typeof cenario>>,
  ) {
    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "C-007",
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
  }

  const checklistDeSaida = (hodometro = 100_000) => ({
    tipo: "saida" as const,
    hodometro,
    itens: [{ chave: "pneus", situacao: "ok" as const }],
    fotos: [],
  });

  const preenchimento = (hodometro = 100_000) => ({
    hodometro,
    itens: [{ chave: "pneus", situacao: "ok" as const }],
    fotos: [],
  });

  async function contagens(t: ReturnType<typeof convexTest>) {
    return await t.run(async (ctx) => ({
      checklists: (await ctx.db.query("checklists").collect()).length,
      movimentacoes: (await ctx.db.query("movimentacoes").collect()).length,
    }));
  }

  test("comodato com outra pessoa + CNH vencida: gravar o checklist pela API falha e não deixa registro", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);
    await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: Date.now() - 40 * DIA });
    });

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        ...checklistDeSaida(),
      }),
    ).rejects.toMatchObject({
      // O caso real, completo: a CNH vencida E o comodato de outra pessoa.
      data: {
        codigo: "SAIDA_BLOQUEADA",
        motivo: "cnh_vencida",
        motivos: ["cnh_vencida", "comodato"],
      },
    });

    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
  });

  test("veículo parado para manutenção: o checklist de saída também é recusado e nada é gravado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.patch(base.veiculoId, { status: "manutencao" });
    });

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        ...checklistDeSaida(),
      }),
    ).rejects.toMatchObject({
      data: { codigo: "SAIDA_BLOQUEADA", motivo: "manutencao" },
    });
    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
  });

  test("motorista sem acesso ao veículo: recusado, nada gravado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      const concessao = await ctx.db
        .query("permissoesVeiculo")
        .withIndex("by_motorista_veiculo", (q) =>
          q.eq("motoristaId", base.joao).eq("veiculoId", base.veiculoId),
        )
        .first();
      await ctx.db.patch(concessao!._id, { ativo: false });
    });

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        ...checklistDeSaida(),
      }),
    ).rejects.toThrow();
    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
  });

  test("saída pedida COM checklist em veículo de comodato alheio: nem saída nem checklist", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await comodatoDaAna(t, base);

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_500,
        checklist: preenchimento(),
      }),
    ).rejects.toMatchObject({ data: { codigo: "SAIDA_BLOQUEADA" } });

    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
    const veiculo = await t.run(async (ctx) => ctx.db.get(base.veiculoId));
    expect(veiculo?.hodometroAtual).toBe(100_000);
  });

  test("a saída falha por outro motivo (hodômetro menor, destino em branco): o checklist não sobra", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 99_000, // menor que os 100.000 do veículo
        checklist: preenchimento(),
      }),
    ).rejects.toThrow();
    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "   ",
        hodometroSaida: 100_500,
        checklist: preenchimento(),
      }),
    ).rejects.toThrow();

    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
  });

  test("saída aceita: checklist e saída nascem juntos, o checklist amarrado à saída", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const { movimentacaoId } = await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_500,
      // O checklist foi preenchido com o hodômetro de ANTES (100.000): é
      // conferido contra o valor anterior à saída, não contra o novo.
      checklist: preenchimento(100_000),
    });

    const gravados = await t.run(async (ctx) => ctx.db.query("checklists").collect());
    expect(gravados).toHaveLength(1);
    expect(gravados[0]).toMatchObject({
      tipo: "saida",
      movimentacaoId,
      motoristaId: base.joao,
      hodometro: 100_000,
    });
    const veiculo = await t.run(async (ctx) => ctx.db.get(base.veiculoId));
    expect(veiculo?.hodometroAtual).toBe(100_500);
  });

  test("o comodatário registra o checklist do carro dele (avulso), mas não abre saída", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.ana, "sessao-ana");
    await comodatoDaAna(t, base);

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-ana",
        ...checklistDeSaida(),
      }),
    ).resolves.toBeDefined();
    expect((await contagens(t)).checklists).toBe(1);

    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-ana",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_500,
      }),
    ).rejects.toMatchObject({ data: { codigo: "SAIDA_BLOQUEADA" } });
  });

  test("CNH vencida SOZINHA, com o veículo disponível, recusa o checklist de saída (mesma regra da saída) e nada é gravado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.patch(base.joao, { cnhValidade: Date.now() - 40 * DIA });
    });

    await expect(
      t.mutation(api.checklists.registrar, {
        token: "sessao-joao",
        ...checklistDeSaida(),
      }),
    ).rejects.toMatchObject({
      data: { codigo: "SAIDA_BLOQUEADA", motivo: "cnh_vencida" },
    });
    expect(await contagens(t)).toEqual({ checklists: 0, movimentacoes: 0 });
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Fila do dia — gravidade e ordem. Os testes dão a cada nível um caso próprio:
// ninguém precisa de dado vencido no banco para ver as barras âmbar e cinza.
// ─────────────────────────────────────────────────────────────────────────
describe("fila do dia: severidade", () => {
  const sev = (f: FatoDaFila) => classificarFato(f)?.severidade;

  test("CRÍTICO: CNH vencida de motorista com acesso, CRLV ou IPVA vencido, revisão vencida", () => {
    expect(sev({ tipo: "cnh", diasParaVencer: -19, motoristaComAcesso: true })).toBe("critico");
    expect(sev({ tipo: "documento_veiculo", documento: "crlv", diasParaVencer: -51 })).toBe("critico");
    expect(sev({ tipo: "documento_veiculo", documento: "ipva", diasParaVencer: -72 })).toBe("critico");
    expect(sev({ tipo: "revisao", vencida: true, diasParaVencer: -98 })).toBe("critico");
    // e um revisão vencida só por km (sem data) também
    expect(sev({ tipo: "revisao", vencida: true })).toBe("critico");
  });

  test("ATENÇÃO: check-in atrasado, comprovação pendente, vence em até 15 dias", () => {
    expect(sev({ tipo: "checkin_atrasado", diasAtraso: 78 })).toBe("atencao");
    expect(sev({ tipo: "comprovacao_pendente", diasSemComprovacao: 73 })).toBe("atencao");
    expect(sev({ tipo: "comprovacao_pendente", diasSemComprovacao: 400 })).toBe("atencao"); // nunca vira crítico
    expect(sev({ tipo: "documento_veiculo", documento: "seguro", diasParaVencer: 15 })).toBe("atencao");
    expect(sev({ tipo: "cnh", diasParaVencer: 10, motoristaComAcesso: true })).toBe("atencao");
    expect(sev({ tipo: "cnh", diasParaVencer: 0, motoristaComAcesso: true })).toBe("atencao"); // vence hoje
  });

  test("INFORMATIVO: vence entre 16 e 30 dias", () => {
    expect(sev({ tipo: "documento_veiculo", documento: "crlv", diasParaVencer: 16 })).toBe("informativo");
    expect(sev({ tipo: "documento_veiculo", documento: "ipva", diasParaVencer: 25 })).toBe("informativo");
    expect(sev({ tipo: "cnh", diasParaVencer: 30, motoristaComAcesso: true })).toBe("informativo");
  });

  test("os limites: 15 é atenção, 16 é informativo, 30 é informativo, 31 fica fora da fila", () => {
    const doc = (d: number): FatoDaFila => ({ tipo: "documento_veiculo", documento: "crlv", diasParaVencer: d });
    expect(sev(doc(15))).toBe("atencao");
    expect(sev(doc(16))).toBe("informativo");
    expect(sev(doc(30))).toBe("informativo");
    expect(classificarFato(doc(31))).toBeNull();
  });

  test("os casos de borda: CNH vencida sem acesso a veículo é só atenção; seguro vencido não é crítico", () => {
    expect(sev({ tipo: "cnh", diasParaVencer: -5, motoristaComAcesso: false })).toBe("atencao");
    expect(sev({ tipo: "documento_veiculo", documento: "seguro", diasParaVencer: -5 })).toBe("atencao");
    expect(sev({ tipo: "documento_veiculo", documento: "licenciamento", diasParaVencer: -5 })).toBe("atencao");
  });

  test("os sinais ao vivo: avaria crítica e prazo de multa são críticos; saída esquecida só passa de 96h", () => {
    expect(sev({ tipo: "avaria_critica", diasEmAberto: 2 })).toBe("critico");
    expect(sev({ tipo: "prazo_multa", diasParaVencer: 3 })).toBe("critico");
    expect(sev({ tipo: "saida_esquecida", horasEmAberto: 40 })).toBe("atencao");
    expect(sev({ tipo: "saida_esquecida", horasEmAberto: 97 })).toBe("critico");
    expect(sev({ tipo: "motorista_sem_veiculo" })).toBe("atencao");
  });
});

describe("fila do dia: ordem", () => {
  type Item = { id: string; fato: FatoDaFila };
  const ordenar = (itens: Item[]) =>
    itens
      .map((i) => ({ id: i.id, classe: classificarFato(i.fato)! }))
      .sort((a, b) => compararNaFila(a.classe, b.classe))
      .map((i) => i.id);

  test("crítico antes de atenção antes de informativo", () => {
    expect(
      ordenar([
        { id: "info", fato: { tipo: "documento_veiculo", documento: "crlv", diasParaVencer: 20 } },
        { id: "atencao", fato: { tipo: "checkin_atrasado", diasAtraso: 3 } },
        { id: "critico", fato: { tipo: "avaria_critica", diasEmAberto: 1 } },
      ]),
    ).toEqual(["critico", "atencao", "info"]);
  });

  test("dentro do crítico: CNH vencida, depois documento do veículo, depois revisão, depois o resto", () => {
    expect(
      ordenar([
        { id: "avaria", fato: { tipo: "avaria_critica", diasEmAberto: 400 } },
        { id: "revisao", fato: { tipo: "revisao", vencida: true, diasParaVencer: -98 } },
        { id: "crlv", fato: { tipo: "documento_veiculo", documento: "crlv", diasParaVencer: -51 } },
        { id: "cnh", fato: { tipo: "cnh", diasParaVencer: -19, motoristaComAcesso: true } },
      ]),
    ).toEqual(["cnh", "crlv", "revisao", "avaria"]);
  });

  test("desempate pelo maior atraso: o IPVA de 72 dias antes do CRLV de 51", () => {
    expect(
      ordenar([
        { id: "crlv-51", fato: { tipo: "documento_veiculo", documento: "crlv", diasParaVencer: -51 } },
        { id: "ipva-72", fato: { tipo: "documento_veiculo", documento: "ipva", diasParaVencer: -72 } },
      ]),
    ).toEqual(["ipva-72", "crlv-51"]);
  });

  test("entre os que ainda vão vencer, o que vence primeiro vem antes", () => {
    expect(
      ordenar([
        { id: "em-14", fato: { tipo: "documento_veiculo", documento: "seguro", diasParaVencer: 14 } },
        { id: "em-3", fato: { tipo: "documento_veiculo", documento: "seguro", diasParaVencer: 3 } },
      ]),
    ).toEqual(["em-3", "em-14"]);
  });

  test("a fila real do dev: CNH vencida na frente de toda revisão vencida", () => {
    expect(
      ordenar([
        { id: "revisao-98", fato: { tipo: "revisao", vencida: true, diasParaVencer: -98 } },
        { id: "comprovacao-73", fato: { tipo: "comprovacao_pendente", diasSemComprovacao: 73 } },
        { id: "checkin-78", fato: { tipo: "checkin_atrasado", diasAtraso: 78 } },
        { id: "cnh-19", fato: { tipo: "cnh", diasParaVencer: -19, motoristaComAcesso: true } },
        { id: "crlv-51", fato: { tipo: "documento_veiculo", documento: "crlv", diasParaVencer: -51 } },
        { id: "ipva-72", fato: { tipo: "documento_veiculo", documento: "ipva", diasParaVencer: -72 } },
      ]),
    ).toEqual([
      "cnh-19",
      "ipva-72",
      "crlv-51",
      "revisao-98",
      "checkin-78",
      "comprovacao-73",
    ]);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Plural e voz dos alertas — texto que o gestor lê todo dia
// ─────────────────────────────────────────────────────────────────────────
describe("plural correto", () => {
  test("1 dia, 0 dias, 98 dias — nunca 'dia(s)'", () => {
    expect(dias(1)).toBe("1 dia");
    expect(dias(0)).toBe("0 dias");
    expect(dias(2)).toBe("2 dias");
    expect(dias(98)).toBe("98 dias");
    expect(plural(1, "lançamento")).toBe("1 lançamento");
    expect(plural(3, "lançamento")).toBe("3 lançamentos");
  });

  test("corrige o texto antigo gravado com 'dia(s)'", () => {
    expect(corrigirPluralNoTexto("IPVA de ABC1D23 venceu há 1 dia(s).")).toBe(
      "IPVA de ABC1D23 venceu há 1 dia.",
    );
    expect(corrigirPluralNoTexto("vence em 12 dia(s) — e 30 dia(s)")).toBe(
      "vence em 12 dias — e 30 dias",
    );
  });
});

describe("alertas na voz do gestor", () => {
  const validade = Date.UTC(2026, 8, 16, 16, 0, 0); // 16/09 ao meio-dia em Cuiabá

  test("CNH vencida e vencendo falam de QUEM é a CNH, não 'Sua CNH'", () => {
    const base = {
      tipo: "cnh_vencendo" as const,
      mensagem: "Sua CNH venceu há 19 dia(s). Dirigir assim é infração gravíssima.",
      motoristaNome: "João Batista",
      cnhValidade: validade,
    };
    expect(mensagemParaGestor({ ...base, agora: validade + 19 * DIA + 3_600_000 })).toBe(
      "CNH de João Batista venceu há 19 dias.",
    );
    expect(mensagemParaGestor({ ...base, agora: validade - 1 * DIA + 3_600_000 })).toBe(
      "CNH de João Batista vence em 1 dia.",
    );
    expect(mensagemParaGestor({ ...base, agora: validade + 3_600_000 })).toBe(
      "CNH de João Batista vence hoje.",
    );
  });

  test("check-in atrasado diz o contrato e a pessoa", () => {
    expect(
      mensagemParaGestor({
        tipo: "checkin_atrasado",
        mensagem: "Check-in do comodato CMD-1 atrasado há 1 dia(s).",
        motoristaNome: "Ana Paula",
        contratoNumero: "CMD-1",
        diasAtrasoCheckIn: 1,
        agora: Date.now(),
      }),
    ).toBe("Check-in do comodato CMD-1 (Ana Paula) atrasado há 1 dia.");
  });

  test("alerta que já nasce na voz do gestor só tem o plural corrigido", () => {
    expect(
      mensagemParaGestor({
        tipo: "documento_vencido",
        mensagem: "IPVA de RTA5E09 venceu há 72 dia(s).",
      }),
    ).toBe("IPVA de RTA5E09 venceu há 72 dias.");
  });

  test("alertas.listar entrega a CNH na voz do gestor, o banco guarda a do motorista", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      await ctx.db.patch(base.joao, { cnhValidade: Date.now() - 19 * DIA - 3_600_000 });
      await ctx.db.insert("alertas", {
        empresaId: base.empresaId,
        tipo: "cnh_vencendo",
        referenciaTabela: "motoristas",
        referenciaId: base.joao,
        destinatario: "motorista",
        motoristaId: base.joao,
        severidade: "critico",
        mensagem: "Sua CNH venceu há 19 dia(s). Dirigir assim é infração gravíssima.",
        geradoEm: Date.now(),
      });
    });

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    const [alerta] = await comoAdmin.query(api.alertas.listar, { agora: Date.now() });
    expect(alerta.mensagem).toBe("CNH de João venceu há 19 dias.");

    // O texto do motorista (push) continua exatamente como o cron gravou.
    const gravado = await t.run(async (ctx) => (await ctx.db.query("alertas").first())?.mensagem);
    expect(gravado).toContain("Sua CNH venceu");
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Pendências por veículo — a lista de Veículos e a Fila do dia contam o mesmo
// ─────────────────────────────────────────────────────────────────────────
describe("pendências por veículo", () => {
  test("alertas.listar diz de qual veículo é o alerta de documento e de comprovação", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      const documentoId = await ctx.db.insert("documentos", {
        empresaId: base.empresaId,
        escopo: "veiculo",
        veiculoId: base.veiculoId,
        tipo: "ipva",
        vencimentoEm: Date.now() - 10 * DIA,
        responsavelFinanceiro: "empresa",
        status: "vencido",
      });
      await ctx.db.insert("alertas", {
        empresaId: base.empresaId,
        tipo: "documento_vencido",
        referenciaTabela: "documentos",
        referenciaId: documentoId,
        destinatario: "gestor",
        severidade: "critico",
        mensagem: "IPVA de ABC1D23 venceu há 10 dias.",
        geradoEm: Date.now(),
      });
      // Alerta de motorista (CNH) não é de veículo nenhum.
      await ctx.db.insert("alertas", {
        empresaId: base.empresaId,
        tipo: "cnh_vencendo",
        referenciaTabela: "motoristas",
        referenciaId: base.joao,
        destinatario: "motorista",
        motoristaId: base.joao,
        severidade: "atencao",
        mensagem: "Sua CNH vence em 5 dias.",
        geradoEm: Date.now(),
      });
    });

    const alertas = await t
      .withIdentity({ subject: "clerk_admin" })
      .query(api.alertas.listar, { agora: Date.now() });
    const doDocumento = alertas.find((a) => a.tipo === "documento_vencido");
    const daCnh = alertas.find((a) => a.tipo === "cnh_vencendo");
    expect(doDocumento?.veiculoId).toBe(base.veiculoId);
    expect(daCnh?.veiculoId).toBeUndefined();
  });

  test("conta revisão vencida e alertas de documento/comprovação; ignora o que está só vencendo", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const outro = await t.run(async (ctx) =>
      ctx.db.insert("veiculos", {
        empresaId: base.empresaId,
        placa: "ZZZ9Z99",
        tipo: "van",
        marca: "Renault",
        modelo: "Master",
        ano: 2021,
        combustivel: "diesel_s10",
        hodometroAtual: 1,
        status: "disponivel",
        tokenAcesso: "tok-2",
        ativo: true,
      }),
    );

    const contagem = pendenciasPorVeiculo(
      [
        { veiculoId: base.veiculoId, status: "vencida" },
        { veiculoId: base.veiculoId, status: "proxima" }, // só aviso: não conta
        { veiculoId: outro, status: "em_dia" },
      ],
      [
        { tipo: "documento_vencido", veiculoId: base.veiculoId },
        { tipo: "comprovacao_pendente", veiculoId: base.veiculoId },
        { tipo: "documento_vencendo", veiculoId: outro }, // vence, não venceu
        { tipo: "preventiva_vencida", veiculoId: base.veiculoId }, // já vem pelo plano
        { tipo: "cnh_vencendo" }, // sem veículo
      ],
    );

    // 1 revisão vencida + 1 documento vencido + 1 comprovação = 3.
    expect(contagem.get(base.veiculoId)).toBe(3);
    expect(contagem.has(outro)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Rota pública do QR — roda sem login, então o que ela devolve é vazamento
// potencial. O teste fixa os campos exatos: um campo novo quebra aqui.
// ─────────────────────────────────────────────────────────────────────────
describe("veiculoDoQr (rota pública)", () => {
  test("devolve SOMENTE placa e modelo de um veículo ativo", async () => {
    const t = convexTest(schema, modules);
    await cenario(t);

    const resposta = await t.query(api.acessoMotorista.veiculoDoQr, {
      tokenVeiculo: "tok-veiculo",
    });

    expect(resposta).toEqual({
      valido: true,
      placa: "ABC1D23",
      modelo: "Fiat Ducato",
    });
    expect(Object.keys(resposta).sort()).toEqual(["modelo", "placa", "valido"]);
  });

  test("veículo inativo ou token desconhecido: só { valido: false }, nenhum dado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    expect(
      await t.query(api.acessoMotorista.veiculoDoQr, {
        tokenVeiculo: "token-que-nao-existe",
      }),
    ).toEqual({ valido: false });

    await t.run(async (ctx) => {
      await ctx.db.patch(base.veiculoId, { ativo: false });
    });
    expect(
      await t.query(api.acessoMotorista.veiculoDoQr, {
        tokenVeiculo: "tok-veiculo",
      }),
    ).toEqual({ valido: false });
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
// Abastecimento — km/l só entre tanques cheios, e quem paga o litro
// ─────────────────────────────────────────────────────────────────────────
describe("abastecimento", () => {
  // O abastecimento anterior entra direto no banco, com data explícita: duas
  // mutations seguidas caem no mesmo milissegundo aqui dentro, e aí não haveria
  // "anterior" nenhum para medir.
  async function abastecimentoAnterior(
    t: ReturnType<typeof convexTest>,
    base: {
      empresaId: Id<"empresas">;
      veiculoId: Id<"veiculos">;
      joao: Id<"motoristas">;
    },
    dados: { hodometro: number; litros: number; tanqueCheio: boolean },
  ) {
    await t.run(async (ctx) => {
      await ctx.db.insert("abastecimentos", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        dataEm: Date.now() - 3 * DIA,
        hodometro: dados.hodometro,
        litros: dados.litros,
        valorTotal: 30_000,
        tipoCombustivel: "diesel",
        tanqueCheio: dados.tanqueCheio,
        responsavelFinanceiro: "empresa",
        registradoPor: base.joao,
      });
    });
  }

  test("dois tanques cheios produzem km/l", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await abastecimentoAnterior(t, base, {
      hodometro: 100_000,
      litros: 50,
      tanqueCheio: true,
    });

    const resultado = await t.mutation(api.abastecimentos.registrar, {
      token: "sessao-joao",
      hodometro: 100_500,
      litros: 50,
      valorTotal: 32_000,
      tipoCombustivel: "diesel",
      tanqueCheio: true,
    });

    expect(resultado.kmPercorridos).toBe(500);
    expect(resultado.consumoKmL).toBe(10);
    // Centavos por km: 32.000 centavos em 500 km.
    expect(resultado.custoPorKm).toBe(64);
  });

  test("tanque parcial registra o gasto mas não inventa km/l", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await abastecimentoAnterior(t, base, {
      hodometro: 100_000,
      litros: 50,
      tanqueCheio: true,
    });

    const resultado = await t.mutation(api.abastecimentos.registrar, {
      token: "sessao-joao",
      hodometro: 100_400,
      litros: 20,
      valorTotal: 12_000,
      tipoCombustivel: "diesel",
      tanqueCheio: false,
    });

    // Os km rodados são leitura de painel menos leitura de painel — valem
    // sempre. O consumo, não: 20 litros não cobrem os 400 km.
    expect(resultado.kmPercorridos).toBe(400);
    expect(resultado.consumoKmL).toBeUndefined();
    expect(resultado.custoPorKm).toBeUndefined();
  });

  test("sob comodato o combustível herda o contrato, não a escolha do motorista", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.ana, "sessao-ana");

    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "CMD-001",
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        inicioEm: Date.now() - 30 * DIA,
        hodometroEntrega: 99_000,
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

    const resultado = await t.mutation(api.abastecimentos.registrar, {
      token: "sessao-ana",
      hodometro: 100_200,
      litros: 40,
      valorTotal: 25_000,
      tipoCombustivel: "diesel",
      tanqueCheio: true,
      // Para a revendedora, "minha conta" e "comodatário" são a mesma pessoa
      // com contas diferentes. O contrato decide, e o litro dela não entra no
      // custo da empresa.
      porMinhaConta: true,
    });

    expect(resultado.responsavelFinanceiro).toBe("comodatario");
  });

  test("nota lançada com data velha não mexe no hodômetro e refaz o km/l do seguinte", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });

    // O que o motorista já lançou: sem anterior, não tem consumo.
    const { abastecimentoId } = await t.mutation(api.abastecimentos.registrar, {
      token: "sessao-joao",
      hodometro: 100_800,
      litros: 50,
      valorTotal: 32_000,
      tipoCombustivel: "diesel",
      tanqueCheio: true,
    });

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    await comoAdmin.mutation(api.abastecimentos.registrarPeloGestor, {
      veiculoId: base.veiculoId,
      dataEm: Date.now() - 5 * DIA,
      hodometro: 100_300,
      litros: 45,
      valorTotal: 29_000,
      tipoCombustivel: "diesel",
      tanqueCheio: true,
    });

    const veiculo = await t.run(async (ctx) => await ctx.db.get(base.veiculoId));
    // A leitura é histórica: o hodômetro de hoje continua sendo o de hoje.
    expect(veiculo?.hodometroAtual).toBe(100_800);

    const seguinte = await t.run(
      async (ctx) => await ctx.db.get(abastecimentoId),
    );
    // O lançamento do motorista passou a ter base de comparação.
    expect(seguinte?.kmPercorridos).toBe(500);
    expect(seguinte?.consumoKmL).toBe(10);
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
// Manutenção preventiva — "o que vier primeiro" e o ciclo que reancora
// ─────────────────────────────────────────────────────────────────────────
describe("plano preventivo", () => {
  test("vence pelo km mesmo com o prazo em dia", async () => {
    const agora = Date.now();
    // Alvo 200 km à frente (dentro da janela de 500) e ainda 60 dias de prazo.
    // É o caso que a planilha erra, porque ela só sabe contar um dos dois.
    const situacao = situacaoDoPlano(
      { proximaEmKm: 100_200, proximaEmData: agora + 60 * DIA },
      100_000,
      agora,
    );
    expect(situacao.status).toBe("proxima");
    expect(situacao.por).toBe("km");
  });

  test("vence pelo prazo mesmo com o km longe", async () => {
    const agora = Date.now();
    const situacao = situacaoDoPlano(
      { proximaEmKm: 140_000, proximaEmData: agora - 3 * DIA },
      100_000,
      agora,
    );
    expect(situacao.status).toBe("vencida");
    expect(situacao.por).toBe("data");
  });

  test("preventiva registrada reancora o ciclo no hodômetro do serviço", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const planoId = await t.run(async (ctx) =>
      ctx.db.insert("planosPreventivos", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        tipoServico: "Troca de óleo e filtro",
        intervaloKm: 10_000,
        intervaloDias: 180,
        ultimaEmKm: 92_000,
        ultimaEmData: Date.now() - 100 * DIA,
        proximaEmKm: 102_000,
        proximaEmData: Date.now() + 80 * DIA,
        responsavelFinanceiro: "empresa",
        ativo: true,
      }),
    );

    await t.mutation(api.manutencoes.registrar, {
      token: "sessao-joao",
      planoId,
      tipo: "preventiva",
      descricao: "Troca de óleo e filtro",
      hodometro: 100_500,
      valor: 42_000,
    });

    const plano = await t.run(async (ctx) => await ctx.db.get(planoId));
    // Sem isto, o plano continuaria cobrando uma revisão que já foi feita.
    expect(plano?.ultimaEmKm).toBe(100_500);
    expect(plano?.proximaEmKm).toBe(110_500);
  });

  test("serviço retroativo não empurra o plano para trás", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    const { planoId, ultimaEmData } = await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      const ultima = Date.now() - 10 * DIA;
      const id = await ctx.db.insert("planosPreventivos", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        tipoServico: "Troca de óleo e filtro",
        intervaloKm: 10_000,
        ultimaEmKm: 99_000,
        ultimaEmData: ultima,
        proximaEmKm: 109_000,
        responsavelFinanceiro: "empresa",
        ativo: true,
      });
      return { planoId: id, ultimaEmData: ultima };
    });

    // A nota que chega hoje, de um serviço de dois meses atrás, não pode
    // desfazer a troca que já reancorou o ciclo.
    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    await comoAdmin.mutation(api.manutencoes.registrarPeloGestor, {
      veiculoId: base.veiculoId,
      planoId,
      tipo: "preventiva",
      descricao: "Troca de óleo antiga",
      dataEm: Date.now() - 60 * DIA,
      hodometro: 95_000,
    });

    const plano = await t.run(async (ctx) => await ctx.db.get(planoId));
    expect(plano?.ultimaEmKm).toBe(99_000);
    expect(plano?.ultimaEmData).toBe(ultimaEmData);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Regra 7 — o motorista não aprova a própria comprovação
//
// Sob comodato o revendedor paga a manutenção, mas o ativo é da empresa: se
// ele pudesse comprovar sozinho, o campo não valeria nada.
// ─────────────────────────────────────────────────────────────────────────
describe("comprovação de manutenção", () => {
  test("serviço por conta do comodatário nasce pendente", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.ana, "sessao-ana");

    await t.run(async (ctx) => {
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "CC-2026-001",
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        inicioEm: Date.now() - 30 * DIA,
        hodometroEntrega: 99_000,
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

    const { manutencaoId } = await t.mutation(api.manutencoes.registrar, {
      token: "sessao-ana",
      tipo: "corretiva",
      descricao: "Pastilhas de freio",
      hodometro: 100_400,
      valor: 48_000,
    });

    const manutencao = await t.run(async (ctx) => ctx.db.get(manutencaoId));
    // O contrato manda em quem paga; o revendedor não é perguntado.
    expect(manutencao?.responsavelFinanceiro).toBe("comodatario");
    expect(manutencao?.statusComprovacao).toBe("pendente");
  });

  test("serviço por conta da empresa não pede comprovação a ninguém", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const { manutencaoId } = await t.mutation(api.manutencoes.registrar, {
      token: "sessao-joao",
      tipo: "corretiva",
      descricao: "Troca de lâmpada do farol",
      hodometro: 100_050,
      valor: 4_500,
    });

    const manutencao = await t.run(async (ctx) => ctx.db.get(manutencaoId));
    expect(manutencao?.responsavelFinanceiro).toBe("empresa");
    expect(manutencao?.statusComprovacao).toBe("dispensada");
  });

  test("aprovar comprovação exige identidade do painel", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    const manutencaoId = await t.run(async (ctx) =>
      ctx.db.insert("manutencoes", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        tipo: "corretiva",
        descricao: "Pastilhas de freio",
        dataEm: Date.now() - DIA,
        hodometro: 100_400,
        valor: 48_000,
        responsavelFinanceiro: "comodatario",
        statusComprovacao: "pendente",
        registradoPor: base.ana,
      }),
    );

    // Sem identidade Clerk não existe caminho até a aprovação — e o motorista
    // não tem uma. A regra não depende de disciplina de tela.
    await expect(
      t.mutation(api.manutencoes.aprovarComprovacao, { manutencaoId }),
    ).rejects.toThrow();

    const manutencao = await t.run(async (ctx) => ctx.db.get(manutencaoId));
    expect(manutencao?.statusComprovacao).toBe("pendente");
  });

  test("o gestor recebe o link da nota que vai comprovar", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });

    const comprovanteId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(["nota"])),
    );
    const lancar = (comprovante?: typeof comprovanteId) =>
      t.run(async (ctx) =>
        ctx.db.insert("manutencoes", {
          empresaId: base.empresaId,
          veiculoId: base.veiculoId,
          motoristaId: base.ana,
          tipo: "corretiva",
          descricao: comprovante ? "Com nota" : "Sem nota",
          dataEm: Date.now() - DIA,
          hodometro: 100_400,
          valor: 48_000,
          responsavelFinanceiro: "comodatario",
          statusComprovacao: "pendente",
          comprovanteId: comprovante,
          registradoPor: base.ana,
        }),
      );
    await lancar(comprovanteId);
    await lancar();

    const { itens } = await comoAdmin.query(api.manutencoes.listar, {});
    const comNota = itens.find((m) => m.descricao === "Com nota");
    const semNota = itens.find((m) => m.descricao === "Sem nota");

    // A tela só libera "Comprovar" depois de abrir este link; sem nota
    // anexada vem `null`, e a tela diz isso em vez de pedir uma conferência
    // impossível.
    expect(comNota?.comprovanteUrl).toEqual(expect.stringContaining("http"));
    expect(semNota?.comprovanteUrl).toBeNull();

    const doVeiculo = await comoAdmin.query(api.manutencoes.porVeiculo, {
      veiculoId: base.veiculoId,
    });
    expect(
      doVeiculo.itens.find((m) => m.descricao === "Com nota")?.comprovanteUrl,
    ).toEqual(expect.stringContaining("http"));
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Estado do veículo — derivado dos fatos, nunca restaurado do que ficou salvo
// ─────────────────────────────────────────────────────────────────────────
describe("status do veículo", () => {
  test("reativar devolve o veículo como disponível, não como inativo", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });

    await comoAdmin.mutation(api.veiculos.definirAtivo, {
      veiculoId: base.veiculoId,
      ativo: false,
    });
    await comoAdmin.mutation(api.veiculos.definirAtivo, {
      veiculoId: base.veiculoId,
      ativo: true,
    });

    const veiculo = await t.run(async (ctx) => ctx.db.get(base.veiculoId));
    // Restaurar o status guardado devolvia "inativo" — o próprio valor que a
    // inativação tinha escrito.
    expect(veiculo?.ativo).toBe(true);
    expect(veiculo?.status).toBe("disponivel");
  });

  test("veículo parado para manutenção não abre saída, e liberar recalcula o status", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });

    await comoAdmin.mutation(api.manutencoes.pararVeiculo, {
      veiculoId: base.veiculoId,
      motivo: "Embreagem patinando, foi para a oficina",
    });

    // A trava de `movimentacoes.abrir` existia desde o MVP 1 e nunca disparava,
    // porque nada gravava este status.
    await expect(
      t.mutation(api.movimentacoes.abrir, {
        token: "sessao-joao",
        tipoUso: "interno",
        destino: "Centro",
        hodometroSaida: 100_100,
      }),
    ).rejects.toThrow();

    const { status } = await comoAdmin.mutation(
      api.manutencoes.liberarVeiculo,
      { veiculoId: base.veiculoId },
    );
    expect(status).toBe("disponivel");

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_100,
    });
  });

  test("carro com saída aberta não é marcado como parado", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });

    await t.mutation(api.movimentacoes.abrir, {
      token: "sessao-joao",
      tipoUso: "interno",
      destino: "Centro",
      hodometroSaida: 100_100,
    });

    // A movimentação ficaria sem ninguém para dar retorno — e é o retorno que
    // fecha o hodômetro e o rastro do condutor.
    await expect(
      t.withIdentity({ subject: "clerk_admin" }).mutation(
        api.manutencoes.pararVeiculo,
        { veiculoId: base.veiculoId, motivo: "Barulho no motor" },
      ),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Prazo do check-in — derivado de `agora`, que vem de fora
// ─────────────────────────────────────────────────────────────────────────
describe("prazo do check-in", () => {
  test("o atraso acompanha o relógio recebido, não o do servidor", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    const inicioEm = Date.now() - 30 * DIA;
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
      await ctx.db.insert("contratosComodato", {
        empresaId: base.empresaId,
        numero: "CMD-2026-001",
        veiculoId: base.veiculoId,
        motoristaId: base.ana,
        inicioEm,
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

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });

    // Mesmo contrato, mesmo banco, dois relógios: o resultado tem que mudar.
    // Com `Date.now()` dentro da query, o número era o mesmo nos dois.
    const noDiaDaEntrega = await comoAdmin.query(api.comodatos.listar, {
      agora: inicioEm,
      apenasAtivos: true,
    });
    expect(noDiaDaEntrega[0].diasAtrasoCheckIn).toBe(0);

    const hoje = await comoAdmin.query(api.comodatos.listar, {
      agora: Date.now(),
      apenasAtivos: true,
    });
    expect(hoje[0].diasAtrasoCheckIn).toBe(23);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Alertas — um por fato, não um por estágio do fato
// ─────────────────────────────────────────────────────────────────────────
describe("alertas", () => {
  test("documento que passa de vencendo para vencido atualiza o alerta em vez de duplicar", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    const documentoId = await t.run(async (ctx) =>
      ctx.db.insert("documentos", {
        empresaId: base.empresaId,
        escopo: "veiculo",
        veiculoId: base.veiculoId,
        tipo: "crlv",
        vencimentoEm: Date.now() + 10 * DIA,
        responsavelFinanceiro: "empresa",
        status: "vigente",
      }),
    );

    await t.mutation(internal.crons.revisarVencimentos, {});
    const apos1 = await t.run(async (ctx) => ctx.db.query("alertas").collect());
    expect(apos1).toHaveLength(1);
    expect(apos1[0].tipo).toBe("documento_vencendo");
    expect(apos1[0].severidade).toBe("atencao");

    // O documento vence. Antes, isto criava um SEGUNDO alerta e deixava o
    // primeiro aberto: duas linhas do mesmo CRLV na lista do gestor.
    await t.run(async (ctx) => {
      await ctx.db.patch(documentoId, { vencimentoEm: Date.now() - 2 * DIA });
    });
    await t.mutation(internal.crons.revisarVencimentos, {});

    const apos2 = await t.run(async (ctx) => ctx.db.query("alertas").collect());
    expect(apos2).toHaveLength(1);
    expect(apos2[0]._id).toBe(apos1[0]._id);
    expect(apos2[0].tipo).toBe("documento_vencido");
    expect(apos2[0].severidade).toBe("critico");
    // Escalou: volta para o topo da lista.
    expect(apos2[0].geradoEm).toBeGreaterThan(apos1[0].geradoEm);
  });

  test("a limpeza leva os resolvidos antigos e não encosta nos abertos", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const agora = Date.now();

    const ids = await t.run(async (ctx) => {
      async function alerta(mensagem: string, resolvidoEm?: number) {
        return await ctx.db.insert("alertas", {
          empresaId: base.empresaId,
          tipo: "documento_vencido",
          referenciaTabela: "documentos",
          referenciaId: mensagem,
          destinatario: "gestor",
          severidade: "critico",
          mensagem,
          geradoEm: agora - 200 * DIA,
          resolvidoEm,
        });
      }
      return {
        // Resolvido há muito tempo: sai.
        velho: await alerta("resolvido velho", agora - 120 * DIA),
        // Resolvido esta semana: fica, ainda se pergunta por ele.
        recente: await alerta("resolvido recente", agora - 3 * DIA),
        // Aberto há 200 dias. Num índice do Convex, campo ausente ordena antes
        // de qualquer número — sem o piso no intervalo, a varredura pegaria
        // justamente este e apagaria a fila viva do gestor.
        aberto: await alerta("aberto e antigo"),
      };
    });

    const { removidos } = await t.mutation(
      internal.crons.limparAlertasResolvidos,
      {},
    );
    expect(removidos).toBe(1);

    const restantes = await t.run(async (ctx) =>
      ctx.db.query("alertas").collect(),
    );
    const sobreviventes = restantes.map((a) => a._id);
    expect(sobreviventes).not.toContain(ids.velho);
    expect(sobreviventes).toContain(ids.recente);
    expect(sobreviventes).toContain(ids.aberto);
  });

  test("rodar a rotina duas vezes no mesmo estado não mexe no alerta", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    await t.run(async (ctx) => {
      await ctx.db.insert("documentos", {
        empresaId: base.empresaId,
        escopo: "veiculo",
        veiculoId: base.veiculoId,
        tipo: "ipva",
        vencimentoEm: Date.now() - 5 * DIA,
        responsavelFinanceiro: "empresa",
        status: "vigente",
      });
    });

    await t.mutation(internal.crons.revisarVencimentos, {});
    const primeiro = await t.run(async (ctx) =>
      ctx.db.query("alertas").collect(),
    );
    const segundaRodada = await t.mutation(internal.crons.revisarVencimentos, {});

    const depois = await t.run(async (ctx) => ctx.db.query("alertas").collect());
    expect(depois).toHaveLength(1);
    expect(segundaRodada.alertasCriados).toBe(0);
    expect(depois[0].geradoEm).toBe(primeiro[0].geradoEm);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Avaria comunicada — a permissão existia desde o schema original sem
// mutation nem tela atrás dela; isto testa a mutation que fechou a lacuna.
// ─────────────────────────────────────────────────────────────────────────
describe("avaria comunicada", () => {
  test("motorista com permissão comunica e aparece na lista do veículo", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const fotoId = await t.run(async (ctx) => {
      const blob = new Blob(["foto"]);
      return await ctx.storage.store(blob);
    });

    const { avariaId } = await t.mutation(api.avarias.registrar, {
      token: "sessao-joao",
      descricao: "Arranhão no para-choque traseiro",
      gravidade: "leve",
      fotoId,
    });

    const registro = await t.run(async (ctx) => ctx.db.get(avariaId));
    expect(registro?.status).toBe("aberta");
    expect(registro?.motoristaId).toBe(base.joao);

    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    const doVeiculo = await comoAdmin.query(api.avarias.porVeiculo, {
      veiculoId: base.veiculoId,
    });
    expect(doVeiculo).toHaveLength(1);
    expect(doVeiculo[0].descricao).toBe("Arranhão no para-choque traseiro");
  });

  test("sem a permissão, a mutation recusa", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);

    // Concessão com a exceção explícita desligada — o mesmo padrão de
    // permissoesVeiculo.excecoes usado no resto do sistema.
    await t.run(async (ctx) => {
      const concessao = await ctx.db
        .query("permissoesVeiculo")
        .withIndex("by_motorista_veiculo", (q) =>
          q.eq("motoristaId", base.joao).eq("veiculoId", base.veiculoId),
        )
        .unique();
      if (concessao) {
        await ctx.db.patch(concessao._id, {
          excecoes: { podeComunicarAvaria: false },
        });
      }
    });
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const fotoId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(["foto"])),
    );

    await expect(
      t.mutation(api.avarias.registrar, {
        token: "sessao-joao",
        descricao: "Não devia registrar isto",
        gravidade: "leve",
        fotoId,
      }),
    ).rejects.toThrow();
  });

  test("descrição curta demais é recusada", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await abrirSessao(t, base, base.joao, "sessao-joao");

    const fotoId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(["foto"])),
    );

    // "Oi" tem menos de 5 caracteres — a mensagem tem que dizer o que
    // aconteceu, não só que algo aconteceu.
    await expect(
      t.mutation(api.avarias.registrar, {
        token: "sessao-joao",
        descricao: "Oi",
        gravidade: "leve",
        fotoId,
      }),
    ).rejects.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Checklist por veículo — ordem cronológica, não agrupada por tipo.
//
// A lacuna original: `checklists.porMovimentacao` e `meusDoVeiculo` existiam
// no backend e nenhuma tela chamava nenhuma das duas — o checklist de uso
// comum (saída/retorno) era invisível ao gestor. A correção trouxe
// `checklists.porVeiculo` com um índice novo (`by_veiculo_registrado`);
// este teste prova que ele ordena por tempo. O índice antigo disponível
// (`by_veiculo_tipo`) ordenaria por tipo primeiro — juntando todo "saida" e
// só depois todo "entrega", em vez de intercalar pela data real.
// ─────────────────────────────────────────────────────────────────────────
describe("checklists por veículo", () => {
  test("lista em ordem cronológica mesmo com tipos diferentes", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    const agora = Date.now();

    const ids = await t.run(async (ctx) => {
      // "entrega" (alfabeticamente antes de "saida") é o mais RECENTE;
      // "saida" é o mais ANTIGO. Ordenar por tipo em vez de tempo inverteria
      // a posição dos dois.
      const recente = await ctx.db.insert("checklists", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        tipo: "entrega",
        hodometro: 100_100,
        itens: [],
        fotos: [],
        registradoPor: base.joao,
        registradoEm: agora,
      });
      const antigo = await ctx.db.insert("checklists", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        motoristaId: base.joao,
        tipo: "saida",
        hodometro: 100_000,
        itens: [],
        fotos: [],
        registradoPor: base.joao,
        registradoEm: agora - 10 * DIA,
      });
      return { recente, antigo };
    });

    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    const lista = await t
      .withIdentity({ subject: "clerk_admin" })
      .query(api.checklists.porVeiculo, { veiculoId: base.veiculoId });

    expect(lista.map((c) => c._id)).toEqual([ids.recente, ids.antigo]);
  });
});

// ─────────────────────────────────────────────────────────────────────────
// Dois remendos de auditoria anterior, ambos "campo que não tinha como voltar
// a ficar vazio".
// ─────────────────────────────────────────────────────────────────────────
describe("limpar campo opcional", () => {
  test("manutencoes.reclassificar zera o valor com limparValor", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });

    const manutencaoId = await t.run(async (ctx) =>
      ctx.db.insert("manutencoes", {
        empresaId: base.empresaId,
        veiculoId: base.veiculoId,
        tipo: "corretiva",
        descricao: "Troca de pastilhas",
        dataEm: Date.now(),
        hodometro: 100_100,
        valor: 420_000, // digitado errado, dez vezes mais
        responsavelFinanceiro: "empresa",
        statusComprovacao: "dispensada",
        registradoPor: "clerk_admin",
      }),
    );

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    // Antes da correção, não existia um jeito de o valor voltar a "sem
    // valor" — só de trocar por outro número.
    await comoAdmin.mutation(api.manutencoes.reclassificar, {
      manutencaoId,
      limparValor: true,
    });

    const registro = await t.run(async (ctx) => ctx.db.get(manutencaoId));
    expect(registro?.valor).toBeUndefined();
  });

  test("documentos.atualizar limpa identificador com string vazia, não grava vazio", async () => {
    const t = convexTest(schema, modules);
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });

    const documentoId = await t.run(async (ctx) =>
      ctx.db.insert("documentos", {
        empresaId: base.empresaId,
        escopo: "veiculo",
        veiculoId: base.veiculoId,
        tipo: "crlv",
        identificador: "2026000123456",
        vencimentoEm: Date.now() + 30 * DIA,
        responsavelFinanceiro: "empresa",
        status: "vigente",
      }),
    );

    const comoAdmin = t.withIdentity({ subject: "clerk_admin" });
    // `?? documento.identificador` mantinha "" gravado — string vazia não é
    // nullish, então o `??` não caía no valor anterior nem virava undefined.
    await comoAdmin.mutation(api.documentos.atualizar, {
      documentoId,
      identificador: "",
    });

    const registro = await t.run(async (ctx) => ctx.db.get(documentoId));
    expect(registro?.identificador).toBeUndefined();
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

// ─────────────────────────────────────────────────────────────────────────
// Câmara fria: o cadastro liga o item no checklist do motorista
// ─────────────────────────────────────────────────────────────────────────
describe("câmara fria no cadastro do veículo", () => {
  async function comGestora(t: ReturnType<typeof convexTest>) {
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    return { base, comoAdmin: t.withIdentity({ subject: "clerk_admin" }) };
  }

  const cadastro = {
    tipo: "van" as const,
    marca: "Fiat",
    modelo: "Ducato",
    ano: 2022,
    combustivel: "diesel" as const,
  };

  test("a sessão do motorista diz se o veículo tem câmara fria", async () => {
    const t = convexTest(schema, modules);
    const { base, comoAdmin } = await comGestora(t);
    await abrirSessao(t, base, base.joao, "tok-joao");

    let sessao = await t.query(api.acessoMotorista.sessao, { token: "tok-joao" });
    expect(sessao.estado === "ativa" && sessao.veiculo.temCamaraFria).toBe(false);

    await comoAdmin.mutation(api.veiculos.atualizar, {
      veiculoId: base.veiculoId,
      ...cadastro,
      temCamaraFria: true,
    });
    sessao = await t.query(api.acessoMotorista.sessao, { token: "tok-joao" });
    expect(sessao.estado === "ativa" && sessao.veiculo.temCamaraFria).toBe(true);
  });

  test("salvar o cadastro sem o campo (cliente antigo) não desliga a câmara fria; desmarcar desliga", async () => {
    const t = convexTest(schema, modules);
    const { base, comoAdmin } = await comGestora(t);
    // O t.run serializa a resposta (undefined vira null): o "não tem" é
    // conferido como campo ausente no documento.
    const lerCampo = () =>
      t.run(async (ctx) => {
        const v = await ctx.db.get(base.veiculoId);
        return v && "temCamaraFria" in v ? v.temCamaraFria : "ausente";
      });

    await comoAdmin.mutation(api.veiculos.atualizar, {
      veiculoId: base.veiculoId,
      ...cadastro,
      temCamaraFria: true,
    });
    await comoAdmin.mutation(api.veiculos.atualizar, {
      veiculoId: base.veiculoId,
      ...cadastro,
    });
    expect(await lerCampo()).toBe(true);

    await comoAdmin.mutation(api.veiculos.atualizar, {
      veiculoId: base.veiculoId,
      ...cadastro,
      temCamaraFria: false,
    });
    expect(await lerCampo()).toBe("ausente");
  });
});

describe("documentos que nascem no cadastro", () => {
  async function comGestora(t: ReturnType<typeof convexTest>) {
    const base = await cenario(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("usuarios", {
        clerkId: "clerk_admin",
        empresaId: base.empresaId,
        nome: "Gestora",
        email: "gestora@065.com.br",
        papel: "admin",
        ativo: true,
      });
    });
    return { base, comoAdmin: t.withIdentity({ subject: "clerk_admin" }) };
  }

  const veiculoNovo = {
    placa: "QWE4R56",
    tipo: "van" as const,
    marca: "Fiat",
    modelo: "Ducato",
    ano: 2023,
    combustivel: "diesel" as const,
    hodometroAtual: 0,
  };

  const lerDocumentos = (t: ReturnType<typeof convexTest>) =>
    t.run(async (ctx) => await ctx.db.query("documentos").collect());

  test("o veículo nasce com os documentos preenchidos no cadastro", async () => {
    const t = convexTest(schema, modules);
    const { comoAdmin } = await comGestora(t);
    const vence = Date.now() + 200 * DIA;

    const { veiculoId } = await comoAdmin.mutation(api.veiculos.criar, {
      ...veiculoNovo,
      documentos: [
        { tipo: "crlv", vencimentoEm: vence, responsavelFinanceiro: "empresa" },
        {
          tipo: "seguro",
          vencimentoEm: vence,
          identificador: "AP-123",
          emissora: "Porto",
          responsavelFinanceiro: "empresa",
        },
      ],
    });

    const docs = await lerDocumentos(t);
    expect(docs.map((d) => d.tipo).sort()).toEqual(["crlv", "seguro"]);
    expect(docs.every((d) => d.veiculoId === veiculoId && d.escopo === "veiculo")).toBe(true);
    expect(docs.find((d) => d.tipo === "seguro")?.emissora).toBe("Porto");
  });

  test("tipo repetido recusa tudo: nem o veículo nasce", async () => {
    const t = convexTest(schema, modules);
    const { comoAdmin } = await comGestora(t);
    const vence = Date.now() + 200 * DIA;

    await expect(
      comoAdmin.mutation(api.veiculos.criar, {
        ...veiculoNovo,
        documentos: [
          { tipo: "ipva", vencimentoEm: vence, responsavelFinanceiro: "empresa" },
          { tipo: "ipva", vencimentoEm: vence, responsavelFinanceiro: "empresa" },
        ],
      }),
    ).rejects.toThrow("uma vez só");

    const placas = await t.run(async (ctx) =>
      (await ctx.db.query("veiculos").collect()).map((v) => v.placa),
    );
    expect(placas).not.toContain("QWE4R56");
    expect(await lerDocumentos(t)).toHaveLength(0);
  });

  test("na edição, tipo que já está em vigor é renovado, não cadastrado de novo", async () => {
    const t = convexTest(schema, modules);
    const { base, comoAdmin } = await comGestora(t);
    const vence = Date.now() + 200 * DIA;
    const cadastro = {
      veiculoId: base.veiculoId,
      tipo: "van" as const,
      marca: "Fiat",
      modelo: "Ducato",
      ano: 2022,
      combustivel: "diesel" as const,
    };

    await comoAdmin.mutation(api.veiculos.atualizar, {
      ...cadastro,
      documentos: [{ tipo: "crlv", vencimentoEm: vence, responsavelFinanceiro: "empresa" }],
    });
    await expect(
      comoAdmin.mutation(api.veiculos.atualizar, {
        ...cadastro,
        documentos: [{ tipo: "crlv", vencimentoEm: vence, responsavelFinanceiro: "empresa" }],
      }),
    ).rejects.toThrow("Renovar");
    expect(await lerDocumentos(t)).toHaveLength(1);
  });

  test("a CNH do cadastro do motorista vira documento; validade maior renova, menor corrige", async () => {
    const t = convexTest(schema, modules);
    const { base, comoAdmin } = await comGestora(t);
    const v1 = Date.now() + 100 * DIA;

    const { motoristaId } = await comoAdmin.mutation(api.motoristas.criar, {
      nome: "Carla",
      cpf: "52998224725",
      telefone: "65999990001",
      tipo: "motorista",
      cnhNumero: "123",
      cnhValidade: v1,
    });
    let cnhs = (await lerDocumentos(t)).filter((d) => d.tipo === "cnh");
    expect(cnhs).toHaveLength(1);
    expect(cnhs[0]).toMatchObject({
      motoristaId,
      vencimentoEm: v1,
      identificador: "123",
      responsavelFinanceiro: "motorista",
    });

    const editar = (cnhValidade: number, cnhNumero = "123") =>
      comoAdmin.mutation(api.motoristas.atualizar, {
        motoristaId,
        nome: "Carla",
        telefone: "65999990001",
        tipo: "motorista",
        perfilId: base.perfilId,
        cnhNumero,
        cnhValidade,
      });

    // Renovou: o antigo fica como "renovado", ligado ao novo.
    const v2 = v1 + 365 * DIA;
    await editar(v2);
    cnhs = (await lerDocumentos(t)).filter((d) => d.tipo === "cnh");
    expect(cnhs).toHaveLength(2);
    const antiga = cnhs.find((d) => d.vencimentoEm === v1)!;
    const nova = cnhs.find((d) => d.vencimentoEm === v2)!;
    expect(antiga.status).toBe("renovado");
    expect(nova.substituiDocumentoId).toBe(antiga._id);

    // Digitou errado: corrige no documento em vigor, sem novo registro.
    const v2corrigida = v2 - 10 * DIA;
    await editar(v2corrigida, "456");
    cnhs = (await lerDocumentos(t)).filter((d) => d.tipo === "cnh");
    expect(cnhs).toHaveLength(2);
    expect(cnhs.find((d) => d._id === nova._id)).toMatchObject({
      vencimentoEm: v2corrigida,
      identificador: "456",
    });

    // Salvar sem mudar nada não mexe no documento.
    await editar(v2corrigida, "456");
    expect((await lerDocumentos(t)).filter((d) => d.tipo === "cnh")).toHaveLength(2);
  });

  test("motorista sem validade de CNH não ganha documento", async () => {
    const t = convexTest(schema, modules);
    const { comoAdmin } = await comGestora(t);
    await comoAdmin.mutation(api.motoristas.criar, {
      nome: "Duda",
      cpf: "16899535009",
      telefone: "65999990002",
      tipo: "motorista",
    });
    expect(await lerDocumentos(t)).toHaveLength(0);
  });
});
