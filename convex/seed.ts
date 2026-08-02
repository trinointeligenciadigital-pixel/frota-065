import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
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

    const veiculoIds = [];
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
      await ctx.db.delete(veiculo._id);
      removidos++;
    }

    return { removidos };
  },
});
