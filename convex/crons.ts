import { cronJobs } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { prazoCheckIn, ultimoCheckIn } from "./lib/comodato";
import { situacaoPorVencimento } from "./documentos";
import { severidadeDoPrazo } from "./lib/multas";
import { plural } from "./lib/plural";
import { descreverSituacao, situacaoDoPlano } from "./lib/manutencao";

// Rotinas agendadas (regra 11: nada de rede em query ou mutation; rotina fica
// aqui).

const DIA = 24 * 60 * 60 * 1000;

// ─────────────────────────────────────────────────────────────────────────
// Limpeza de sessões vencidas
//
// `sessoesMotorista` só crescia. Cada login de cada motorista deixava uma linha
// para sempre, e o índice by_expira existia sem ninguém consumir. A sessão
// vencida não tem valor histórico: quem responde "quem estava com o veículo" é
// `movimentacoes` e `contratosComodato`, não a sessão.
//
// Guarda de 7 dias depois do vencimento: se um motorista reclamar hoje que foi
// desconectado ontem, a linha ainda está lá para o admin olhar.
// ─────────────────────────────────────────────────────────────────────────
export const limparSessoesVencidas = internalMutation({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const corte = Date.now() - 7 * DIA;
    const limite = args.limite ?? 200;

    const vencidas = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_expira", (q) => q.lt("expiraEm", corte))
      .take(limite);

    for (const sessao of vencidas) {
      await ctx.db.delete(sessao._id);
    }

    // Mutation é transação com limite de documentos. Se veio o lote cheio,
    // ainda há mais: continua numa transação nova em vez de estourar esta.
    if (vencidas.length === limite) {
      await ctx.scheduler.runAfter(0, internal.crons.limparSessoesVencidas, {
        limite,
      });
    }

    return { removidas: vencidas.length };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Limpeza de alertas resolvidos
//
// Alerta é dado DERIVADO: some hoje, e a rotina da manhã o recria amanhã se o
// fato ainda valer. Quem guarda história aqui é `logsAuditoria`, que ninguém
// apaga — por isso a exclusão não passa por lá.
//
// O motivo de existir: a tabela só crescia, e as duas leituras que importam são
// janelas finitas — 300 linhas no conjunto de deduplicação desta rotina, 100 na
// tela do gestor. Com resolvidos acumulando por anos, um alerta ABERTO e antigo
// acabaria empurrado para fora dessas janelas: sumiria da tela e voltaria a ser
// duplicado pela rotina, que deixaria de enxergá-lo.
//
// 90 dias de guarda: é o intervalo em que ainda se pergunta "isso não tinha
// avisado?" ao conferir um documento vencido ou uma multa paga em dobro.
// ─────────────────────────────────────────────────────────────────────────
const RETENCAO_ALERTAS_DIAS = 90;

export const limparAlertasResolvidos = internalMutation({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const corte = Date.now() - RETENCAO_ALERTAS_DIAS * DIA;
    const limite = args.limite ?? 200;

    // ARMADILHA: num índice do Convex, documento sem o campo ordena ANTES de
    // qualquer valor. Um `lt("resolvidoEm", corte)` sozinho varreria justamente
    // os alertas em aberto — `resolvidoEm` undefined — e apagaria a fila viva do
    // gestor. O piso em zero exclui esses do intervalo; o `continue` abaixo é o
    // cinto de segurança, porque aqui se apaga.
    const antigos = await ctx.db
      .query("alertas")
      .withIndex("by_resolvido", (q) =>
        q.gt("resolvidoEm", 0).lt("resolvidoEm", corte),
      )
      .take(limite);

    let removidos = 0;
    for (const alerta of antigos) {
      if (alerta.resolvidoEm === undefined) continue;
      await ctx.db.delete(alerta._id);
      removidos++;
    }

    // Mutation é transação com limite de documentos. Lote cheio significa que
    // ainda há mais: continua numa transação nova em vez de estourar esta.
    if (antigos.length === limite) {
      await ctx.scheduler.runAfter(0, internal.crons.limparAlertasResolvidos, {
        limite,
      });
    }

    return { removidos };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Prazo de indicação de condutor — CTB art. 257 §8º
//
// A multa que passa dos 30 dias sem indicação não deixa de existir: ela vira
// uma multa que a empresa vai pagar em dobro. O status precisa dizer isso, e
// precisa dizer sozinho — ninguém abre o sistema no dia 31 para reclassificar
// à mão, e é justamente o esquecimento que este campo existe para pegar.
//
// A classificação em atenção (≤10 dias) e crítico (≤5) é derivada na leitura,
// não gravada: ela muda todo dia e gravar significaria reescrever a linha
// diariamente só para o número bater.
// ─────────────────────────────────────────────────────────────────────────
export const expirarPrazosDeIndicacao = internalMutation({
  args: { limite: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const agora = Date.now();
    const limite = args.limite ?? 100;

    const empresas = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .collect();

    let expiradas = 0;

    for (const empresa of empresas) {
      const pendentes = await ctx.db
        .query("multas")
        .withIndex("by_empresa_indicacao", (q) =>
          q.eq("empresaId", empresa._id).eq("statusIndicacao", "pendente"),
        )
        .take(limite);

      for (const multa of pendentes) {
        if (multa.prazoIndicacaoEm >= agora) continue;

        await ctx.db.patch(multa._id, { statusIndicacao: "expirada" });
        expiradas++;

        // Vai para logsAuditoria com autor "sistema": daqui a seis meses,
        // quando alguém perguntar por que a multa foi paga em dobro, a resposta
        // é esta linha — com a data em que o prazo passou e ninguém indicou.
        await ctx.db.insert("logsAuditoria", {
          empresaId: empresa._id,
          tabela: "multas",
          registroId: multa._id,
          acao: "alterar",
          autorTipo: "sistema",
          autorId: "cron:expirarPrazosDeIndicacao",
          antes: JSON.stringify({ statusIndicacao: "pendente" }),
          depois: JSON.stringify({
            statusIndicacao: "expirada",
            autoInfracao: multa.autoInfracao,
            prazoIndicacaoEm: multa.prazoIndicacaoEm,
            consequencia: "multa sujeita a pagamento em dobro",
          }),
          ocorridoEm: agora,
        });
      }
    }

    return { expiradas };
  },
});

// ─────────────────────────────────────────────────────────────────────────
// Vencimentos e alertas
//
// Duas coisas na mesma rotina porque uma depende da outra: o status do
// documento tem que estar atualizado antes de virar alerta, senão o gestor
// recebe aviso de "vencendo" para um documento que já venceu.
//
// Deduplicação: um alerta aberto por (tipo, tabela, registro) não é recriado.
// Sem isso a lista teria trinta cópias de "CRLV vencendo" — uma por dia — e
// viraria ruído que se aprende a ignorar.
// ─────────────────────────────────────────────────────────────────────────
export const revisarVencimentos = internalMutation({
  args: {},
  handler: async (ctx) => {
    const agora = Date.now();
    const empresas = await ctx.db
      .query("empresas")
      .withIndex("by_ativo", (q) => q.eq("ativo", true))
      .collect();

    let alertasCriados = 0;
    let alertasAtualizados = 0;
    let documentosAtualizados = 0;
    // Só o que nasceu ou piorou agora — reescrever "vence em 12 dias" pra
    // "vence em 11 dias" no dia seguinte não é novidade, é a mesma notícia
    // de ontem. Ver revisarVencimentosEEnviar, mais abaixo, que manda isto
    // pro Web Push depois que a mutation termina.
    const avisosMotorista: {
      motoristaId: Id<"motoristas">;
      tipo: string;
      mensagem: string;
    }[] = [];

    for (const empresa of empresas) {
      // Já abertos, para não duplicar.
      const abertos = await ctx.db
        .query("alertas")
        .withIndex("by_empresa_gerado", (q) => q.eq("empresaId", empresa._id))
        .order("desc")
        .take(300);
      // A chave é o FATO — (tabela, registro) — e não o tipo do alerta.
      //
      // Com o tipo dentro da chave, o documento que passava de "vencendo" para
      // "vencido" ganhava um segundo alerta enquanto o primeiro continuava
      // aberto: a baixa automática só resolve quando o fato acaba, e vencer não
      // é acabar. O gestor ficava com duas linhas do mesmo CRLV, e o mesmo valia
      // para o prazo da multa e para a revisão preventiva.
      //
      // Isso se retroalimentava: a janela de leitura aqui é finita, então a
      // lista inflada de duplicatas empurrava alertas legítimos para fora do
      // conjunto de deduplicação — que passavam a ser recriados também.
      const abertosPorFato = new Map<string, Doc<"alertas">>();
      for (const alerta of abertos) {
        if (alerta.resolvidoEm !== undefined) continue;
        abertosPorFato.set(
          `${alerta.referenciaTabela}:${alerta.referenciaId}`,
          alerta,
        );
      }

      const severidadePeso: Record<string, number> = {
        info: 0,
        atencao: 1,
        critico: 2,
      };

      async function criarAlerta(dados: {
        tipo: Doc<"alertas">["tipo"];
        referenciaTabela: string;
        referenciaId: string;
        destinatario: "gestor" | "motorista";
        motoristaId?: Doc<"motoristas">["_id"];
        severidade: "info" | "atencao" | "critico";
        mensagem: string;
      }) {
        const chave = `${dados.referenciaTabela}:${dados.referenciaId}`;
        const existente = abertosPorFato.get(chave);

        if (!existente) {
          const id = await ctx.db.insert("alertas", {
            empresaId: empresa._id,
            ...dados,
            geradoEm: agora,
          });
          const criado = await ctx.db.get(id);
          if (criado) abertosPorFato.set(chave, criado);
          alertasCriados++;
          if (dados.destinatario === "motorista" && dados.motoristaId) {
            avisosMotorista.push({
              motoristaId: dados.motoristaId,
              tipo: dados.tipo,
              mensagem: dados.mensagem,
            });
          }
          return;
        }

        // O mesmo fato, em outro estágio: o alerta é atualizado no lugar. A
        // mensagem é reescrita todo dia de propósito — "vence em 12 dias"
        // congelado por doze dias é um alerta que mente.
        const escalou =
          (severidadePeso[dados.severidade] ?? 0) >
          (severidadePeso[existente.severidade] ?? 0);
        if (
          existente.tipo === dados.tipo &&
          existente.severidade === dados.severidade &&
          existente.mensagem === dados.mensagem
        ) {
          return;
        }
        await ctx.db.patch(existente._id, {
          tipo: dados.tipo,
          severidade: dados.severidade,
          mensagem: dados.mensagem,
          // Só sobe para o topo da lista quando piorou. Reescrever a contagem
          // regressiva não é novidade; virar crítico é.
          geradoEm: escalou ? agora : existente.geradoEm,
        });
        abertosPorFato.set(chave, {
          ...existente,
          tipo: dados.tipo,
          severidade: dados.severidade,
          mensagem: dados.mensagem,
        });
        if (escalou) {
          alertasAtualizados++;
          if (dados.destinatario === "motorista" && dados.motoristaId) {
            avisosMotorista.push({
              motoristaId: dados.motoristaId,
              tipo: dados.tipo,
              mensagem: dados.mensagem,
            });
          }
        }
      }

      // ── Documentos ──────────────────────────────────────────────────
      const documentos = await ctx.db
        .query("documentos")
        .withIndex("by_empresa_vencimento", (q) =>
          q.eq("empresaId", empresa._id),
        )
        .take(500);

      for (const doc of documentos) {
        if (doc.status === "renovado") continue;

        const { status, diasRestantes } = situacaoPorVencimento(
          doc.vencimentoEm,
          agora,
        );
        if (status !== doc.status) {
          await ctx.db.patch(doc._id, { status });
          documentosAtualizados++;
        }
        if (status === "vigente") continue;

        const alvo = doc.veiculoId
          ? (await ctx.db.get(doc.veiculoId))?.placa
          : doc.motoristaId
            ? (await ctx.db.get(doc.motoristaId))?.nome
            : undefined;
        const nome = doc.tipo.toUpperCase();

        await criarAlerta({
          tipo: status === "vencido" ? "documento_vencido" : "documento_vencendo",
          referenciaTabela: "documentos",
          referenciaId: doc._id,
          destinatario: "gestor",
          severidade: status === "vencido" ? "critico" : "atencao",
          mensagem:
            status === "vencido"
              ? `${nome} de ${alvo ?? "—"} venceu há ${plural(Math.abs(diasRestantes), "dia")}.`
              : `${nome} de ${alvo ?? "—"} vence em ${plural(diasRestantes, "dia")}.`,
        });
      }

      // ── CNH: o motorista precisa saber antes do gestor ──────────────
      const motoristas = await ctx.db
        .query("motoristas")
        .withIndex("by_empresa_ativo", (q) =>
          q.eq("empresaId", empresa._id).eq("ativo", true),
        )
        .collect();

      for (const motorista of motoristas) {
        if (motorista.cnhValidade === undefined) continue;
        const dias = Math.ceil((motorista.cnhValidade - agora) / DIA);
        if (dias > 30) continue;

        await criarAlerta({
          tipo: "cnh_vencendo",
          referenciaTabela: "motoristas",
          referenciaId: motorista._id,
          destinatario: "motorista",
          motoristaId: motorista._id,
          severidade: dias < 0 ? "critico" : "atencao",
          mensagem:
            dias < 0
              ? `Sua CNH venceu há ${plural(Math.abs(dias), "dia")}. Dirigir assim é infração gravíssima.`
              : `Sua CNH vence em ${plural(dias, "dia")}.`,
        });
      }

      // ── Prazo NIC: o alerta que custa dinheiro ──────────────────────
      const multasPendentes = await ctx.db
        .query("multas")
        .withIndex("by_empresa_indicacao", (q) =>
          q.eq("empresaId", empresa._id).eq("statusIndicacao", "pendente"),
        )
        .take(200);

      for (const multa of multasPendentes) {
        const { severidade, diasRestantes } = severidadeDoPrazo(
          multa.prazoIndicacaoEm,
          agora,
        );
        if (severidade === "normal") continue;

        await criarAlerta({
          tipo:
            severidade === "expirado" ? "multa_prazo_expirado" : "multa_prazo_nic",
          referenciaTabela: "multas",
          referenciaId: multa._id,
          destinatario: "gestor",
          severidade: severidade === "atencao" ? "atencao" : "critico",
          mensagem:
            severidade === "expirado"
              ? `Auto ${multa.autoInfracao}: prazo de indicação vencido — multa sujeita a pagamento em dobro.`
              : `Auto ${multa.autoInfracao}: ${plural(diasRestantes, "dia")} para indicar o condutor.`,
        });
      }

      // ── Check-in do comodato atrasado ───────────────────────────────
      const contratos = await ctx.db
        .query("contratosComodato")
        .withIndex("by_empresa_status", (q) =>
          q.eq("empresaId", empresa._id).eq("status", "ativo"),
        )
        .collect();

      for (const contrato of contratos) {
        const ultimo = await ultimoCheckIn(ctx, contrato._id);
        const { diasAtraso } = prazoCheckIn(
          contrato,
          ultimo?.registradoEm,
          agora,
        );
        if (diasAtraso <= 0) continue;

        await criarAlerta({
          tipo: "checkin_atrasado",
          referenciaTabela: "contratosComodato",
          referenciaId: contrato._id,
          destinatario: "motorista",
          motoristaId: contrato.motoristaId,
          severidade: diasAtraso > 7 ? "critico" : "atencao",
          mensagem: `Check-in do comodato ${contrato.numero} atrasado há ${plural(diasAtraso, "dia")}.`,
        });
      }

      // ── Revisão preventiva ──────────────────────────────────────────
      // O alerta que o gestor não consegue gerar de cabeça: o plano vence por
      // km OU por tempo, e o km só é conhecido depois que o motorista lançou o
      // hodômetro. Sem esta rotina, "quando vence a próxima troca de óleo" é
      // uma conta que ninguém faz até o motor reclamar.
      const planos = await ctx.db
        .query("planosPreventivos")
        .withIndex("by_empresa_ativo", (q) =>
          q.eq("empresaId", empresa._id).eq("ativo", true),
        )
        .take(200);

      for (const plano of planos) {
        const veiculo = await ctx.db.get(plano.veiculoId);
        if (!veiculo || !veiculo.ativo) continue;

        const situacao = situacaoDoPlano(plano, veiculo.hodometroAtual, agora);
        if (situacao.status === "em_dia") continue;

        await criarAlerta({
          tipo:
            situacao.status === "vencida"
              ? "preventiva_vencida"
              : "preventiva_vencendo",
          referenciaTabela: "planosPreventivos",
          referenciaId: plano._id,
          destinatario: "gestor",
          severidade: situacao.status === "vencida" ? "critico" : "atencao",
          mensagem: `${veiculo.placa}: ${plano.tipoServico} — ${descreverSituacao(situacao)}.`,
        });
      }

      // ── Comprovação de manutenção parada ────────────────────────────
      // Sob comodato o revendedor paga e a empresa precisa da nota, porque o
      // ativo é dela. Uma semana é o tempo de a nota chegar; depois disso o
      // silêncio começa a valer dinheiro.
      const semComprovacao = await ctx.db
        .query("manutencoes")
        .withIndex("by_empresa_comprovacao", (q) =>
          q.eq("empresaId", empresa._id).eq("statusComprovacao", "pendente"),
        )
        .take(200);

      for (const manutencao of semComprovacao) {
        const dias = Math.floor((agora - manutencao.dataEm) / DIA);
        if (dias < 7) continue;
        const veiculo = await ctx.db.get(manutencao.veiculoId);

        await criarAlerta({
          tipo: "comprovacao_pendente",
          referenciaTabela: "manutencoes",
          referenciaId: manutencao._id,
          destinatario: "gestor",
          severidade: dias > 30 ? "critico" : "atencao",
          mensagem: `${veiculo?.placa ?? "Veículo"}: ${manutencao.descricao} — ${plural(dias, "dia")} sem comprovação.`,
        });
      }

      // ── Movimentação esquecida em aberto ────────────────────────────
      const abertasDemais = await ctx.db
        .query("movimentacoes")
        .withIndex("by_empresa_status", (q) =>
          q.eq("empresaId", empresa._id).eq("status", "aberta"),
        )
        .collect();

      for (const mov of abertasDemais) {
        const horas = (agora - mov.iniciadaEm) / (60 * 60 * 1000);
        if (horas < 36) continue;
        const veiculo = await ctx.db.get(mov.veiculoId);

        await criarAlerta({
          tipo: "movimentacao_aberta_demais",
          referenciaTabela: "movimentacoes",
          referenciaId: mov._id,
          destinatario: "gestor",
          severidade: horas > 96 ? "critico" : "atencao",
          mensagem: `${veiculo?.placa ?? "Veículo"} com saída aberta há ${Math.floor(horas)} horas — provável retorno esquecido.`,
        });
      }

      // ── Baixa automática ────────────────────────────────────────────
      // Alerta que virou passado não deve continuar na lista: o gestor aprende
      // a ignorar uma fila que nunca esvazia.
      for (const alerta of abertos) {
        if (alerta.resolvidoEm !== undefined) continue;
        let resolver = false;

        if (alerta.referenciaTabela === "documentos") {
          const doc = await ctx.db.get(
            alerta.referenciaId as Doc<"documentos">["_id"],
          );
          // Renovado, apagado — ou VIGENTE de novo. O terceiro caso é o da data
          // corrigida: quem edita o vencimento (erro de digitação, data certa
          // lida do CRLV) não renova nada, só conserta o dado, e o documento
          // volta a "vigente". Sem isto o alerta "venceu há 52 dias" ficava
          // aberto para sempre ao lado de um documento em dia. O status acima
          // já foi atualizado nesta mesma rodada, então este é o valor vivo.
          resolver = !doc || doc.status === "renovado" || doc.status === "vigente";
        } else if (alerta.referenciaTabela === "multas") {
          const multa = await ctx.db.get(
            alerta.referenciaId as Doc<"multas">["_id"],
          );
          resolver =
            !multa ||
            multa.statusIndicacao === "indicada" ||
            multa.statusIndicacao === "nao_aplicavel";
        } else if (alerta.referenciaTabela === "movimentacoes") {
          const mov = await ctx.db.get(
            alerta.referenciaId as Doc<"movimentacoes">["_id"],
          );
          resolver = !mov || mov.status !== "aberta";
        } else if (alerta.referenciaTabela === "contratosComodato") {
          const contrato = await ctx.db.get(
            alerta.referenciaId as Doc<"contratosComodato">["_id"],
          );
          if (!contrato || contrato.status !== "ativo") {
            resolver = true;
          } else {
            const ultimo = await ultimoCheckIn(ctx, contrato._id);
            resolver =
              prazoCheckIn(contrato, ultimo?.registradoEm, agora).diasAtraso <=
              0;
          }
        } else if (alerta.referenciaTabela === "planosPreventivos") {
          const plano = await ctx.db.get(
            alerta.referenciaId as Doc<"planosPreventivos">["_id"],
          );
          if (!plano || !plano.ativo) {
            resolver = true;
          } else {
            // A revisão feita reancora o plano, e o alerta perde o motivo de
            // existir sozinho — sem ninguém clicar em "resolvido".
            const veiculo = await ctx.db.get(plano.veiculoId);
            resolver =
              !veiculo ||
              situacaoDoPlano(plano, veiculo.hodometroAtual, agora).status ===
                "em_dia";
          }
        } else if (alerta.referenciaTabela === "manutencoes") {
          const manutencao = await ctx.db.get(
            alerta.referenciaId as Doc<"manutencoes">["_id"],
          );
          resolver =
            !manutencao || manutencao.statusComprovacao !== "pendente";
        } else if (alerta.referenciaTabela === "motoristas") {
          const motorista = await ctx.db.get(
            alerta.referenciaId as Doc<"motoristas">["_id"],
          );
          resolver =
            !motorista ||
            !motorista.ativo ||
            motorista.cnhValidade === undefined ||
            Math.ceil((motorista.cnhValidade - agora) / DIA) > 30;
        }

        if (resolver) {
          await ctx.db.patch(alerta._id, { resolvidoEm: agora });
        }
      }
    }

    return {
      alertasCriados,
      alertasAtualizados,
      documentosAtualizados,
      avisosMotorista,
    };
  },
});

// Mutation não faz rede (regra 11, topo do arquivo) — enviar push de verdade
// exige `web-push` em runtime Node, que mora em pushEnvio.ts. Esta action
// só faz a ponte: roda a mutation acima, e se ela devolveu algum aviso pro
// motorista, manda pro Web Push. É isto, não `revisarVencimentos`
// diretamente, que o cron chama.
export const revisarVencimentosEEnviar = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    const resultado: {
      avisosMotorista: {
        motoristaId: Id<"motoristas">;
        tipo: string;
        mensagem: string;
      }[];
    } = await ctx.runMutation(internal.crons.revisarVencimentos, {});

    if (resultado.avisosMotorista.length > 0) {
      await ctx.runAction(internal.pushEnvio.enviarNotificacoes, {
        avisos: resultado.avisosMotorista,
      });
    }
  },
});

const crons = cronJobs();

// 07:00 UTC ≈ 03:00 em Cuiabá: o gestor abre o painel de manhã com a lista do
// dia já montada.
crons.cron(
  "revisar vencimentos e gerar alertas",
  "0 7 * * *",
  internal.crons.revisarVencimentosEEnviar,
  {},
);

// 06:00 UTC ≈ 02:00 em Cuiabá. Roda depois da virada do dia local, para que uma
// multa que vence "hoje" não seja marcada como expirada enquanto ainda dá tempo.
crons.cron(
  "expirar prazos de indicacao",
  "0 6 * * *",
  internal.crons.expirarPrazosDeIndicacao,
  {},
);

// 03:00 UTC ≈ 23:00 em Cuiabá: fora do horário de trabalho da frota.
// O identificador do cron só aceita ASCII sem acento — daí o nome sem cedilha.
crons.cron(
  "limpar sessoes vencidas",
  "0 3 * * *",
  internal.crons.limparSessoesVencidas,
  {},
);

// 04:00 UTC, antes da rotina que lê os alertas às 07:00: ela encontra a tabela
// já enxuta e monta o conjunto de deduplicação sobre o que de fato está aberto.
crons.cron(
  "limpar alertas resolvidos",
  "0 4 * * *",
  internal.crons.limparAlertasResolvidos,
  {},
);

export default crons;
