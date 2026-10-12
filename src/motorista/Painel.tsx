import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CarFront,
  ChevronRight,
  CircleCheck,
  Fuel,
  Route,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { classificarFato } from "../../convex/lib/fila";
import { BloqueioDoPainel } from "./BloqueioDoPainel";
import { AlertaCard } from "@/components/patterns";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatarData, formatarDataHora, formatarHora } from "../ui/datas";
import {
  permissoesEmOrdem,
  rotuloCategoriaDespesa,
  rotuloCombustivel,
  rotuloNivelCombustivel,
  rotuloPermissao,
  rotuloStatusVeiculo,
  rotuloTipoMotorista,
  rotuloTipoUso,
} from "../ui/labels";
import { MotoristaSaida } from "./Saida";
import { MotoristaRetorno } from "./Retorno";
import { MotoristaChecklist, type PreenchimentoDoChecklist } from "./Checklist";
import { MotoristaCheckIn } from "./CheckIn";
import { MotoristaDespesa } from "./Despesa";
import { MotoristaAbastecimento } from "./Abastecimento";
import { MotoristaManutencao } from "./Manutencao";
import { MotoristaAvaria } from "./Avaria";
import { MotoristaMultas } from "./Multas";
import { AvisoPush } from "./AvisoPush";
import { EstadoDaConexao } from "./EstadoDaConexao";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarMoeda } from "../ui/moeda";
import { escreverCampoRascunho, lerRascunho } from "./rascunho";

type Sessao = {
  expiraEm: number;
  motorista: {
    nome: string;
    tipo: "motorista" | "revendedor";
    cnhValidade?: number;
  };
  veiculo: {
    placa: string;
    marca: string;
    modelo: string;
    ano: number;
    cor?: string;
    combustivel: string;
    hodometroAtual: number;
    status: string;
    temCamaraFria?: boolean;
  };
  permissoes: Record<string, boolean>;
};

const DIA = 24 * 60 * 60 * 1000;

// As permissões que já viraram tela nesta fatia. O resto continua listado como
// "em breve" — prometer botão que não existe é pior que a lista honesta.
const JA_IMPLEMENTADAS = new Set([
  "podeIniciarSaida",
  "podeAbrirViagem",
  "podeFinalizarRetorno",
  "podePreencherChecklist",
  "podeFazerCheckIn",
  "podeAbastecer",
  "podeLancarDespesa",
  "podeSolicitarManutencao",
  "podeComunicarAvaria",
  "podeVerDocumentos",
  "podeVerMultas",
]);

type Tela =
  | "painel"
  | "saida"
  | "retorno"
  | "checklist"
  // O checklist que abre "Iniciar saída": passo 1 de 2. Tem rota própria porque
  // a diferença para o avulso muda o que acontece ao concluir (não grava nada:
  // entrega os dados ao passo 2) — e um recarregamento não pode transformar um
  // no outro.
  | "checklist-saida"
  | "checkin"
  | "despesa"
  | "abastecimento"
  | "manutencao"
  | "avaria";

const TELAS: readonly Tela[] = [
  "painel",
  "saida",
  "retorno",
  "checklist",
  "checklist-saida",
  "checkin",
  "despesa",
  "abastecimento",
  "manutencao",
  "avaria",
];

// A tela mora no hash da URL (#abastecimento), não só em estado do React. É o
// que faz o botão Voltar do aparelho — o gesto que o motorista de fato usa —
// fechar o formulário em vez de tirá-lo da página, e o que preserva a tela num
// recarregamento. O rascunho já sobrevivia; agora o motorista também sabe onde
// está.
function telaDoHash(hash: string): Tela {
  const nome = hash.replace(/^#/, "");
  return (TELAS as readonly string[]).includes(nome) ? (nome as Tela) : "painel";
}

// O que fica no topo do painel depois de um registro: o que foi feito e, quando
// existe, a prova (hora do servidor, km). Quem registra uma saída recebe de
// volta o comprovante mínimo, não só um "ok".
type Comprovante = { titulo: string; detalhe?: string };

// Região viva: o leitor de tela anuncia o resultado quando ele aparece, e o
// texto fica no topo (a rolagem volta ao início a cada troca de tela).
function ComprovanteDoRegistro({ titulo, detalhe }: Comprovante) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-card border border-line/70 bg-surface px-4 py-3 shadow-sm"
    >
      <CircleCheck
        aria-hidden="true"
        className="mt-0.5 size-[18px] shrink-0 text-ok"
      />
      <div className="min-w-0 text-sm text-ink">
        <p className="font-semibold">{titulo}</p>
        {detalhe && <p className="mt-0.5 text-muted-ink">{detalhe}</p>}
      </div>
    </div>
  );
}

// O relógio mora aqui, e não no painel, para que o tique de cada minuto
// re-renderize três linhas de aviso em vez da tela inteira — com a lista de
// despesas, os cartões e todos os controles junto.
//
// Aviso, não bloqueio: a sessão de 12h vencia calada e derrubava a mutation
// depois do formulário preenchido. Ele decide se termina agora ou reentra.
function AvisoSessao({ expiraEm }: { expiraEm: number }) {
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const minutos = Math.floor((expiraEm - agora) / 60_000);
  if (minutos > 60 || minutos <= 0) return null;

  return (
    <AlertaCard severidade="atencao" role="status">
      <strong className="font-semibold">
        Sua sessão vence em {minutos} minuto{minutos === 1 ? "" : "s"}.
      </strong>{" "}
      Termine o que está registrando; depois é só ler o QR e entrar de novo.
    </AlertaCard>
  );
}

