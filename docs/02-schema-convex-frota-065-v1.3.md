# Frota 065 — Modelagem de Dados (Convex)

**Versão:** 1.3
**Cliente:** 065 Gelo Saborizado
**Desenvolvido por:** Trino Inteligência Digital
**Base:** `SDD_Frota_065_v1.1.md` (modelo de dados) portado para Convex, com transplantes de `02-schema-convex-frota-065.md` v1.0

> **Mudou da v1.2 para a v1.3** — duas correções de escala, feitas antes da primeira linha de código porque as duas são caras de aplicar depois:
> 1. **PIN de 6 dígitos**, não 4. Trocar depois obriga a reinscrever todos os motoristas.
> 2. **Permissão por perfil**, não toggle por veículo. Com 25 veículos × 20 motoristas, 12 flags por par vira 500 linhas mantidas à mão — e permissão que dá trabalho de manter acaba liberada para todo mundo.

`convex/schema.ts` real. Sem `id`, sem `criadoEm` — o Convex já dá `_id` e `_creationTime`.
Valor monetário sempre em **centavos, inteiro**. Data e hora sempre em **timestamp numérico UTC**, exibido em `America/Cuiaba`.

---

## Fases

O schema abaixo é completo. A implementação é faseada — a fase indica quando a tabela ganha telas e mutations, não quando ela entra no `schema.ts`.

| Fase | Tabelas |
|---|---|
| **MVP 1** — núcleo operacional | `empresas`, `usuarios`, `motoristas`, `sessoesMotorista`, `veiculos`, `perfisPermissao`, `permissoesVeiculo`, `contratosComodato`, `movimentacoes`, `checklists`, `checkIns`, `despesasViagem`, `logsAuditoria` |
| **MVP 2** — custos e conformidade | `abastecimentos`, `planosPreventivos`, `manutencoes`, `documentos`, `multas`, `alertas` |
| **v2** | `lancamentosConta` (conta corrente do comodatário) — não está no schema abaixo |

---

```ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// ─── Enums reutilizados ────────────────────────────────────────────────────

// TRANSPLANTE v1.0 — o campo mais importante do sistema.
// Sem ele o dashboard soma custo que não é da empresa e mente.
const responsavelFinanceiro = v.union(
  v.literal("empresa"),
  v.literal("comodatario"),
  v.literal("motorista"),
);

// Conjunto de permissões operacionais. Uma única definição, usada em dois lugares:
// no perfil (valores efetivos) e nas exceções por veículo (todos opcionais).
const permissoes = {
  podeIniciarSaida: v.boolean(),
  podeFinalizarRetorno: v.boolean(),
  podeAbrirViagem: v.boolean(),
  podeFazerCheckIn: v.boolean(),
  podeAbastecer: v.boolean(),
  podeLancarDespesa: v.boolean(),
  podePreencherChecklist: v.boolean(),
  podeComunicarAvaria: v.boolean(),
  podeSolicitarManutencao: v.boolean(),
  podeVerDocumentos: v.boolean(),
  podeVerMultas: v.boolean(),
};

const permissoesParciais = v.object({
  podeIniciarSaida: v.optional(v.boolean()),
  podeFinalizarRetorno: v.optional(v.boolean()),
  podeAbrirViagem: v.optional(v.boolean()),
  podeFazerCheckIn: v.optional(v.boolean()),
  podeAbastecer: v.optional(v.boolean()),
  podeLancarDespesa: v.optional(v.boolean()),
  podePreencherChecklist: v.optional(v.boolean()),
  podeComunicarAvaria: v.optional(v.boolean()),
  podeSolicitarManutencao: v.optional(v.boolean()),
  podeVerDocumentos: v.optional(v.boolean()),
  podeVerMultas: v.optional(v.boolean()),
});

const nivelCombustivel = v.union(
  v.literal("reserva"),
  v.literal("1/4"),
  v.literal("1/2"),
  v.literal("3/4"),
  v.literal("cheio"),
);

export default defineSchema({
  // ═══ Tenancy ═════════════════════════════════════════════════════════════
  // Single-tenant hoje. empresaId existe em TODA tabela como costura pra SaaS.
  empresas: defineTable({
    nome: v.string(),
    cnpj: v.optional(v.string()),
    ativo: v.boolean(),
  }).index("by_ativo", ["ativo"]),

  // ═══ Identidade administrativa (Clerk) ═══════════════════════════════════
  usuarios: defineTable({
    clerkId: v.string(),
    empresaId: v.id("empresas"),
    nome: v.string(),
    email: v.string(),
    papel: v.union(v.literal("admin"), v.literal("gestor")),
    ativo: v.boolean(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_empresa", ["empresaId"]),

  // ═══ Identidade operacional (CPF + PIN, fora do Clerk) ═══════════════════
  motoristas: defineTable({
    empresaId: v.id("empresas"),
    nome: v.string(),
    cpf: v.string(),                    // único por empresa; identifica no login
    telefone: v.string(),
    email: v.optional(v.string()),
    cidade: v.optional(v.string()),
    tipo: v.union(v.literal("motorista"), v.literal("revendedor")),
    // O conjunto de permissões vem daqui, não de toggles por veículo.
    perfilId: v.id("perfisPermissao"),
    cnhNumero: v.optional(v.string()),
    cnhCategoria: v.optional(v.string()),
    cnhValidade: v.optional(v.number()),
    pinHash: v.string(),                // PIN de 6 dígitos. NUNCA em texto puro.
    pinRedefinidoEm: v.optional(v.number()),
    tentativasPin: v.number(),
    bloqueadoAte: v.optional(v.number()),
    ativo: v.boolean(),
    observacoes: v.optional(v.string()),
  })
    .index("by_empresa", ["empresaId"])
    .index("by_empresa_cpf", ["empresaId", "cpf"])
    .index("by_empresa_ativo", ["empresaId", "ativo"])
    .index("by_perfil", ["perfilId"])
    .index("by_cnh_validade", ["empresaId", "cnhValidade"]),

  // Sessão emitida após CPF + PIN, SEMPRE amarrada ao veículo cujo QR foi lido.
  // Isso é o que impede o motorista de lançar no veículo do vizinho.
  sessoesMotorista: defineTable({
    empresaId: v.id("empresas"),
    motoristaId: v.id("motoristas"),
    veiculoId: v.id("veiculos"),
    token: v.string(),
    criadaEm: v.number(),
    expiraEm: v.number(),               // 12h
    encerradaEm: v.optional(v.number()),
  })
    .index("by_token", ["token"])
    .index("by_motorista", ["motoristaId"])
    .index("by_expira", ["expiraEm"]),

  // ═══ Frota ═══════════════════════════════════════════════════════════════
  veiculos: defineTable({
    empresaId: v.id("empresas"),
    placa: v.string(),
    renavam: v.optional(v.string()),
    chassi: v.optional(v.string()),
    tipo: v.union(
      v.literal("van"),
      v.literal("caminhonete"),
      v.literal("leve"),
      v.literal("caminhao"),
      v.literal("outro"),
    ),
    marca: v.string(),
    modelo: v.string(),
    ano: v.number(),
    cor: v.optional(v.string()),
    combustivel: v.union(
      v.literal("gasolina"),
      v.literal("etanol"),
      v.literal("flex"),
      v.literal("diesel"),
      v.literal("diesel_s10"),
      v.literal("gnv"),
    ),
    hodometroAtual: v.number(),
    cidadeBase: v.optional(v.string()),  // v1.1: opcional, nunca obrigatório
    status: v.union(
      v.literal("disponivel"),
      v.literal("em_uso"),
      v.literal("em_viagem"),
      v.literal("em_comodato"),
      v.literal("manutencao"),
      v.literal("inativo"),
    ),
    // QR e link exclusivo. Aleatório, não sequencial, sem dado sensível.
    tokenAcesso: v.string(),
    tokenAcessoRotacionadoEm: v.optional(v.number()),
    fotoId: v.optional(v.id("_storage")),
    ativo: v.boolean(),
    observacoes: v.optional(v.string()),
  })
    .index("by_empresa", ["empresaId"])
    .index("by_empresa_placa", ["empresaId", "placa"])
    .index("by_token_acesso", ["tokenAcesso"])
    .index("by_empresa_status", ["empresaId", "status"]),

  // ═══ Permissões ══════════════════════════════════════════════════════════
  // Duas camadas: o PERFIL diz o que a pessoa pode fazer; a CONCESSÃO diz em
  // quais veículos. Vincular um veículo novo é uma linha, não doze toggles.
  // SEED obrigatório: dois perfis nascem junto com a empresa —
  // "motorista_interno" e "revendedor". Sem eles não é possível cadastrar
  // motorista, porque `perfilId` é obrigatório.
  perfisPermissao: defineTable({
    empresaId: v.id("empresas"),
    chave: v.string(),                  // "motorista_interno", "revendedor"
    nome: v.string(),                   // rótulo exibido ao gestor
    ...permissoes,
    ehPadraoDoTipo: v.optional(
      v.union(v.literal("motorista"), v.literal("revendedor")),
    ),
    ativo: v.boolean(),
  })
    .index("by_empresa", ["empresaId"])
    .index("by_empresa_chave", ["empresaId", "chave"]),

  // Concessão: quais veículos este motorista acessa.
  // A ausência de registro significa: sem acesso ao veículo.
  permissoesVeiculo: defineTable({
    empresaId: v.id("empresas"),
    motoristaId: v.id("motoristas"),
    veiculoId: v.id("veiculos"),
    // Exceções pontuais ao perfil. Vazio na esmagadora maioria dos casos.
    excecoes: v.optional(permissoesParciais),
    vigenciaInicio: v.optional(v.number()),
    vigenciaFim: v.optional(v.number()),
    ativo: v.boolean(),
    concedidaPor: v.string(),           // clerkId
  })
    .index("by_motorista", ["motoristaId"])
    .index("by_veiculo", ["veiculoId"])
    .index("by_motorista_veiculo", ["motoristaId", "veiculoId"])
    .index("by_empresa_ativo", ["empresaId", "ativo"]),

  // ═══ Comodato ════════════════════════════════════════════════════════════
  contratosComodato: defineTable({
    empresaId: v.id("empresas"),
    numero: v.string(),
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),    // o revendedor
    cidadeOperacao: v.optional(v.string()),
    inicioEm: v.number(),               // obrigatório
    fimPrevistoEm: v.optional(v.number()),
    encerradoEm: v.optional(v.number()),
    hodometroEntrega: v.number(),       // obrigatório
    hodometroDevolucao: v.optional(v.number()),
    status: v.union(v.literal("ativo"), v.literal("encerrado")),
    // Quem paga o quê — alimenta o responsavelFinanceiro de cada lançamento
    manutencaoPorConta: responsavelFinanceiro,
    combustivelPorConta: responsavelFinanceiro,
    multasPorConta: responsavelFinanceiro,
    seguroPorConta: responsavelFinanceiro,
    documentacaoPorConta: responsavelFinanceiro,
    avariasPorConta: responsavelFinanceiro,
    // Obrigações periódicas
    checkInCadaDias: v.number(),        // default 7
    revisaoCadaKm: v.optional(v.number()),
    revisaoCadaDias: v.optional(v.number()),
    termoStorageId: v.optional(v.id("_storage")),  // PDF assinado, anexado
    termoGeradoEm: v.optional(v.number()),
    observacoes: v.optional(v.string()),
    abertoPor: v.string(),
    encerradoPor: v.optional(v.string()),
  })
    .index("by_empresa", ["empresaId"])
    .index("by_empresa_status", ["empresaId", "status"])
    .index("by_motorista_status", ["motoristaId", "status"])
    // CRÍTICO — alimenta a sugestão de condutor na multa:
    .index("by_veiculo_inicio", ["veiculoId", "inicioEm"]),

  // ═══ Movimentação: saída, retorno, viagem longa ══════════════════════════
  // Veículo com contrato de comodato ATIVO não abre movimentação. Regra na mutation.
  movimentacoes: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),
    tipoUso: v.union(v.literal("interno"), v.literal("viagem")),
    status: v.union(
      v.literal("aberta"),
      v.literal("encerrada"),
      v.literal("encerrada_pelo_admin"),
    ),
    destino: v.string(),                // obrigatório
    cidadeDestino: v.optional(v.string()),
    iniciadaEm: v.number(),
    retornoPrevistoEm: v.optional(v.number()),   // opcional
    encerradaEm: v.optional(v.number()),
    hodometroSaida: v.number(),
    hodometroRetorno: v.optional(v.number()),
    combustivelSaida: v.optional(nivelCombustivel),
    combustivelRetorno: v.optional(nivelCombustivel),
    fotoPainelSaidaId: v.optional(v.id("_storage")),
    fotoPainelRetornoId: v.optional(v.id("_storage")),
    observacoesSaida: v.optional(v.string()),
    observacoesRetorno: v.optional(v.string()),
    // Encerramento administrativo de viagem esquecida — só admin
    encerradaPeloAdminPor: v.optional(v.string()),
    motivoEncerramentoAdmin: v.optional(v.string()),
  })
    .index("by_veiculo_inicio", ["veiculoId", "iniciadaEm"])   // CRÍTICO — sugestão de condutor
    .index("by_empresa_status", ["empresaId", "status"])
    .index("by_motorista", ["motoristaId"])
    .index("by_empresa_inicio", ["empresaId", "iniciadaEm"]),

  // ═══ Checklist ═══════════════════════════════════════════════════════════
  checklists: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.optional(v.id("motoristas")),
    movimentacaoId: v.optional(v.id("movimentacoes")),
    contratoId: v.optional(v.id("contratosComodato")),
    tipo: v.union(
      v.literal("entrega"),      // comodato — fotos e hodômetro OBRIGATÓRIOS
      v.literal("devolucao"),    // comodato — fotos e hodômetro OBRIGATÓRIOS
      v.literal("saida"),        // pool — opcional no uso comum
      v.literal("retorno"),      // pool — opcional no uso comum
    ),
    hodometro: v.number(),
    nivelCombustivel: v.optional(nivelCombustivel),
    itens: v.array(
      v.object({
        chave: v.string(),       // "pneu_dianteiro_esquerdo", "para_brisa", "estepe"
        situacao: v.union(
          v.literal("ok"),
          v.literal("avaria"),
          v.literal("ausente"),
        ),
        gravidade: v.optional(
          v.union(v.literal("leve"), v.literal("media"), v.literal("critica")),
        ),
        observacao: v.optional(v.string()),
        fotoId: v.optional(v.id("_storage")),
      }),
    ),
    // TRANSPLANTE v1.0 — ângulos obrigatórios em entrega e devolução.
    // Sem os 6, o contrato não abre e a devolução não fecha.
    fotos: v.array(
      v.object({
        storageId: v.id("_storage"),
        angulo: v.union(
          v.literal("frente"),
          v.literal("traseira"),
          v.literal("lateral_esq"),
          v.literal("lateral_dir"),
          v.literal("hodometro"),
          v.literal("pneus"),
          v.literal("avaria"),
          v.literal("outro"),
        ),
      }),
    ),
    registradoPor: v.string(),
    registradoEm: v.number(),
  })
    .index("by_movimentacao", ["movimentacaoId"])
    .index("by_contrato_tipo", ["contratoId", "tipo"])
    .index("by_veiculo_tipo", ["veiculoId", "tipo"]),

  // ═══ Check-in periódico do comodato ══════════════════════════════════════
  checkIns: defineTable({
    empresaId: v.id("empresas"),
    contratoId: v.id("contratosComodato"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),
    hodometro: v.number(),
    fotoHodometroId: v.id("_storage"),
    registradoEm: v.number(),
    observacoes: v.optional(v.string()),
  })
    .index("by_contrato_data", ["contratoId", "registradoEm"])
    .index("by_veiculo", ["veiculoId"])
    .index("by_empresa_data", ["empresaId", "registradoEm"]),

  // ═══ Despesas de viagem ══════════════════════════════════════════════════
  despesasViagem: defineTable({
    empresaId: v.id("empresas"),
    movimentacaoId: v.id("movimentacoes"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),
    categoria: v.union(
      v.literal("pedagio"),
      v.literal("alimentacao"),
      v.literal("hospedagem"),
      v.literal("estacionamento"),
      v.literal("lavagem"),
      v.literal("outro"),
    ),
    descricao: v.optional(v.string()),
    valor: v.number(),                  // centavos
    dataEm: v.number(),
    responsavelFinanceiro,
    comprovanteId: v.optional(v.id("_storage")),
    registradoPor: v.string(),
  })
    .index("by_movimentacao", ["movimentacaoId"])
    .index("by_empresa_data", ["empresaId", "dataEm"])
    .index("by_motorista", ["motoristaId"]),

  // ═══ Abastecimento ═══════════════════════════════════════════ MVP 2 ═════
  abastecimentos: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.optional(v.id("motoristas")),
    movimentacaoId: v.optional(v.id("movimentacoes")),
    contratoId: v.optional(v.id("contratosComodato")),
    dataEm: v.number(),
    hodometro: v.number(),
    litros: v.number(),
    valorTotal: v.number(),             // centavos
    tipoCombustivel: v.union(
      v.literal("gasolina"),
      v.literal("etanol"),
      v.literal("diesel"),
      v.literal("diesel_s10"),
      v.literal("gnv"),
    ),
    posto: v.optional(v.string()),
    tanqueCheio: v.boolean(),           // km/l só é confiável entre dois tanques cheios
    responsavelFinanceiro,
    notaFiscalId: v.optional(v.id("_storage")),
    // Calculados na mutation, contra o abastecimento anterior do mesmo veículo:
    kmPercorridos: v.optional(v.number()),
    consumoKmL: v.optional(v.number()),
    custoPorKm: v.optional(v.number()),
    registradoPor: v.string(),
  })
    .index("by_veiculo_data", ["veiculoId", "dataEm"])
    .index("by_empresa_data", ["empresaId", "dataEm"])
    .index("by_motorista", ["motoristaId"]),

  // ═══ Manutenção ══════════════════════════════════════════════ MVP 2 ═════
  planosPreventivos: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    tipoServico: v.string(),            // "troca de óleo", "revisão 10.000km"
    intervaloKm: v.optional(v.number()),
    intervaloDias: v.optional(v.number()),
    ultimaEmKm: v.optional(v.number()),
    ultimaEmData: v.optional(v.number()),
    proximaEmKm: v.optional(v.number()),
    proximaEmData: v.optional(v.number()),
    responsavelFinanceiro,
    ativo: v.boolean(),
  })
    .index("by_veiculo", ["veiculoId"])
    .index("by_empresa_proxima_data", ["empresaId", "proximaEmData"])
    .index("by_empresa_ativo", ["empresaId", "ativo"]),

  manutencoes: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    contratoId: v.optional(v.id("contratosComodato")),
    planoId: v.optional(v.id("planosPreventivos")),
    motoristaId: v.optional(v.id("motoristas")),
    tipo: v.union(v.literal("preventiva"), v.literal("corretiva")),
    descricao: v.string(),
    dataEm: v.number(),
    hodometro: v.number(),
    valor: v.optional(v.number()),      // centavos
    oficina: v.optional(v.string()),
    responsavelFinanceiro,
    comprovanteId: v.optional(v.id("_storage")),
    // O ponto do comodato: o revendedor é responsável, mas o ativo é da empresa.
    statusComprovacao: v.union(
      v.literal("pendente"),
      v.literal("comprovada"),
      v.literal("rejeitada"),
      v.literal("dispensada"),
    ),
    aprovadoPor: v.optional(v.string()),
    aprovadoEm: v.optional(v.number()),
    motivoRejeicao: v.optional(v.string()),
    registradoPor: v.string(),
  })
    .index("by_veiculo_data", ["veiculoId", "dataEm"])
    .index("by_empresa_data", ["empresaId", "dataEm"])
    .index("by_plano", ["planoId"])
    .index("by_empresa_comprovacao", ["empresaId", "statusComprovacao"]),

  // ═══ Documentos e seguro ═════════════════════════════════════ MVP 2 ═════
  documentos: defineTable({
    empresaId: v.id("empresas"),
    escopo: v.union(v.literal("veiculo"), v.literal("motorista")),
    veiculoId: v.optional(v.id("veiculos")),
    motoristaId: v.optional(v.id("motoristas")),
    tipo: v.union(
      v.literal("crlv"),
      v.literal("ipva"),
      v.literal("licenciamento"),
      v.literal("seguro"),
      v.literal("cnh"),
      v.literal("outro"),
    ),
    identificador: v.optional(v.string()),   // nº da apólice, do CRLV
    emissora: v.optional(v.string()),        // seguradora
    vencimentoEm: v.number(),
    valor: v.optional(v.number()),           // centavos
    responsavelFinanceiro,
    arquivoId: v.optional(v.id("_storage")),
    status: v.union(
      v.literal("vigente"),
      v.literal("vencendo"),
      v.literal("vencido"),
      v.literal("renovado"),
    ),
    substituiDocumentoId: v.optional(v.id("documentos")),
    observacoes: v.optional(v.string()),
  })
    .index("by_empresa_vencimento", ["empresaId", "vencimentoEm"])
    .index("by_veiculo", ["veiculoId"])
    .index("by_motorista", ["motoristaId"])
    .index("by_empresa_status", ["empresaId", "status"]),

  // ═══ Multas ══════════════════════════════════════════════════ MVP 2 ═════
  // TRANSPLANTE v1.0 — o motor de prazo, não só o campo.
  multas: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    autoInfracao: v.string(),
    orgaoAutuador: v.string(),
    cometidaEm: v.number(),             // data/hora — chave da sugestão de condutor
    local: v.string(),
    descricao: v.string(),
    valor: v.number(),                  // centavos
    pontos: v.number(),
    gravidade: v.union(
      v.literal("leve"),
      v.literal("media"),
      v.literal("grave"),
      v.literal("gravissima"),
    ),
    notificadaEm: v.optional(v.number()),
    // 30 dias contados da NOTIFICAÇÃO, não da infração — CTB art. 257 §8º.
    // Não indicar em prazo faz a empresa pagar a multa DOBRADA.
    prazoIndicacaoEm: v.number(),
    motoristaSugeridoId: v.optional(v.id("motoristas")),
    origemSugestao: v.optional(
      v.union(
        v.literal("contrato_comodato"),
        v.literal("movimentacao"),
        v.literal("nenhuma"),
        v.literal("ambigua"),
      ),
    ),
    motoristaIndicadoId: v.optional(v.id("motoristas")),
    indicadaEm: v.optional(v.number()),
    indicadaPor: v.optional(v.string()),
    statusIndicacao: v.union(
      v.literal("pendente"),
      v.literal("indicada"),
      v.literal("expirada"),
      v.literal("nao_aplicavel"),
    ),
    cienciaConfirmadaEm: v.optional(v.number()),
    statusRecurso: v.union(
      v.literal("nao_recorrido"),
      v.literal("em_recurso"),
      v.literal("deferido"),
      v.literal("indeferido"),
    ),
    statusPagamento: v.union(
      v.literal("em_aberto"),
      v.literal("pago"),
      v.literal("descontado"),
      v.literal("cancelada"),
    ),
    responsavelFinanceiro,
    anexoId: v.optional(v.id("_storage")),
    registradoPor: v.string(),
  })
    .index("by_empresa_prazo", ["empresaId", "prazoIndicacaoEm"])
    .index("by_veiculo_cometida", ["veiculoId", "cometidaEm"])
    .index("by_motorista_indicado", ["motoristaIndicadoId"])
    .index("by_empresa_indicacao", ["empresaId", "statusIndicacao"]),

  // ═══ Alertas (gerados por cron) ══════════════════════════════ MVP 2 ═════
  alertas: defineTable({
    empresaId: v.id("empresas"),
    tipo: v.union(
      v.literal("documento_vencendo"),
      v.literal("documento_vencido"),
      v.literal("cnh_vencendo"),
      v.literal("preventiva_vencendo"),
      v.literal("preventiva_vencida"),
      v.literal("multa_prazo_nic"),
      v.literal("multa_prazo_expirado"),
      v.literal("checkin_atrasado"),
      v.literal("movimentacao_aberta_demais"),
      v.literal("comprovacao_pendente"),
    ),
    referenciaTabela: v.string(),
    referenciaId: v.string(),
    destinatario: v.union(v.literal("gestor"), v.literal("motorista")),
    motoristaId: v.optional(v.id("motoristas")),
    severidade: v.union(
      v.literal("info"),
      v.literal("atencao"),
      v.literal("critico"),
    ),
    mensagem: v.string(),
    geradoEm: v.number(),
    resolvidoEm: v.optional(v.number()),
  })
    .index("by_empresa_gerado", ["empresaId", "geradoEm"])
    .index("by_motorista", ["motoristaId"])
    .index("by_referencia", ["referenciaTabela", "referenciaId"]),

  // ═══ Auditoria ═══════════════════════════════════════════════════════════
  // Substitui o ledger com hash da v1.0. Append-only: sem patch, sem delete.
  // É a única prova de que um horário de retorno não foi alterado depois da multa.
  logsAuditoria: defineTable({
    empresaId: v.id("empresas"),
    tabela: v.string(),
    registroId: v.string(),
    acao: v.union(
      v.literal("criar"),
      v.literal("alterar"),
      v.literal("inativar"),
      v.literal("encerrar_admin"),
      v.literal("redefinir_pin"),
      v.literal("revogar_acesso"),
      v.literal("indicar_condutor"),
    ),
    autorTipo: v.union(v.literal("usuario"), v.literal("motorista"), v.literal("sistema")),
    autorId: v.string(),                // clerkId ou _id do motorista
    antes: v.optional(v.string()),      // JSON serializado dos campos alterados
    depois: v.optional(v.string()),
    ocorridoEm: v.number(),
  })
    .index("by_registro", ["tabela", "registroId"])
    .index("by_empresa_data", ["empresaId", "ocorridoEm"])
    .index("by_autor", ["autorId"]),
});
```

