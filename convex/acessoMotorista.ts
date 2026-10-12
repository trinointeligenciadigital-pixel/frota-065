import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { permissoesEfetivas, requireSessaoMotorista } from "./lib/auth";
import { normalizarCpf } from "./lib/cpf";
import { conferirPin, conferirPinFalso } from "./lib/pin";
import { gerarToken } from "./lib/token";

// Fluxo do motorista, fora do Clerk. O QR do para-brisa abre /v/<tokenVeiculo>;
// a partir daí é CPF + PIN. A sessão emitida carrega o veiculoId — é isso que
// impede lançamento no veículo do vizinho (regra 4).

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000; // 15 min
const DURACAO_SESSAO_MS = 12 * 60 * 60 * 1000; // 12h

// Uma mensagem só para CPF desconhecido, CPF de outra empresa e PIN errado.
// Distinguir os casos transformaria o login em consulta de cadastro — e CPF, no
// Brasil, não é segredo (regra 5b).
const FALHA_LOGIN = "CPF ou PIN incorreto.";

// Esta query é PÚBLICA: roda antes de qualquer login, para quem tem só o link
// do QR. Por isso devolve o mínimo que a tela de entrada precisa — a placa e o
// modelo, para o motorista conferir que escaneou o carro certo antes de
// digitar o PIN — e nada mais: sem id, ano, cor, hodômetro, status, empresa ou
// qualquer dado de operação. Placa e modelo já estão à vista no próprio carro,
// e o token é um segredo aleatório de 128 bits: não se adivinha um link.
// Veículo desconhecido ou inativo devolve só { valido: false }, sem nenhum dado.
//
// Se um dia esta resposta precisar de mais um campo, ele passa pela mesma
// pergunta: alguém que apenas fotografou o adesivo deveria saber isto?
export const veiculoDoQr = query({
  args: { tokenVeiculo: v.string() },
  handler: async (ctx, args) => {
    const veiculo = await ctx.db
      .query("veiculos")
      .withIndex("by_token_acesso", (q) => q.eq("tokenAcesso", args.tokenVeiculo))
      .unique();
    if (!veiculo || !veiculo.ativo) {
      return { valido: false as const };
    }
    return {
      valido: true as const,
      placa: veiculo.placa,
      modelo: `${veiculo.marca} ${veiculo.modelo}`,
    };
  },
});

function resumoVeiculo(veiculo: Doc<"veiculos">) {
  return {
    _id: veiculo._id,
    placa: veiculo.placa,
    marca: veiculo.marca,
    modelo: veiculo.modelo,
    ano: veiculo.ano,
    cor: veiculo.cor,
    combustivel: veiculo.combustivel,
    hodometroAtual: veiculo.hodometroAtual,
    status: veiculo.status,
    temCamaraFria: veiculo.temCamaraFria ?? false,
  };
}

// Por que o login devolve falha em vez de lançar erro:
// mutation do Convex é transação. Lançar desfaz TODA a escrita da execução,
// inclusive o incremento de `tentativasPin` — e o rate limit vira decoração.
// Quem erra o PIN precisa que a contagem sobreviva à falha, então a resposta
// negativa é um valor de retorno, não uma exceção.
type Falha = {
  ok: false;
  motivo: "credenciais" | "bloqueado" | "sem_acesso";
  mensagem: string;
};

async function zerarTentativas(
  ctx: MutationCtx,
  motorista: Doc<"motoristas">,
): Promise<void> {
  if (motorista.tentativasPin !== 0 || motorista.bloqueadoAte !== undefined) {
    await ctx.db.patch(motorista._id, {
      tentativasPin: 0,
      bloqueadoAte: undefined,
    });
  }
}

async function registrarFalha(
  ctx: MutationCtx,
  motorista: Doc<"motoristas">,
): Promise<Falha> {
  const tentativas = motorista.tentativasPin + 1;
  if (tentativas >= MAX_TENTATIVAS) {
    await ctx.db.patch(motorista._id, {
      tentativasPin: tentativas,
      bloqueadoAte: Date.now() + BLOQUEIO_MS,
    });
    return {
      ok: false,
      motivo: "bloqueado",
      mensagem:
        "Muitas tentativas. Acesso bloqueado por 15 minutos — procure o gestor para desbloquear agora.",
    };
  }
  await ctx.db.patch(motorista._id, { tentativasPin: tentativas });
  return { ok: false, motivo: "credenciais", mensagem: FALHA_LOGIN };
}

