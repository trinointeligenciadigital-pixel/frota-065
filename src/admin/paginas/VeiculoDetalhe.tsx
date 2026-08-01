import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { QRCodeImg } from "../../ui/QRCode";
import { formatarDataHora } from "../../ui/datas";
import {
  corStatusVeiculo,
  mensagemErro,
  rotuloCombustivel,
  rotuloStatusMovimentacao,
  rotuloStatusVeiculo,
  rotuloTipoUso,
  rotuloTipoVeiculo,
} from "../../ui/labels";

export function VeiculoDetalhe({ papel }: { papel: "admin" | "gestor" }) {
  const { id } = useParams<{ id: string }>();
  const veiculoId = id as Id<"veiculos">;
  const veiculo = useQuery(api.veiculos.obter, { veiculoId });
  const rotacionar = useMutation(api.veiculos.rotacionarToken);
  const definirAtivo = useMutation(api.veiculos.definirAtivo);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  if (veiculo === undefined) {
    return <p className="text-sm text-muted">Carregando…</p>;
  }

  const linkAcesso = `${window.location.origin}/v/${veiculo.tokenAcesso}`;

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/veiculos"
            className="text-xs font-medium text-muted hover:text-ink"
          >
            ← Veículos
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-mono text-3xl font-semibold tracking-wider">
              {veiculo.placa}
            </h1>
            <Selo cor={veiculo.ativo ? corStatusVeiculo(veiculo.status) : "cinza"}>
              {veiculo.ativo ? rotuloStatusVeiculo[veiculo.status] : "Inativo"}
            </Selo>
          </div>
          <p className="mt-1 text-sm text-muted">
            {veiculo.marca} {veiculo.modelo} · {veiculo.ano}
          </p>
        </div>
        <Link to={`/veiculos/${veiculo._id}/editar`}>
          <Botao variante="secundario">Editar</Botao>
        </Link>
      </div>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao className="p-5 lg:col-span-2">
          <h2 className="text-sm font-medium text-ink">Dados</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Dado rotulo="Tipo" valor={rotuloTipoVeiculo[veiculo.tipo]} />
            <Dado
              rotulo="Combustível"
              valor={rotuloCombustivel[veiculo.combustivel]}
            />
            <Dado
              rotulo="Hodômetro"
              valor={`${veiculo.hodometroAtual.toLocaleString("pt-BR")} km`}
            />
            <Dado rotulo="Cor" valor={veiculo.cor || "—"} />
            <Dado rotulo="RENAVAM" valor={veiculo.renavam || "—"} />
            <Dado rotulo="Chassi" valor={veiculo.chassi || "—"} />
            <Dado rotulo="Cidade base" valor={veiculo.cidadeBase || "—"} />
          </dl>
          {veiculo.observacoes && (
            <p className="mt-4 rounded-lg bg-chip p-3 text-sm text-ink">
              {veiculo.observacoes}
            </p>
          )}
        </Cartao>

        <Cartao className="flex flex-col items-center gap-3 p-5">
          <h2 className="self-start text-sm font-medium text-ink">
            QR de acesso
          </h2>
          <div className="rounded-lg bg-white p-3">
            <QRCodeImg texto={linkAcesso} tamanho={180} />
          </div>
          <p className="break-all text-center font-mono text-[11px] text-muted">
            {linkAcesso}
          </p>
          <Botao
            variante="secundario"
            className="w-full"
            disabled={ocupado}
            onClick={() =>
              acao(() => rotacionar({ veiculoId: veiculo._id }))
            }
          >
            Rotacionar QR
          </Botao>
          <p className="text-center text-[11px] text-muted">
            Rotacionar invalida o adesivo antigo.
          </p>
        </Cartao>
      </div>

      <HistoricoMovimentacoes veiculoId={veiculo._id} />

      {papel === "admin" && (
        <AjusteHodometro
          veiculoId={veiculo._id}
          hodometroAtual={veiculo.hodometroAtual}
        />
      )}

      <QuemAcessa veiculoId={veiculo._id} />

      {papel === "admin" && (
        <Cartao className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-medium text-ink">
              {veiculo.ativo ? "Inativar veículo" : "Reativar veículo"}
            </h2>
            <p className="text-xs text-muted">
              {veiculo.ativo
                ? "Remove o veículo da operação sem apagar o histórico."
                : "Devolve o veículo à operação."}
            </p>
          </div>
          <Botao
            variante={veiculo.ativo ? "perigo" : "secundario"}
            disabled={ocupado}
            onClick={() =>
              acao(() =>
                definirAtivo({ veiculoId: veiculo._id, ativo: !veiculo.ativo }),
              )
            }
          >
            {veiculo.ativo ? "Inativar" : "Reativar"}
          </Botao>
        </Cartao>
      )}
    </div>
  );
}