---

## Autorização

> O Convex **não tem RLS**. Nada abaixo é política de banco — tudo isso vira código na primeira linha de cada query e mutation.

**Regra base, sem exceção:** toda função exposta resolve a identidade antes de ler ou escrever, e **toda query filtra por `empresaId`** — mesmo com um cliente só.

Criar `convex/lib/auth.ts` **antes** de qualquer módulo de negócio, com quatro helpers:

| Helper | O que faz |
|---|---|
| `requireRole(ctx, papeis)` | Resolve `identity.subject`, lê `usuarios` por `by_clerk_id`, valida `ativo` e o papel. **Nunca lê papel de claim do token.** |
| `requireSessaoMotorista(ctx, token)` | Busca em `sessoesMotorista` por `by_token`, valida `expiraEm > Date.now()` e `encerradaEm === undefined`. Retorna `{ motorista, veiculoId }`. |
| `requirePermissao(ctx, motoristaId, veiculoId, permissao)` | Lê `permissoesVeiculo` por `by_motorista_veiculo` e valida `ativo` + vigência. Depois resolve a permissão efetiva: lê o `perfilId` do motorista e sobrepõe `excecoes`, se houver. Chamado em **toda** mutation operacional. |
| `escopoEmpresa(ctx)` | Devolve o `empresaId`. É a costura pra multi-tenant. |

