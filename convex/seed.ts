import { ConvexError, v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { situacaoPorVencimento } from "./documentos";
import { registrarLog } from "./lib/auditoria";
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
// PIN fixo e conhecido (159753) porque o objetivo é entrar rápido. Isso é
// exatamente o que não pode existir em produção — daí a recusa quando já houver
// movimentação real no banco E a trava de ambiente logo abaixo. (Não é 123456:
// a validação de PIN recusa sequências, e o seed tem que entregar um PIN que o
// próprio sistema aceitaria.)
//
// As DATAS são sempre relativas a hoje. Um seed que grava "vence em 12 dias" uma
// vez só envelhece: meses depois o banco de desenvolvimento amanhece com CNH,
// IPVA e revisão vencidos há meses, a Fila toda vermelha, e ninguém sabe se é
// bug ou dado velho. `popular` e `atualizarDatas` reescrevem as datas a cada
// execução.

const PIN_DEV = "159753";
const DIA_MS = 24 * 60 * 60 * 1000;
const HORA_MS = 60 * 60 * 1000;

// Só estes deployments podem ser semeados ou limpos, E só se tiverem a variável
// SEED_DEV_PERMITIDO=sim (`npx convex env set SEED_DEV_PERMITIDO sim`, feito só
// no dev). Produção não tem nenhuma das duas coisas — recusa por padrão.
const DEPLOYMENTS_DE_DESENVOLVIMENTO = ["usable-bandicoot-954"];

function exigirDesenvolvimento() {
  const url = process.env.CONVEX_CLOUD_URL ?? "";
  const eDev = DEPLOYMENTS_DE_DESENVOLVIMENTO.some((d) => url.includes(d));
  if (!eDev || process.env.SEED_DEV_PERMITIDO !== "sim") {
    throw new ConvexError(
      "Recusado: este deployment não é o de desenvolvimento liberado para seed. Nada foi alterado.",
    );
  }
}

// A validade de CNH e de documento é guardada ao meio-dia (Cuiabá, UTC−4) do dia
// impresso, e o app conta "dias restantes" com Math.ceil. Para a tela mostrar
// EXATAMENTE `dias`, a validade precisa cair em (agora + (dias−1) dias,
// agora + dias dias] — o meio-dia que cumpre isso.
function validadeComDias(agora: number, dias: number): number {
  const c = new Date(agora - 4 * HORA_MS);
  const meioDia = (d: number) =>
    Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate() + d, 16, 0, 0);
  let alvo = meioDia(dias - 1);
  if (alvo <= agora + (dias - 1) * DIA_MS) alvo = meioDia(dias);
  return alvo;
}

// O retrato do demo, em dias a partir de hoje. Uma CNH vencendo em 10 dias e um
// documento vencendo em 25 (a Fila mostra os dois); o resto em dia, e uma
// revisão em dia, uma próxima. Nada vencido: vencido é cenário de teste, não o
// estado de repouso do banco — com UMA exceção deliberada, o Carlos, que existe
// só para testar o bloqueio pela CNH (ver CPF_CNH_VENCIDA).
const CNH_DO_DEMO = [
  { cpf: "52998224725", dias: 10 }, // João Batista da Silva
  { cpf: "16899535009", dias: 400 }, // Ana Paula Ribeiro
  { cpf: "39053344705", dias: -5 }, // Carlos Eduardo Lima — vencida há 5 dias
];

// O motorista de teste da CNH vencida. Acesso a UM veículo só, o QAB1C23, que
// está disponível, sem comodato e fora da oficina: a CNH é o único motivo que
// sobra para recusar a saída. Com acesso a todos, cair no RTA5E09 (comodato da
// Ana) misturaria dois motivos e o teste deixaria de provar o que promete.
const CPF_CNH_VENCIDA = "39053344705";
const PLACA_DO_TESTE_DE_CNH = "QAB1C23";