function HistoricoMovimentacoes({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const historico = useQuery(api.movimentacoes.porVeiculo, { veiculoId });

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-medium text-ink">Últimas movimentações</h2>
      {historico === undefined ? (
        <p className="mt-2 text-sm text-muted">Carregando…</p>
      ) : historico.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Nenhuma saída registrada neste veículo.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {historico.map((m) => (
            <li key={m._id} className="flex flex-wrap gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-ink">{m.destino}</span>
                  <Selo
                    cor={
                      m.status === "aberta"
                        ? "azul"
                        : m.status === "encerrada_pelo_admin"
                          ? "vermelho"
                          : "verde"
                    }
                  >
                    {rotuloStatusMovimentacao[m.status]}
                  </Selo>
                </div>
                <div className="text-xs text-muted">
                  {m.motoristaNome} · {rotuloTipoUso[m.tipoUso]} ·{" "}
                  {formatarDataHora(m.iniciadaEm)}
                </div>
              </div>
              <div className="text-right text-xs text-muted">
                {m.kmPercorridos !== undefined
                  ? `${m.kmPercorridos.toLocaleString("pt-BR")} km`
                  : "em curso"}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

// Regra 6 — a porta de saída para o erro de digitação. Sem ela, um hodômetro
// lançado alto demais rejeita todo lançamento seguinte e trava o veículo.
function AjusteHodometro({
  veiculoId,
  hodometroAtual,
}: {
  veiculoId: Id<"veiculos">;
  hodometroAtual: number;
}) {
  const ajustar = useMutation(api.movimentacoes.ajustarHodometro);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(String(hodometroAtual));
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-ink">Ajustar hodômetro</h2>
          <p className="text-xs text-muted">
            Atual: {hodometroAtual.toLocaleString("pt-BR")} km. Use em erro de
            digitação, painel trocado ou hodômetro substituído.
          </p>
        </div>
        <Botao variante="secundario" onClick={() => setAberto((v) => !v)}>
          {aberto ? "Cancelar" : "Ajustar"}
        </Botao>
      </div>

      {ok && !aberto && (
        <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">
          Hodômetro ajustado e registrado no log.
        </p>
      )}

      {aberto && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              label="Novo hodômetro (km)"
              value={valor}
              onChange={(e) => setValor(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
            />
            <Campo
              label="Motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Erro de digitação na saída de ontem"
            />
          </div>
          {erro && <p className="text-sm text-crit">{erro}</p>}
          <Botao
            disabled={ocupado || !valor || motivo.trim().length < 5}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await ajustar({
                  veiculoId,
                  hodometroAtual: Number(valor),
                  motivo,
                });
                setOk(true);
                setAberto(false);
                setMotivo("");
              } catch (err) {
                setErro(mensagemErro(err));
              } finally {
                setOcupado(false);
              }
            }}
          >
            Salvar ajuste
          </Botao>
        </div>
      )}
    </Cartao>
  );
}

// Quem consegue abrir o QR deste veículo. A liberação em si se faz na tela do
// motorista; aqui é a visão inversa, que é a que se procura quando a pergunta é
// "quem podia estar com este carro".
function QuemAcessa({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const acessos = useQuery(api.acessos.porVeiculo, { veiculoId });
  const liberados = (acessos ?? []).filter((a) => a.ativo);

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-medium text-ink">Quem tem acesso</h2>
      {acessos === undefined ? (
        <p className="mt-2 text-sm text-muted">Carregando…</p>
      ) : liberados.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Ninguém liberado. Libere pelo cadastro do motorista.
        </p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {liberados.map((a) => (
            <li key={a._id}>
              <Link
                to={`/motoristas/${a.motoristaId}`}
                className="inline-flex items-center gap-2 rounded-full bg-chip px-3 py-1 text-sm text-chip-ink transition hover:bg-ground"
              >
                {a.nome}
                {!a.motoristaAtivo && (
                  <span className="text-xs text-crit">inativo</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{rotulo}</dt>
      <dd className="text-ink">{valor}</dd>
    </div>
  );
}
