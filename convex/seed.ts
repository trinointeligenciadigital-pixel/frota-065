import { ConvexError, v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { criarHashPin } from "./lib/pin";
import { gerarToken } from "./lib/token";

// Dados de desenvolvimento.
//
// Existe por um motivo prático: o fluxo do motorista fica atrás de QR + CPF +
// PIN, então sem veículo e sem motorista cadastrados ninguém — nem o
// desenvolvedor — consegue abrir aquelas telas no navegador. Os testes cobrem
// as regras; isto cobre o "eu vi funcionando".
//
// É `internalMutation`: não fica exposta na internet. Roda pelo CLI:
//
//     npx convex run seed:popular
//     npx convex run seed:limpar
//
// PIN fixo e conhecido (123456) porque o objetivo é entrar rápido. Isso é
// exatamente o que não pode existir em produção — daí a recusa quando já houver
// movimentação real no banco.

const PIN_DEV = "123456";
const DIA_MS = 24 * 60 * 60 * 1000;

export const popular = internalMutation({
  args: { confirmo: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) {
      throw new ConvexError(
        "Nenhuma empresa ativa. Entre no painel e faça o bootstrap primeiro.",
      );
    }

    // Guarda contra rodar isto num banco que já tem operação de verdade: PIN
    // conhecido em cadastro real é porta aberta.
    const movimentacoes = await ctx.db.query("movimentacoes").take(1);
    if (movimentacoes.length > 0 && !args.confirmo) {
      throw new ConvexError(
        "Já existe movimentação registrada neste banco. Se é mesmo um ambiente de desenvolvimento, rode de novo com { confirmo: true }.",
      );
    }

    const perfis = await ctx.db
      .query("perfisPermissao")
      .withIndex("by_empresa", (q) => q.eq("empresaId", empresa._id))
      .collect();
    const perfilInterno =
      perfis.find((p) => p.ehPadraoDoTipo === "motorista") ?? perfis[0];
    const perfilRevendedor =
      perfis.find((p) => p.ehPadraoDoTipo === "revendedor") ?? perfilInterno;
    if (!perfilInterno) {
      throw new ConvexError(
        "A empresa não tem perfis de permissão. Crie um perfil antes de semear.",
      );
    }

    const pinHash = await criarHashPin(PIN_DEV);
    const agora = Date.now();
    const criados: { veiculos: string[]; motoristas: string[] } = {
      veiculos: [],
      motoristas: [],
    };

    // ── Veículos ────────────────────────────────────────────────────────
    const modelos = [
      {
        placa: "QBX2A18",
        marca: "Fiat",
        modelo: "Ducato",
        ano: 2022,
        tipo: "van" as const,
        combustivel: "diesel" as const,
        hodometroAtual: 84_320,
      },
      {
        placa: "RTA5E09",
        marca: "Renault",
        modelo: "Master",
        ano: 2021,
        tipo: "van" as const,
        combustivel: "diesel_s10" as const,
        hodometroAtual: 122_780,
      },
      {
        placa: "QAB1C23",
        marca: "Fiat",
        modelo: "Strada",
        ano: 2023,
        tipo: "caminhonete" as const,
        combustivel: "flex" as const,
        hodometroAtual: 31_450,
      },
    ];

    const veiculoIds: Id<"veiculos">[] = [];
    for (const m of modelos) {
      const jaExiste = await ctx.db
        .query("veiculos")
        .withIndex("by_empresa_placa", (q) =>
          q.eq("empresaId", empresa._id).eq("placa", m.placa),
        )
        .first();
      if (jaExiste) {
        veiculoIds.push(jaExiste._id);
        continue;
      }
      const id = await ctx.db.insert("veiculos", {
        empresaId: empresa._id,
        ...m,
        cidadeBase: "Cuiabá",
        status: "disponivel",
        tokenAcesso: gerarToken(),
        ativo: true,
      });
      veiculoIds.push(id);
      criados.veiculos.push(m.placa);
    }

    // ── Motoristas ──────────────────────────────────────────────────────
    const pessoas = [
      {
        nome: "João Batista da Silva",
        cpf: "52998224725",
        telefone: "65999110022",
        tipo: "motorista" as const,
        perfilId: perfilInterno._id,
        cnhNumero: "04212345678",
        cnhCategoria: "D",
        cnhValidade: agora + 45 * 24 * 60 * 60 * 1000, // vencendo: exercita o aviso
      },
      {
        nome: "Ana Paula Ribeiro",
        cpf: "16899535009",
        telefone: "65998220033",
        tipo: "revendedor" as const,
        perfilId: perfilRevendedor._id,
        cnhNumero: "04298765432",
        cnhCategoria: "B",
        cnhValidade: agora + 400 * 24 * 60 * 60 * 1000,
      },
    ];

    const motoristaIds = [];
    for (const p of pessoas) {
      const jaExiste = await ctx.db
        .query("motoristas")
        .withIndex("by_empresa_cpf", (q) =>
          q.eq("empresaId", empresa._id).eq("cpf", p.cpf),
        )
        .first();
      if (jaExiste) {
        motoristaIds.push(jaExiste._id);
        continue;
      }
      const id = await ctx.db.insert("motoristas", {
        empresaId: empresa._id,
        ...p,
        cidade: "Cuiabá",
        pinHash,
        tentativasPin: 0,
        ativo: true,
      });
      motoristaIds.push(id);
      criados.motoristas.push(p.nome);
    }

    // ── Acesso: sem concessão, o QR abre e o motorista não consegue nada ──
    for (const motoristaId of motoristaIds) {
      for (const veiculoId of veiculoIds) {
        const ja = await ctx.db
          .query("permissoesVeiculo")
          .withIndex("by_motorista_veiculo", (q) =>
            q.eq("motoristaId", motoristaId).eq("veiculoId", veiculoId),
          )
          .first();
        if (ja) continue;
        await ctx.db.insert("permissoesVeiculo", {
          empresaId: empresa._id,
          motoristaId,
          veiculoId,
          ativo: true,
          concedidaPor: "seed:desenvolvimento",
        });
      }
    }

    // ── Comodato: Ana com contrato ativo em RTA5E09 ─────────────────────
    // Sem isto, o fluxo de comodato — check-in em vez de saída/retorno, a
    // persona que PRODUCT.md chama de maior risco de abandono do projeto —
    // fica intestável em desenvolvimento: a query que decide qual cartão
    // mostrar (`comodatos.meuAtivo`) procura um `contratosComodato` ativo, e
    // sem essa linha ela sempre volta vazia, então a tela de Ana cai na
    // mesma recusa genérica de "sem permissão" que o motorista comum vê.
    const veiculoComodato = veiculoIds[1];
    const motoristaComodato = motoristaIds[1];
    if (veiculoComodato && motoristaComodato) {
      const jaTemContrato = await ctx.db
        .query("contratosComodato")
        .withIndex("by_motorista_status", (q) =>
          q.eq("motoristaId", motoristaComodato).eq("status", "ativo"),
        )
        .first();

      if (!jaTemContrato) {
        const veiculo = await ctx.db.get(veiculoComodato);
        const hodometroEntrega = (veiculo?.hodometroAtual ?? 122_780) - 1_200;
        const inicioEm = agora - 22 * DIA_MS;

        await ctx.db.insert("contratosComodato", {
          empresaId: empresa._id,
          numero: "CMD-2026-001",
          veiculoId: veiculoComodato,
          motoristaId: motoristaComodato,
          cidadeOperacao: "Cuiabá",
          inicioEm,
          hodometroEntrega,
          status: "ativo",
          manutencaoPorConta: "comodatario",
          combustivelPorConta: "comodatario",
          multasPorConta: "comodatario",
          seguroPorConta: "empresa",
          documentacaoPorConta: "empresa",
          avariasPorConta: "comodatario",
          checkInCadaDias: 7,
          abertoPor: "seed:desenvolvimento",
        });

        if (veiculo) {
          await ctx.db.patch(veiculoComodato, { status: "em_comodato" });
        }

        // A concessão de acesso já existe (bloco acima, sem vigência
        // definida); o comodato de verdade a delimita — mesmo raciocínio que
        // `comodatos.abrir` aplica: o começo é o menor entre a data do
        // contrato e agora, para o comodatário não ficar sem entrar.
        const concessao = await ctx.db
          .query("permissoesVeiculo")
          .withIndex("by_motorista_veiculo", (q) =>
            q.eq("motoristaId", motoristaComodato).eq("veiculoId", veiculoComodato),
          )
          .first();
        if (concessao) {
          await ctx.db.patch(concessao._id, {
            vigenciaInicio: Math.min(inicioEm, agora),
          });
        }
      }
    }

    // ── Documentos: um vencendo e um vencido, de propósito ──────────────
    // Seed com tudo em dia não testa nada. Estes dois exercitam o caminho do
    // alerta e deixam a tela de documentos com o que ela precisa mostrar.
    const documentos = [
      {
        veiculoId: veiculoIds[0],
        tipo: "crlv" as const,
        identificador: "2026000123456",
        vencimentoEm: agora + 12 * DIA_MS, // vencendo
      },
      {
        veiculoId: veiculoIds[1],
        tipo: "ipva" as const,
        identificador: "IPVA-2026",
        vencimentoEm: agora - 9 * DIA_MS, // vencido
      },
      {
        veiculoId: veiculoIds[0],
        tipo: "seguro" as const,
        identificador: "AP-99881234",
        emissora: "Porto Seguro",
        vencimentoEm: agora + 210 * DIA_MS, // vigente
      },
    ];

    for (const d of documentos) {
      if (!d.veiculoId) continue;
      const jaTem = await ctx.db
        .query("documentos")
        .withIndex("by_veiculo", (q) => q.eq("veiculoId", d.veiculoId))
        .collect();
      if (jaTem.some((x) => x.tipo === d.tipo)) continue;

      await ctx.db.insert("documentos", {
        empresaId: empresa._id,
        escopo: "veiculo",
        veiculoId: d.veiculoId,
        tipo: d.tipo,
        identificador: d.identificador,
        emissora: "emissora" in d ? d.emissora : undefined,
        vencimentoEm: d.vencimentoEm,
        responsavelFinanceiro: "empresa",
        status: d.vencimentoEm < agora ? "vencido" : "vigente",
      });
    }

    // ── Abastecimentos: dois tanques cheios, para o km/l existir ────────
    // Um abastecimento sozinho não produz consumo — ele é a base do próximo.
    // Com só um no banco, a tela de combustível nasce vazia e parece quebrada.
    const primeiroVeiculo = veiculoIds[0];
    if (primeiroVeiculo) {
      const jaAbasteceu = await ctx.db
        .query("abastecimentos")
        .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", primeiroVeiculo))
        .first();

      if (!jaAbasteceu) {
        const veiculo = await ctx.db.get(primeiroVeiculo);
        const hodometroFinal = veiculo?.hodometroAtual ?? 84_320;
        const hodometroInicial = hodometroFinal - 520;

        await ctx.db.insert("abastecimentos", {
          empresaId: empresa._id,
          veiculoId: primeiroVeiculo,
          motoristaId: motoristaIds[0],
          dataEm: agora - 14 * DIA_MS,
          hodometro: hodometroInicial,
          litros: 55,
          valorTotal: 34_100,
          tipoCombustivel: "diesel",
          posto: "Posto Ipiranga, BR-070",
          tanqueCheio: true,
          responsavelFinanceiro: "empresa",
          registradoPor: "seed:desenvolvimento",
        });

        // 520 km com 52 litros: 10 km/l, R$ 0,62 por km. Os derivados são
        // calculados na mutation; aqui vão escritos porque o insert é direto.
        await ctx.db.insert("abastecimentos", {
          empresaId: empresa._id,
          veiculoId: primeiroVeiculo,
          motoristaId: motoristaIds[0],
          dataEm: agora - 3 * DIA_MS,
          hodometro: hodometroFinal,
          litros: 52,
          valorTotal: 32_240,
          tipoCombustivel: "diesel",
          posto: "Posto Trevo, Cuiabá",
          tanqueCheio: true,
          responsavelFinanceiro: "empresa",
          kmPercorridos: 520,
          consumoKmL: 10,
          custoPorKm: 62,
          registradoPor: "seed:desenvolvimento",
        });
      }
    }

    // ── Manutenção: um plano perto de vencer e um já vencido ───────────
    // Seed com tudo em dia não testa nada. O primeiro plano vence por KM com o
    // prazo em dia — o caso que a planilha erra, porque ela só conta um dos
    // dois. O segundo já venceu por tempo.
    const planosSeed = [
      {
        veiculoId: veiculoIds[0],
        tipoServico: "Troca de óleo e filtro",
        intervaloKm: 10_000,
        intervaloDias: 180,
        atrasoKm: 9_800, // faltam 200 km: dentro da janela de aviso
        ultimaHaDias: 150,
      },
      {
        veiculoId: veiculoIds[1],
        tipoServico: "Correia dentada",
        intervaloKm: 60_000,
        intervaloDias: 365,
        atrasoKm: 20_000, // longe pelo km…
        ultimaHaDias: 400, // …e vencido pelo tempo
      },
    ];

    for (const p of planosSeed) {
      if (!p.veiculoId) continue;
      const jaTem = await ctx.db
        .query("planosPreventivos")
        .withIndex("by_veiculo", (q) => q.eq("veiculoId", p.veiculoId))
        .collect();
      if (jaTem.some((x) => x.tipoServico === p.tipoServico)) continue;

      const veiculo = await ctx.db.get(p.veiculoId);
      if (!veiculo) continue;

      const ultimaEmKm = Math.max(0, veiculo.hodometroAtual - p.atrasoKm);
      const ultimaEmData = agora - p.ultimaHaDias * DIA_MS;

      await ctx.db.insert("planosPreventivos", {
        empresaId: empresa._id,
        veiculoId: p.veiculoId,
        tipoServico: p.tipoServico,
        intervaloKm: p.intervaloKm,
        intervaloDias: p.intervaloDias,
        ultimaEmKm,
        ultimaEmData,
        proximaEmKm: ultimaEmKm + p.intervaloKm,
        proximaEmData: ultimaEmData + p.intervaloDias * DIA_MS,
        responsavelFinanceiro: "empresa",
        ativo: true,
      });
    }

    // Um serviço pago pelo motorista e ainda sem comprovante: é o estado que a
    // fila de conferência do gestor existe para resolver.
    if (veiculoIds[1] && motoristaIds[1]) {
      const jaTemServico = await ctx.db
        .query("manutencoes")
        .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", veiculoIds[1]))
        .first();

      if (!jaTemServico) {
        const veiculo = await ctx.db.get(veiculoIds[1]);
        await ctx.db.insert("manutencoes", {
          empresaId: empresa._id,
          veiculoId: veiculoIds[1],
          motoristaId: motoristaIds[1],
          tipo: "corretiva",
          descricao: "Troca das pastilhas de freio dianteiras",
          dataEm: agora - 11 * DIA_MS,
          hodometro: (veiculo?.hodometroAtual ?? 122_780) - 300,
          valor: 48_000,
          oficina: "Auto Center Cuiabá",
          responsavelFinanceiro: "motorista",
          statusComprovacao: "pendente",
          registradoPor: "seed:desenvolvimento",
        });
      }
    }

    // Avaria: ver `popularAvaria` logo abaixo. Não entra aqui porque
    // `ctx.storage.store` (a foto é obrigatória) só existe em actions, e esta
    // é uma internalMutation.

    // Os links do QR, que é o que se abre no celular para testar.
    const veiculos = await Promise.all(veiculoIds.map((id) => ctx.db.get(id)));
    const links = veiculos
      .filter((veiculo) => veiculo !== null)
      .map((veiculo) => ({
        placa: veiculo.placa,
        caminho: `/v/${veiculo.tokenAcesso}`,
      }));

    return {
      empresa: empresa.nome,
      criados,
      pinDeTodos: PIN_DEV,
      cpfs: pessoas.map((p) => ({ nome: p.nome, cpf: p.cpf })),
      links,
    };
  },
});

