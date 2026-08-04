import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mensagemErro, tiposManutencao } from "../ui/labels";
import { centavosParaTexto, digitosParaCentavos } from "../ui/moeda";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Tipo = (typeof tiposManutencao)[number]["valor"];

type PlanoResumo = {
  _id: Id<"planosPreventivos">;
  tipoServico: string;
  status: string;
  texto: string;
};

type Rascunho = {
  tipo: Tipo;
  planoId: string;
  descricao: string;
  hodometro: string;
  centavos: number;
  oficina: string;
  // null = ainda não escolhido — mesma decisão do Abastecimento.
  porMinhaConta: boolean | null;
  comprovanteId: Id<"_storage"> | null;
};

// Manutenção registrada na oficina, pelo celular, com a nota na mão.
//
// A tela existe porque quem leva o carro na oficina é o motorista — e sob
// comodato é ele quem paga. Se o registro depender de o gestor digitar depois,
// duas coisas se perdem: o hodômetro do dia do serviço (que não volta) e a foto
// da nota (que some na primeira faxina da caminhonete).
export function MotoristaManutencao({
  token,
  hodometroAtual,
  emComodato,
  planos,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroAtual: number;
  /** Sob contrato, quem paga a manutenção é o contrato — e não se pergunta. */
  emComodato: boolean;
  planos: PlanoResumo[];
  chaveRascunho: string;
  aoConcluir: (resumo: {
    statusComprovacao: string;
    proximaEmKm?: number;
    proximaEmData?: number;
  }) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.manutencoes.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [tipo, setTipo] = useState<Tipo>(rascunho.tipo ?? "preventiva");
  const [planoId, setPlanoId] = useState(rascunho.planoId ?? "");
  const [descricao, setDescricao] = useState(rascunho.descricao ?? "");
  const [hodometro, setHodometro] = useState(
    rascunho.hodometro ?? String(hodometroAtual),
  );
  const [centavos, setCentavos] = useState(rascunho.centavos ?? 0);
  const [oficina, setOficina] = useState(rascunho.oficina ?? "");
  const [porMinhaConta, setPorMinhaConta] = useState<boolean | null>(
    rascunho.porMinhaConta ?? null,
  );
  const [comprovanteId, setComprovanteId] = useState<Id<"_storage"> | null>(
    rascunho.comprovanteId ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, {
    tipo,
    planoId,
    descricao,
    hodometro,
    centavos,
    oficina,
    porMinhaConta,
    comprovanteId,
  });

  const podeEnviar =
    Boolean(hodometro) &&
    descricao.trim().length >= 3 &&
    (emComodato || porMinhaConta !== null) &&
    (centavos === 0 || comprovanteId !== null);

  function escolherPlano(plano: PlanoResumo) {
    // Tocar de novo no plano ativo desmarca: a revisão pode ter sido feita
    // junto de outra coisa, e o motorista não deve ficar preso à escolha.
    if (planoId === plano._id) {
      setPlanoId("");
      return;
    }
    setPlanoId(plano._id);
    setTipo("preventiva");
    if (!descricao.trim()) setDescricao(plano.tipoServico);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!podeEnviar) return;
    setErro(null);
    setEnviando(true);
    try {
      const resultado = await registrar({
        token,
        planoId: planoId ? (planoId as Id<"planosPreventivos">) : undefined,
        tipo,
        descricao: descricao.trim(),
        hodometro: Number(hodometro),
        valor: centavos > 0 ? centavos : undefined,
        oficina: oficina.trim() || undefined,
        porMinhaConta: emComodato ? undefined : Boolean(porMinhaConta),
        comprovanteId: comprovanteId ?? undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir(resultado);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <Segmentado
        rotulo="Tipo de serviço"
        opcoes={tiposManutencao}
        valor={tipo}
        aoMudar={(t) => {
          const escolhido = (t || "preventiva") as Tipo;
          setTipo(escolhido);
          // Corretiva não fecha ciclo de plano: quebrou não é revisão.
          if (escolhido === "corretiva") setPlanoId("");
        }}
        colunas={2}
      />

      {/* As revisões do veículo, com a situação de cada uma. Amarrar o serviço
          ao plano é o que faz a próxima revisão passar a contar deste
          hodômetro — sem isso o plano continua cobrando algo já feito. */}
      {tipo === "preventiva" && planos.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted-ink">
            Qual revisão você fez? (opcional)
          </span>
          <div className="space-y-1.5">
            {planos.map((p) => {
              const ativo = planoId === p._id;
              return (
                <button
                  key={p._id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => escolherPlano(p)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                    ativo
                      ? "border-ink bg-primary/10"
                      : "border-line bg-surface"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">
                      {p.tipoServico}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-ink">
                      {p.texto}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                      p.status === "vencida"
                        ? "bg-crit-soft text-crit"
                        : p.status === "proxima"
                          ? "bg-warn-soft text-warn"
                          : "bg-ok-soft text-ok"
                    }`}
                  >
                    {p.status === "vencida"
                      ? "vencida"
                      : p.status === "proxima"
                        ? "próxima"
                        : "em dia"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          O que foi feito <span className="text-crit">*</span>
        </span>
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          required
          placeholder="Ex.: Troca de óleo e filtro"
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Hodômetro (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted-ink">
          Último registrado: {hodometroAtual.toLocaleString("pt-BR")} km. Não
          pode ser menor.
        </span>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">
            Valor pago (opcional)
          </span>
          <div className="flex items-center rounded-xl border border-line bg-surface px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
            <span className="text-sm text-muted-ink">R$</span>
            <input
              // Vazio de verdade em 0 — "0,00" como valor real parecia um
              // lançamento já feito, não um campo aguardando o motorista.
              value={centavos > 0 ? centavosParaTexto(centavos) : ""}
              onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
              inputMode="numeric"
              placeholder="0,00"
              className="w-full bg-transparent py-3 text-right font-mono text-xl text-ink placeholder:text-muted-ink focus:outline-none"
            />
          </div>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">Oficina</span>
          <input
            value={oficina}
            onChange={(e) => setOficina(e.target.value)}
            placeholder="Ex.: Auto Center Cuiabá"
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </label>
      </div>

      <FotoCampo
        token={token}
        rotulo="Foto da nota"
        obrigatoria={centavos > 0}
        storageId={comprovanteId}
        aoEnviar={setComprovanteId}
      />
      {centavos > 0 && (
        <p className="text-xs text-muted-ink">
          Com valor pago informado, a foto da nota é obrigatória — é o que
          confere o valor lançado.
        </p>
      )}

      {/* Sob comodato não se pergunta quem paga: o contrato já respondeu. O que
          se explica é o que vem depois — a empresa confere a nota, porque o
          veículo é dela. */}
      {emComodato ? (
        <p className="rounded-xl bg-info-soft px-4 py-3 text-xs text-info">
          Este veículo está em comodato: quem responde pela manutenção é o que
          está no contrato. A empresa confere a nota antes de aceitar o serviço.
        </p>
      ) : (
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted-ink">
            Quem pagou <span className="text-crit">*</span>
          </span>
          <button
            type="button"
            onClick={() => setPorMinhaConta(false)}
            aria-pressed={porMinhaConta === false}
            className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
              porMinhaConta === false
                ? "border-primary/40 bg-primary/5 text-ink"
                : "border-line bg-surface text-ink"
            }`}
          >
            <span>
              <span className="font-medium">A empresa pagou</span>
              <span className="mt-0.5 block text-xs text-muted-ink">
                O gestor pode reclassificar depois.
              </span>
            </span>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                porMinhaConta === false
                  ? "bg-info-soft text-info"
                  : "bg-chip text-chip-ink"
              }`}
            >
              empresa
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPorMinhaConta(true)}
            aria-pressed={porMinhaConta === true}
            className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
              porMinhaConta === true
                ? "border-primary/40 bg-primary/5 text-ink"
                : "border-line bg-surface text-ink"
            }`}
          >
            <span>
              <span className="font-medium">Paguei do meu bolso</span>
              <span className="mt-0.5 block text-xs text-muted-ink">
                O gestor pode reclassificar depois.
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-chip px-2.5 py-1 text-xs font-medium text-chip-ink">
              minha
            </span>
          </button>
        </div>
      )}

      {erro && (
        <p
          role="alert"
          className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit"
        >
          {erro}
        </p>
      )}

      <BarraFormulario
        rotuloEnviar="Registrar manutenção"
        rotuloEnviando="Registrando…"
        enviando={enviando}
        podeEnviar={podeEnviar}
        temTrabalho={
          descricao.trim().length > 0 || centavos > 0 || comprovanteId !== null
        }
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