### Matriz de acesso

| Tabela | Admin | Gestor | Motorista / Revendedor |
|---|---|---|---|
| `empresas` | lê/escreve | lê | — |
| `usuarios` | lê/escreve | lê a si | — |
| `motoristas` | lê/escreve | lê/escreve | lê só o próprio registro, **sem `pinHash`** |
| `sessoesMotorista` | lê/encerra | lê/encerra | criada pela mutation de PIN; nunca exposta |
| `veiculos` | lê/escreve | lê/escreve | lê só o veículo da sessão ativa |
| `perfisPermissao` | lê/escreve | lê/escreve | — |
| `permissoesVeiculo` | lê/escreve | lê/escreve | lê as próprias |
| `contratosComodato` | lê/escreve | lê/escreve | lê só os seus |
| `movimentacoes` | lê/escreve/**encerra à força** | lê/escreve | abre e encerra as próprias, conforme permissão |
| `checklists` | lê/escreve | lê/escreve | cria; lê os seus |
| `checkIns` | lê | lê | cria e lê só os dos seus contratos |
| `despesasViagem` | lê/escreve | lê/escreve | cria e lê só as da própria movimentação |
| `abastecimentos` | lê/escreve | lê/escreve | cria e lê só do veículo da sessão |
| `planosPreventivos` | lê/escreve | lê/escreve | lê os do seu veículo |
| `manutencoes` | lê/escreve/**aprova** | lê/escreve/**aprova** | cria como `pendente`; **não aprova a própria** |
| `documentos` | lê/escreve | lê/escreve | lê os do seu veículo + a própria CNH |
| `multas` | lê/escreve/**indica** | lê/escreve/**indica** | lê só as indicadas a ele; confirma ciência |
| `alertas` | lê tudo | lê tudo | lê só `destinatario: "motorista"` + o próprio `motoristaId` |
| `logsAuditoria` | lê | lê | — |

---

## Regras que a IA erra sozinha se o prompt não avisar

1. **`logsAuditoria` é append-only.** Nenhuma mutation faz `patch` ou `delete` nessa tabela.

2. **Veículo com contrato de comodato `ativo` não abre movimentação.** É a separação dos dois fluxos. A mutation de saída consulta `contratosComodato` por `by_veiculo_inicio` e rejeita se houver contrato ativo.

3. **Um revendedor tem no máximo um comodato ativo.** Valida por `by_motorista_status` antes de abrir.

4. **A sessão do motorista carrega o `veiculoId`.** Nenhuma mutation operacional aceita `veiculoId` vindo do cliente — usa o da sessão. É o que impede lançamento no veículo errado.

5. **O papel vem da tabela `usuarios`**, nunca de claim do token. Motorista não passa pelo Clerk: `ctx.auth.getUserIdentity()` retorna `null` pra ele.

5a. **Permissão efetiva = perfil, sobreposto por exceções.** Nenhuma checagem lê flag direto de `permissoesVeiculo` — a tabela só guarda desvios. A ordem é: existe concessão ativa e vigente para o par motorista×veículo? Se não, nega. Se sim, pega o perfil do motorista e aplica `excecoes` por cima. Editar o perfil `revendedor` muda todos os revendedores de uma vez; é esse o ponto.

5b. **Login não revela se o CPF existe.** CPF desconhecido e PIN errado devolvem a mesma mensagem e levam o mesmo tempo. Caso contrário o formulário vira consulta de cadastro — e CPF, no Brasil, não é segredo.

5c. **Rate limit em duas dimensões.** Por motorista (`tentativasPin` + `bloqueadoAte`, 5 tentativas / 15 min) **e** por origem, senão dá para varrer vários CPFs contra a mesma tela sem nunca travar ninguém. O bloqueio por motorista deixa alguém a pé na estrada: o admin precisa de um caminho de desbloqueio imediato, e ele registra em `logsAuditoria`.

6. **Hodômetro nunca retrocede — exceto por ajuste do admin.** Toda mutation que recebe hodômetro compara com `veiculos.hodometroAtual` e rejeita valor menor, exibindo o atual. Valor maior atualiza o veículo na mesma transação. Mas dígito a mais acontece, painel quebra e hodômetro é trocado: existe uma mutation de ajuste, exclusiva do admin, que exige motivo e grava em `logsAuditoria`. Sem ela, o primeiro erro de digitação trava o veículo para sempre.

6a. **Timestamp é sempre do servidor.** `iniciadaEm`, `encerradaEm`, `registradoEm` e `ocorridoEm` usam `Date.now()` dentro da mutation, nunca hora enviada pelo cliente. `iniciadaEm` alimenta a identificação do condutor na multa — relógio de celular errado, ou ajustado de propósito, muda quem responde pela infração.

7. **Motorista não aprova a própria comprovação de manutenção.** Conflito de interesse — o ativo é da empresa.

8. **Checklist de `entrega` e `devolucao` exige os 6 ângulos** (`frente`, `traseira`, `lateral_esq`, `lateral_dir`, `hodometro`, `pneus`) e hodômetro. Sem eles a mutation rejeita: o contrato não abre e a devolução não fecha. Em `saida` e `retorno` de uso comum, fotos e checklist são opcionais.

9. **`prazoIndicacaoEm` conta da notificação, não da infração.** Se o gestor lançar a multa tarde, o alerta chega tarde — risco aceito e documentado. O cron classifica o prazo em `atencao` (≤10 dias) e `critico` (≤5 dias), e vira `expirada` ao passar.

10. **A sugestão de condutor é sugestão.** Nenhuma indicação grava `motoristaIndicadoId` sem confirmação explícita do gestor. Nunca automatize.

11. **Chamada de rede só em `action`.** Query e mutation não fazem `fetch`. Rotinas agendadas em `convex/crons.ts`.

12. **Índice sempre.** Nenhum `filter()` sobre tabela inteira. Todo índice nomeado `by_<campo>`.

---

## Algoritmo de sugestão de condutor

Dado `veiculoId` e `cometidaEm`, na mutation que lança a multa:

1. Buscar em `contratosComodato` por `by_veiculo_inicio`, o último contrato com `inicioEm <= cometidaEm`. Se `encerradoEm` for nulo ou `> cometidaEm`, o condutor é o `motoristaId` do contrato → `origemSugestao: "contrato_comodato"`.
2. Se não houver contrato cobrindo a data, buscar em `movimentacoes` por `by_veiculo_inicio` as movimentações com `iniciadaEm <= cometidaEm`. Se alguma tiver `encerradaEm` nulo ou `> cometidaEm`, o condutor é o `motoristaId` dela → `origemSugestao: "movimentacao"`.
3. Mais de uma cobrindo o instante → `origemSugestao: "ambigua"`, sem sugerir ninguém.
4. Nenhuma → `origemSugestao: "nenhuma"`.

O resultado grava apenas `motoristaSugeridoId`. `motoristaIndicadoId` só é gravado pela mutation de indicação, com confirmação humana.
