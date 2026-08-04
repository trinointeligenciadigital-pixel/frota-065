import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { QRCodeImg } from "../../ui/QRCode";
import { formatarData, formatarDataHora } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";
import {
  corSituacaoPlano,
  corStatusVeiculo,
  mensagemErro,
  rotuloCombustivel,
  rotuloGravidade,
  rotuloResponsavel,
  rotuloSituacaoPlano,
  rotuloStatusMovimentacao,
  rotuloStatusVeiculo,
  rotuloTipoChecklist,
  rotuloTipoManutencao,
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
    return <p className="text-sm text-muted-ink">Carregando…</p>;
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
            className="text-xs font-medium text-muted-ink hover:text-ink"
          >
            ← Veículos
          </Link>
          <div className="mt-1 flex items-center gap-3">
            {/* Token Plate exato (DESIGN.md §3): mono, 600, 1,5rem, tracking 0,05em. */}
            <h1 className="font-mono text-2xl font-semibold tracking-[0.05em]">
              {veiculo.placa}
            </h1>
            <Selo cor={veiculo.ativo ? corStatusVeiculo(veiculo.status) : "cinza"}>
              {veiculo.ativo ? rotuloStatusVeiculo[veiculo.status] : "Inativo"}
            </Selo>
          </div>
          <p className="mt-1 text-sm text-muted-ink">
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
          {veiculo.fotoUrl && (
            <img
              src={veiculo.fotoUrl}
              alt={`Veículo de placa ${veiculo.placa}`}
              className="mb-4 max-h-56 w-full rounded-lg object-cover"
            />
          )}
          <h2 className="text-sm font-semibold text-ink">Dados</h2>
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
          <h2 className="self-start text-sm font-semibold text-ink">
            QR de acesso
          </h2>
          <div className="rounded-lg bg-white p-3">
            <QRCodeImg texto={linkAcesso} tamanho={180} />
          </div>
          <p className="break-all text-center font-mono text-[11px] text-muted-ink">
            {linkAcesso}
          </p>
          {/* A etiqueta impressa é o que vai para o para-brisa. Sai daqui com
              a marca da empresa e a placa, para ninguém colar o adesivo no
              carro errado. */}
          <Link to={`/veiculos/${veiculo._id}/qr`} className="w-full">
            <Botao className="w-full">Imprimir etiqueta</Botao>
          </Link>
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
          <p className="text-center text-[11px] text-muted-ink">
            Rotacionar invalida o adesivo antigo.
          </p>
        </Cartao>
      </div>

      <HistoricoMovimentacoes veiculoId={veiculo._id} />

      <Combustivel veiculoId={veiculo._id} />

      <Manutencao veiculoId={veiculo._id} />

      <AvariasDoVeiculo veiculoId={veiculo._id} />

      <ChecklistsDoVeiculo veiculoId={veiculo._id} />

      {veiculo.ativo && (
        <ParadaDeManutencao
          veiculoId={veiculo._id}
          status={veiculo.status}
        />
      )}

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
            <h2 className="text-sm font-semibold text-ink">
              {veiculo.ativo ? "Inativar veículo" : "Reativar veículo"}
            </h2>
            <p className="text-xs text-muted-ink">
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
      <h2 className="text-sm font-semibold text-ink">Últimas movimentações</h2>
      {historico === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : historico.length === 0 ? (
        <p className="mt-2 text-sm text-muted-ink">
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
                <div className="text-xs text-muted-ink">
                  {m.motoristaNome} · {rotuloTipoUso[m.tipoUso]} ·{" "}
                  {formatarDataHora(m.iniciadaEm)}
                </div>
              </div>
              <div className="text-right text-xs text-muted-ink">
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

// Consumo deste veículo. Aqui a pergunta é de manutenção, não de custo: km/l
// que despenca é sintoma mecânico antes de ser conta alta — e o número só
// existe entre dois tanques cheios.
function Combustivel({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const dados = useQuery(api.abastecimentos.porVeiculo, {
    veiculoId,
    limite: 10,
  });

  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Combustível</h2>
        {dados && dados.consumoMedio !== undefined && (
          <span className="font-mono text-sm text-ink">
            média {dados.consumoMedio.toLocaleString("pt-BR")} km/l
            {dados.custoPorKmMedio !== undefined && (
              <span className="text-muted-ink">
                {" "}
                · {formatarMoeda(Math.round(dados.custoPorKmMedio))} por km
              </span>
            )}
          </span>
        )}
      </div>

      {dados === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : dados.itens.length === 0 ? (
        <p className="mt-2 text-sm text-muted-ink">
          Nenhum abastecimento registrado neste veículo.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {dados.itens.map((a) => (
            <li key={a._id} className="flex flex-wrap gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-ink">
                    {a.litros.toLocaleString("pt-BR")} L ·{" "}
                    {formatarMoeda(a.valorTotal)}
                  </span>
                  {!a.tanqueCheio && <Selo>Parcial</Selo>}
                </div>
                <div className="text-xs text-muted-ink">
                  {formatarData(a.dataEm)} · {a.motoristaNome} ·{" "}
                  {a.hodometro.toLocaleString("pt-BR")} km · por conta{" "}
                  {rotuloResponsavel[a.responsavelFinanceiro]?.toLowerCase()}
                </div>
              </div>
              <div className="text-right font-mono text-xs text-muted-ink">
                {a.consumoKmL !== undefined
                  ? `${a.consumoKmL.toLocaleString("pt-BR")} km/l`
                  : "sem medida"}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

// Revisões e serviços deste veículo. A pergunta aqui é a do pátio: este carro
// está em dia para rodar? — e ela se responde pelo plano, não pela última nota.
function Manutencao({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const [agora] = useState(() => Date.now());
  const planos = useQuery(api.manutencoes.planosDoVeiculo, {
    veiculoId,
    agora,
  });
  const servicos = useQuery(api.manutencoes.porVeiculo, {
    veiculoId,
    limite: 8,
  });

  const ativos = (planos ?? []).filter((p) => p.ativo);

  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Manutenção</h2>
        <Link
          to="/manutencao"
          className="text-xs font-medium text-primary hover:text-primary-hover"
        >
          Ver manutenção →
        </Link>
      </div>

      {planos === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : ativos.length === 0 ? (
        <p className="mt-2 text-sm text-muted-ink">
          Nenhum plano preventivo para este veículo.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {ativos.map((p) => (
            <li
              key={p._id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <span className="text-ink">{p.tipoServico}</span>
                <Selo cor={corSituacaoPlano(p.status)}>
                  {rotuloSituacaoPlano[p.status] ?? p.status}
                </Selo>
              </span>
              <span className="text-xs text-muted-ink">
                {p.texto}
                {p.proximaEmKm !== undefined && (
                  <> · alvo {p.proximaEmKm.toLocaleString("pt-BR")} km</>
                )}
                {p.proximaEmData !== undefined && (
                  <> · até {formatarData(p.proximaEmData)}</>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {servicos && servicos.itens.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {servicos.itens.map((m) => (
            <li key={m._id} className="flex flex-wrap gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-ink">{m.descricao}</span>
                  <Selo cor={m.tipo === "preventiva" ? "azul" : "amarelo"}>
                    {rotuloTipoManutencao[m.tipo]}
                  </Selo>
                  {m.statusComprovacao === "pendente" && (
                    <Selo cor="amarelo">Aguardando comprovante</Selo>
                  )}
                </div>
                <div className="text-xs text-muted-ink">
                  {formatarData(m.dataEm)} ·{" "}
                  {m.hodometro.toLocaleString("pt-BR")} km
                  {m.oficina ? ` · ${m.oficina}` : ""} · por conta{" "}
                  {rotuloResponsavel[m.responsavelFinanceiro]?.toLowerCase()}
                </div>
              </div>
              <div className="text-right font-mono text-xs text-muted-ink">
                {m.valor !== undefined ? formatarMoeda(m.valor) : "—"}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

// Avarias comunicadas pelo motorista — o "aconteceu agora", separado do
// checklist de rotina. Fica só leitura aqui; a baixa acontece na lista geral,
// onde dá para ver todos os veículos de uma vez.
function AvariasDoVeiculo({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const avarias = useQuery(api.avarias.porVeiculo, { veiculoId, limite: 5 });
  const abertas = (avarias ?? []).filter((a) => a.status === "aberta");

  if (avarias !== undefined && avarias.length === 0) return null;

  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Avarias comunicadas</h2>
        <Link
          to="/avarias"
          className="text-xs font-medium text-primary hover:text-primary-hover"
        >
          Ver todas →
        </Link>
      </div>

      {avarias === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {avarias.map((a) => (
            <li key={a._id} className="flex flex-wrap gap-3 py-2.5 text-sm">
              {a.fotoUrl && (
                <img
                  src={a.fotoUrl}
                  alt="Foto da avaria"
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-ink">{a.descricao}</span>
                  <Selo
                    cor={
                      a.gravidade === "critica"
                        ? "vermelho"
                        : a.gravidade === "media"
                          ? "amarelo"
                          : "cinza"
                    }
                  >
                    {rotuloGravidade[a.gravidade] ?? a.gravidade}
                  </Selo>
                  {a.status === "aberta" && <Selo cor="amarelo">Aberta</Selo>}
                </div>
                <div className="text-xs text-muted-ink">
                  {a.motoristaNome} · {formatarData(a.registradoEm)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {abertas.length === 0 && avarias && avarias.length > 0 && (
        <p className="mt-2 text-xs text-muted-ink">
          Nenhuma em aberto no momento.
        </p>
      )}
    </Cartao>
  );
}

// Checklists de saída/retorno/entrega/devolução. Antes desta tela, só o
// checklist de comodato tinha onde aparecer (no contrato) — o de uso comum, e
// a avaria que o motorista marcava nele, ficava só no banco.
function ChecklistsDoVeiculo({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const checklists = useQuery(api.checklists.porVeiculo, {
    veiculoId,
    limite: 5,
  });

  if (checklists !== undefined && checklists.length === 0) return null;

  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-semibold text-ink">Últimos checklists</h2>

      {checklists === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {checklists.map((c) => {
            const itensComAvaria = c.itens.filter((i) => i.situacao !== "ok");
            return (
              <li key={c._id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Selo>{rotuloTipoChecklist[c.tipo] ?? c.tipo}</Selo>
                  <span className="text-ink">
                    {c.hodometro.toLocaleString("pt-BR")} km
                  </span>
                  {c.avarias > 0 && (
                    <Selo cor="vermelho">
                      {c.avarias} item{c.avarias === 1 ? "" : "ns"} marcado
                      {c.avarias === 1 ? "" : "s"}
                    </Selo>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-muted-ink">
                  {c.motoristaNome} · {formatarDataHora(c.registradoEm)}
                  {c.fotos.length > 0 &&
                    ` · ${c.fotos.length} foto${c.fotos.length === 1 ? "" : "s"}`}
                </div>
                {itensComAvaria.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5 rounded-lg bg-crit-soft p-2 text-xs text-crit">
                    {itensComAvaria.map((i) => (
                      <li key={i.chave}>
                        {i.chave}
                        {i.gravidade ? ` (${i.gravidade})` : ""}
                        {i.observacao ? ` — ${i.observacao}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Cartao>
  );
}

// O veículo parado na oficina. Sem esta porta, o status "manutencao" era
// inalcançável: `movimentacoes.abrir` e `comodatos.abrir` já o recusavam, mas
// nada no sistema o gravava — e o carro sem freio continuava liberado para sair.
function ParadaDeManutencao({
  veiculoId,
  status,
}: {
  veiculoId: Id<"veiculos">;
  status: string;
}) {
  const parar = useMutation(api.manutencoes.pararVeiculo);
  const liberar = useMutation(api.manutencoes.liberarVeiculo);
  const [motivo, setMotivo] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const parado = status === "manutencao";

  async function executar(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
      setAbrindo(false);
      setMotivo("");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao className={`p-5 ${parado ? "border-warn/40 bg-warn-soft/30" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            {parado ? "Veículo parado para manutenção" : "Parar para manutenção"}
          </h2>
          <p className="text-xs text-muted-ink">
            {parado
              ? "Enquanto estiver parado, ninguém abre saída nem recebe este veículo em comodato."
              : "Bloqueia saída e entrega em comodato até você liberar. Use quando o carro ficar na oficina."}
          </p>
        </div>
        {parado ? (
          <Botao
            disabled={ocupado}
            onClick={() => executar(() => liberar({ veiculoId }))}
          >
            Liberar da oficina
          </Botao>
        ) : (
          <Botao variante="secundario" onClick={() => setAbrindo((v) => !v)}>
            {abrindo ? "Cancelar" : "Parar veículo"}
          </Botao>
        )}
      </div>

      {erro && <p className="mt-3 text-sm text-crit">{erro}</p>}

      {abrindo && !parado && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Campo
            label="O que o veículo tem"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Embreagem patinando, foi para a oficina"
          />
          <Botao
            variante="perigo"
            disabled={ocupado || motivo.trim().length < 5}
            onClick={() => executar(() => parar({ veiculoId, motivo }))}
          >
            Marcar como parado
          </Botao>
        </div>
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
          <h2 className="text-sm font-semibold text-ink">Ajustar hodômetro</h2>
          <p className="text-xs text-muted-ink">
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
      <h2 className="text-sm font-semibold text-ink">Quem tem acesso</h2>
      {acessos === undefined ? (
        <div className="mt-2 space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : liberados.length === 0 ? (
        <p className="mt-2 text-sm text-muted-ink">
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
      <dt className="text-xs text-muted-ink">{rotulo}</dt>
      <dd className="text-ink">{valor}</dd>
    </div>
  );
}
