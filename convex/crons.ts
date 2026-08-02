import { cronJobs } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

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

const crons = cronJobs();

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
