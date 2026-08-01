import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Acao = Doc<"logsAuditoria">["acao"];
type AutorTipo = Doc<"logsAuditoria">["autorTipo"];

// Append-only. Nenhuma outra função toca em logsAuditoria além desta inserção.
// É a única prova de que um dado não foi alterado depois do fato (ex.: horário
// de retorno mexido depois da multa chegar).
export async function registrarLog(
  ctx: MutationCtx,
  args: {
    empresaId: Id<"empresas">;
    tabela: string;
    registroId: string;
    acao: Acao;
    autorTipo: AutorTipo;
    autorId: string;
    antes?: unknown;
    depois?: unknown;
  },
): Promise<void> {
  await ctx.db.insert("logsAuditoria", {
    empresaId: args.empresaId,
    tabela: args.tabela,
    registroId: args.registroId,
    acao: args.acao,
    autorTipo: args.autorTipo,
    autorId: args.autorId,
    antes: args.antes !== undefined ? JSON.stringify(args.antes) : undefined,
    depois: args.depois !== undefined ? JSON.stringify(args.depois) : undefined,
    ocorridoEm: Date.now(),
  });
}
