import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

const DIA = 24 * 60 * 60 * 1000;

// TRANSPLANTE v1.0 — os 6 ângulos de entrega e devolução (regra 8).
export const ANGULOS_OBRIGATORIOS = [
  "frente",
  "traseira",
  "lateral_esq",
  "lateral_dir",
  "hodometro",
  "pneus",
] as const;

const rotuloAngulo: Record<string, string> = {
  frente: "frente",
  traseira: "traseira",
  lateral_esq: "lateral esquerda",
  lateral_dir: "lateral direita",
  hodometro: "hodômetro",
  pneus: "pneus",
};

export function exigirSeisAngulos(
  fotos: { angulo: string }[],
  momento: "entrega" | "devolução",
): void {
  const presentes = new Set(fotos.map((f) => f.angulo));
  const faltando = ANGULOS_OBRIGATORIOS.filter((a) => !presentes.has(a));
  if (faltando.length > 0) {
    throw new ConvexError(
      `Faltam fotos obrigatórias da ${momento}: ${faltando
        .map((a) => rotuloAngulo[a])
        .join(", ")}.`,
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Contrato ativo — a pergunta que separa os dois fluxos do sistema.
// by_veiculo_inicio é o mesmo índice que a sugestão de condutor da multa usa;
// nenhuma varredura de tabela inteira acontece aqui (regra 12).
// ─────────────────────────────────────────────────────────────────────────
export async function contratoAtivoDoVeiculo(
  ctx: Ctx,
  veiculoId: Id<"veiculos">,
): Promise<Doc<"contratosComodato"> | null> {
  const contratos = await ctx.db
    .query("contratosComodato")
    .withIndex("by_veiculo_inicio", (q) => q.eq("veiculoId", veiculoId))
    .collect();
  return contratos.find((c) => c.status === "ativo") ?? null;
}

// O contrato que cobria o veículo NUM INSTANTE — não hoje. É o que responde
// "de quem era o combustível quando este abastecimento aconteceu", numa nota
// fiscal que chega semanas depois, já com o comodato encerrado.
export async function contratoCobrindo(
  ctx: Ctx,
  veiculoId: Id<"veiculos">,
  instante: number,
): Promise<Doc<"contratosComodato"> | null> {
  const contrato = await ctx.db
    .query("contratosComodato")
    .withIndex("by_veiculo_inicio", (q) =>
      q.eq("veiculoId", veiculoId).lte("inicioEm", instante),
    )
    .order("desc")
    .first();
  if (!contrato) return null;
  const cobre =
    contrato.encerradoEm === undefined || contrato.encerradoEm > instante;
  return cobre ? contrato : null;
}

// Regra 3 — um revendedor tem no máximo um comodato ativo.
export async function contratoAtivoDoMotorista(
  ctx: Ctx,
  motoristaId: Id<"motoristas">,
): Promise<Doc<"contratosComodato"> | null> {
  return await ctx.db
    .query("contratosComodato")
    .withIndex("by_motorista_status", (q) =>
      q.eq("motoristaId", motoristaId).eq("status", "ativo"),
    )
    .first();
}

export async function ultimoCheckIn(
  ctx: Ctx,
  contratoId: Id<"contratosComodato">,
): Promise<Doc<"checkIns"> | null> {
  return await ctx.db
    .query("checkIns")
    .withIndex("by_contrato_data", (q) => q.eq("contratoId", contratoId))
    .order("desc")
    .first();
}

// O prazo corre a partir do último check-in — ou da entrega, se nunca houve um.
// Contrato recém-aberto já nasce com prazo correndo: é o primeiro check-in que
// mais falha, porque ainda não virou hábito de ninguém.
//
// `agora` é ARGUMENTO, não `Date.now()` aqui dentro. Query no Convex não é
// reexecutada porque o tempo passou: com o relógio lido nesta função, o
// "atrasado há N dias" congelava no valor calculado quando o resultado entrou em
// cache, e um comodato vencido seguia exibindo "em dia" no painel do revendedor.
// Quem chama de dentro de mutation ou cron passa `Date.now()`; quem chama de
// query passa o relógio do cliente.
export function prazoCheckIn(
  contrato: Doc<"contratosComodato">,
  ultimoEm: number | undefined,
  agora: number,
): { proximoEm: number; diasAtraso: number } {
  const base = ultimoEm ?? contrato.inicioEm;
  const proximoEm = base + contrato.checkInCadaDias * DIA;
  const diasAtraso = Math.floor((agora - proximoEm) / DIA);
  return { proximoEm, diasAtraso: diasAtraso > 0 ? diasAtraso : 0 };
}