const DOCUMENTOS_DO_DEMO: {
  placa: string;
  tipo: "crlv" | "ipva" | "seguro";
  dias: number;
  identificador: string;
  emissora?: string;
}[] = [
  { placa: "QBX2A18", tipo: "crlv", dias: 300, identificador: "2026000123456" },
  { placa: "QBX2A18", tipo: "ipva", dias: 180, identificador: "IPVA-2026" },
  { placa: "QBX2A18", tipo: "seguro", dias: 210, identificador: "AP-99881234", emissora: "Porto Seguro" },
  { placa: "RTA5E09", tipo: "crlv", dias: 280, identificador: "2026000654321" },
  { placa: "RTA5E09", tipo: "ipva", dias: 25, identificador: "IPVA-2026" }, // o vencendo em 25 dias
  { placa: "RTA5E09", tipo: "seguro", dias: 150, identificador: "AP-99885678", emissora: "Porto Seguro" },
  { placa: "QAB1C23", tipo: "crlv", dias: 320, identificador: "2026000789012" },
  { placa: "QAB1C23", tipo: "ipva", dias: 240, identificador: "IPVA-2026" },
  { placa: "QAB1C23", tipo: "seguro", dias: 190, identificador: "AP-99889012", emissora: "Tokio Marine" },
];

const PLANOS_DO_DEMO = [
  // Em dia: feita há 60 dias, 3.000 km rodados — faltam 7.000 km e 120 dias.
  { placa: "QBX2A18", tipoServico: "Troca de óleo e filtro", intervaloKm: 10_000, intervaloDias: 180, rodadosDesdeUltima: 3_000, ultimaHaDias: 60 },
  // Em dia: feita há 200 dias — faltam 40.000 km e 165 dias.
  { placa: "RTA5E09", tipoServico: "Correia dentada", intervaloKm: 60_000, intervaloDias: 365, rodadosDesdeUltima: 20_000, ultimaHaDias: 200 },
  // Próxima: faltam 300 km — a janela de aviso, sem estar vencida.
  { placa: "QAB1C23", tipoServico: "Troca de óleo e filtro", intervaloKm: 10_000, intervaloDias: 180, rodadosDesdeUltima: 9_700, ultimaHaDias: 150 },
];

// Reescreve as datas do demo relativas a `agora`. Idempotente: cria o que falta
// e corrige o que existe. Não mexe em hodômetro, movimentação nem em nada que
// seja histórico de uso.
async function sincronizarDatas(
  ctx: MutationCtx,
  empresaId: Id<"empresas">,
  agora: number,
) {
  const resumo = {
    cnh: [] as string[],
    documentos: 0,
    planos: 0,
    comodato: false,
    manutencaoPendente: false,
  };

  for (const c of CNH_DO_DEMO) {
    const motorista = await ctx.db
      .query("motoristas")
      .withIndex("by_empresa_cpf", (q) =>
        q.eq("empresaId", empresaId).eq("cpf", c.cpf),
      )
      .first();
    if (!motorista) continue;
    await ctx.db.patch(motorista._id, { cnhValidade: validadeComDias(agora, c.dias) });
    resumo.cnh.push(`${motorista.nome}: ${c.dias} dias`);
  }

  const veiculoPorPlaca = new Map<string, Doc<"veiculos">>();
  for (const placa of new Set([
    ...DOCUMENTOS_DO_DEMO.map((d) => d.placa),
    ...PLANOS_DO_DEMO.map((p) => p.placa),
  ])) {
    const v = await ctx.db
      .query("veiculos")
      .withIndex("by_empresa_placa", (q) =>
        q.eq("empresaId", empresaId).eq("placa", placa),
      )
      .first();
    if (v) veiculoPorPlaca.set(placa, v);
  }

  for (const d of DOCUMENTOS_DO_DEMO) {
    const veiculo = veiculoPorPlaca.get(d.placa);
    if (!veiculo) continue;
    const vencimentoEm = validadeComDias(agora, d.dias);
    const { status } = situacaoPorVencimento(vencimentoEm, agora);
    const existentes = await ctx.db
      .query("documentos")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
      .collect();
    const atual = existentes.find((x) => x.tipo === d.tipo && x.status !== "renovado");
    if (atual) {
      await ctx.db.patch(atual._id, { vencimentoEm, status });
    } else {
      await ctx.db.insert("documentos", {
        empresaId,
        escopo: "veiculo",
        veiculoId: veiculo._id,
        tipo: d.tipo,
        identificador: d.identificador,
        emissora: d.emissora,
        vencimentoEm,
        responsavelFinanceiro: "empresa",
        status,
      });
    }
    resumo.documentos++;
  }

  for (const p of PLANOS_DO_DEMO) {
    const veiculo = veiculoPorPlaca.get(p.placa);
    if (!veiculo) continue;
    const ultimaEmKm = Math.max(0, veiculo.hodometroAtual - p.rodadosDesdeUltima);
    const ultimaEmData = agora - p.ultimaHaDias * DIA_MS;
    const campos = {
      intervaloKm: p.intervaloKm,
      intervaloDias: p.intervaloDias,
      ultimaEmKm,
      ultimaEmData,
      proximaEmKm: ultimaEmKm + p.intervaloKm,
      proximaEmData: ultimaEmData + p.intervaloDias * DIA_MS,
      ativo: true,
    };
    const existentes = await ctx.db
      .query("planosPreventivos")
      .withIndex("by_veiculo", (q) => q.eq("veiculoId", veiculo._id))
      .collect();
    const atual = existentes.find((x) => x.tipoServico === p.tipoServico);
    if (atual) {
      await ctx.db.patch(atual._id, campos);
    } else {
      await ctx.db.insert("planosPreventivos", {
        empresaId,
        veiculoId: veiculo._id,
        tipoServico: p.tipoServico,
        responsavelFinanceiro: "empresa",
        ...campos,
      });
    }
    resumo.planos++;
  }

  // O comodato do demo (Ana em RTA5E09) e o serviço dela sem comprovante: sem
  // refresh, o contrato "aberto em 02/08 sem nenhum check-in" amanhece com
  // atraso de meses e a Fila ganha dois itens críticos que são só dado velho.
  // O contrato fica aberto há 5 dias (o primeiro check-in vence em 2, sem
  // atraso) e a manutenção pendente é de 11 dias atrás. Um check-in de verdade
  // precisa de foto no armazenamento, que uma mutation não consegue gravar.
  const rta = veiculoPorPlaca.get("RTA5E09");
  if (rta) {
    const contratos = await ctx.db
      .query("contratosComodato")
      .withIndex("by_veiculo_inicio", (q) => q.eq("veiculoId", rta._id))
      .collect();
    const contrato = contratos.find(
      (c) => c.numero === "CMD-2026-001" && c.status === "ativo",
    );
    if (contrato) {
      await ctx.db.patch(contrato._id, { inicioEm: agora - 5 * DIA_MS });
      resumo.comodato = true;
    }
    const servicos = await ctx.db
      .query("manutencoes")
      .withIndex("by_veiculo_data", (q) => q.eq("veiculoId", rta._id))
      .collect();
    const pastilhas = servicos.find(
      (m) =>
        m.descricao === "Troca das pastilhas de freio dianteiras" &&
        m.statusComprovacao === "pendente",
    );
    if (pastilhas) {
      await ctx.db.patch(pastilhas._id, { dataEm: agora - 11 * DIA_MS });
      resumo.manutencaoPendente = true;
    }
  }

  return resumo;
}

