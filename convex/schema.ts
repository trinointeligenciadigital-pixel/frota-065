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
    nome: v.string(),                   // como a empresa é chamada no dia a dia
    razaoSocial: v.optional(v.string()), // como ela assina contrato
    cnpj: v.optional(v.string()),
    inscricaoEstadual: v.optional(v.string()),
    telefone: v.optional(v.string()),
    email: v.optional(v.string()),
    site: v.optional(v.string()),
    // Endereço em campos separados, não num texto corrido: o termo de comodato
    // imprime a empresa por extenso, e "rua, número, bairro" digitado à mão sai
    // diferente em cada contrato.
    logradouro: v.optional(v.string()),
    numero: v.optional(v.string()),
    complemento: v.optional(v.string()),
    bairro: v.optional(v.string()),
    cidade: v.optional(v.string()),
    uf: v.optional(v.string()),
    cep: v.optional(v.string()),
    // Duas imagens com trabalhos diferentes: a marca deitada, que vai no termo
    // e na etiqueta do QR, e o ícone quadrado, que vira atalho no celular.
    logoId: v.optional(v.id("_storage")),
    iconeId: v.optional(v.id("_storage")),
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
    // Onde o QR foi lido — vem do navegador, no momento do login. Opcional: o
    // motorista pode negar a permissão de localização, e isso nunca bloqueia
    // o acesso ao veículo (v1.5). Sem os três juntos, nenhum vale sozinho.
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    precisaoMetros: v.optional(v.number()),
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
      v.literal("eletrico"),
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
    // Baú refrigerado. Liga o item "Câmara fria" no checklist do motorista:
    // gelo que chega derretido é perda de carga, e o estado do baú precisa
    // ficar registrado na saída e no retorno. Ausente = não tem.
    temCamaraFria: v.optional(v.boolean()),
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
    .index("by_veiculo_tipo", ["veiculoId", "tipo"])
    // Alimenta a revisão do gestor: os últimos checklists do veículo,
    // cronológicos, misturando saída/retorno/entrega/devolução. by_veiculo_tipo
    // não serve para isso — ordenar só por ele agrupa por tipo antes de por
    // tempo, e a lista sairia com todo "retorno" junto, depois todo "entrega".
    .index("by_veiculo_registrado", ["veiculoId", "registradoEm"]),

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
    // O custo de multa entra no gráfico pela data da INFRAÇÃO, não pela do
    // prazo: é quando o dinheiro foi gerado. Sem este índice o relatório leria
    // a tabela inteira para filtrar por período.
    .index("by_empresa_cometida", ["empresaId", "cometidaEm"])
    .index("by_veiculo_cometida", ["veiculoId", "cometidaEm"])
    .index("by_motorista_indicado", ["motoristaIndicadoId"])
    .index("by_empresa_indicacao", ["empresaId", "statusIndicacao"]),

  // ═══ Avarias comunicadas pelo motorista ════════════════════════ v1.4 ═════
  // Separada do checklist de propósito: o checklist é rotina (registra o
  // estado do carro num momento — saída, retorno, entrega, devolução).
  // `podeComunicarAvaria` é o botão do "aconteceu agora": o motorista bateu, a
  // porta não fecha, o pneu furou — sem esperar a próxima saída para relatar.
  avarias: defineTable({
    empresaId: v.id("empresas"),
    veiculoId: v.id("veiculos"),
    motoristaId: v.id("motoristas"),
    descricao: v.string(),
    gravidade: v.union(
      v.literal("leve"),
      v.literal("media"),
      v.literal("critica"),
    ),
    // Obrigatória — avaria sem foto é a mesma foto inconclusiva que a regra 8
    // do checklist já existe para evitar.
    fotoId: v.id("_storage"),
    status: v.union(v.literal("aberta"), v.literal("resolvida")),
    // Por que uma avaria ABERTA está parada — lista fechada, preenchida no
    // momento em que alguém marca a espera, não só no fechamento (diferença de
    // `notaResolucao`, que só existe depois de resolvida). Opcional: avaria
    // recém-comunicada ainda não tem motivo, e toda avaria já existente no
    // banco antes desta v1.5 nasceu sem o campo — segue aparecendo normal, só
    // sem o destaque.
    motivoEspera: v.optional(
      v.union(
        v.literal("aguardando_peca"),
        v.literal("aguardando_oficina"),
        v.literal("aguardando_aprovacao_custo"),
        v.literal("aguardando_disponibilidade_veiculo"),
      ),
    ),
    motivoEsperaAtualizadoEm: v.optional(v.number()),
    // clerkId de quem assumiu o tratamento — por padrão, quem definiu o motivo.
    responsavelTratamento: v.optional(v.string()),
    prazoResolucaoEm: v.optional(v.number()),
    resolvidoEm: v.optional(v.number()),
    resolvidoPor: v.optional(v.string()),
    notaResolucao: v.optional(v.string()),
    registradoEm: v.number(),
  })
    .index("by_empresa_status", ["empresaId", "status"])
    .index("by_veiculo", ["veiculoId"]),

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
    .index("by_referencia", ["referenciaTabela", "referenciaId"])
    // Alimenta a limpeza dos resolvidos. Global, sem empresaId na frente, como
    // o by_expira das sessões: quem varre é rotina, não tela.
    .index("by_resolvido", ["resolvidoEm"]),

  // ═══ Inscrições de push do motorista ════════════════════════════ v1.4 ═══
  // Um endpoint de push por aparelho — o mesmo motorista pode ter o celular
  // e um segundo aparelho, ou trocar de celular sem cancelar o antigo (o
  // navegador antigo simplesmente para de responder e a rotina de envio
  // apaga a inscrição no primeiro 404/410 do serviço de push).
  pushSubscriptions: defineTable({
    empresaId: v.id("empresas"),
    motoristaId: v.id("motoristas"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    criadaEm: v.number(),
  })
    .index("by_motorista", ["motoristaId"])
    .index("by_endpoint", ["endpoint"]),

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