// Avaria: um registro aberto, pra tela `/avarias` não nascer vazia.
//
// Separada de `popular` porque a foto é obrigatória e `ctx.storage.store`
// (gravar um Blob direto) só existe em actions — mutations só têm
// `generateUploadUrl` (o fluxo real, de upload pelo cliente). Rode depois de
// `seed:popular`:
//
//     npx convex run seed:popularAvaria
export const popularAvaria = internalAction({
  args: {},
  handler: async (ctx): Promise<{ avariaId: Id<"avarias"> }> => {
    const fotoId = await ctx.storage.store(
      new Blob(["foto de seed — avaria de desenvolvimento"]),
    );
    return await ctx.runMutation(internal.seed.inserirAvariaSeed, {
      fotoId,
    });
  },
});

export const inserirAvariaSeed = internalMutation({
  args: { fotoId: v.id("_storage") },
  handler: async (ctx, args) => {
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) {
      throw new ConvexError(
        "Nenhuma empresa ativa. Rode seed:popular primeiro.",
      );
    }
    const veiculo = await ctx.db
      .query("veiculos")
      .withIndex("by_empresa_placa", (q) =>
        q.eq("empresaId", empresa._id).eq("placa", "QBX2A18"),
      )
      .first();
    const motorista = await ctx.db
      .query("motoristas")
      .withIndex("by_empresa_cpf", (q) =>
        q.eq("empresaId", empresa._id).eq("cpf", "52998224725"),
      )
      .first();
    if (!veiculo || !motorista) {
      throw new ConvexError(
        "Veículo ou motorista do seed não encontrados. Rode seed:popular primeiro.",
      );
    }

    const jaTem = await ctx.db
      .query("avarias")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
      .first();
    if (jaTem) return { avariaId: jaTem._id };

    const avariaId = await ctx.db.insert("avarias", {
      empresaId: empresa._id,
      veiculoId: veiculo._id,
      motoristaId: motorista._id,
      descricao:
        "Arranhão no para-choque traseiro, uns 15cm, estacionando na garagem",
      gravidade: "leve",
      fotoId: args.fotoId,
      status: "aberta",
      registradoEm: Date.now(),
    });

    return { avariaId };
  },
});