export const entrar = mutation({
  args: {
    tokenVeiculo: v.string(),
    cpf: v.string(),
    pin: v.string(),
    // Localização do navegador no momento do login — o registro de "onde o QR
    // foi lido". Os três vêm juntos ou não vêm: sem permissão do motorista,
    // ou sem sinal de GPS, o cliente simplesmente não manda nenhum. Nunca
    // trava o login por isso (regra do fluxo: nada aqui é obrigatório).
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    precisaoMetros: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pin = args.pin.trim();
    const cpf = normalizarCpf(args.cpf);

    const veiculo = await ctx.db
      .query("veiculos")
      .withIndex("by_token_acesso", (q) => q.eq("tokenAcesso", args.tokenVeiculo))
      .unique();
    if (!veiculo || !veiculo.ativo) {
      throw new ConvexError("Este QR não corresponde a nenhum veículo ativo.");
    }

    const motorista = await ctx.db
      .query("motoristas")
      .withIndex("by_empresa_cpf", (q) =>
        q.eq("empresaId", veiculo.empresaId).eq("cpf", cpf),
      )
      .unique();

    // CPF desconhecido: faz a mesma conta de hash e devolve a mesma mensagem,
    // para que o tempo de resposta não denuncie a existência do cadastro.
    if (!motorista || !motorista.ativo) {
      await conferirPinFalso(pin);
      return { ok: false as const, motivo: "credenciais" as const, mensagem: FALHA_LOGIN };
    }

    const agora = Date.now();
    if (motorista.bloqueadoAte !== undefined && motorista.bloqueadoAte > agora) {
      const minutos = Math.ceil((motorista.bloqueadoAte - agora) / 60000);
      return {
        ok: false as const,
        motivo: "bloqueado" as const,
        mensagem: `Acesso bloqueado por mais ${minutos} min. Procure o gestor para desbloquear agora.`,
      };
    }

    if (!/^\d{6}$/.test(pin)) {
      await conferirPinFalso(pin);
      return await registrarFalha(ctx, motorista);
    }

    const confere = await conferirPin(pin, motorista.pinHash);
    if (!confere) {
      return await registrarFalha(ctx, motorista);
    }

    // PIN certo. Só agora dá para falar de acesso ao veículo: quem chegou aqui
    // provou quem é, então "sem acesso a este veículo" não vaza nada.
    try {
      await permissoesEfetivas(ctx, motorista._id, veiculo._id);
    } catch (erro) {
      // Zera a contagem antes de sair: o PIN estava certo, o problema é outro.
      await zerarTentativas(ctx, motorista);
      return {
        ok: false as const,
        motivo: "sem_acesso" as const,
        mensagem:
          erro instanceof ConvexError && typeof erro.data === "string"
            ? erro.data
            : "Sem acesso a este veículo.",
      };
    }

    // Uma sessão por veículo. Reabrir o link no mesmo celular não deve deixar
    // sessões órfãs válidas por 12h.
    const anteriores = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_motorista", (q) => q.eq("motoristaId", motorista._id))
      .collect();
    for (const sessao of anteriores) {
      if (sessao.veiculoId === veiculo._id && sessao.encerradaEm === undefined) {
        await ctx.db.patch(sessao._id, { encerradaEm: agora });
      }
    }

    const token = gerarToken();
    await ctx.db.insert("sessoesMotorista", {
      empresaId: veiculo.empresaId,
      motoristaId: motorista._id,
      veiculoId: veiculo._id,
      token,
      criadaEm: agora,
      expiraEm: agora + DURACAO_SESSAO_MS,
      encerradaEm: undefined,
      latitude: args.latitude,
      longitude: args.longitude,
      precisaoMetros: args.precisaoMetros,
    });

    await zerarTentativas(ctx, motorista);

    return {
      ok: true as const,
      token,
      expiraEm: agora + DURACAO_SESSAO_MS,
    };
  },
});

// Estado da sessão: quem sou, qual veículo e o que posso fazer nele. A tela do
// motorista desenha só o que a permissão efetiva libera — e cada mutation
// revalida, porque esconder botão não é autorização.
export const sessao = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    let contexto;
    try {
      contexto = await requireSessaoMotorista(ctx, args.token);
    } catch {
      return { estado: "expirada" as const };
    }
    const { sessao: sessaoDoc, motorista, veiculoId } = contexto;
    const veiculo = await ctx.db.get(veiculoId);
    if (!veiculo || !veiculo.ativo) {
      return { estado: "expirada" as const };
    }

    let permissoes;
    try {
      permissoes = await permissoesEfetivas(ctx, motorista._id, veiculoId);
    } catch {
      // Acesso revogado enquanto a sessão estava aberta.
      return { estado: "sem_acesso" as const };
    }

    return {
      estado: "ativa" as const,
      expiraEm: sessaoDoc.expiraEm,
      motorista: {
        _id: motorista._id,
        nome: motorista.nome,
        tipo: motorista.tipo,
        cnhValidade: motorista.cnhValidade,
      },
      veiculo: resumoVeiculo(veiculo),
      permissoes,
    };
  },
});

export const sair = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const sessaoDoc = await ctx.db
      .query("sessoesMotorista")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    // Sair é sempre bem-sucedido do ponto de vista do cliente: sessão que já
    // não existe é sessão encerrada. Não vai para logsAuditoria — a própria
    // tabela guarda `encerradaEm`, e logout de rotina só faria ruído no log.
    if (!sessaoDoc || sessaoDoc.encerradaEm !== undefined) {
      return;
    }
    await ctx.db.patch(sessaoDoc._id, { encerradaEm: Date.now() });
  },
});
