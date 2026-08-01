import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

// Contexto que só lê. Toda função exposta — query ou mutation — passa por aqui.
type Ctx = QueryCtx | MutationCtx;

type Papel = Doc<"usuarios">["papel"];

// As chaves de permissão operacional. Espelham o objeto `permissoes` do schema.
// Lista em runtime porque a permissão efetiva é montada campo a campo.
export const CHAVES_PERMISSAO = [
  "podeIniciarSaida",
  "podeFinalizarRetorno",
  "podeAbrirViagem",
  "podeFazerCheckIn",
  "podeAbastecer",
  "podeLancarDespesa",
  "podePreencherChecklist",
  "podeComunicarAvaria",
  "podeSolicitarManutencao",
  "podeVerDocumentos",
  "podeVerMultas",
] as const;

export type PermissaoChave = (typeof CHAVES_PERMISSAO)[number];

export type PermissoesEfetivas = Record<PermissaoChave, boolean>;

// ─────────────────────────────────────────────────────────────────────────
// escopoEmpresa — a costura pra multi-tenant.
// Single-tenant hoje: devolve a empresa ativa. O dia em que virar SaaS, é aqui
// que o empresaId passa a sair da identidade do chamador, e nada mais muda.
// ─────────────────────────────────────────────────────────────────────────
export async function escopoEmpresa(ctx: Ctx): Promise<Id<"empresas">> {
  const empresa = await ctx.db
    .query("empresas")
    .withIndex("by_ativo", (q) => q.eq("ativo", true))
    .first();
  if (!empresa) {
    throw new ConvexError("Nenhuma empresa ativa configurada.");
  }
  return empresa._id;
}

// ─────────────────────────────────────────────────────────────────────────
// requireRole — identidade administrativa (Clerk).
// Resolve identity.subject, lê `usuarios` por by_clerk_id, valida ativo e papel.
// NUNCA lê papel de claim do token — o papel vem sempre da tabela.
// ─────────────────────────────────────────────────────────────────────────
export async function requireRole(
  ctx: Ctx,
  papeis: Papel[],
): Promise<Doc<"usuarios">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Não autenticado.");
  }
  const usuario = await ctx.db
    .query("usuarios")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!usuario || !usuario.ativo) {
    throw new ConvexError("Acesso negado.");
  }
  if (!papeis.includes(usuario.papel)) {
    throw new ConvexError("Permissão insuficiente para esta ação.");
  }
  return usuario;
}

// ─────────────────────────────────────────────────────────────────────────
// requireSessaoMotorista — identidade operacional (CPF + PIN, fora do Clerk).
// A sessão carrega o veiculoId: é o que impede lançamento no veículo do vizinho.
// ─────────────────────────────────────────────────────────────────────────
export async function requireSessaoMotorista(
  ctx: Ctx,
  token: string,
): Promise<{
  sessao: Doc<"sessoesMotorista">;
  motorista: Doc<"motoristas">;
  veiculoId: Id<"veiculos">;
}> {
  const sessao = await ctx.db
    .query("sessoesMotorista")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (
    !sessao ||
    sessao.encerradaEm !== undefined ||
    sessao.expiraEm <= Date.now()
  ) {
    throw new ConvexError("Sessão inválida ou expirada.");
  }
  const motorista = await ctx.db.get(sessao.motoristaId);
  if (!motorista || !motorista.ativo) {
    throw new ConvexError("Motorista inativo.");
  }
  return { sessao, motorista, veiculoId: sessao.veiculoId };
}

// ─────────────────────────────────────────────────────────────────────────
// requirePermissao — a permissão efetiva de um motorista sobre um veículo.
// Ordem (regra 5a): existe concessão ativa e vigente para o par? Se não, nega.
// Se sim, pega o perfil do motorista e aplica `excecoes` por cima.
// Nenhuma checagem lê flag direto de permissoesVeiculo — a tabela só guarda desvios.
// ─────────────────────────────────────────────────────────────────────────
export async function permissoesEfetivas(
  ctx: Ctx,
  motoristaId: Id<"motoristas">,
  veiculoId: Id<"veiculos">,
): Promise<PermissoesEfetivas> {
  const concessao = await ctx.db
    .query("permissoesVeiculo")
    .withIndex("by_motorista_veiculo", (q) =>
      q.eq("motoristaId", motoristaId).eq("veiculoId", veiculoId),
    )
    .first();

  const agora = Date.now();
  if (!concessao || !concessao.ativo) {
    throw new ConvexError("Sem acesso a este veículo.");
  }
  if (
    concessao.vigenciaInicio !== undefined &&
    agora < concessao.vigenciaInicio
  ) {
    throw new ConvexError("Concessão de acesso ainda não vigente.");
  }
  if (concessao.vigenciaFim !== undefined && agora > concessao.vigenciaFim) {
    throw new ConvexError("Concessão de acesso vencida.");
  }

  const motorista = await ctx.db.get(motoristaId);
  if (!motorista) {
    throw new ConvexError("Motorista não encontrado.");
  }
  const perfil = await ctx.db.get(motorista.perfilId);
  if (!perfil || !perfil.ativo) {
    throw new ConvexError("Perfil de permissão inválido.");
  }

  // Permissão efetiva = valor do perfil, sobreposto pela exceção se houver.
  const efetivas = {} as PermissoesEfetivas;
  for (const chave of CHAVES_PERMISSAO) {
    const excecao = concessao.excecoes?.[chave];
    efetivas[chave] = excecao !== undefined ? excecao : perfil[chave];
  }
  return efetivas;
}

export async function requirePermissao(
  ctx: Ctx,
  motoristaId: Id<"motoristas">,
  veiculoId: Id<"veiculos">,
  permissao: PermissaoChave,
): Promise<true> {
  const efetivas = await permissoesEfetivas(ctx, motoristaId, veiculoId);
  if (!efetivas[permissao]) {
    throw new ConvexError("Permissão negada para esta ação neste veículo.");
  }
  return true;
}