export const popular = internalMutation({
  args: { confirmo: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    exigirDesenvolvimento();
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
        cnhValidade: agora + 45 * DIA_MS, // ajustada por sincronizarDatas
      },
      {
        nome: "Ana Paula Ribeiro",
        cpf: "16899535009",
        telefone: "65998220033",
        tipo: "revendedor" as const,
        perfilId: perfilRevendedor._id,
        cnhNumero: "04298765432",
        cnhCategoria: "B",
        cnhValidade: agora + 400 * DIA_MS, // ajustada por sincronizarDatas
      },
      {
        nome: "Carlos Eduardo Lima",
        cpf: CPF_CNH_VENCIDA,
        telefone: "65997330044",
        tipo: "motorista" as const,
        perfilId: perfilInterno._id,
        cnhNumero: "04255566677",
        cnhCategoria: "B",
        cnhValidade: agora - 5 * DIA_MS, // ajustada por sincronizarDatas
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
        // O PIN do demo é o mesmo para todos, em toda execução (quem já existia
        // antes da troca do PIN ficava com um que ninguém lembra) e o bloqueio
        // por tentativas errôneas é zerado.
        await ctx.db.patch(jaExiste._id, {
          pinHash,
          tentativasPin: 0,
          bloqueadoAte: undefined,
        });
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
    const veiculoDoTesteDeCnh = veiculoIds[modelos.findIndex((m) => m.placa === PLACA_DO_TESTE_DE_CNH)];
    for (const [i, motoristaId] of motoristaIds.entries()) {
      const soOVeiculoDoTeste = pessoas[i].cpf === CPF_CNH_VENCIDA;
      for (const veiculoId of veiculoIds) {
        if (soOVeiculoDoTeste && veiculoId !== veiculoDoTesteDeCnh) continue;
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

    // Documentos, planos preventivos e CNH: sempre relativos a hoje.
    const datas = await sincronizarDatas(ctx, empresa._id, agora);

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
      datas,
      pinDeTodos: PIN_DEV,
      cpfs: pessoas.map((p) => ({ nome: p.nome, cpf: p.cpf })),
      links,
    };
  },
});

// Reescreve só as datas (CNH, documentos, planos) relativas a hoje, sem criar
// veículo nem motorista. É o que se roda quando o banco de desenvolvimento
// "envelheceu":
//
//     npx convex run seed:atualizarDatas
//     npx convex run crons:revisarVencimentos   (regera status e alertas)
export const atualizarDatas = internalMutation({
  args: {},
  handler: async (ctx) => {
    exigirDesenvolvimento();
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) throw new ConvexError("Nenhuma empresa ativa.");
    return await sincronizarDatas(ctx, empresa._id, Date.now());
  },
});