// O cartão da CNH do próprio motorista. A gravidade sai da mesma função da Fila
// do gestor (convex/lib/fila.ts), então "vencida" é crítico aqui como é lá. O
// motorista é avisado mais cedo que o gestor: de 31 a 60 dias ainda é um aviso
// informativo (a Fila só olha até 30), e acima disso o cartão é só informação.
function AvisoDaCnh({ dias, validade }: { dias: number; validade: string }) {
  const titulo =
    dias < 0
      ? "Sua CNH está vencida."
      : dias === 0
        ? "Sua CNH vence hoje."
        : dias <= 60
          ? `Sua CNH vence em ${dias} dia${dias === 1 ? "" : "s"}.`
          : "CNH em dia.";

  if (dias > 60) {
    return (
      <section className="rounded-card border border-line/70 bg-surface px-4 py-3 text-sm text-ink shadow-sm">
        <strong className="font-semibold">{titulo}</strong> Validade: {validade}.
      </section>
    );
  }

  const gravidade =
    classificarFato({ tipo: "cnh", diasParaVencer: dias, motoristaComAcesso: true })
      ?.severidade ?? "informativo";
  return (
    <AlertaCard severidade={gravidade}>
      <strong className="font-semibold">{titulo}</strong> Validade: {validade}.
    </AlertaCard>
  );
}

// O lugar do cartão de estado enquanto o servidor ainda não disse se há saída
// aberta ou comodato: o mesmo desenho do que vem (título, destino, linhas de
// dado, o botão de ouro), para a tela não pular quando o dado chega. Antes era
// um "Verificando o veículo…" que, sem sinal, ficava na tela para sempre.
function EsqueletoDoEstado() {
  return (
    <section
      aria-busy="true"
      className="rounded-card border border-line/70 bg-surface p-4 shadow-sm"
    >
      <span className="sr-only">Carregando o veículo…</span>
      <div aria-hidden="true">
        <Skeleton className="h-3.5 w-36 rounded-pilula bg-line/80" />
        <Skeleton className="mt-3 h-4 w-52 rounded-pilula bg-line/80" />
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-44 rounded-pilula bg-line/80" />
          <Skeleton className="h-3 w-56 rounded-pilula bg-line/80" />
        </div>
        <Skeleton className="mt-4 h-[54px] w-full rounded-controle bg-line/80" />
      </div>
    </section>
  );
}

// Uma linha de "Outros registros". Travada (verificando ou bloqueada) continua
// focável e aponta para a frase que explica — nunca um botão morto e mudo. O
// anel de foco é para dentro: a lista corta o que passa da borda arredondada.
function LinhaDeRegistro({
  icone: Icone,
  rotulo,
  detalhe,
  verificando = false,
  bloqueado = false,
  idVerificando,
  idBloqueio,
  aoTocar,
}: {
  icone: LucideIcon;
  rotulo: string;
  detalhe?: string;
  verificando?: boolean;
  bloqueado?: boolean;
  idVerificando?: string;
  idBloqueio?: string;
  aoTocar: () => void;
}) {
  const travada = verificando || bloqueado;
  return (
    <li>
      <button
        onClick={() => {
          if (!travada) aoTocar();
        }}
        aria-disabled={travada ? true : undefined}
        aria-describedby={
          verificando ? idVerificando : bloqueado ? idBloqueio : undefined
        }
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-ink outline-none active:bg-ground aria-disabled:cursor-not-allowed aria-disabled:bg-chip aria-disabled:text-chip-ink focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ink"
      >
        {/* Com a linha de detalhe, o ícone acompanha o título, não o meio do
            bloco de duas linhas. */}
        <Icone
          aria-hidden="true"
          className={`size-[18px] shrink-0 ${detalhe ? "mt-[3px] self-start" : ""}`}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{rotulo}</span>
          {detalhe && (
            <span className="mt-0.5 block text-sm text-muted-ink">
              {detalhe}
            </span>
          )}
        </span>
        {bloqueado && !verificando ? (
          <span className="shrink-0 text-sm font-medium">bloqueado</span>
        ) : (
          <ChevronRight
            aria-hidden="true"
            className="size-[18px] shrink-0 text-muted-ink"
          />
        )}
      </button>
    </li>
  );
}

