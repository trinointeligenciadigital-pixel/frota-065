import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatarData, formatarDataHora } from "../ui/datas";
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
import { MotoristaChecklist } from "./Checklist";
import { MotoristaCheckIn } from "./CheckIn";
import { MotoristaDespesa } from "./Despesa";
import { MotoristaAbastecimento } from "./Abastecimento";
import { MotoristaManutencao } from "./Manutencao";
import { MotoristaAvaria } from "./Avaria";
import { MotoristaDocumentos } from "./Documentos";
import { MotoristaMultas } from "./Multas";
import { AvisoPush } from "./AvisoPush";
import { formatarMoeda } from "../ui/moeda";
import { escreverCampoRascunho, lerRascunho } from "./rascunho";
import type { Id } from "../../convex/_generated/dataModel";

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
  | "checkin"
  | "despesa"
  | "abastecimento"
  | "manutencao"
  | "avaria";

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
    <p
      role="status"
      className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn"
    >
      <strong className="font-semibold">
        Sua sessão vence em {minutos} minuto{minutos === 1 ? "" : "s"}.
      </strong>{" "}
      Termine o que está registrando; depois é só ler o QR e entrar de novo.
    </p>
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
  // Por que a saída está (ou não) liberada. É a MESMA função que a mutation
  // `abrir` usa para recusar (convex/lib/saida.ts) — o botão nunca promete o
  // que o servidor vai negar no último clique. undefined = ainda verificando.
  const bloqueioSaida = useQuery(api.movimentacoes.bloqueioDeSaidaDaSessao, {
    token: tokenSessao,
    agora,
  });
  const comodato = useQuery(api.comodatos.meuAtivo, {
    token: tokenSessao,
    agora,
  });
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
  const documentos = useQuery(api.documentos.meus, { token: tokenSessao, agora });
  const minhasMultas = useQuery(api.multas.minhas, { token: tokenSessao });
  const meuResumo = useQuery(api.movimentacoes.meuResumo, {
    token: tokenSessao,
    desdeEm: inicioDoMes,
  });
  const [tela, setTela] = useState<Tela>("painel");
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  // true quando o checklist foi aberto a partir de "Iniciar saída" (deve
  // encadear pro formulário de saída ao concluir); false no botão avulso
  // "Preencher checklist de saída" (volta pro painel, como sempre fez).
  const [checklistParaSaida, setChecklistParaSaida] = useState(false);

  const { motorista, veiculo, permissoes } = sessao;

  const chaveRascunhoSaida = `${veiculo.placa}:saida`;

  // "Iniciar saída" pula o checklist só se já existe um registro de saída
  // pendente, ainda não usado, guardado nesta mesma sessão (avulso ou de uma
  // tentativa anterior interrompida). Ver decisão no plano: o escopo é a
  // sessão de login, não "o dia" — fechar a sessão limpa o rascunho.
  function iniciarSaida() {
    // Verificando (undefined) ou bloqueada (objeto): o botão já está
    // desabilitado, isto só fecha a porta caso o clique chegue por outro caminho.
    if (bloqueioSaida !== null) return;
    const draft = lerRascunho<{ checklistIdPendente?: Id<"checklists"> | null }>(
      chaveRascunhoSaida,
    );
    if (draft.checklistIdPendente) {
      setTela("saida");
    } else {
      setChecklistParaSaida(true);
      setTela("checklist");
    }
  }

  function preencherChecklistAvulso() {
    setChecklistParaSaida(false);
    setTela("checklist");
  }

  const diasCnh =
    motorista.cnhValidade !== undefined
      ? Math.ceil((motorista.cnhValidade - Date.now()) / DIA)
      : null;

  const pendentes = permissoesEmOrdem.filter(
    (chave) => permissoes[chave] && !JA_IMPLEMENTADAS.has(chave),
  );

  async function encerrarSessao() {
    await sair({ token: tokenSessao });
    aoSair();
  }

  function voltar(mensagem?: string) {
    setAviso(mensagem ?? null);
    setTela("painel");
  }

  const tituloTela = {
    painel: "",
    saida: "Registrar saída",
    retorno: "Registrar retorno",
    checklist: "Checklist do veículo",
    checkin: "Check-in do comodato",
    despesa: "Lançar despesa",
    abastecimento: "Registrar abastecimento",
    manutencao: "Registrar manutenção",
    avaria: "Comunicar avaria",
  }[tela];

  return (
    <div className="min-h-full bg-ground pb-10 text-ink">
      <header className="bg-rail px-5 py-5 text-rail-ink">
        <div className="mx-auto flex max-w-md items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-2xl font-semibold tracking-wider">
              {veiculo.placa}
            </div>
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
              className="min-h-11 shrink-0 rounded-lg border border-rail-line px-4 text-sm font-medium text-rail-muted transition hover:text-rail-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              Sair
            </button>
          ) : (
            <button
              onClick={() => setTela("painel")}
              className="min-h-11 shrink-0 rounded-lg border border-rail-line px-4 text-sm font-medium text-rail-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              Voltar
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-5 py-5">
        <AvisoSessao expiraEm={sessao.expiraEm} />

        {/* Confirmação inline, não modal: o motorista continua vendo onde
            estava, e o custo real da ação fica escrito em vez de subentendido. */}
        {confirmandoSaida && (
          <section className="rounded-2xl border border-warn/40 bg-warn-soft p-4">
            <h2 className="text-sm font-semibold text-warn">
              Encerrar a sessão?
            </h2>
            <p className="mt-1 text-xs text-warn">
              Para voltar você vai precisar ler o QR do veículo e digitar CPF e
              PIN outra vez.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => setConfirmandoSaida(false)}
                className="min-h-12 flex-1 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Continuar aqui
              </button>
              <button
                onClick={encerrarSessao}
                className="min-h-12 flex-1 rounded-xl border border-crit/30 bg-crit-soft px-4 text-sm font-semibold text-crit focus:outline-none focus-visible:ring-2 focus-visible:ring-crit/50"
              >
                Sair mesmo assim
              </button>
            </div>
          </section>
        )}

        {tela !== "painel" && (
          <h1 className="text-lg font-semibold">{tituloTela}</h1>
        )}

        {tela === "saida" && (
          <MotoristaSaida
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:saida`}
            aoConcluir={() => voltar("Saída registrada. Boa viagem.")}
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "retorno" && aberta && (
          <MotoristaRetorno
            token={tokenSessao}
            hodometroSaida={aberta.hodometroSaida}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:retorno`}
            aoConcluir={(km) =>
              voltar(`Retorno registrado — ${km.toLocaleString("pt-BR")} km.`)
            }
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "checklist" && (
          <MotoristaChecklist
            token={tokenSessao}
            tipo={aberta ? "retorno" : "saida"}
            hodometroAtual={veiculo.hodometroAtual}
            movimentacaoId={aberta?._id}
            chaveRascunho={`${veiculo.placa}:checklist:${aberta ? "retorno" : "saida"}`}
            aoConcluir={({ checklistId, avarias }) => {
              const mensagem =
                avarias > 0
                  ? `Checklist registrado com ${avarias} item${avarias === 1 ? "" : "s"} para o gestor ver.`
                  : "Checklist registrado.";
              // Só saída (não retorno) alimenta o rascunho que a próxima
              // "Iniciar saída" vai conferir — e só aqui existe o encadeamento
              // direto pro formulário, quando veio de "Iniciar saída".
              if (!aberta) {
                escreverCampoRascunho(chaveRascunhoSaida, {
                  checklistIdPendente: checklistId,
                });
              }
              if (checklistParaSaida) {
                setChecklistParaSaida(false);
                setTela("saida");
              } else {
                voltar(mensagem);
              }
            }}
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "checkin" && (
          <MotoristaCheckIn
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            chaveRascunho={`${veiculo.placa}:checkin`}
            aoConcluir={(proximoEm) =>
              voltar(
                `Check-in registrado. Próximo até ${formatarData(proximoEm)}.`,
              )
            }
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "despesa" && (
          <MotoristaDespesa
            token={tokenSessao}
            chaveRascunho={`${veiculo.placa}:despesa`}
            aoConcluir={(valor) =>
              voltar(`Despesa de ${formatarMoeda(valor)} lançada.`)
            }
            aoCancelar={() => setTela("painel")}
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
                consumoKmL !== undefined
                  ? `Abastecimento de ${formatarMoeda(valor)} registrado — ${consumoKmL.toLocaleString("pt-BR")} km/l desde o último tanque cheio.`
                  : `Abastecimento de ${formatarMoeda(valor)} registrado.`,
              )
            }
            aoCancelar={() => setTela("painel")}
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
                statusComprovacao === "pendente"
                  ? "Manutenção registrada. A empresa vai conferir a nota."
                  : proximaEmKm !== undefined
                    ? `Manutenção registrada. Próxima aos ${proximaEmKm.toLocaleString("pt-BR")} km.`
                    : proximaEmData !== undefined
                      ? `Manutenção registrada. Próxima até ${formatarData(proximaEmData)}.`
                      : "Manutenção registrada.",
              )
            }
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "avaria" && (
          <MotoristaAvaria
            token={tokenSessao}
            chaveRascunho={`${veiculo.placa}:avaria`}
            aoConcluir={() =>
              voltar("Avaria comunicada. O gestor vai ver isso no veículo.")
            }
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "painel" && (
          <>
            {aviso && (
              <div className="rounded-2xl bg-ok-soft px-4 py-3 text-sm text-ok">
                {aviso}
              </div>
            )}

            <section className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-sm text-muted-ink">Olá,</div>
              <div className="text-lg font-semibold">{motorista.nome}</div>
              <div className="mt-1 text-xs text-muted-ink">
                {rotuloTipoMotorista[motorista.tipo]} · sessão até{" "}
                {formatarDataHora(sessao.expiraEm)}
              </div>
            </section>

            {diasCnh !== null && diasCnh <= 60 && (
              <section
                className={`rounded-2xl px-4 py-3 text-sm ${
                  diasCnh < 0
                    ? "bg-crit-soft text-crit"
                    : diasCnh <= 30
                      ? "bg-warn-soft text-warn"
                      : "bg-info-soft text-info"
                }`}
              >
                <strong className="font-semibold">
                  {diasCnh < 0
                    ? "Sua CNH está vencida."
                    : `Sua CNH vence em ${diasCnh} dia${diasCnh === 1 ? "" : "s"}.`}
                </strong>{" "}
                Validade: {formatarData(motorista.cnhValidade)}.
              </section>
            )}

            {aberta === undefined ? (
              <section className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted-ink">
                Verificando o veículo…
              </section>
            ) : aberta ? (
              <section className="rounded-2xl border border-primary/40 bg-primary/5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {rotuloTipoUso[aberta.tipoUso]} em andamento
                  </h2>
                  <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
                    aberta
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
                  <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-xs text-muted-ink">
                    Esta saída foi aberta por outro motorista. Só o admin pode
                    encerrá-la.
                  </p>
                ) : permissoes.podeFinalizarRetorno ? (
                  <button
                    onClick={() => setTela("retorno")}
                    className="mt-4 w-full rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    Finalizar retorno
                  </button>
                ) : (
                  // "Recusa explica": nomeia a regra (é concessão por
                  // veículo, não um bloqueio geral) e dá o caminho — nunca só
                  // "sem permissão" parado, sem próximo passo.
                  <p className="mt-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
                    Seu acesso a este veículo não inclui finalizar retorno.
                    Fale com o gestor para liberar.
                  </p>
                )}

                {aberta.minha && permissoes.podeLancarDespesa && (
                  <div className="mt-4 border-t border-line pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        Despesas desta viagem
                      </h3>
                      <span className="font-mono text-sm font-semibold">
                        {formatarMoeda(despesas?.total ?? 0)}
                      </span>
                    </div>

                    {despesas && despesas.itens.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {despesas.itens.map((d) => (
                          <li
                            key={d._id}
                            className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-xs"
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
                            <span className="shrink-0 font-mono">
                              {formatarMoeda(d.valor)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <button
                      onClick={() => setTela("despesa")}
                      className="mt-3 w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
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
                    ? "border-warn/50 bg-warn-soft/40"
                    : "border-line bg-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Veículo em comodato</h2>
                  <span className="text-xs text-muted-ink">{comodato.numero}</span>
                </div>

                <p
                  className={`mt-2 text-sm ${
                    comodato.diasAtrasoCheckIn > 0 ? "text-warn" : "text-muted-ink"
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
                  ) : (
                    <>
                      Próximo check-in até{" "}
                      {formatarData(comodato.proximoCheckInEm)} — a cada{" "}
                      {comodato.checkInCadaDias} dias.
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
                    onClick={() => setTela("checkin")}
                    className="mt-4 w-full rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    Fazer check-in
                  </button>
                ) : (
                  <p className="mt-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
                    Seu acesso a este veículo não inclui check-in de comodato.
                    Fale com o gestor para liberar.
                  </p>
                )}
              </section>
            ) : (
              <section className="space-y-2">
                {permissoes.podeIniciarSaida || permissoes.podeAbrirViagem ? (
                  <>
                    {/* Desabilitado vira cinza neutro, não amarelo apagado —
                        o mesmo tratamento da BarraFormulario: o ouro fica
                        para quando a ação está mesmo liberada. */}
                    <button
                      onClick={iniciarSaida}
                      disabled={bloqueioSaida !== null}
                      aria-describedby={
                        bloqueioSaida ? "motivo-saida-bloqueada" : undefined
                      }
                      className="w-full rounded-xl bg-primary px-4 py-4 text-base font-semibold text-on-primary disabled:cursor-not-allowed disabled:bg-chip disabled:text-chip-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    >
                      Iniciar saída
                    </button>
                    {bloqueioSaida && (
                      <p
                        id="motivo-saida-bloqueada"
                        role="status"
                        className="rounded-xl bg-crit-soft px-4 py-3 text-sm font-medium text-crit"
                      >
                        {bloqueioSaida.mensagem}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="rounded-2xl border border-info/40 bg-info-soft p-4 text-sm text-info">
                    Seu acesso a este veículo não inclui abrir saída. Fale com
                    o gestor para liberar.
                  </div>
                )}
              </section>
            )}

            {/* Fora daqui, "de saída" só sobrevive pra comodato: lá não existe
                "Iniciar saída" pra encadear o checklist, então este botão é a
                única porta de entrada. Com saída aberta (retorno) ou pool
                sem viagem em andamento (onde "Iniciar saída" já encadeia o
                checklist sozinho), manter os dois seria dois caminhos pro
                mesmo lugar — e aqui é justamente redundante. */}
            {permissoes.podePreencherChecklist && (aberta || comodato) && (
              <button
                onClick={preencherChecklistAvulso}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Preencher checklist {aberta ? "de retorno" : "de saída"}
              </button>
            )}

            {/* Abastecer não depende de saída aberta: veículo em comodato
                abastece sem movimentação nenhuma. */}
            {permissoes.podeAbastecer && (
              <button
                onClick={() => setTela("abastecimento")}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Registrar abastecimento
              </button>
            )}

            {/* Manutenção também não depende de saída aberta: o carro vai à
                oficina parado, e sob comodato quem o leva é o revendedor. */}
            {permissoes.podeSolicitarManutencao && (
              <button
                onClick={() => setTela("manutencao")}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Registrar manutenção
              </button>
            )}

            {/* Avaria também não depende de saída aberta — "aconteceu agora"
                não espera a próxima saída para ser relatado. */}
            {permissoes.podeComunicarAvaria && (
              <button
                onClick={() => setTela("avaria")}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Comunicar avaria
              </button>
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

            {/* A revisão que vence é informação de quem dirige, não só do
                gestor: quem leva o carro na oficina é ele. E a comprovação
                rejeitada precisa chegar com o motivo — senão o revendedor
                descobre que não foi aceita só na hora do acerto. */}
            {manutencao &&
              (manutencao.planos.length > 0 ||
                manutencao.itens.some(
                  (m) =>
                    m.minha &&
                    (m.statusComprovacao === "pendente" ||
                      m.statusComprovacao === "rejeitada"),
                )) && (
                <section className="rounded-2xl border border-line bg-surface p-4">
                  <h2 className="text-sm font-semibold">Revisões do veículo</h2>

                  {manutencao.planos.length > 0 ? (
                    <ul className="mt-3 space-y-1.5">
                      {manutencao.planos.slice(0, 4).map((p) => (
                        <li
                          key={p._id}
                          className="flex items-baseline justify-between gap-3 text-xs"
                        >
                          <span className="min-w-0 truncate text-ink">
                            {p.tipoServico}
                          </span>
                          <span
                            className={`shrink-0 ${
                              p.status === "vencida"
                                ? "font-semibold text-crit"
                                : p.status === "proxima"
                                  ? "font-semibold text-warn"
                                  : "text-muted-ink"
                            }`}
                          >
                            {p.texto}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-muted-ink">
                      Nenhuma revisão programada para este veículo.
                    </p>
                  )}

                  {manutencao.itens
                    .filter(
                      (m) =>
                        m.minha &&
                        (m.statusComprovacao === "pendente" ||
                          m.statusComprovacao === "rejeitada"),
                    )
                    .slice(0, 2)
                    .map((m) => (
                      <p
                        key={m._id}
                        className={`mt-3 rounded-lg px-3 py-2 text-xs ${
                          m.statusComprovacao === "rejeitada"
                            ? "bg-crit-soft text-crit"
                            : "bg-warn-soft text-warn"
                        }`}
                      >
                        <strong className="font-semibold">
                          {m.descricao} ({formatarData(m.dataEm)})
                        </strong>{" "}
                        {m.statusComprovacao === "rejeitada"
                          ? `— comprovante rejeitado: ${m.motivoRejeicao ?? "fale com o gestor"}.`
                          : "— aguardando a empresa conferir a nota."}
                      </p>
                    ))}
                </section>
              )}

            {/* O km/l é o único número que o abastecimento devolve para quem
                abastece. Sem ele a tela de combustível seria só digitação. */}
            {permissoes.podeAbastecer &&
              combustivel &&
              combustivel.itens.length > 0 && (
                <section className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold">Combustível</h2>
                    {combustivel.consumoMedio !== undefined && (
                      <span className="font-mono text-sm font-semibold">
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
                        <span className="shrink-0 font-mono">
                          {a.consumoKmL !== undefined
                            ? `${a.consumoKmL.toLocaleString("pt-BR")} km/l`
                            : formatarMoeda(a.valorTotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

            {/* O trabalho dele, devolvido em números que são dele. Sem isto o
                painel é só cobrança — e o risco nº 1 do projeto é o revendedor
                largar uma ferramenta que só pede. */}
            <section className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">Seu mês</h2>

              {meuResumo === undefined ? (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="h-12 animate-pulse rounded-lg bg-ground" />
                  <div className="h-12 animate-pulse rounded-lg bg-ground" />
                </div>
              ) : !meuResumo || meuResumo.totalRegistrado === 0 ? (
                <p className="mt-2 text-sm text-muted-ink">
                  Assim que você registrar a primeira saída, os seus km
                  aparecem aqui.
                </p>
              ) : (
                <>
                  <dl className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs text-muted-ink">Saídas no mês</dt>
                      <dd className="font-mono text-xl font-semibold">
                        {meuResumo.saidasNoPeriodo}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-ink">Km rodados</dt>
                      <dd className="font-mono text-xl font-semibold">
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
                </>
              )}

              {/* CNH em dia também é informação dele. Antes só aparecia quando
                  já era problema. */}
              {motorista.cnhValidade !== undefined &&
                diasCnh !== null &&
                diasCnh > 60 && (
                  <p className="mt-3 border-t border-line pt-3 text-xs text-muted-ink">
                    Sua CNH está válida até{" "}
                    {formatarData(motorista.cnhValidade)}.
                  </p>
                )}
            </section>

            {/* Documentos do veículo e a própria CNH. Quem para na blitz com
                o CRLV vencido é ele, não o gestor. */}
            {permissoes.podeVerDocumentos && documentos && (
              <MotoristaDocumentos documentos={documentos} />
            )}

            {/* Multas dele. Vem antes da lista de "em breve" porque é
                informação que muda a vida do motorista, não recado do sistema. */}
            {permissoes.podeVerMultas && minhasMultas && (
              <MotoristaMultas token={tokenSessao} multas={minhasMultas} />
            )}

            <AvisoPush token={tokenSessao} />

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