// Apaga resíduos de TESTE por id — nunca por varredura. Cada registro é
// conferido contra a assinatura de um registro de teste antes de sair; se um id
// aponta para algo que não parece teste, a mutation inteira para e nada é
// apagado. Existe porque o app não oferece exclusão de movimentação e o que um
// teste automatizado deixa para trás (saída, checklist, fotos) precisa de um
// jeito auditável de sair do desenvolvimento.
//
//     npx convex run seed:removerResiduosDeTeste '{"movimentacoes":["…"], …}'
export const removerResiduosDeTeste = internalMutation({
  args: {
    movimentacoes: v.optional(v.array(v.id("movimentacoes"))),
    checklists: v.optional(v.array(v.id("checklists"))),
    avarias: v.optional(v.array(v.id("avarias"))),
    abastecimentos: v.optional(v.array(v.id("abastecimentos"))),
    motoristas: v.optional(v.array(v.id("motoristas"))),
    arquivos: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    exigirDesenvolvimento();
    const EH_TESTE = /^teste automatizado/i;
    const recusar = (que: string) => {
      throw new ConvexError(
        `Recusado: ${que} não tem cara de registro de teste. Nada foi apagado.`,
      );
    };

    const idsMovimentacao = new Set<string>(args.movimentacoes ?? []);
    const removidos = { movimentacoes: 0, checklists: 0, avarias: 0, abastecimentos: 0, motoristas: 0, sessoes: 0, acessos: 0, arquivos: 0 };
    let empresaId: Id<"empresas"> | null = null;

    // 1. Conferência de TUDO antes de apagar qualquer coisa.
    for (const id of args.movimentacoes ?? []) {
      const m = await ctx.db.get(id);
      if (!m) recusar(`a movimentação ${id} (já não existe)`);
      // A assinatura é o DESTINO, digitado pelo próprio teste ("Teste
      // automatizado — …"). O motorista pode ser real: o teste de ponta a ponta
      // usa um motorista de verdade num veículo de verdade.
      if (!EH_TESTE.test(m!.destino)) recusar(`a movimentação ${id}`);
      empresaId = m!.empresaId;
    }
    for (const id of args.checklists ?? []) {
      const c = await ctx.db.get(id);
      if (!c) recusar(`o checklist ${id} (já não existe)`);
      // Ou pertence a uma movimentação de teste que sai junto, ou é órfão
      // (sem movimentação e sem contrato) — nunca o checklist de uma saída ou de
      // um comodato que existem de verdade.
      const deTeste = c!.movimentacaoId && idsMovimentacao.has(c!.movimentacaoId);
      const orfao = !c!.movimentacaoId && !c!.contratoId;
      if (!deTeste && !orfao) recusar(`o checklist ${id}`);
      empresaId = c!.empresaId;
    }
    for (const id of args.avarias ?? []) {
      const a = await ctx.db.get(id);
      if (!a) recusar(`a avaria ${id} (já não existe)`);
      if (!EH_TESTE.test(a!.descricao)) recusar(`a avaria ${id}`);
      empresaId = a!.empresaId;
    }
    for (const id of args.abastecimentos ?? []) {
      const a = await ctx.db.get(id);
      if (!a) recusar(`o abastecimento ${id} (já não existe)`);
      if (!EH_TESTE.test(a!.posto ?? "")) recusar(`o abastecimento ${id}`);
      empresaId = a!.empresaId;
    }
    for (const id of args.motoristas ?? []) {
      const m = await ctx.db.get(id);
      if (!m) recusar(`o motorista ${id} (já não existe)`);
      if (!EH_TESTE.test(m!.nome) || m!.ativo) recusar(`o motorista ${id}`);
      empresaId = m!.empresaId;
    }

    // 2. Apaga, de dentro para fora.
    for (const id of args.checklists ?? []) {
      const c = (await ctx.db.get(id))!;
      for (const f of c.fotos ?? []) {
        if (f.storageId) await ctx.storage.delete(f.storageId).catch(() => {});
      }
      await ctx.db.delete(id);
      removidos.checklists++;
    }
    for (const id of args.movimentacoes ?? []) {
      const m = (await ctx.db.get(id))!;
      for (const f of [m.fotoPainelSaidaId, m.fotoPainelRetornoId]) {
        if (f) await ctx.storage.delete(f).catch(() => {});
      }
      await ctx.db.delete(id);
      removidos.movimentacoes++;
    }
    for (const id of args.avarias ?? []) {
      const a = (await ctx.db.get(id))!;
      await ctx.storage.delete(a.fotoId).catch(() => {});
      await ctx.db.delete(id);
      removidos.avarias++;
    }
    for (const id of args.abastecimentos ?? []) {
      const a = (await ctx.db.get(id))!;
      if (a.notaFiscalId) await ctx.storage.delete(a.notaFiscalId).catch(() => {});
      await ctx.db.delete(id);
      removidos.abastecimentos++;
    }
    for (const id of args.motoristas ?? []) {
      const sessoes = await ctx.db
        .query("sessoesMotorista")
        .withIndex("by_motorista", (q) => q.eq("motoristaId", id))
        .collect();
      for (const x of sessoes) {
        await ctx.db.delete(x._id);
        removidos.sessoes++;
      }
      const acessos = await ctx.db
        .query("permissoesVeiculo")
        .withIndex("by_motorista", (q) => q.eq("motoristaId", id))
        .collect();
      for (const x of acessos) {
        await ctx.db.delete(x._id);
        removidos.acessos++;
      }
      await ctx.db.delete(id);
      removidos.motoristas++;
    }
    // Arquivos soltos: só se nada mais aponta para eles.
    for (const id of args.arquivos ?? []) {
      const usado = await arquivoEmUso(ctx, id);
      if (usado) recusar(`o arquivo ${id} (ainda é usado por ${usado})`);
      await ctx.storage.delete(id).catch(() => {});
      removidos.arquivos++;
    }

    if (empresaId) {
      await registrarLog(ctx, {
        empresaId,
        tabela: "seed",
        registroId: "limpeza-de-desenvolvimento",
        acao: "alterar",
        autorTipo: "sistema",
        autorId: "seed:limpeza-dev",
        depois: { removido: true, ...removidos },
      });
    }
    return removidos;
  },
});

