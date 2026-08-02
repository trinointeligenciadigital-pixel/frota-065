import { cronJobs } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { prazoCheckIn, ultimoCheckIn } from "./lib/comodato";
import { situacaoPorVencimento } from "./documentos";
import { severidadeDoPrazo } from "./lib/multas";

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
    let documentosAtualizados = 0;

    for (const empresa of empresas) {
      // Já abertos, para não duplicar.
      const abertos = await ctx.db
        .query("alertas")
        .withIndex("by_empresa_gerado", (q) => q.eq("empresaId", empresa._id))
        .order("desc")
        .take(300);
      const chavesAbertas = new Set(
        abertos
          .filter((a) => a.resolvidoEm === undefined)
          .map((a) => `${a.tipo}:${a.referenciaTabela}:${a.referenciaId}`),
      );

      async function criarAlerta(dados: {
        tipo: Doc<"alertas">["tipo"];
        referenciaTabela: string;
        referenciaId: string;
        destinatario: "gestor" | "motorista";
        motoristaId?: Doc<"motoristas">["_id"];
        severidade: "info" | "atencao" | "critico";
        mensagem: string;
      }) {
        const chave = `${dados.tipo}:${dados.referenciaTabela}:${dados.referenciaId}`;
        if (chavesAbertas.has(chave)) return;
        chavesAbertas.add(chave);
        await ctx.db.insert("alertas", {
          empresaId: empresa._id,
          ...dados,
          geradoEm: agora,
        });
        alertasCriados++;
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
              ? `${nome} de ${alvo ?? "—"} venceu há ${Math.abs(diasRestantes)} dia(s).`
              : `${nome} de ${alvo ?? "—"} vence em ${diasRestantes} dia(s).`,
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
              ? `Sua CNH venceu há ${Math.abs(dias)} dia(s). Dirigir assim é infração gravíssima.`
              : `Sua CNH vence em ${dias} dia(s).`,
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
              : `Auto ${multa.autoInfracao}: ${diasRestantes} dia(s) para indicar o condutor.`,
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
        const { diasAtraso } = prazoCheckIn(contrato, ultimo?.registradoEm);
        if (diasAtraso <= 0) continue;

        await criarAlerta({
          tipo: "checkin_atrasado",
          referenciaTabela: "contratosComodato",
          referenciaId: contrato._id,
          destinatario: "motorista",
          motoristaId: contrato.motoristaId,
          severidade: diasAtraso > 7 ? "critico" : "atencao",
          mensagem: `Check-in do comodato ${contrato.numero} atrasado há ${diasAtraso} dia(s).`,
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
          resolver = !doc || doc.status === "renovado";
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
            resolver = prazoCheckIn(contrato, ultimo?.registradoEm).diasAtraso <= 0;
          }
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

    return { alertasCriados, documentosAtualizados };
  },
});

const crons = cronJobs();

// 07:00 UTC ≈ 03:00 em Cuiabá: o gestor abre o painel de manhã com a lista do
// dia já montada.
crons.cron(
  "revisar vencimentos e gerar alertas",
  "0 7 * * *",
  internal.crons.revisarVencimentos,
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

export default crons;
