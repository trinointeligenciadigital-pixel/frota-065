import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

// SEED obrigatório (schema): dois perfis nascem junto com a empresa. Sem eles
// não é possível cadastrar motorista, porque `perfilId` é obrigatório.
//
// O perfil define O QUE a pessoa pode fazer; a concessão por veículo define
// EM QUAIS veículos. Editar o perfil "revendedor" muda todos os revendedores
// de uma vez — é esse o ponto do modelo por perfil.
export async function seedPerfisPadrao(
  ctx: MutationCtx,
  empresaId: Id<"empresas">,
): Promise<void> {
  // Motorista interno: opera o pool (saída, retorno, viagem). Não faz check-in
  // de comodato.
  await ctx.db.insert("perfisPermissao", {
    empresaId,
    chave: "motorista_interno",
    nome: "Motorista interno",
    ehPadraoDoTipo: "motorista",
    ativo: true,
    podeIniciarSaida: true,
    podeFinalizarRetorno: true,
    podeAbrirViagem: true,
    podeFazerCheckIn: false,
    podeAbastecer: true,
    podeLancarDespesa: true,
    podePreencherChecklist: true,
    podeComunicarAvaria: true,
    podeSolicitarManutencao: true,
    podeVerDocumentos: true,
    podeVerMultas: true,
  });

  // Revendedor: opera sob comodato. Comodato ativo bloqueia movimentação, então
  // saída/retorno/viagem ficam desligados; o que importa é o check-in periódico.
  await ctx.db.insert("perfisPermissao", {
    empresaId,
    chave: "revendedor",
    nome: "Revendedor (comodato)",
    ehPadraoDoTipo: "revendedor",
    ativo: true,
    podeIniciarSaida: false,
    podeFinalizarRetorno: false,
    podeAbrirViagem: false,
    podeFazerCheckIn: true,
    podeAbastecer: true,
    podeLancarDespesa: false,
    podePreencherChecklist: true,
    podeComunicarAvaria: true,
    podeSolicitarManutencao: true,
    podeVerDocumentos: true,
    podeVerMultas: true,
  });
}