// Remove só o que o seed criou: os três veículos, os dois motoristas e o que
// pendura neles. Não toca em empresa, usuários nem perfis.
export const limpar = internalMutation({
  args: {},
  handler: async (ctx) => {
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) return { removidos: 0 };

    const placas = ["QBX2A18", "RTA5E09", "QAB1C23"];
    const cpfs = ["52998224725", "16899535009"];
    let removidos = 0;

    for (const cpf of cpfs) {
      const motorista = await ctx.db
        .query("motoristas")
        .withIndex("by_empresa_cpf", (q) =>
          q.eq("empresaId", empresa._id).eq("cpf", cpf),
        )
        .first();
      if (!motorista) continue;

      const concessoes = await ctx.db
        .query("permissoesVeiculo")
        .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
        .collect();
      for (const c of concessoes) await ctx.db.delete(c._id);

      const sessoes = await ctx.db
        .query("sessoesMotorista")
        .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
        .collect();
      for (const s of sessoes) await ctx.db.delete(s._id);

      await ctx.db.delete(motorista._id);
      removidos++;
    }

    for (const placa of placas) {
      const veiculo = await ctx.db
        .query("veiculos")
        .withIndex("by_empresa_placa", (q) =>
          q.eq("empresaId", empresa._id).eq("placa", placa),
        )
        .first();
      if (!veiculo) continue;

      const abastecimentos = await ctx.db
        .query("abastecimentos")
        .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", veiculo._id))
        .collect();
      for (const a of abastecimentos) await ctx.db.delete(a._id);

      const manutencoes = await ctx.db
        .query("manutencoes")
        .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", veiculo._id))
        .collect();
      for (const m of manutencoes) await ctx.db.delete(m._id);

      const planos = await ctx.db
        .query("planosPreventivos")
        .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
        .collect();
      for (const p of planos) await ctx.db.delete(p._id);

      const contratos = await ctx.db
        .query("contratosComodato")
        .withIndex("by_veiculo_inicio", (q) => q.eq("veiculoId", veiculo._id))
        .collect();
      for (const c of contratos) await ctx.db.delete(c._id);

      const avarias = await ctx.db
        .query("avarias")
        .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
        .collect();
      for (const a of avarias) {
        await ctx.storage.delete(a.fotoId);
        await ctx.db.delete(a._id);
      }

      await ctx.db.delete(veiculo._id);
      removidos++;
    }

    return { removidos };
  },
});
