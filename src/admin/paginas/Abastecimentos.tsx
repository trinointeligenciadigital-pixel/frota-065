import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao, Selo } from "../../ui/primitives";
import { formatarData, inputParaTimestamp, timestampParaInput } from "../../ui/datas";
import {
  centavosParaTexto,
  digitosParaCentavos,
  formatarMoeda,
} from "../../ui/moeda";
import {
  combustiveisDeBomba,
  mensagemErro,
  responsaveisFinanceiros,
  rotuloCombustivel,
  rotuloResponsavel,
  type CombustivelDeBomba,
} from "../../ui/labels";
import { EnvioArquivo } from "../EnvioArquivo";

type Responsavel = (typeof responsaveisFinanceiros)[number];

// Abastecimento é o maior custo variável da frota — e o único que devolve um
// número: km/l.
//
// A tela responde duas perguntas em ordem: quanto a EMPRESA gastou (não a soma
// de todo mundo, que mistura o combustível do comodatário) e quanto o litro
// está rendendo. Consumo só aparece onde houve dois tanques cheios; onde não
// houve, a linha diz isso em vez de exibir um número inventado.
// Recortes de período. Presets em linha, não calendário: ninguém briga com uma
// grade de datas para pedir "últimos 30 dias".
const PERIODOS = [
  { chave: "30", rotulo: "30 dias", dias: 30 },
  { chave: "90", rotulo: "90 dias", dias: 90 },
  { chave: "365", rotulo: "12 meses", dias: 365 },
  { chave: "tudo", rotulo: "Tudo", dias: null },
] as const;