export function MotoristaPainel({
  sessao,
  tokenSessao,
  aoSair,
}: {
  sessao: Sessao;
  tokenSessao: string;
  aoSair: () => void;
}) {
  const sair = useMutation(api.acessoMotorista.sair);
  // O relógio de todas as queries que dependem de "agora": prazo do check-in,
  // situação da revisão. Query no Convex não é reexecutada porque o tempo
  // passou — quem entrega a hora é o cliente, uma vez, na montagem.
  const [agora] = useState(() => Date.now());
  const aberta = useQuery(api.movimentacoes.minhaAberta, { token: tokenSessao });
  // Por que cada ação está (ou não) liberada. É a MESMA função que as
  // mutations usam para recusar (convex/lib/acoesDoMotorista.ts) — o botão nunca
  // promete o que o servidor vai negar no último clique. Cada ação traz a LISTA
  // de motivos, vazia quando liberada. undefined = ainda verificando.
  const bloqueios = useQuery(api.acoesMotorista.bloqueios, {
    token: tokenSessao,
    agora,
  });
  const bloqueioSaida = bloqueios?.saida;
  const bloqueioAbastecimento = bloqueios?.abastecimento ?? [];
  const bloqueioManutencao = bloqueios?.manutencao ?? [];
  // Os motivos das três ações num bloco só (repetidos somem); os botões
  // bloqueados apontam para ele.
  const todosOsBloqueios = [
    ...(bloqueioSaida ?? []),
    ...bloqueioAbastecimento,
    ...bloqueioManutencao,
  ];
  const comodato = useQuery(api.comodatos.meuAtivo, {
    token: tokenSessao,
    agora,
  });
  // O cartão de estado só se decide com as duas respostas: sem saída aberta e
  // com o comodato ainda a caminho, o painel mostrava "Iniciar saída" por um
  // instante num veículo em comodato — um botão que a mutation recusa.
  const carregandoEstado =
    aberta === undefined || (aberta === null && comodato === undefined);
  // Enquanto o servidor não diz o que está liberado, nenhuma ação promete
  // nada: os botões ficam travados e apontam para esta frase.
  const verificandoAcoes = bloqueios === undefined;
  const idVerificando = "acoes-verificando";
  // Sem saída aberta e sem comodato: o cartão de estado é o "Iniciar saída", e
  // o bloco de motivos mora em cima dele. Nos outros estados a saída não está
  // em jogo, e o bloco vai para "Outros registros", junto dos botões que trava.
  const estadoLivre = !carregandoEstado && !aberta && !comodato;
  const bloqueiosVisiveis = estadoLivre
    ? todosOsBloqueios
    : [...bloqueioAbastecimento, ...bloqueioManutencao];
  const idBloqueio =
    bloqueiosVisiveis.length > 0 ? "bloqueio-do-painel" : undefined;
  // O retorno previsto é um dia (gravado ao meio-dia local), não uma hora: a
  // viagem só atrasa quando esse dia inteiro já passou.
  const viagemAtrasada = (() => {
    if (!aberta?.retornoPrevistoEm) return false;
    const fimDoDia = new Date(aberta.retornoPrevistoEm);
    fimDoDia.setHours(23, 59, 59, 999);
    return agora > fimDoDia.getTime();
  })();
  const despesas = useQuery(api.despesas.daMinhaViagem, { token: tokenSessao });
  const combustivel = useQuery(api.abastecimentos.meus, { token: tokenSessao });
  // Início do mês corrente, calculado no cliente pelo mesmo motivo.
  const [inicioDoMes] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  });
  const manutencao = useQuery(api.manutencoes.meus, {
    token: tokenSessao,
    agora,
  });
  const minhasMultas = useQuery(api.multas.minhas, { token: tokenSessao });
  const meuResumo = useQuery(api.movimentacoes.meuResumo, {
    token: tokenSessao,
    desdeEm: inicioDoMes,
  });
  const location = useLocation();
  const navigate = useNavigate();
  const telaPedida = telaDoHash(location.hash);
  // Recarregar numa tela que já não faz sentido (retorno sem saída aberta, ou
  // saída com uma já aberta) cai no painel em vez de numa tela em branco.
  const tela: Tela =
    (telaPedida === "retorno" && aberta === null) ||
    ((telaPedida === "saida" || telaPedida === "checklist-saida") && aberta)
      ? "painel"
      : telaPedida;
  const [comprovante, setComprovante] = useState<Comprovante | null>(null);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);

  // Abrir uma tela empilha uma entrada no histórico: o Voltar do aparelho a
  // fecha. `substituir` é para a mudança de passo dentro de um mesmo fluxo
  // (checklist → saída), que não deve deixar o passo 1 no histórico.
  function irPara(destino: Tela, opcoes?: { substituir?: boolean }) {
    navigate(
      { hash: destino === "painel" ? "" : `#${destino}` },
      { replace: opcoes?.substituir },
    );
  }

  // Fechar a tela atual e voltar ao painel: desfaz a entrada que abrir() criou.
  // Sem entrada anterior no app (recarregou direto na tela, ou abriu por um
  // link com hash), troca o hash em vez de sair da página.
  function fechar() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate({ hash: "" }, { replace: true });
  }

  // A cada troca de tela: volta ao topo e leva o foco ao título. Sem isso, o
  // formulário novo abria rolado até onde o anterior parou, o painel voltava na
  // rolagem do fim com o resultado fora da tela, e o foco ficava no botão que
  // acabou de sumir (o leitor de tela perdia o chão). Não roda na montagem.
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const primeiraRenderizacao = useRef(true);
  useEffect(() => {
    if (primeiraRenderizacao.current) {
      primeiraRenderizacao.current = false;
      return;
    }
    window.scrollTo(0, 0);
    tituloRef.current?.focus({ preventScroll: true });
  }, [tela]);

  const { motorista, veiculo, permissoes } = sessao;

  const chaveRascunhoSaida = `${veiculo.placa}:saida`;

  // "Iniciar saída" pula o checklist só se já existe um registro de saída
  // pendente, ainda não usado, guardado nesta mesma sessão (avulso ou de uma
  // tentativa anterior interrompida). Ver decisão no plano: o escopo é a
  // sessão de login, não "o dia" — fechar a sessão limpa o rascunho.
  function iniciarSaida() {
    // Verificando (undefined) ou bloqueada (com motivos): o botão já está
    // desabilitado, isto só fecha a porta caso o clique chegue por outro caminho.
    if (bloqueioSaida === undefined || bloqueioSaida.length > 0) return;
    const draft = lerRascunho<{
      checklistPendente?: PreenchimentoDoChecklist | null;
    }>(chaveRascunhoSaida);
    if (draft.checklistPendente) {
      irPara("saida");
    } else {
      irPara("checklist-saida");
    }
  }

  function preencherChecklistAvulso() {
    irPara("checklist");
  }

  const diasCnh =
    motorista.cnhValidade !== undefined
      ? Math.ceil((motorista.cnhValidade - Date.now()) / DIA)
      : null;

  // Dias que faltam para o check-in, com o mesmo "agora" do resto do painel.
  // 0 ou menos = vence hoje (o atraso de verdade vem do servidor, em
  // `diasAtrasoCheckIn`, e tem prioridade na tela).
  const diasParaCheckIn = comodato
    ? Math.ceil((comodato.proximoCheckInEm - agora) / DIA)
    : 0;
  // Com comodato (e sem saída aberta) o convite para ativar o push sobe: é por
  // ele que o check-in atrasado chega ao celular.
  const pushNoTopo = Boolean(comodato) && !aberta;

  const pendentes = permissoesEmOrdem.filter(
    (chave) => permissoes[chave] && !JA_IMPLEMENTADAS.has(chave),
  );

  async function encerrarSessao() {
    await sair({ token: tokenSessao });
    aoSair();
  }

  function voltar(titulo?: string, detalhe?: string) {
    setComprovante(titulo ? { titulo, detalhe } : null);
    fechar();
  }

  // "Iniciar saída" são duas telas; o título diz em qual delas o motorista está.
  const tituloTela = {
    painel: "",
    saida: "Registrar saída",
    retorno: "Registrar retorno",
    checklist: "Checklist do veículo",
    "checklist-saida": "Checklist do veículo",
    checkin: "Check-in do comodato",
    despesa: "Lançar despesa",
    abastecimento: "Registrar abastecimento",
    manutencao: "Registrar manutenção",
    avaria: "Comunicar avaria",
  }[tela];
  const passo =
    tela === "checklist-saida"
      ? "passo 1 de 2"
      : tela === "saida"
        ? "passo 2 de 2"
        : null;

  return (
    <div className="min-h-full bg-ground pb-10 text-ink">
      <header className="bg-rail px-5 py-5 text-rail-ink">
        <div className="mx-auto flex max-w-md items-start justify-between gap-3">
          <div className="min-w-0">
            {tela === "painel" ? (
              // Título do painel: o que o leitor de tela anuncia ao chegar e
              // para onde o foco volta depois de um registro.
              <h1
                ref={tituloRef}
                tabIndex={-1}
                className="font-mono text-2xl font-semibold tracking-wider outline-none"
              >
                {veiculo.placa}
              </h1>
            ) : (
              <div className="font-mono text-2xl font-semibold tracking-wider">
                {veiculo.placa}
              </div>
            )}
            <div className="truncate text-sm text-rail-muted">
              {veiculo.marca} {veiculo.modelo} · {veiculo.ano}
              {veiculo.cor ? ` · ${veiculo.cor}` : ""}
            </div>
          </div>
          {/* 44px de altura: o canto superior direito é onde o polegar tromba
              ao reposicionar o aparelho, e sair sem querer custa CPF + PIN de
              novo — daí a confirmação no "Sair", que não existe no "Voltar". */}
          {tela === "painel" ? (
            <button
              onClick={() => setConfirmandoSaida(true)}
              className="min-h-11 shrink-0 rounded-lg border border-rail-line px-4 text-sm font-medium text-rail-muted transition hover:text-rail-ink foco-toque-claro"
            >
              Sair
            </button>
          ) : (
            <button
              onClick={fechar}
              className="min-h-11 shrink-0 rounded-lg border border-rail-line px-4 text-sm font-medium text-rail-muted foco-toque-claro"
            >
              Voltar
            </button>
          )}
        </div>
      </header>

      <EstadoDaConexao />

      <main className="mx-auto max-w-md space-y-4 px-5 py-5">
        <AvisoSessao expiraEm={sessao.expiraEm} />

        {/* Confirmação inline, não modal: o motorista continua vendo onde
            estava, e o custo real da ação fica escrito em vez de subentendido. */}
        {confirmandoSaida && (
          <AlertaCard severidade="atencao" role="alert">
            <h2 className="text-sm font-semibold text-ink">
              Encerrar a sessão?
            </h2>
            <p className="mt-1 text-xs text-ink">
              Para voltar você vai precisar ler o QR do veículo e digitar CPF e
              PIN outra vez.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => setConfirmandoSaida(false)}
                className="min-h-12 flex-1 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink foco-toque"
              >
                Continuar aqui
              </button>
              <button
                onClick={encerrarSessao}
                className="min-h-12 flex-1 rounded-lg border border-crit/30 bg-crit-soft px-4 text-sm font-semibold text-crit foco-toque"
              >
                Sair mesmo assim
              </button>
            </div>
          </AlertaCard>
        )}

        {tela !== "painel" && (
          <h1
            ref={tituloRef}
            tabIndex={-1}
            className="text-lg font-semibold outline-none"
          >
            {tituloTela}
            {passo && (
              <span className="ml-2 text-sm font-normal text-muted-ink">
                {passo}
              </span>
            )}
          </h1>
        )}

        {tela === "saida" && (
          <MotoristaSaida
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:saida`}
            aoConcluir={({ hodometro, iniciadaEm }) =>
              voltar(
                "Saída registrada",
                [
                  iniciadaEm !== undefined ? formatarHora(iniciadaEm) : null,
                  `${hodometro.toLocaleString("pt-BR")} km`,
                  veiculo.placa,
                ]
                  .filter(Boolean)
                  .join(" · "),
              )
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "retorno" && aberta && (
          <MotoristaRetorno
            token={tokenSessao}
            hodometroSaida={aberta.hodometroSaida}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:retorno`}
            aoConcluir={(km, encerradaEm) =>
              voltar(
                "Retorno registrado",
                [
                  encerradaEm !== undefined ? formatarHora(encerradaEm) : null,
                  `${km.toLocaleString("pt-BR")} km rodados`,
                  veiculo.placa,
                ]
                  .filter(Boolean)
                  .join(" · "),
              )
            }
            aoCancelar={fechar}
          />
        )}

        {(tela === "checklist" || tela === "checklist-saida") && (
          <MotoristaChecklist
            token={tokenSessao}
            tipo={aberta ? "retorno" : "saida"}
            hodometroAtual={veiculo.hodometroAtual}
            temCamaraFria={veiculo.temCamaraFria}
            movimentacaoId={aberta?._id}
            chaveRascunho={`${veiculo.placa}:checklist:${aberta ? "retorno" : "saida"}`}
            // Vindo de "Iniciar saída", o checklist NÃO é gravado agora: fica
            // no rascunho e segue junto com o pedido de saída, numa transação
            // só. Se a saída for recusada, ele nunca chega a existir.
            adiarGravacao={!aberta && tela === "checklist-saida"}
            aoConcluir={({ avarias, preenchimento }) => {
              if (preenchimento) {
                escreverCampoRascunho(chaveRascunhoSaida, {
                  checklistPendente: preenchimento,
                  // O checklist refeito vale mais que uma leitura corrigida de
                  // uma tentativa anterior.
                  leituraCorrigida: false,
                });
                irPara("saida", { substituir: true });
                return;
              }
              voltar(
                "Checklist registrado",
                avarias > 0
                  ? `${avarias} item${avarias === 1 ? "" : "s"} marcado${avarias === 1 ? "" : "s"} para o gestor ver.`
                  : undefined,
              );
            }}
            aoCancelar={fechar}
          />
        )}

        {tela === "checkin" && (
          <MotoristaCheckIn
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:checkin`}
            aoConcluir={(proximoEm) =>
              voltar(
                "Check-in registrado",
                `Próximo até ${formatarData(proximoEm)}.`,
              )
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "despesa" && (
          <MotoristaDespesa
            token={tokenSessao}
            chaveRascunho={`${veiculo.placa}:despesa`}
            aoConcluir={(valor) =>
              voltar("Despesa lançada", formatarMoeda(valor))
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "abastecimento" && (
          <MotoristaAbastecimento
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            combustivelDoVeiculo={veiculo.combustivel}
            emComodato={Boolean(comodato)}
            chaveRascunho={`${veiculo.placa}:abastecimento`}
            aoConcluir={({ valor, consumoKmL }) =>
              voltar(
                "Abastecimento registrado",
                consumoKmL !== undefined
                  ? `${formatarMoeda(valor)} · ${consumoKmL.toLocaleString("pt-BR")} km/l desde o último tanque cheio.`
                  : formatarMoeda(valor),
              )
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "manutencao" && (
          <MotoristaManutencao
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            emComodato={Boolean(comodato)}
            planos={manutencao?.planos ?? []}
            chaveRascunho={`${veiculo.placa}:manutencao`}
            aoConcluir={({ statusComprovacao, proximaEmKm, proximaEmData }) =>
              voltar(
                "Manutenção registrada",
                statusComprovacao === "pendente"
                  ? "A empresa vai conferir a nota."
                  : proximaEmKm !== undefined
                    ? `Próxima aos ${proximaEmKm.toLocaleString("pt-BR")} km.`
                    : proximaEmData !== undefined
                      ? `Próxima até ${formatarData(proximaEmData)}.`
                      : undefined,
              )
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "avaria" && (
          <MotoristaAvaria
            token={tokenSessao}
            chaveRascunho={`${veiculo.placa}:avaria`}
            aoConcluir={() =>
              voltar("Avaria comunicada", "O gestor vai ver isso no veículo.")
            }
            aoCancelar={fechar}
          />
        )}

        {tela === "painel" && (
          <>
            {comprovante && <ComprovanteDoRegistro {...comprovante} />}

            {/* Uma linha, não um cartão: o primeiro dobra do painel é do que o
                motorista veio fazer. A validade da sessão saiu daqui — quando
                ela importa (última hora), o AvisoSessao no topo avisa. */}
            <p className="text-sm text-muted-ink">
              Olá,{" "}
              <span className="font-semibold text-ink">{motorista.nome}</span>
              {" · "}
              {rotuloTipoMotorista[motorista.tipo]}
            </p>

            {/* A CNH é do motorista, então é o documento que fica: sempre à
                vista, não só quando já virou problema. Os documentos do
                veículo (revisão, IPVA, seguro) são do gestor e saíram daqui. */}
            {motorista.cnhValidade !== undefined && diasCnh !== null && (
              <AvisoDaCnh
                dias={diasCnh}
                validade={formatarData(motorista.cnhValidade)}
              />
            )}

            {/* Comprovante rejeitado é do motorista resolver: o dinheiro é
                dele e ninguém mais vai avisar. É o único resto do antigo card
                de revisões — a lista de revisões em si é do gestor. */}
            {manutencao?.itens
              .filter((m) => m.minha && m.statusComprovacao === "rejeitada")
              .slice(0, 2)
              .map((m) => (
                <AlertaCard key={m._id} severidade="atencao">
                  <strong className="font-semibold">Comprovante rejeitado:</strong>{" "}
                  {m.descricao} ({formatarData(m.dataEm)}) —{" "}
                  {m.motivoRejeicao ?? "fale com o gestor"}.
                </AlertaCard>
              ))}

            {carregandoEstado ? (
              <EsqueletoDoEstado />
            ) : aberta ? (
              // Cartão branco com barra de 3px e ícone, como o AlertaCard. Viagem
              // em andamento é o estado normal do dia, então é informação (azul);
              // o âmbar é "atrasado" no sistema todo e só aparece quando o
              // retorno previsto passou — senão o motorista passava a viagem
              // inteira sob um alerta, e o atraso de verdade não tinha cor.
              <section className="relative rounded-card border border-line/70 bg-surface py-4 pr-4 pl-5 shadow-sm">
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-3 left-0 w-[3px] rounded-pilula ${
                    viagemAtrasada ? "bg-barra-atencao" : "bg-info"
                  }`}
                />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <Route
                      aria-hidden="true"
                      className={`size-[18px] shrink-0 ${
                        viagemAtrasada ? "text-warn" : "text-info"
                      }`}
                    />
                    {rotuloTipoUso[aberta.tipoUso]} em andamento
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      viagemAtrasada
                        ? "bg-warn-soft text-warn"
                        : "bg-info-soft text-info"
                    }`}
                  >
                    {viagemAtrasada ? "retorno atrasado" : "aberta"}
                  </span>
                </div>
                <p className="mt-1 text-base font-medium">{aberta.destino}</p>
                <dl className="mt-3 space-y-1 text-xs text-muted-ink">
                  <div>Saída: {formatarDataHora(aberta.iniciadaEm)}</div>
                  <div>
                    Hodômetro na saída:{" "}
                    {aberta.hodometroSaida.toLocaleString("pt-BR")} km
                    {aberta.combustivelSaida && (
                      <> · combustível {rotuloNivelCombustivel[aberta.combustivelSaida]}</>
                    )}
                  </div>
                  {aberta.retornoPrevistoEm && (
                    <div>
                      Retorno previsto: {formatarData(aberta.retornoPrevistoEm)}
                    </div>
                  )}
                </dl>

                {!aberta.minha ? (
                  <p className="mt-3 rounded-lg bg-ground px-3 py-2 text-xs text-muted-ink">
                    Esta saída foi aberta por outro motorista. Só o admin pode
                    encerrá-la.
                  </p>
                ) : permissoes.podeFinalizarRetorno ? (
                  <button
                    onClick={() => irPara("retorno")}
                    className="mt-4 w-full rounded-lg bg-primary px-4 py-3.5 text-base font-semibold text-on-primary foco-toque"
                  >
                    Finalizar retorno
                  </button>
                ) : (
                  // "Recusa explica": nomeia a regra (é concessão por
                  // veículo, não um bloqueio geral) e dá o caminho — nunca só
                  // "sem permissão" parado, sem próximo passo.
                  <AlertaCard severidade="informativo" compacto className="mt-3">
                    Seu acesso a este veículo não inclui finalizar retorno.
                    Fale com o gestor para liberar.
                  </AlertaCard>
                )}

                {/* O checklist de retorno é da viagem: mora no cartão dela,
                    logo abaixo da ação que ele antecede, e não solto na lista
                    de registros do veículo. */}
                {permissoes.podePreencherChecklist && (
                  <button
                    onClick={preencherChecklistAvulso}
                    className="mt-2 min-h-12 w-full rounded-lg border border-line bg-surface px-4 text-base font-semibold text-ink foco-toque"
                  >
                    Preencher checklist de retorno
                  </button>
                )}

                {aberta.minha && permissoes.podeLancarDespesa && (
                  <div className="mt-4 border-t border-line pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        Despesas desta viagem
                      </h3>
                      <span className="tabular-nums text-sm font-semibold">
                        {formatarMoeda(despesas?.total ?? 0)}
                      </span>
                    </div>

                    {despesas && despesas.itens.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {despesas.itens.map((d) => (
                          <li
                            key={d._id}
                            className="flex items-center justify-between gap-3 rounded-lg bg-ground px-3 py-2 text-xs"
                          >
                            <span className="min-w-0 truncate">
                              {rotuloCategoriaDespesa[d.categoria]}
                              {d.descricao ? ` · ${d.descricao}` : ""}
                              {d.responsavelFinanceiro === "motorista" && (
                                <span className="text-muted-ink">
                                  {" "}
                                  · por sua conta
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {formatarMoeda(d.valor)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <button
                      onClick={() => irPara("despesa")}
                      className="mt-3 min-h-12 w-full rounded-lg border border-line bg-surface px-4 text-base font-semibold text-ink foco-toque"
                    >
                      Lançar despesa
                    </button>
                  </div>
                )}
              </section>
            ) : comodato ? (
              // Veículo em comodato não abre saída — o fluxo dele é o check-in.
              // Mostrar o botão de saída aqui seria prometer uma ação que a
              // mutation recusa.
              <section
                className={`rounded-2xl border p-4 ${
                  comodato.diasAtrasoCheckIn > 0
                    ? "border-warn/50 bg-surface"
                    : "border-line bg-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Veículo em comodato</h2>
                  <span className="text-xs text-muted-ink">{comodato.numero}</span>
                </div>

                {/* O prazo como estado ("em dia", "vence amanhã"), não como
                    data para o motorista subtrair de cabeça. Âmbar só quando
                    falta um dia ou menos — antes disso não há o que fazer. */}
                <p
                  className={`mt-2 text-sm ${
                    comodato.diasAtrasoCheckIn > 0 || diasParaCheckIn <= 1
                      ? "text-warn"
                      : "text-muted-ink"
                  }`}
                >
                  {comodato.diasAtrasoCheckIn > 0 ? (
                    <>
                      <strong className="font-semibold">
                        Check-in atrasado há {comodato.diasAtrasoCheckIn} dia
                        {comodato.diasAtrasoCheckIn === 1 ? "" : "s"}.
                      </strong>{" "}
                      Registre agora para regularizar.
                    </>
                  ) : diasParaCheckIn <= 0 ? (
                    <>
                      <strong className="font-semibold">
                        Check-in vence hoje.
                      </strong>{" "}
                      Registre para ficar em dia.
                    </>
                  ) : diasParaCheckIn === 1 ? (
                    <>
                      <strong className="font-semibold">
                        Check-in vence amanhã.
                      </strong>{" "}
                      Até {formatarData(comodato.proximoCheckInEm)}.
                    </>
                  ) : (
                    <>
                      <strong className="font-semibold text-ink">
                        Check-in em dia.
                      </strong>{" "}
                      Próximo em {diasParaCheckIn} dias (até{" "}
                      {formatarData(comodato.proximoCheckInEm)}).
                    </>
                  )}
                </p>

                <dl className="mt-3 space-y-1 text-xs text-muted-ink">
                  <div>Entrega: {formatarData(comodato.inicioEm)}</div>
                  <div>
                    Rodados no contrato:{" "}
                    {(
                      veiculo.hodometroAtual - comodato.hodometroEntrega
                    ).toLocaleString("pt-BR")}{" "}
                    km
                  </div>
                  <div>
                    Último check-in:{" "}
                    {comodato.ultimoCheckInEm
                      ? formatarData(comodato.ultimoCheckInEm)
                      : "nenhum ainda"}
                  </div>
                </dl>

                {permissoes.podeFazerCheckIn ? (
                  <button
                    onClick={() => irPara("checkin")}
                    className="mt-4 w-full rounded-lg bg-primary px-4 py-3.5 text-base font-semibold text-on-primary foco-toque"
                  >
                    Fazer check-in
                  </button>
                ) : (
                  <AlertaCard severidade="informativo" compacto className="mt-3">
                    Seu acesso a este veículo não inclui check-in de comodato.
                    Fale com o gestor para liberar.
                  </AlertaCard>
                )}

                {/* Sob comodato não existe "Iniciar saída" para encadear o
                    checklist: este botão é a única porta para ele, e fica no
                    cartão do contrato, abaixo do check-in. */}
                {permissoes.podePreencherChecklist && (
                  <button
                    onClick={preencherChecklistAvulso}
                    className="mt-2 min-h-12 w-full rounded-lg border border-line bg-surface px-4 text-base font-semibold text-ink foco-toque"
                  >
                    Preencher checklist de saída
                  </button>
                )}
              </section>
            ) : (
              <section className="space-y-2">
                <BloqueioDoPainel
                  id="bloqueio-do-painel"
                  bloqueios={todosOsBloqueios}
                />
                {permissoes.podeIniciarSaida || permissoes.podeAbrirViagem ? (
                  <>
                    {/* Desabilitado vira cinza neutro, não amarelo apagado —
                        o mesmo tratamento da BarraFormulario: o ouro fica
                        para quando a ação está mesmo liberada. */}
                    {/* aria-disabled, não disabled: o botão bloqueado continua na
                        ordem do Tab, e o leitor de tela lê o motivo (ligado por
                        aria-describedby). Com `disabled` o foco pulava o botão e
                        o motivo só chegava a quem navega lendo a tela. Enquanto o
                        servidor ainda responde, vale o mesmo: travado, no Tab,
                        apontando para a frase "Conferindo…" logo abaixo. */}
                    <button
                      onClick={iniciarSaida}
                      aria-disabled={
                        bloqueioSaida === undefined || bloqueioSaida.length > 0
                          ? true
                          : undefined
                      }
                      aria-describedby={
                        bloqueioSaida === undefined
                          ? idVerificando
                          : bloqueioSaida.length > 0
                            ? idBloqueio
                            : undefined
                      }
                      className="w-full rounded-lg border border-transparent bg-primary px-4 py-4 text-base font-semibold text-on-primary aria-disabled:cursor-not-allowed aria-disabled:border-muted-ink/40 aria-disabled:bg-chip aria-disabled:text-chip-ink foco-toque"
                    >
                      Iniciar saída
                    </button>
                  </>
                ) : (
                  <AlertaCard severidade="informativo">
                    Seu acesso a este veículo não inclui abrir saída. Fale com
                    o gestor para liberar.
                  </AlertaCard>
                )}
              </section>
            )}

            {/* O aviso no celular é o que avisa do check-in atrasado — para quem
                tem comodato ele vem logo depois do cartão do contrato; para os
                demais fica no fim da tela. Discreto nos dois casos: ativar o
                push não é a ação do dia, e o ouro é do botão principal. */}
            {/* Uma frase para todos os botões que ainda esperam a resposta do
                servidor — o mesmo papel do BloqueioDoPainel, enquanto ele
                não pode falar. */}
            {verificandoAcoes && !carregandoEstado && (
              <p id={idVerificando} className="text-sm text-muted-ink">
                Conferindo o que está liberado neste veículo…
              </p>
            )}

            {pushNoTopo && <AvisoPush token={tokenSessao} />}

            {/* O que mais dá para registrar neste veículo, numa lista só em
                vez de três botões brancos iguais disputando com a ação de ouro
                do cartão de estado. A avaria vem primeiro e diz por quê: é a
                única que nunca é bloqueada, e "aconteceu agora" não espera. */}
            {(permissoes.podeComunicarAvaria ||
              permissoes.podeAbastecer ||
              permissoes.podeSolicitarManutencao) && (
              <section aria-labelledby="titulo-outros" className="space-y-2 pt-2">
                <h2 id="titulo-outros" className="text-base font-semibold">
                  Outros registros
                </h2>
                {!estadoLivre && (
                  <BloqueioDoPainel
                    id="bloqueio-do-painel"
                    bloqueios={bloqueiosVisiveis}
                  />
                )}
                <ul className="divide-y divide-line/70 overflow-hidden rounded-card border border-line/70 bg-surface shadow-sm">
                  {/* Avaria NUNCA é bloqueada pelo veículo, pelo comodato ou
                      pela oficina. Só some se o perfil não tem a permissão (o
                      servidor recusaria igual). */}
                  {permissoes.podeComunicarAvaria && (
                    <LinhaDeRegistro
                      icone={CarFront}
                      rotulo="Comunicar avaria"
                      detalhe="Batida, pneu, vidro: pode registrar a qualquer hora."
                      aoTocar={() => irPara("avaria")}
                    />
                  )}
                  {/* Abastecer não depende de saída aberta: veículo em comodato
                      abastece sem movimentação nenhuma — mas só o comodatário. */}
                  {permissoes.podeAbastecer && (
                    <LinhaDeRegistro
                      icone={Fuel}
                      rotulo="Registrar abastecimento"
                      verificando={verificandoAcoes}
                      bloqueado={bloqueioAbastecimento.length > 0}
                      idVerificando={idVerificando}
                      idBloqueio={idBloqueio}
                      aoTocar={() => irPara("abastecimento")}
                    />
                  )}
                  {/* Manutenção também não: o carro vai à oficina parado, e sob
                      comodato quem o leva é o comodatário. */}
                  {permissoes.podeSolicitarManutencao && (
                    <LinhaDeRegistro
                      icone={Wrench}
                      rotulo="Registrar manutenção"
                      verificando={verificandoAcoes}
                      bloqueado={bloqueioManutencao.length > 0}
                      idVerificando={idVerificando}
                      idBloqueio={idBloqueio}
                      aoTocar={() => irPara("manutencao")}
                    />
                  )}
                </ul>
              </section>
            )}


            <section className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">Veículo</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-ink">Hodômetro</dt>
                  <dd className="font-medium">
                    {veiculo.hodometroAtual.toLocaleString("pt-BR")} km
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Combustível</dt>
                  <dd className="font-medium">
                    {rotuloCombustivel[veiculo.combustivel] ??
                      veiculo.combustivel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Situação</dt>
                  <dd className="font-medium">
                    {rotuloStatusVeiculo[veiculo.status] ?? veiculo.status}
                  </dd>
                </div>
              </dl>
            </section>

            {/* O km/l é o único número que o abastecimento devolve para quem
                abastece. Sem ele a tela de combustível seria só digitação. */}
            {permissoes.podeAbastecer &&
              combustivel &&
              combustivel.itens.length > 0 && (
                <section className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold">Combustível</h2>
                    {combustivel.consumoMedio !== undefined && (
                      <span className="tabular-nums text-sm font-semibold">
                        {combustivel.consumoMedio.toLocaleString("pt-BR")} km/l
                      </span>
                    )}
                  </div>

                  {combustivel.consumoMedio === undefined && (
                    <p className="mt-1 text-xs text-muted-ink">
                      O km/l aparece depois de dois abastecimentos com o tanque
                      cheio.
                    </p>
                  )}

                  <ul className="mt-3 space-y-1.5">
                    {combustivel.itens.slice(0, 3).map((a) => (
                      <li
                        key={a._id}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="min-w-0 truncate text-muted-ink">
                          {formatarData(a.dataEm)} ·{" "}
                          {a.litros.toLocaleString("pt-BR")} L
                          {a.tanqueCheio ? "" : " (parcial)"}
                          {a.posto ? ` · ${a.posto}` : ""}
                        </span>
                        {/* Uma unidade só na coluna: km/l ou "sem medida",
                            como no admin. O valor em R$ ali parecia um consumo. */}
                        <span
                          className={`shrink-0 tabular-nums ${a.consumoKmL === undefined ? "text-muted-ink" : ""}`}
                        >
                          {a.consumoKmL !== undefined
                            ? `${a.consumoKmL.toLocaleString("pt-BR")} km/l`
                            : "sem medida"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

            {/* O trabalho dele, devolvido em números que são dele. Só existe
                depois da primeira saída: antes disso o cartão só dizia "assim
                que você registrar...", ocupando lugar sem entregar nada. */}
            {meuResumo && meuResumo.totalRegistrado > 0 && (
              <section className="rounded-2xl border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold">Seu mês</h2>

                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs text-muted-ink">Saídas no mês</dt>
                    <dd className="tabular-nums text-xl font-semibold">
                      {meuResumo.saidasNoPeriodo}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-ink">Km rodados</dt>
                    <dd className="tabular-nums text-xl font-semibold">
                      {meuResumo.kmNoPeriodo.toLocaleString("pt-BR")}
                    </dd>
                  </div>
                </dl>

                {meuResumo.ultimas.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
                    {meuResumo.ultimas.map((m) => (
                      <li
                        key={m._id}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="min-w-0 truncate">
                          <span className="font-mono">{m.placa}</span> ·{" "}
                          {m.destino}
                        </span>
                        <span className="shrink-0 text-muted-ink">
                          {formatarData(m.iniciadaEm)}
                          {m.km !== undefined
                            ? ` · ${m.km.toLocaleString("pt-BR")} km`
                            : " · em aberto"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Multas dele. Vem antes da lista de "em breve" porque é
                informação que muda a vida do motorista, não recado do sistema. */}
            {permissoes.podeVerMultas && minhasMultas && (
              <MotoristaMultas token={tokenSessao} multas={minhasMultas} />
            )}

            {!pushNoTopo && <AvisoPush token={tokenSessao} />}

            {pendentes.length > 0 && (
              <section className="rounded-2xl border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold">
                  Liberado para você, ainda sem tela
                </h2>
                <ul className="mt-3 space-y-2">
                  {pendentes.map((chave) => (
                    <li
                      key={chave}
                      className="flex items-center justify-between gap-3 rounded-lg bg-ground px-3 py-2.5 text-sm"
                    >
                      <span>{rotuloPermissao[chave]}</span>
                      <span className="shrink-0 text-xs text-muted-ink">
                        em breve
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