// Algum registro ainda aponta para este arquivo? Varre as tabelas que guardam
// arquivo — pequeno, dev-only, e prefere pecar por recusar.
async function arquivoEmUso(ctx: MutationCtx, id: Id<"_storage">): Promise<string | null> {
  const procura = (valor: unknown): boolean =>
    valor === id ||
    (Array.isArray(valor) && valor.some(procura)) ||
    (!!valor && typeof valor === "object" && Object.values(valor).some(procura));
  const tabelas = ["movimentacoes", "checklists", "avarias", "abastecimentos", "manutencoes", "documentos", "multas", "despesasViagem", "checkIns"] as const;
  for (const t of tabelas) {
    for (const linha of await ctx.db.query(t).collect()) {
      if (procura(linha)) return `${t}/${linha._id}`;
    }
  }
  return null;
}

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
    exigirDesenvolvimento(); // antes de gravar o arquivo, para não deixar órfão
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
    exigirDesenvolvimento();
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

// Remove só o que o seed criou: os três veículos, os três motoristas e o que
// pendura neles. Não toca em empresa, usuários nem perfis.
export const limpar = internalMutation({
  args: {},
  handler: async (ctx) => {
    exigirDesenvolvimento();
    const empresa = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .first();
    if (!empresa) return { removidos: 0 };

    const placas = ["QBX2A18", "RTA5E09", "QAB1C23"];
    const cpfs = ["52998224725", "16899535009", CPF_CNH_VENCIDA];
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