export function Abastecimentos({ papel }: { papel: "admin" | "gestor" }) {
  const [criando, setCriando] = useState(false);
  const [dias, setDias] = useState<number | null>(90);
  const [veiculoId, setVeiculoId] = useState("");
  const [motoristaId, setMotoristaId] = useState("");
  const [responsavel, setResponsavel] = useState<Responsavel | "">("");
  const [apenasTanqueCheio, setApenasTanqueCheio] = useState(false);

  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});

  // O relógio é lido uma vez: query não lê hora, e o recorte não pode deslizar
  // sozinho enquanto a tela está aberta.
  const [agora] = useState(() => Date.now());
  const desdeEm = dias === null ? undefined : agora - dias * 24 * 60 * 60 * 1000;

  const dados = useQuery(api.abastecimentos.listar, {
    desdeEm,
    veiculoId: veiculoId ? (veiculoId as Id<"veiculos">) : undefined,
    motoristaId: motoristaId ? (motoristaId as Id<"motoristas">) : undefined,
    responsavelFinanceiro: responsavel || undefined,
    apenasTanqueCheio: apenasTanqueCheio || undefined,
    limite: 200,
  });

  const filtrando =
    Boolean(veiculoId || motoristaId || responsavel || apenasTanqueCheio);

  function limparFiltros() {
    setVeiculoId("");
    setMotoristaId("");
    setResponsavel("");
    setApenasTanqueCheio(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Abastecimentos
          </h1>
          <p className="text-sm text-muted-ink">
            O motorista lança na pista. Aqui entra a nota que chegou no papel — e
            se corrige quem paga.
          </p>
        </div>
        <Botao onClick={() => setCriando((v) => !v)}>
          {criando ? "Cancelar" : "+ Lançar abastecimento"}
        </Botao>
      </div>

      {criando && <NovoAbastecimento aoTerminar={() => setCriando(false)} />}

      {/* Uma linha só, acima do que ela recorta. Os indicadores abaixo somam
          exatamente o que a lista mostra — filtro que move a lista e não move o
          total é a forma mais rápida de perder a confiança no número. */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Período"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          {PERIODOS.map((p) => (
            <button
              key={p.chave}
              role="radio"
              aria-checked={dias === p.dias}
              onClick={() => setDias(p.dias)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                dias === p.dias
                  ? "bg-primary text-on-primary"
                  : "text-muted-ink hover:text-ink"
              }`}
            >
              {p.rotulo}
            </button>
          ))}
        </div>

        <select
          aria-label="Veículo"
          value={veiculoId}
          onChange={(e) => setVeiculoId(e.target.value)}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        >
          <option value="">Toda a frota</option>
          {(veiculos ?? []).map((v) => (
            <option key={v._id} value={v._id}>
              {v.placa} — {v.marca} {v.modelo}
            </option>
          ))}
        </select>

        <select
          aria-label="Motorista"
          value={motoristaId}
          onChange={(e) => setMotoristaId(e.target.value)}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        >
          <option value="">Todos os motoristas</option>
          {(motoristas ?? []).map((m) => (
            <option key={m._id} value={m._id}>
              {m.nome}
            </option>
          ))}
        </select>

        <select
          aria-label="Quem paga"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value as Responsavel | "")}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
        >
          <option value="">Todos os responsáveis</option>
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              Por conta {rotuloResponsavel[r].toLowerCase()}
            </option>
          ))}
        </select>

        <button
          onClick={() => setApenasTanqueCheio((v) => !v)}
          aria-pressed={apenasTanqueCheio}
          className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
            apenasTanqueCheio
              ? "border-primary bg-primary/10 text-ink"
              : "border-line bg-surface text-muted-ink hover:text-ink"
          }`}
        >
          Só tanque cheio
        </button>

        {filtrando && (
          <button
            onClick={limparFiltros}
            className="px-2 py-2 text-xs font-medium text-muted-ink underline underline-offset-2 hover:text-ink"
          >
            limpar
          </button>
        )}
      </div>

      {dados && dados.itens.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Indicador
            rotulo="Combustível da empresa"
            valor={formatarMoeda(dados.totais.empresa)}
            nota={`${dados.itens.length} lançamento${dados.itens.length === 1 ? "" : "s"} no recorte`}
          />
          <Indicador
            rotulo="Por conta do comodatário"
            valor={formatarMoeda(dados.totais.comodatario)}
            nota="não entra no custo da empresa"
          />
          <Indicador
            rotulo="Consumo médio"
            valor={
              dados.consumoMedio !== undefined
                ? `${dados.consumoMedio.toLocaleString("pt-BR")} km/l`
                : "—"
            }
            nota={
              dados.medidos > 0
                ? `${dados.medidos} medição${dados.medidos === 1 ? "" : "ões"} entre tanques cheios`
                : "precisa de dois tanques cheios seguidos"
            }
          />
          <Indicador
            rotulo="Custo por km"
            valor={
              dados.custoPorKmMedio !== undefined
                ? formatarMoeda(Math.round(dados.custoPorKmMedio))
                : "—"
            }
            nota="médio, só combustível"
          />
        </div>
      )}

      {dados === undefined ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-chip" />
          ))}
        </div>
      ) : dados.itens.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          {dados.totalNoPeriodo > 0 || filtrando ? (
            <>
              Nenhum abastecimento com esse recorte.
              {dados.totalNoPeriodo > 0 && (
                <> O período tem {dados.totalNoPeriodo} lançamento(s).</>
              )}{" "}
              <button
                onClick={limparFiltros}
                className="font-medium underline underline-offset-2"
              >
                Limpar filtros
              </button>
            </>
          ) : (
            <>
              Nenhum abastecimento registrado. O primeiro não traz km/l — ele é
              a base do segundo.
            </>
          )}
        </Cartao>
      ) : (
        <div className="space-y-2">
          {dados.itens.map((a) => (
            <LinhaAbastecimento key={a._id} item={a} papel={papel} />
          ))}
        </div>
      )}
    </div>
  );
}

function Indicador({
  rotulo,
  valor,
  nota,
}: {
  rotulo: string;
  valor: string;
  nota: string;
}) {
  return (
    <Cartao className="p-4">
      <div className="text-xs text-muted-ink">{rotulo}</div>
      <div className="mt-1 font-mono text-xl font-semibold text-ink">
        {valor}
      </div>
      <div className="mt-1 text-xs text-muted-ink">{nota}</div>
    </Cartao>
  );
}

type Item = {
  _id: Id<"abastecimentos">;
  dataEm: number;
  placa: string;
  motoristaNome: string;
  hodometro: number;
  litros: number;
  valorTotal: number;
  tipoCombustivel: string;
  tanqueCheio: boolean;
  posto?: string;
  responsavelFinanceiro: string;
  kmPercorridos?: number;
  consumoKmL?: number;
  veiculoId: Id<"veiculos">;
};

