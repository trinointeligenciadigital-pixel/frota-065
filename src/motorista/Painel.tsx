import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatarData, formatarDataHora } from "../ui/datas";
import {
  permissoesEmOrdem,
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
]);

type Tela = "painel" | "saida" | "retorno" | "checklist";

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
  const aberta = useQuery(api.movimentacoes.minhaAberta, { token: tokenSessao });
  const [tela, setTela] = useState<Tela>("painel");
  const [aviso, setAviso] = useState<string | null>(null);

  const { motorista, veiculo, permissoes } = sessao;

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
          {tela === "painel" ? (
            <button
              onClick={encerrarSessao}
              className="shrink-0 rounded-lg border border-rail-line px-3 py-2 text-sm font-medium text-rail-muted transition hover:text-rail-ink"
            >
              Sair
            </button>
          ) : (
            <button
              onClick={() => setTela("painel")}
              className="shrink-0 rounded-lg border border-rail-line px-3 py-2 text-sm font-medium text-rail-muted"
            >
              Voltar
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-5 py-5">
        {tela !== "painel" && (
          <h1 className="text-lg font-semibold">{tituloTela}</h1>
        )}

        {tela === "saida" && (
          <MotoristaSaida
            token={tokenSessao}
            hodometroAtual={veiculo.hodometroAtual}
            aoConcluir={() => voltar("Saída registrada. Boa viagem.")}
            aoCancelar={() => setTela("painel")}
          />
        )}

        {tela === "retorno" && aberta && (
          <MotoristaRetorno
            token={tokenSessao}
            hodometroSaida={aberta.hodometroSaida}
            hodometroAtual={veiculo.hodometroAtual}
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
            aoConcluir={(avarias) =>
              voltar(
                avarias > 0
                  ? `Checklist registrado com ${avarias} item${avarias === 1 ? "" : "s"} para o gestor ver.`
                  : "Checklist registrado.",
              )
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
              <div className="text-sm text-muted">Olá,</div>
              <div className="text-lg font-semibold">{motorista.nome}</div>
              <div className="mt-1 text-xs text-muted">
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
              <section className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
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
                <dl className="mt-3 space-y-1 text-xs text-muted">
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
                  <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
                    Esta saída foi aberta por outro motorista. Só o admin pode
                    encerrá-la.
                  </p>
                ) : permissoes.podeFinalizarRetorno ? (
                  <button
                    onClick={() => setTela("retorno")}
                    className="mt-4 w-full rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary"
                  >
                    Finalizar retorno
                  </button>
                ) : (
                  <p className="mt-3 text-xs text-muted">
                    Você não tem permissão para finalizar retorno neste veículo.
                  </p>
                )}
              </section>
            ) : (
              <section className="space-y-2">
                {permissoes.podeIniciarSaida || permissoes.podeAbrirViagem ? (
                  <button
                    onClick={() => setTela("saida")}
                    className="w-full rounded-xl bg-primary px-4 py-4 text-base font-semibold text-on-primary"
                  >
                    Iniciar saída
                  </button>
                ) : (
                  <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
                    Você não tem permissão para abrir saída neste veículo.
                  </div>
                )}
              </section>
            )}

            {permissoes.podePreencherChecklist && (
              <button
                onClick={() => setTela("checklist")}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-ink"
              >
                Preencher checklist {aberta ? "de retorno" : "de saída"}
              </button>
            )}

            <section className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="text-sm font-semibold">Veículo</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">Hodômetro</dt>
                  <dd className="font-medium">
                    {veiculo.hodometroAtual.toLocaleString("pt-BR")} km
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Combustível</dt>
                  <dd className="font-medium">
                    {rotuloCombustivel[veiculo.combustivel] ??
                      veiculo.combustivel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Situação</dt>
                  <dd className="font-medium">
                    {rotuloStatusVeiculo[veiculo.status] ?? veiculo.status}
                  </dd>
                </div>
              </dl>
            </section>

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
                      <span className="shrink-0 text-xs text-muted">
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
