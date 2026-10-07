import { rolarAoTopo } from "@/lib/movimento";
import { Button, buttonVariants } from "@/components/ui/button";
import { useId, useState } from "react";
import { useAgora } from "@/lib/agora";
import { useMutation, useQuery } from "convex/react";
import { Link, useLocation } from "react-router-dom";
import { CalendarClock, ExternalLink, Plus, Wrench } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao, Selo } from "../../ui/primitives";
import {
  PageHeader,
  ActionBar,
  SectionHeader,
  StatsCard,
  EmptyState,
  LoadingSkeleton,
  AlertaCard,
} from "@/components/patterns";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  formatarData,
  inputParaTimestamp,
  timestampParaInput,
} from "../../ui/datas";
import {
  centavosParaTexto,
  digitosParaCentavos,
  formatarMoeda,
} from "../../ui/moeda";
import {
  corSituacaoPlano,
  mensagemErro,
  responsaveisFinanceiros,
  rotuloResponsavel,
  rotuloQuemPagou,
  rotuloSituacaoPlano,
  rotuloStatusComprovacao,
  rotuloTipoManutencao,
  servicosPreventivosSugeridos,
  tiposManutencao,
} from "../../ui/labels";
import { EnvioArquivo } from "../EnvioArquivo";

type Responsavel = (typeof responsaveisFinanceiros)[number];
type TipoManutencao = (typeof tiposManutencao)[number]["valor"];

