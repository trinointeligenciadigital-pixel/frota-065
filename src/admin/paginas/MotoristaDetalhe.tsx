import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { avisoComDesfazer } from "@/lib/avisos";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { formatarCpf } from "../../../convex/lib/cpf";
import { exibirTelefone } from "../../ui/mascaras";
import { Botao, Campo, Selecao } from "../../ui/primitives";
import {
  ActionBar,
  ConfirmDialog,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
  AlertaCard,
} from "@/components/patterns";
import { formatarData, formatarDataHora } from "../../ui/datas";
import {
  mensagemErro,
  permissoesEmOrdem,
  rotuloPermissao,
  rotuloTipoMotorista,
} from "../../ui/labels";
import { PinProvisorio } from "../PinProvisorio";
import { SituacaoDaCnh } from "../documentos";

export function MotoristaDetalhe({ papel }: { papel: "admin" | "gestor" }) {
  const { id } = useParams<{ id: string }>();
  const motoristaId = id as Id<"motoristas">;

  const dados = useQuery(api.motoristas.obter, { motoristaId });
  const concessoes = useQuery(api.acessos.porMotorista, { motoristaId });
  const sessoes = useQuery(api.motoristas.sessoesAbertas, { motoristaId });
  const veiculos = useQuery(api.veiculos.listar, {});

  const redefinirPin = useMutation(api.motoristas.redefinirPin);
  const desbloquear = useMutation(api.motoristas.desbloquear);
  const encerrarSessoes = useMutation(api.motoristas.encerrarSessoes);
  const definirAtivo = useMutation(api.motoristas.definirAtivo);
  const conceder = useMutation(api.acessos.conceder);
  const revogar = useMutation(api.acessos.revogar);

  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pinNovo, setPinNovo] = useState<string | null>(null);
  const [pinManual, setPinManual] = useState("");
  const [veiculoParaLiberar, setVeiculoParaLiberar] = useState("");
  const [confirmandoStatus, setConfirmandoStatus] = useState(false);

  async function acao(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  if (dados === undefined) {
    return <LoadingSkeleton variant="pagina" />;
  }

  const m = dados.motorista;
  const agora = Date.now();
  const bloqueado = m.bloqueadoAte !== undefined && m.bloqueadoAte > agora;
  const liberados = (concessoes ?? []).filter((c) => c.ativo);
  const jaLiberados = new Set(liberados.map((c) => c.veiculoId as string));
  const disponiveis = (veiculos ?? []).filter((v) => !jaLiberados.has(v._id));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/motoristas"
            className="text-xs font-medium text-muted-ink hover:text-ink"
          >
            ← Motoristas
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{m.nome}</h1>
            <StatusBadge status={m.tipo === "revendedor" ? "warning" : "info"}>
              {rotuloTipoMotorista[m.tipo]}
            </StatusBadge>
            {!m.ativo && <StatusBadge status="neutral">Inativo</StatusBadge>}
            {bloqueado && <StatusBadge status="critical">Bloqueado</StatusBadge>}
          </div>
          <p className="mt-1 font-mono text-sm text-muted-ink">
            {formatarCpf(m.cpf)}
          </p>
        </div>
        <Link to={`/motoristas/${m._id}/editar`}>
          <Botao variante="secundario">Editar</Botao>
        </Link>
      </div>

      {erro && (
        <AlertaCard severidade="critico">{erro}</AlertaCard>
      )}
      {pinNovo && (
        <div className="space-y-3">
          <PinProvisorio pin={pinNovo} nome={m.nome} telefone={m.telefone} />
          <Botao variante="secundario" onClick={() => setPinNovo(null)}>
            Já anotei, ocultar
          </Botao>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Dados" className="lg:col-span-2">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
            <Dado rotulo="Telefone" valor={exibirTelefone(m.telefone)} />
            <Dado rotulo="E-mail" valor={m.email || "—"} />
            <Dado rotulo="Cidade" valor={m.cidade || "—"} />
            <Dado rotulo="Perfil" valor={dados.perfil?.nome ?? "—"} />
            <Dado rotulo="CNH" valor={m.cnhNumero || "—"} />
            <Dado rotulo="Categoria" valor={m.cnhCategoria || "—"} />
            <Dado
              rotulo="Validade da CNH"
              valor={formatarData(m.cnhValidade)}
            />
          </dl>
          <SituacaoDaCnh motoristaId={m._id} />
          {m.observacoes && (
            <p className="mt-4 rounded-lg bg-chip p-3 text-sm text-ink">
              {m.observacoes}
            </p>
          )}

          {dados.perfil && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="text-xs font-medium text-muted-ink">
                O que o perfil “{dados.perfil.nome}” libera
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {permissoesEmOrdem
                  .filter((chave) => dados.perfil?.[chave])
                  .map((chave) => (
                    <StatusBadge key={chave} status="success">
                      {rotuloPermissao[chave]}
                    </StatusBadge>
                  ))}
              </div>
              <p className="mt-2 text-xs text-muted-ink">
                Vale em todos os veículos liberados abaixo. Mudou de ideia sobre
                o conjunto? Edite o perfil em Perfis — muda para todo mundo nele.
              </p>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Acesso" description={`PIN redefinido em ${formatarDataHora(m.pinRedefinidoEm)}.`}>
          <div className="space-y-2">
            <Campo
              label="Novo PIN (opcional)"
              value={pinManual}
              onChange={(e) =>
                setPinManual(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              placeholder="deixe vazio para sortear"
              hint="6 dígitos, sem repetir todos e sem sequência."
            />
            <Botao
              className="w-full"
              disabled={ocupado}
              onClick={() =>
                acao(async () => {
                  const { pin } = await redefinirPin({
                    motoristaId,
                    pin: pinManual || undefined,
                  });
                  setPinManual("");
                  setPinNovo(pin);
                })
              }
            >
              Redefinir PIN
            </Botao>
          </div>

          {bloqueado && (
            <AlertaCard severidade="critico" compacto className="mt-4">
              <p className="text-xs text-ink">
                Bloqueado por tentativas até {formatarDataHora(m.bloqueadoAte)}.
                Se ele estiver na estrada, desbloqueie agora.
              </p>
              <Botao
                variante="secundario"
                className="mt-2 w-full"
                disabled={ocupado}
                onClick={() => acao(() => desbloquear({ motoristaId }))}
              >
                Desbloquear
              </Botao>
            </AlertaCard>
          )}

          <div className="mt-4 border-t border-line pt-3">
            <h3 className="text-xs font-medium text-muted-ink">Sessões abertas</h3>
            {sessoes === undefined ? (
              <LoadingSkeleton variant="text" count={2} className="mt-2" />
            ) : sessoes.length === 0 ? (
              <p className="mt-1 text-xs text-muted-ink">Nenhuma.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs">
                {sessoes.map((s) => (
                  <li key={s._id} className="flex items-center justify-between gap-2">
                    <span className="font-mono">{s.placa}</span>
                    <span className="flex items-center gap-2 text-muted-ink">
                      até {formatarDataHora(s.expiraEm)}
                      {s.latitude !== undefined && s.longitude !== undefined && (
                        <a
                          href={`https://www.google.com/maps?q=${s.latitude},${s.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-md font-medium text-ink outline-none hover:text-muted-ink focus-visible:ring-2 focus-visible:ring-primary/50"
                        >
                          mapa →
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {sessoes !== undefined && sessoes.length > 0 && (
              <Botao
                variante="secundario"
                className="mt-3 w-full"
                disabled={ocupado}
                onClick={() => acao(() => encerrarSessoes({ motoristaId }))}
              >
                Encerrar sessões
              </Botao>
            )}
            <p className="mt-2 text-legenda text-muted-ink">
              Use ao perder o celular. Redefinir o PIN não derruba a sessão em
              curso — o motorista pode estar no meio de uma viagem.
            </p>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Veículos liberados"
        description="Sem registro aqui, o QR do veículo não abre para ele. Ausência é ausência de acesso."
      >
        {concessoes === undefined ? (
          <LoadingSkeleton variant="row" count={2} className="mt-4" />
        ) : liberados.length === 0 ? (
          <AlertaCard severidade="atencao" compacto className="mt-4">
            Nenhum veículo liberado — este motorista ainda não consegue entrar em
            lugar nenhum.
          </AlertaCard>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {liberados.map((c) => (
              <li
                key={c._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <Link
                    to={`/veiculos/${c.veiculoId}`}
                    className="font-mono font-medium text-ink hover:text-primary"
                  >
                    {c.placa}
                  </Link>
                  <span className="ml-2 text-sm text-muted-ink">{c.descricao}</span>
                  {!c.veiculoAtivo && <StatusBadge status="neutral">Veículo inativo</StatusBadge>}
                  {(c.vigenciaInicio !== undefined ||
                    c.vigenciaFim !== undefined) && (
                    <div className="text-xs text-muted-ink">
                      Vigência: {formatarData(c.vigenciaInicio)} até{" "}
                      {formatarData(c.vigenciaFim)}
                    </div>
                  )}
                </div>
                <Botao
                  variante="perigo"
                  disabled={ocupado}
                  onClick={() => acao(() => revogar({ concessaoId: c._id }))}
                >
                  Revogar
                </Botao>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <div className="min-w-56 flex-1">
            <Selecao
              label="Liberar outro veículo"
              value={veiculoParaLiberar}
              onChange={(e) => setVeiculoParaLiberar(e.target.value)}
            >
              <option value="">Escolha um veículo…</option>
              {disponiveis.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.placa} — {v.marca} {v.modelo}
                </option>
              ))}
            </Selecao>
          </div>
          <Botao
            disabled={ocupado || !veiculoParaLiberar}
            onClick={() =>
              acao(async () => {
                await conceder({
                  motoristaId,
                  veiculoId: veiculoParaLiberar as Id<"veiculos">,
                });
                setVeiculoParaLiberar("");
              })
            }
          >
            Liberar
          </Botao>
        </div>
      </SectionCard>

      {papel === "admin" && (
        <SectionCard>
          <ActionBar align="between">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                {m.ativo ? "Inativar motorista" : "Reativar motorista"}
              </h2>
              <p className="text-xs text-muted-ink">
                {m.ativo
                  ? "Corta o acesso agora e encerra as sessões abertas. O histórico fica."
                  : "Devolve o acesso conforme os veículos liberados."}
              </p>
            </div>
            <Botao
              variante={m.ativo ? "perigo" : "secundario"}
              disabled={ocupado}
              onClick={() =>
                m.ativo
                  ? setConfirmandoStatus(true)
                  : acao(() =>
                      definirAtivo({ motoristaId, ativo: true }).then(() =>
                        avisoComDesfazer("Motorista reativado.", () =>
                          definirAtivo({ motoristaId, ativo: false }),
                        ),
                      ),
                    )
              }
            >
              {m.ativo ? "Inativar" : "Reativar"}
            </Botao>
          </ActionBar>

          <ConfirmDialog
            aberto={confirmandoStatus}
            aoMudar={setConfirmandoStatus}
            titulo={`Inativar ${m.nome}?`}
            descricao="O acesso é cortado agora e as sessões abertas são encerradas, mas o histórico continua disponível e o motorista pode ser reativado depois."
            textoConfirmar="Inativar"
            destrutivo
            ocupado={ocupado}
            aoConfirmar={() => {
              setConfirmandoStatus(false);
              void acao(() =>
                definirAtivo({ motoristaId, ativo: false }).then(() =>
                  avisoComDesfazer("Motorista inativado.", () =>
                    definirAtivo({ motoristaId, ativo: true }),
                  ),
                ),
              );
            }}
          />
        </SectionCard>
      )}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-ink">{rotulo}</dt>
      <dd className="text-ink">{valor}</dd>
    </div>
  );
}