function LinhaAbastecimento({
  item: a,
  papel,
}: {
  item: Item;
  papel: "admin" | "gestor";
}) {
  const [editando, setEditando] = useState(false);

  return (
    <Cartao className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${a.veiculoId}`}
              className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
            >
              {a.placa}
            </Link>
            <Selo
              cor={
                a.responsavelFinanceiro === "empresa"
                  ? "azul"
                  : a.responsavelFinanceiro === "comodatario"
                    ? "amarelo"
                    : "cinza"
              }
            >
              {rotuloResponsavel[a.responsavelFinanceiro]}
            </Selo>
            {!a.tanqueCheio && <Selo>Parcial</Selo>}
          </div>
          <p className="mt-1 text-xs text-muted-ink">
            {formatarData(a.dataEm)} · {a.motoristaNome} ·{" "}
            {a.hodometro.toLocaleString("pt-BR")} km ·{" "}
            {rotuloCombustivel[a.tipoCombustivel] ?? a.tipoCombustivel}
            {a.posto ? ` · ${a.posto}` : ""}
          </p>
        </div>

        <div className="flex items-start gap-4 text-right">
          <div>
            <div className="font-mono text-lg font-semibold">
              {formatarMoeda(a.valorTotal)}
            </div>
            <div className="text-xs text-muted-ink">
              {a.litros.toLocaleString("pt-BR")} L
            </div>
          </div>
          <div>
            <div className="font-mono text-lg font-semibold">
              {a.consumoKmL !== undefined
                ? `${a.consumoKmL.toLocaleString("pt-BR")}`
                : "—"}
            </div>
            <div className="text-xs text-muted-ink">
              {a.consumoKmL !== undefined
                ? "km/l"
                : a.kmPercorridos !== undefined
                  ? `${a.kmPercorridos.toLocaleString("pt-BR")} km sem medida`
                  : "sem base"}
            </div>
          </div>
          <Botao variante="secundario" onClick={() => setEditando((v) => !v)}>
            {editando ? "Fechar" : "Corrigir"}
          </Botao>
        </div>
      </div>

      {editando && (
        <Correcao item={a} papel={papel} aoTerminar={() => setEditando(false)} />
      )}
    </Cartao>
  );
}

// A correção que mais acontece: o lançamento nasceu "empresa" porque o comodato
// ainda não estava aberto no sistema. Mudar quem paga muda quanto alguém deve —
// por isso passa por aqui, com log, e não por uma edição silenciosa.
function Correcao({
  item: a,
  papel,
  aoTerminar,
}: {
  item: Item;
  papel: "admin" | "gestor";
  aoTerminar: () => void;
}) {
  const reclassificar = useMutation(api.abastecimentos.reclassificar);
  const remover = useMutation(api.abastecimentos.remover);
  const [responsavel, setResponsavel] = useState<Responsavel>(
    a.responsavelFinanceiro as Responsavel,
  );
  const [centavos, setCentavos] = useState(a.valorTotal);
  const [litros, setLitros] = useState(String(a.litros).replace(".", ","));
  const [tanqueCheio, setTanqueCheio] = useState(a.tanqueCheio);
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
      <div className="grid gap-3 sm:grid-cols-4">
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
          className="text-right font-mono"
        />
        <Campo
          label="Litros"
          value={litros}
          onChange={(e) => setLitros(e.target.value.replace(/[^\d,.]/g, ""))}
          inputMode="decimal"
          className="text-right font-mono"
        />
        <Selecao
          label="Tanque"
          value={tanqueCheio ? "cheio" : "parcial"}
          onChange={(e) => setTanqueCheio(e.target.value === "cheio")}
        >
          <option value="cheio">Cheio</option>
          <option value="parcial">Parcial</option>
        </Selecao>
      </div>

      <p className="text-xs text-muted-ink">
        Mudar litros ou tanque recalcula o km/l deste lançamento e o do seguinte.
      </p>

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex flex-wrap gap-2">
        <Botao
          disabled={ocupado}
          onClick={() =>
            executar(() =>
              reclassificar({
                abastecimentoId: a._id,
                responsavelFinanceiro: responsavel,
                valorTotal: centavos,
                litros: Number(litros.replace(",", ".")),
                tanqueCheio,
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

      {/* Exclusão existe para duplicata — corrigir valor não desfaz linha
          repetida. O motivo vai para o log junto com o registro inteiro. */}
      {excluindo && papel === "admin" && (
        <div className="space-y-2 rounded-lg bg-crit-soft p-3">
          <p className="text-sm font-medium text-crit">
            Excluir este abastecimento?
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
                executar(() =>
                  remover({ abastecimentoId: a._id, motivo }),
                )
              }
            >
              Excluir mesmo assim
            </Botao>
            <Botao variante="secundario" onClick={() => setExcluindo(false)}>
              Voltar
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}

function NovoAbastecimento({ aoTerminar }: { aoTerminar: () => void }) {
  const registrar = useMutation(api.abastecimentos.registrarPeloGestor);
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});

  const [veiculoId, setVeiculoId] = useState("");
  const [motoristaId, setMotoristaId] = useState("");
  const [data, setData] = useState(timestampParaInput(Date.now()));
  const [hodometro, setHodometro] = useState("");
  const [litros, setLitros] = useState("");
  const [centavos, setCentavos] = useState(0);
  const [combustivel, setCombustivel] =
    useState<CombustivelDeBomba>("diesel_s10");
  const [tanqueCheio, setTanqueCheio] = useState(true);
  const [posto, setPosto] = useState("");
  // Vazio = herda o contrato de comodato que cobria a data; sem contrato, é da
  // empresa. Escolher aqui é a exceção, não a regra.
  const [responsavel, setResponsavel] = useState<Responsavel | "">("");
  const [notaFiscalId, setNotaFiscalId] = useState<Id<"_storage"> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const veiculo = (veiculos ?? []).find((v) => v._id === veiculoId);
  const litrosNumero = Number(litros.replace(",", ".")) || 0;

  return (
    <Cartao className="space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Selecao
          label="Veículo"
          value={veiculoId}
          onChange={(e) => {
            setVeiculoId(e.target.value);
            const escolhido = (veiculos ?? []).find(
              (v) => v._id === e.target.value,
            );
            if (escolhido) {
              setHodometro(String(escolhido.hodometroAtual));
              if (
                (combustiveisDeBomba as readonly string[]).includes(
                  escolhido.combustivel,
                )
              ) {
                setCombustivel(escolhido.combustivel as CombustivelDeBomba);
              }
            }
          }}
        >
          <option value="">Escolha</option>
          {(veiculos ?? []).map((v) => (
            <option key={v._id} value={v._id}>
              {v.placa} — {v.marca} {v.modelo}
            </option>
          ))}
        </Selecao>

        <Campo
          label="Data do abastecimento"
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
        />

        <Campo
          label="Hodômetro (km)"
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="text-right font-mono"
          hint={
            veiculo
              ? `Atual: ${veiculo.hodometroAtual.toLocaleString("pt-BR")} km`
              : undefined
          }
        />

        <Selecao
          label="Combustível"
          value={combustivel}
          onChange={(e) =>
            setCombustivel(e.target.value as CombustivelDeBomba)
          }
        >
          {combustiveisDeBomba.map((c) => (
            <option key={c} value={c}>
              {rotuloCombustivel[c]}
            </option>
          ))}
        </Selecao>

        <Campo
          label="Litros"
          value={litros}
          onChange={(e) => setLitros(e.target.value.replace(/[^\d,.]/g, ""))}
          inputMode="decimal"
          className="text-right font-mono"
        />

        <Campo
          label="Valor pago (R$)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right font-mono"
          hint={
            litrosNumero > 0 && centavos > 0
              ? `R$ ${(centavos / 100 / litrosNumero).toFixed(2).replace(".", ",")} por litro`
              : undefined
          }
        />

        <Selecao
          label="Tanque"
          value={tanqueCheio ? "cheio" : "parcial"}
          onChange={(e) => setTanqueCheio(e.target.value === "cheio")}
        >
          <option value="cheio">Cheio</option>
          <option value="parcial">Parcial (não calcula km/l)</option>
        </Selecao>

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

        <Campo
          label="Posto"
          value={posto}
          onChange={(e) => setPosto(e.target.value)}
        />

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
        rotulo="Nota fiscal"
        aceita="image/*,application/pdf"
        storageId={notaFiscalId}
        aoEnviar={setNotaFiscalId}
      />

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex gap-2">
        <Botao
          disabled={
            ocupado ||
            !veiculoId ||
            !hodometro ||
            litrosNumero <= 0 ||
            centavos <= 0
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
                dataEm: inputParaTimestamp(data),
                hodometro: Number(hodometro),
                litros: litrosNumero,
                valorTotal: centavos,
                tipoCombustivel: combustivel,
                tanqueCheio,
                posto: posto || undefined,
                responsavelFinanceiro: responsavel || undefined,
                notaFiscalId: notaFiscalId ?? undefined,
              });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Lançar abastecimento
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </Cartao>
  );
}