// Manutenção — a tela responde duas perguntas, nesta ordem:
//
// 1. O que está para vencer? (planos preventivos, o mais urgente em cima)
// 2. O que foi feito, quanto custou e quem paga? (serviços registrados)
//
// A primeira vem antes porque é a única que evita gasto. A segunda só registra
// gasto que já aconteceu.
export function Manutencao({ papel }: { papel: "admin" | "gestor" }) {
  // O relógio é lido uma vez, no cliente: a query não lê relógio, e a situação
  // do plano é derivada de `agora` + hodômetro.
  const agora = useAgora();
  const dados = useQuery(api.manutencoes.listar, { limite: 60 });
  const planos = useQuery(api.manutencoes.planos, { agora });

  const [novoPlano, setNovoPlano] = useState(false);
  // Guardado como objeto para que "Registrar serviço" na linha do plano já
  // abra o formulário com veículo e plano preenchidos — é o caminho que o
  // gestor percorre depois de olhar a lista de vencimentos.
  type ServicoInicial = {
    veiculoId?: Id<"veiculos">;
    planoId?: Id<"planosPreventivos">;
    tipoServico?: string;
  };
  // A Fila do dia do Painel leva até aqui já com o veículo e o plano da
  // revisão vencida: o gestor chega no formulário, não numa lista onde precisa
  // reencontrar o carro. Vem pelo estado da navegação, não pela URL.
  const location = useLocation();
  const [novoServico, setNovoServico] = useState<ServicoInicial | null>(
    () =>
      (location.state as { registrarServico?: ServicoInicial } | null)
        ?.registrarServico ?? null,
  );

  const vencidas = (planos ?? []).filter((p) => p.status === "vencida").length;

  // Seleção em lote — só faz sentido pra aprovar (rejeitar exige motivo por
  // item, não dá pra fazer em massa sem virar recusa vazia).
  const [selecionados, setSelecionados] = useState<Set<Id<"manutencoes">>>(
    () => new Set(),
  );
  // Notas que o gestor abriu nesta sessão. "Comprovar" e a seleção em lote só
  // liberam depois disso: aprovar é dizer "conferi a nota", e a nota tem de
  // estar na tela para ser conferida.
  const [notasVistas, setNotasVistas] = useState<Set<Id<"manutencoes">>>(
    () => new Set(),
  );
  const aprovarLote = useMutation(api.manutencoes.aprovarComprovacao);
  const [aprovandoLote, setAprovandoLote] = useState(false);
  const [erroLote, setErroLote] = useState<string | null>(null);

  function alternarSelecao(id: Id<"manutencoes">) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  async function aprovarSelecionados() {
    setErroLote(null);
    setAprovandoLote(true);
    try {
      const resultados = await Promise.allSettled(
        [...selecionados].map((manutencaoId) =>
          aprovarLote({ manutencaoId }),
        ),
      );
      const falhas = resultados.filter((r) => r.status === "rejected");
      if (falhas.length > 0) {
        setErroLote(
          `${falhas.length} de ${resultados.length} não foram aprovadas. Confira a lista e tente de novo.`,
        );
      }
      setSelecionados(new Set());
    } finally {
      setAprovandoLote(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Manutenção"
        description="A preventiva vence por km ou por tempo — o que vier primeiro. O corretivo só registra o que já custou."
      />

      <ActionBar>
        <Botao
          variante="secundario"
          onClick={() => {
            setNovoPlano((v) => !v);
            setNovoServico(null);
          }}
        >
          {!novoPlano && <Plus data-icon="inline-start" />}
          {novoPlano ? "Cancelar" : "Plano preventivo"}
        </Botao>
        <Botao
          onClick={() => {
            setNovoServico(novoServico ? null : {});
            setNovoPlano(false);
          }}
        >
          {!novoServico && <Wrench data-icon="inline-start" />}
          {novoServico ? "Cancelar" : "Registrar serviço"}
        </Botao>
      </ActionBar>

      {novoPlano && <NovoPlano aoTerminar={() => setNovoPlano(false)} />}

      {novoServico && (
        <NovoServico
          inicial={novoServico}
          aoTerminar={() => setNovoServico(null)}
        />
      )}

      {dados && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatsCard
            label="Manutenção da empresa"
            value={formatarMoeda(dados.totais.empresa)}
            hint="nos últimos 60 lançamentos"
          />
          <StatsCard
            label="Por conta do comodatário"
            value={formatarMoeda(dados.totais.comodatario)}
            hint="não entra no custo da empresa"
          />
          <StatsCard
            label="Aguardando comprovante"
            value={String(dados.pendentesDeComprovacao)}
            hint={
              dados.valorPendente > 0
                ? `${formatarMoeda(dados.valorPendente)} sem nota conferida`
                : "serviço de terceiro no ativo da empresa"
            }
          />
          <StatsCard
            label="Revisões vencidas"
            value={planos === undefined ? undefined : String(vencidas)}
            hint={
              vencidas > 0
                ? "rodando fora do intervalo do fabricante"
                : "nenhum plano fora do prazo"
            }
          />
        </div>
      )}

      {/* ── Planos preventivos ───────────────────────────────────────── */}
      <section className="space-y-2">
        <SectionHeader
          title="Revisões preventivas"
          action={
            planos && planos.length > 0 ? (
              <span className="text-xs text-muted-ink">
                {planos.length} plano{planos.length === 1 ? "" : "s"} ativo
                {planos.length === 1 ? "" : "s"}
              </span>
            ) : undefined
          }
        />

        {planos === undefined ? (
          <LoadingSkeleton variant="block" />
        ) : planos.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Nenhum plano preventivo."
            description="Sem plano, a revisão só é lembrada quando o barulho começa — e aí já é corretiva."
            action={
              <Button
                onClick={() => {
                  setNovoPlano(true);
                  setNovoServico(null);
                  rolarAoTopo();
                }}
              >
                <Plus data-icon="inline-start" />
                Criar plano
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {planos.map((p) => (
              <LinhaPlano
                key={p._id}
                plano={p}
                aoRegistrarServico={() =>
                  setNovoServico({
                    veiculoId: p.veiculoId,
                    planoId: p._id,
                    tipoServico: p.tipoServico,
                  })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Serviços registrados ─────────────────────────────────────── */}
      <section className="space-y-2">
        <SectionHeader
          title="Serviços registrados"
          action={
            selecionados.size > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-ink">
                  {selecionados.size} selecionada
                  {selecionados.size === 1 ? "" : "s"}
                </span>
                <Botao
                  variante="secundario"
                  className="px-2.5 py-1 text-xs"
                  disabled={aprovandoLote}
                  onClick={() => void aprovarSelecionados()}
                >
                  {aprovandoLote ? "Aprovando…" : "Aprovar selecionadas"}
                </Botao>
                <Botao
                  variante="fantasma"
                  className="px-2.5 py-1 text-xs"
                  onClick={() => setSelecionados(new Set())}
                >
                  Limpar
                </Botao>
              </div>
            ) : undefined
          }
        />
        {erroLote && <p className="text-sm text-crit">{erroLote}</p>}

        {dados === undefined ? (
          <LoadingSkeleton variant="block" count={3} />
        ) : dados.itens.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="Nenhuma manutenção registrada ainda."
            description="Os serviços lançados pelo motorista ou pelo gestor aparecem aqui, com a nota para conferência."
            action={
              <Button
                onClick={() => {
                  setNovoServico({});
                  setNovoPlano(false);
                  rolarAoTopo();
                }}
              >
                <Plus data-icon="inline-start" />
                Registrar serviço
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {dados.itens.map((m) => (
              <LinhaManutencao
                key={m._id}
                item={m}
                papel={papel}
                selecionada={selecionados.has(m._id)}
                aoAlternarSelecao={() => alternarSelecao(m._id)}
                notaVista={notasVistas.has(m._id)}
                aoVerNota={() =>
                  setNotasVistas((atual) => new Set(atual).add(m._id))
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

type Plano = {
  _id: Id<"planosPreventivos">;
  veiculoId: Id<"veiculos">;
  placa: string;
  tipoServico: string;
  intervaloKm?: number;
  intervaloDias?: number;
  proximaEmKm?: number;
  proximaEmData?: number;
  ultimaEmKm?: number;
  ultimaEmData?: number;
  hodometroAtual: number;
  status: string;
  texto: string;
  responsavelFinanceiro: string;
};

function LinhaPlano({
  plano,
  aoRegistrarServico,
}: {
  plano: Plano;
  aoRegistrarServico: () => void;
}) {
  const [editando, setEditando] = useState(false);

  return (
    <Cartao className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${plano.veiculoId}`}
              className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
            >
              {plano.placa}
            </Link>
            <span className="text-sm text-ink">{plano.tipoServico}</span>
            <Selo cor={corSituacaoPlano(plano.status)}>
              {rotuloSituacaoPlano[plano.status] ?? plano.status}
            </Selo>
          </div>
          <p className="mt-1 text-xs text-muted-ink">
            {/* O texto da situação é o mesmo que o alerta usa. Uma fonte só. */}
            {plano.texto}
            {plano.proximaEmKm !== undefined && (
              <> · alvo {plano.proximaEmKm.toLocaleString("pt-BR")} km</>
            )}
            {plano.proximaEmData !== undefined && (
              <> · até {formatarData(plano.proximaEmData)}</>
            )}
            {" · "}
            hodômetro {plano.hodometroAtual.toLocaleString("pt-BR")} km · por
            conta{" "}
            {rotuloResponsavel[plano.responsavelFinanceiro]?.toLowerCase()}
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-2">
          {/* Secundário: o âmbar é da ação principal da tela (o botão de cima);
            repetido em cada linha, deixaria de apontar para qualquer uma. */}
          <Botao variante="secundario" onClick={aoRegistrarServico}>
            <Wrench data-icon="inline-start" />
            Registrar serviço
          </Botao>
          <Botao variante="secundario" onClick={() => setEditando((v) => !v)}>
            {editando ? "Fechar" : "Editar"}
          </Botao>
        </div>
      </div>

      {editando && (
        <EditarPlano plano={plano} aoTerminar={() => setEditando(false)} />
      )}
    </Cartao>
  );
}

function EditarPlano({
  plano,
  aoTerminar,
}: {
  plano: Plano;
  aoTerminar: () => void;
}) {
  const atualizar = useMutation(api.manutencoes.atualizarPlano);
  const definirAtivo = useMutation(api.manutencoes.definirPlanoAtivo);
  const [tipoServico, setTipoServico] = useState(plano.tipoServico);
  const [km, setKm] = useState(
    plano.intervaloKm !== undefined ? String(plano.intervaloKm) : "",
  );
  const [dias, setDias] = useState(
    plano.intervaloDias !== undefined ? String(plano.intervaloDias) : "",
  );
  const [ultimaKm, setUltimaKm] = useState(
    plano.ultimaEmKm !== undefined ? String(plano.ultimaEmKm) : "",
  );
  const [ultimaData, setUltimaData] = useState(
    timestampParaInput(plano.ultimaEmData),
  );
  const [responsavel, setResponsavel] = useState<Responsavel>(
    plano.responsavelFinanceiro as Responsavel,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
      aoTerminar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo
          label="Serviço"
          value={tipoServico}
          onChange={(e) => setTipoServico(e.target.value)}
        />
        <Campo
          label="A cada (km)"
          value={km}
          onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
        <Campo
          label="A cada (dias)"
          value={dias}
          onChange={(e) => setDias(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
        <Campo
          label="Última feita em (km)"
          value={ultimaKm}
          onChange={(e) => setUltimaKm(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
        <Campo
          label="Última feita em (data)"
          type="date"
          value={ultimaData}
          onChange={(e) => setUltimaData(e.target.value)}
        />
        <Selecao
          label="Quem paga"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value as Responsavel)}
        >
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>
      </div>

      <p className="text-xs text-muted-ink">
        Mudar o intervalo ou a última execução recalcula o próximo alvo na hora.
        Deixe um dos intervalos em branco para o plano contar só pelo outro.
      </p>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex flex-wrap gap-2">
        <Botao
          disabled={ocupado || (!km && !dias)}
          onClick={() =>
            executar(() =>
              atualizar({
                planoId: plano._id,
                tipoServico,
                intervaloKm: km ? Number(km) : undefined,
                intervaloDias: dias ? Number(dias) : undefined,
                limparIntervaloKm: !km,
                limparIntervaloDias: !dias,
                ultimaEmKm: ultimaKm ? Number(ultimaKm) : undefined,
                ultimaEmData: inputParaTimestamp(ultimaData),
                responsavelFinanceiro: responsavel,
              }),
            )
          }
        >
          Salvar plano
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
        {/* Inativar, não apagar: as manutenções feitas apontam para este plano
            e o histórico responde discussão de garantia. */}
        <Botao
          variante="perigo"
          disabled={ocupado}
          onClick={() =>
            executar(() => definirAtivo({ planoId: plano._id, ativo: false }))
          }
        >
          Desativar plano
        </Botao>
      </div>
    </div>
  );
}

function NovoPlano({ aoTerminar }: { aoTerminar: () => void }) {
  const criar = useMutation(api.manutencoes.criarPlano);
  const veiculos = useQuery(api.veiculos.listar, {});

  const [veiculoId, setVeiculoId] = useState("");
  const [tipoServico, setTipoServico] = useState("");
  const [km, setKm] = useState("10000");
  const [dias, setDias] = useState("180");
  const [ultimaKm, setUltimaKm] = useState("");
  const [ultimaData, setUltimaData] = useState("");
  const [responsavel, setResponsavel] = useState<Responsavel | "">("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const veiculo = (veiculos ?? []).find((v) => v._id === veiculoId);

  return (
    <Cartao className="space-y-4 p-5">
      <div>
        <h2 className="text-sm font-semibold text-ink">Novo plano preventivo</h2>
        <p className="text-xs text-muted-ink">
          Vale por veículo, não por contrato: o óleo vence pelo uso do motor, e
          trocar de comodatário não zera a conta.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Selecao
          label="Veículo"
          value={veiculoId}
          onChange={(e) => setVeiculoId(e.target.value)}
        >
          <option value="">Escolha</option>
          {(veiculos ?? []).map((v) => (
            <option key={v._id} value={v._id}>
              {v.placa} — {v.marca} {v.modelo}
            </option>
          ))}
        </Selecao>

        <Campo
          label="Serviço"
          value={tipoServico}
          onChange={(e) => setTipoServico(e.target.value)}
          list="servicos-preventivos"
          placeholder="Troca de óleo e filtro"
        />
        <datalist id="servicos-preventivos">
          {servicosPreventivosSugeridos.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <Selecao
          label="Quem paga"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value as Responsavel | "")}
        >
          <option value="">Conforme o comodato ativo</option>
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>

        <Campo
          label="A cada (km)"
          value={km}
          onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint="Deixe em branco para contar só por tempo"
        />

        <Campo
          label="A cada (dias)"
          value={dias}
          onChange={(e) => setDias(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint="Deixe em branco para contar só por km"
        />

        <Campo
          label="Última feita em (km)"
          value={ultimaKm}
          onChange={(e) => setUltimaKm(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint={
            veiculo
              ? `Em branco: conta do hodômetro de hoje (${veiculo.hodometroAtual.toLocaleString("pt-BR")} km)`
              : "Em branco: conta do hodômetro de hoje"
          }
        />

        <Campo
          label="Última feita em (data)"
          type="date"
          value={ultimaData}
          onChange={(e) => setUltimaData(e.target.value)}
          hint="Em branco: conta de hoje"
        />
      </div>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex gap-2">
        <Botao
          disabled={
            ocupado || !veiculoId || tipoServico.trim().length < 3 || (!km && !dias)
          }
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await criar({
                veiculoId: veiculoId as Id<"veiculos">,
                tipoServico,
                intervaloKm: km ? Number(km) : undefined,
                intervaloDias: dias ? Number(dias) : undefined,
                ultimaEmKm: ultimaKm ? Number(ultimaKm) : undefined,
                ultimaEmData: inputParaTimestamp(ultimaData),
                responsavelFinanceiro: responsavel || undefined,
              });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Criar plano
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </Cartao>
  );
}

function NovoServico({
  inicial,
  aoTerminar,
}: {
  inicial: {
    veiculoId?: Id<"veiculos">;
    planoId?: Id<"planosPreventivos">;
    tipoServico?: string;
  };
  aoTerminar: () => void;
}) {
  const registrar = useMutation(api.manutencoes.registrarPeloGestor);
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});
  const agora = useAgora();

  const [veiculoId, setVeiculoId] = useState<string>(inicial.veiculoId ?? "");
  const [planoId, setPlanoId] = useState<string>(inicial.planoId ?? "");
  const [tipo, setTipo] = useState<TipoManutencao>(
    inicial.planoId ? "preventiva" : "corretiva",
  );
  const [descricao, setDescricao] = useState(inicial.tipoServico ?? "");
  const [data, setData] = useState(timestampParaInput(Date.now()));
  const [hodometro, setHodometro] = useState("");
  const [centavos, setCentavos] = useState(0);
  const [oficina, setOficina] = useState("");
  const [motoristaId, setMotoristaId] = useState("");
  const [responsavel, setResponsavel] = useState<Responsavel | "">("");
  const [comprovanteId, setComprovanteId] = useState<Id<"_storage"> | null>(
    null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Os planos do veículo escolhido: só faz sentido amarrar o serviço a um plano
  // do próprio carro, e a mutation recusa qualquer outro.
  const planosDoVeiculo = useQuery(
    api.manutencoes.planosDoVeiculo,
    veiculoId ? { veiculoId: veiculoId as Id<"veiculos">, agora } : "skip",
  );

  const veiculo = (veiculos ?? []).find((v) => v._id === veiculoId);

  return (
    <Cartao className="space-y-4 p-5">
      <div>
        <h2 className="text-sm font-semibold text-ink">Registrar serviço</h2>
        <p className="text-xs text-muted-ink">
          Preventiva amarrada a um plano reancora o ciclo: o próximo alvo passa
          a contar deste hodômetro e desta data.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Selecao
          label="Veículo"
          value={veiculoId}
          onChange={(e) => {
            setVeiculoId(e.target.value);
            setPlanoId("");
            const escolhido = (veiculos ?? []).find(
              (v) => v._id === e.target.value,
            );
            if (escolhido) setHodometro(String(escolhido.hodometroAtual));
          }}
        >
          <option value="">Escolha</option>
          {(veiculos ?? []).map((v) => (
            <option key={v._id} value={v._id}>
              {v.placa} — {v.marca} {v.modelo}
            </option>
          ))}
        </Selecao>

        <Selecao
          label="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoManutencao)}
        >
          {tiposManutencao.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </Selecao>

        <Selecao
          label="Plano preventivo"
          value={planoId}
          onChange={(e) => {
            setPlanoId(e.target.value);
            const plano = (planosDoVeiculo ?? []).find(
              (p) => p._id === e.target.value,
            );
            if (plano) {
              setTipo("preventiva");
              if (!descricao.trim()) setDescricao(plano.tipoServico);
            }
          }}
          disabled={!veiculoId}
        >
          <option value="">Fora de plano</option>
          {(planosDoVeiculo ?? [])
            .filter((p) => p.ativo)
            .map((p) => (
              <option key={p._id} value={p._id}>
                {p.tipoServico} — {p.texto}
              </option>
            ))}
        </Selecao>

        <Campo
          label="Descrição do serviço"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Troca de óleo, filtro de óleo e filtro de ar"
        />

        <Campo
          label="Data do serviço"
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
        />

        <Campo
          label="Hodômetro (km)"
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint={
            veiculo
              ? `Atual: ${veiculo.hodometroAtual.toLocaleString("pt-BR")} km`
              : undefined
          }
        />

        <Campo
          label="Valor (R$)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint="Em branco se ainda não sabe"
        />

        <Campo
          label="Oficina"
          value={oficina}
          onChange={(e) => setOficina(e.target.value)}
        />

        <Selecao
          label="Motorista (opcional)"
          value={motoristaId}
          onChange={(e) => setMotoristaId(e.target.value)}
        >
          <option value="">Não identificado</option>
          {(motoristas ?? []).map((m) => (
            <option key={m._id} value={m._id}>
              {m.nome}
            </option>
          ))}
        </Selecao>

        <Selecao
          label="Quem paga"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value as Responsavel | "")}
        >
          <option value="">Conforme o contrato na data</option>
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>
      </div>

      <EnvioArquivo
        rotulo="Nota da oficina"
        aceita="image/*,application/pdf"
        storageId={comprovanteId}
        aoEnviar={setComprovanteId}
      />
      <p className="text-xs text-muted-ink">
        Serviço por conta do comodatário ou do motorista nasce aguardando
        comprovante. Anexar a nota aqui já vale como comprovação — o ativo é da
        empresa e é ela que precisa saber o que foi feito.
      </p>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex gap-2">
        <Botao
          disabled={
            ocupado || !veiculoId || !hodometro || descricao.trim().length < 3
          }
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await registrar({
                veiculoId: veiculoId as Id<"veiculos">,
                motoristaId: motoristaId
                  ? (motoristaId as Id<"motoristas">)
                  : undefined,
                planoId: planoId
                  ? (planoId as Id<"planosPreventivos">)
                  : undefined,
                tipo,
                descricao,
                dataEm: inputParaTimestamp(data),
                hodometro: Number(hodometro),
                valor: centavos > 0 ? centavos : undefined,
                oficina: oficina || undefined,
                responsavelFinanceiro: responsavel || undefined,
                comprovanteId: comprovanteId ?? undefined,
              });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Registrar serviço
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </Cartao>
  );
}

type Item = {
  _id: Id<"manutencoes">;
  veiculoId: Id<"veiculos">;
  placa: string;
  motoristaNome: string;
  planoServico?: string;
  tipo: string;
  descricao: string;
  dataEm: number;
  hodometro: number;
  valor?: number;
  oficina?: string;
  responsavelFinanceiro: string;
  statusComprovacao: string;
  motivoRejeicao?: string;
  comprovanteUrl: string | null;
};

function LinhaManutencao({
  item: m,
  papel,
  selecionada,
  aoAlternarSelecao,
  notaVista,
  aoVerNota,
}: {
  item: Item;
  papel: "admin" | "gestor";
  selecionada: boolean;
  aoAlternarSelecao: () => void;
  notaVista: boolean;
  aoVerNota: () => void;
}) {
  const idAjuda = useId();
  const aprovar = useMutation(api.manutencoes.aprovarComprovacao);
  const [editando, setEditando] = useState(false);
  const [rejeitando, setRejeitando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const rejeitarMut = useMutation(api.manutencoes.rejeitarComprovacao);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
      setRejeitando(false);
      setMotivo("");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  const pendente = m.statusComprovacao === "pendente";

  // O que o gestor precisa fazer antes de comprovar, em texto. Serviço com valor
  // tem nota para conferir; sem a nota anexada não há o que comprovar — resta
  // rejeitar pedindo a nota. Sem valor lançado, não há nota a exigir.
  const exigeNota = (m.valor ?? 0) > 0;
  const semNota = exigeNota && !m.comprovanteUrl;
  const aguardaAbrir = exigeNota && !semNota && !notaVista;
  const podeComprovar = !semNota && !aguardaAbrir;
  const ajuda = semNota
    ? "Sem nota anexada. Rejeite para pedir a nota a quem lançou."
    : aguardaAbrir
      ? "Abra a nota para poder comprovar."
      : exigeNota
        ? `A nota confere com ${formatarMoeda(m.valor!)}?`
        : "Sem valor lançado: não há nota a conferir.";

  return (
    <Cartao className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {pendente && (
            <Checkbox
              checked={selecionada && podeComprovar}
              disabled={!podeComprovar}
              onCheckedChange={() => aoAlternarSelecao()}
              aria-label={
                podeComprovar
                  ? `Selecionar manutenção de ${m.placa} pra aprovação em lote`
                  : `Manutenção de ${m.placa}: ${ajuda}`
              }
              className="mt-1 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/veiculos/${m.veiculoId}`}
                className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
              >
                {m.placa}
              </Link>
              <Selo cor={m.tipo === "preventiva" ? "azul" : "amarelo"}>
                {rotuloTipoManutencao[m.tipo] ?? m.tipo}
              </Selo>
              {/* Uma tag só para quem pagou. "Dispensada" (nada a comprovar,
                  porque a empresa pagou) diria "Pago pela empresa" uma segunda
                  vez ao lado de "Empresa" — por isso essa tag só aparece
                  quando traz informação própria: aguardando, comprovada ou
                  rejeitada. */}
              <Selo
                cor={
                  m.responsavelFinanceiro === "empresa"
                    ? "azul"
                    : m.responsavelFinanceiro === "comodatario"
                      ? "amarelo"
                      : "cinza"
                }
              >
                {rotuloQuemPagou[m.responsavelFinanceiro] ??
                  rotuloResponsavel[m.responsavelFinanceiro]}
              </Selo>
              {m.statusComprovacao !== "dispensada" && (
                <Selo
                  cor={
                    m.statusComprovacao === "comprovada"
                      ? "verde"
                      : m.statusComprovacao === "rejeitada"
                        ? "vermelho"
                        : m.statusComprovacao === "pendente"
                          ? "amarelo"
                          : "cinza"
                  }
                >
                  {rotuloStatusComprovacao[m.statusComprovacao] ??
                    m.statusComprovacao}
                </Selo>
              )}
            </div>
            <p className="mt-1 text-sm text-ink">{m.descricao}</p>
            <p className="mt-0.5 text-xs text-muted-ink">
              {formatarData(m.dataEm)} · {m.motoristaNome} ·{" "}
              {m.hodometro.toLocaleString("pt-BR")} km
              {m.oficina ? ` · ${m.oficina}` : ""}
              {m.planoServico ? ` · plano: ${m.planoServico}` : ""}
            </p>
            {m.motivoRejeicao && (
              <p className="mt-1 text-xs text-crit">
                Rejeitada: {m.motivoRejeicao}
              </p>
            )}
            {!pendente && m.comprovanteUrl && (
              <a
                href={m.comprovanteUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink underline underline-offset-2 hover:text-primary"
              >
                Ver nota
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3 text-right">
          <div>
            <div className="tabular-nums text-lg font-semibold">
              {m.valor !== undefined ? formatarMoeda(m.valor) : "—"}
            </div>
            <div className="text-xs text-muted-ink">
              {m.valor !== undefined ? "custo" : "sem valor lançado"}
            </div>
          </div>
          <Botao variante="secundario" onClick={() => setEditando((v) => !v)}>
            {editando ? "Fechar" : "Corrigir"}
          </Botao>
        </div>
      </div>

      {/* A aprovação mora fora do formulário de criação de propósito: campo
          editável no mesmo lugar viria marcado por quem lançou. */}
      {pendente && !editando && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {m.comprovanteUrl && (
            <a
              href={m.comprovanteUrl}
              target="_blank"
              rel="noreferrer"
              onClick={aoVerNota}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "border-line bg-surface text-ink hover:bg-ground",
              )}
            >
              Ver nota
              <ExternalLink aria-hidden data-icon="inline-end" />
            </a>
          )}
          <Botao
            disabled={ocupado || !podeComprovar}
            aria-describedby={idAjuda}
            onClick={() => executar(() => aprovar({ manutencaoId: m._id }))}
          >
            Comprovar
          </Botao>
          <Botao
            variante="secundario"
            onClick={() => {
              setRejeitando((v) => !v);
              setMotivo("");
            }}
          >
            {rejeitando ? "Voltar" : "Rejeitar"}
          </Botao>
          <span id={idAjuda} className="text-xs text-muted-ink">
            {ajuda}
          </span>
        </div>
      )}

      {rejeitando && (
        <AlertaCard severidade="atencao" compacto className="mt-3">
          <Campo
            label="O que falta"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Nota ilegível, sem o número da nota fiscal"
          />
          <p className="text-xs text-ink">
            O motivo aparece para quem lançou. Rejeição sem explicação faz o
            revendedor parar de lançar — e aí a manutenção acontece fora do
            sistema.
          </p>
          <Botao
            variante="perigo"
            disabled={ocupado || motivo.trim().length < 5}
            onClick={() =>
              executar(() =>
                rejeitarMut({ manutencaoId: m._id, motivo }),
              )
            }
          >
            Rejeitar comprovação
          </Botao>
        </AlertaCard>
      )}

      {erro && <p className="mt-2 text-sm text-crit">{erro}</p>}

      {editando && (
        <Correcao item={m} papel={papel} aoTerminar={() => setEditando(false)} />
      )}
    </Cartao>
  );
}

function Correcao({
  item: m,
  papel,
  aoTerminar,
}: {
  item: Item;
  papel: "admin" | "gestor";
  aoTerminar: () => void;
}) {
  const reclassificar = useMutation(api.manutencoes.reclassificar);
  const remover = useMutation(api.manutencoes.remover);
  const [responsavel, setResponsavel] = useState<Responsavel>(
    m.responsavelFinanceiro as Responsavel,
  );
  const [centavos, setCentavos] = useState(m.valor ?? 0);
  const [oficina, setOficina] = useState(m.oficina ?? "");
  const [descricao, setDescricao] = useState(m.descricao);
  const [motivo, setMotivo] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await fn();
      aoTerminar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Selecao
          label="Quem paga"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value as Responsavel)}
        >
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>
        <Campo
          label="Valor (R$)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right tabular-nums"
          hint={
            m.valor !== undefined && centavos === 0
              ? "Vai salvar como sem valor lançado"
              : undefined
          }
        />
        <Campo
          label="Oficina"
          value={oficina}
          onChange={(e) => setOficina(e.target.value)}
        />
        <Campo
          label="Descrição"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <p className="text-xs text-muted-ink">
        Passar a conta para a empresa dispensa a comprovação; tirar dela reabre
        a pendência. Zerar o valor volta o lançamento para "sem valor".
      </p>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex flex-wrap gap-2">
        <Botao
          disabled={ocupado || descricao.trim().length < 3}
          onClick={() =>
            executar(() =>
              reclassificar({
                manutencaoId: m._id,
                responsavelFinanceiro: responsavel,
                valor: centavos > 0 ? centavos : undefined,
                limparValor: centavos === 0,
                oficina,
                descricao,
              }),
            )
          }
        >
          Salvar correção
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
        {papel === "admin" && !excluindo && (
          <Botao variante="perigo" onClick={() => setExcluindo(true)}>
            Excluir
          </Botao>
        )}
      </div>

      {/* Exclusão existe para duplicata: o motorista lança e o gestor lança a
          mesma nota. O motivo vai para o log junto com o registro inteiro. */}
      {excluindo && papel === "admin" && (
        <AlertaCard severidade="critico" compacto>
          <p className="text-sm font-medium text-ink">
            Excluir este registro de manutenção?
          </p>
          <Campo
            label="Motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Lançamento duplicado"
          />
          <div className="flex gap-2">
            <Botao
              variante="perigo"
              disabled={ocupado || motivo.trim().length < 5}
              onClick={() =>
                executar(() => remover({ manutencaoId: m._id, motivo }))
              }
            >
              Excluir mesmo assim
            </Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(false)}>
              Voltar
            </Botao>
          </div>
        </AlertaCard>
      )}
    </div>
  );
}
