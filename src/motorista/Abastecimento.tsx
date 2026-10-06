import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  combustiveisCompativeis,
  combustivelSugerido,
  mensagemErro,
  opcoesCombustivelDeBomba,
  type CombustivelDeBomba,
} from "../ui/labels";
import {
  centavosParaTexto,
  digitosParaCentavos,
  formatarMoeda,
} from "../ui/moeda";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

type Rascunho = {
  hodometro: string;
  litros: string;
  centavos: number;
  combustivel: CombustivelDeBomba;
  // null = ainda não escolhido. Tanque cheio nascendo marcado por padrão
  // arriscava contaminar o km/l se o motorista não notasse e deixasse
  // marcado num abastecimento parcial — a escolha agora é sempre deliberada.
  tanqueCheio: boolean | null;
  posto: string;
  porMinhaConta: boolean | null;
  notaFiscalId: Id<"_storage"> | null;
};

// Litros vêm com vírgula da bomba ("48,73"). O campo aceita as duas grafias e
// entrega ponto para o JSON — digitar ponto num teclado numérico brasileiro é
// pedir erro.
function litrosParaNumero(texto: string): number {
  const limpo = texto.replace(",", ".");
  const numero = Number(limpo);
  return Number.isFinite(numero) ? numero : 0;
}

// Abastecimento na pista, ao lado da bomba.
//
// O campo que decide o valor da tela é "tanque cheio": sem ele o km/l não sai,
// e o motorista não tem por que adivinhar isso sozinho — a explicação está
// escrita junto do controle, não num tooltip.
export function MotoristaAbastecimento({
  token,
  hodometroAtual,
  combustivelDoVeiculo,
  emComodato,
  chaveRascunho,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  hodometroAtual: number;
  combustivelDoVeiculo: string;
  /** Sob contrato, quem paga o combustível é o contrato — e não se pergunta. */
  emComodato: boolean;
  chaveRascunho: string;
  aoConcluir: (resumo: { valor: number; consumoKmL?: number }) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.abastecimentos.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [hodometro, setHodometro] = useState(
    rascunho.hodometro ?? String(hodometroAtual),
  );
  const [litros, setLitros] = useState(rascunho.litros ?? "");
  const [centavos, setCentavos] = useState(rascunho.centavos ?? 0);
  // Só o que o cadastro do veículo aceita. Um rascunho de antes (ou de outro
  // veículo) com um combustível que não serve mais é descartado.
  const compativeis = combustiveisCompativeis(combustivelDoVeiculo);
  const opcoesDeCombustivel = opcoesCombustivelDeBomba.filter((o) =>
    compativeis.includes(o.valor),
  );
  const [combustivel, setCombustivel] = useState<CombustivelDeBomba>(() =>
    rascunho.combustivel && compativeis.includes(rascunho.combustivel)
      ? rascunho.combustivel
      : combustivelSugerido(combustivelDoVeiculo),
  );
  const [tanqueCheio, setTanqueCheio] = useState<boolean | null>(
    rascunho.tanqueCheio ?? null,
  );
  const [posto, setPosto] = useState(rascunho.posto ?? "");
  const [porMinhaConta, setPorMinhaConta] = useState<boolean | null>(
    rascunho.porMinhaConta ?? null,
  );
  const [notaFiscalId, setNotaFiscalId] = useState<Id<"_storage"> | null>(
    rascunho.notaFiscalId ?? null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useRascunhoAuto(chaveRascunho, {
    hodometro,
    litros,
    centavos,
    combustivel,
    tanqueCheio,
    posto,
    porMinhaConta,
    notaFiscalId,
  });

  const litrosNumero = litrosParaNumero(litros);
  const podeEnviar =
    Boolean(hodometro) &&
    litrosNumero > 0 &&
    centavos > 0 &&
    tanqueCheio !== null &&
    (emComodato || porMinhaConta !== null) &&
    notaFiscalId !== null;

  // Preço por litro conferido na hora: é o número que o motorista lê na bomba,
  // e bate ou não bate. Erro de digitação em litros ou em valor aparece aqui
  // antes de virar custo por km errado no painel do gestor.
  const precoPorLitro =
    litrosNumero > 0 && centavos > 0 ? centavos / 100 / litrosNumero : null;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!podeEnviar) return;
    setErro(null);
    setEnviando(true);
    try {
      const resultado = await registrar({
        token,
        hodometro: Number(hodometro),
        litros: litrosNumero,
        valorTotal: centavos,
        tipoCombustivel: combustivel,
        tanqueCheio: Boolean(tanqueCheio),
        posto: posto.trim() || undefined,
        porMinhaConta: emComodato ? undefined : Boolean(porMinhaConta),
        notaFiscalId: notaFiscalId ?? undefined,
      });
      limparRascunho(chaveRascunho);
      aoConcluir({ valor: centavos, consumoKmL: resultado.consumoKmL });
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">
          Hodômetro (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-xs text-muted-ink">
          Último registrado: {hodometroAtual.toLocaleString("pt-BR")} km. Não
          pode ser menor.
        </span>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">
            Litros <span className="text-crit">*</span>
          </span>
          <input
            value={litros}
            onChange={(e) =>
              setLitros(e.target.value.replace(/[^\d,.]/g, "").slice(0, 7))
            }
            inputMode="decimal"
            required
            // Dica de formato, não um valor plausível: "48,73" no mesmo
            // text-2xl font-mono de uma leitura real era fácil de confundir
            // sob sol forte — a única diferença era a cor, que é exatamente o
            // que o piso de contraste do sistema existe para não deixar sumir.
            placeholder="00,00"
            className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center font-mono text-2xl text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-ink">
            Valor pago <span className="text-crit">*</span>
          </span>
          <div className="flex items-center rounded-xl border border-line bg-surface px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
            <span className="text-sm text-muted-ink">R$</span>
            <input
              // Vazio de verdade em 0 — "0,00" como valor real parecia um
              // lançamento já feito, não um campo aguardando o motorista.
              value={centavos > 0 ? centavosParaTexto(centavos) : ""}
              onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
              inputMode="numeric"
              required
              placeholder="0,00"
              className="w-full bg-transparent py-3 text-right font-mono text-2xl text-ink placeholder:text-muted-ink focus:outline-none"
            />
          </div>
        </label>
      </div>

      {precoPorLitro !== null && (
        <p className="text-center text-xs text-muted-ink">
          Dá{" "}
          <span className="font-mono font-medium text-ink">
            R$ {precoPorLitro.toFixed(2).replace(".", ",")}
          </span>{" "}
          por litro. Confere com a bomba?
        </p>
      )}

      {/* Tanque cheio decide se este abastecimento vira km/l ou não. Nenhuma
          opção nasce marcada — um toggle que já vem em "cheio" é fácil de
          deixar passar num abastecimento parcial, e a conta só fecha entre
          dois enchimentos completos de verdade. */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-muted-ink">
          Tanque <span className="text-crit">*</span>
        </span>
        <button
          type="button"
          onClick={() => setTanqueCheio(true)}
          aria-pressed={tanqueCheio === true}
          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
            tanqueCheio === true
              ? "border-primary/40 bg-primary/5"
              : "border-line bg-surface"
          }`}
        >
          <span>
            <span className="block text-sm font-medium text-ink">
              Enchi o tanque
            </span>
            <span className="mt-0.5 block text-xs text-muted-ink">
              O consumo em km/l sai deste registro.
            </span>
          </span>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
              tanqueCheio === true
                ? "bg-ok-soft text-ok"
                : "bg-chip text-chip-ink"
            }`}
          >
            cheio
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTanqueCheio(false)}
          aria-pressed={tanqueCheio === false}
          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
            tanqueCheio === false
              ? "border-primary/40 bg-primary/5"
              : "border-line bg-surface"
          }`}
        >
          <span>
            <span className="block text-sm font-medium text-ink">
              Abasteci só um pouco
            </span>
            <span className="mt-0.5 block text-xs text-muted-ink">
              Sem tanque cheio o km/l não é calculado — o gasto continua
              registrado.
            </span>
          </span>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
              tanqueCheio === false
                ? "bg-warn-soft text-warn"
                : "bg-chip text-chip-ink"
            }`}
          >
            parcial
          </span>
        </button>
      </div>

      {/* Uma opção só não é escolha: vira informação, não um controle de um
          botão que parece obrigar o toque. */}
      {opcoesDeCombustivel.length > 1 ? (
        <Segmentado
          rotulo="Combustível"
          opcoes={opcoesDeCombustivel}
          valor={combustivel}
          aoMudar={(c) => setCombustivel(c || combustivelSugerido(combustivelDoVeiculo))}
          colunas={Math.min(3, opcoesDeCombustivel.length)}
        />
      ) : (
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted-ink">
            Combustível
          </span>
          <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium text-ink">
            {opcoesDeCombustivel[0]?.rotulo}
          </p>
        </div>
      )}

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-ink">Posto (opcional)</span>
        <input
          value={posto}
          onChange={(e) => setPosto(e.target.value)}
          placeholder="Ex.: Posto Ipiranga, BR-070"
          className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink placeholder:text-muted-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </label>

      <FotoCampo
        token={token}
        rotulo="Foto da nota"
        obrigatoria
        storageId={notaFiscalId}
        aoEnviar={setNotaFiscalId}
      />
      <p className="text-xs text-muted-ink">
        A foto da nota é obrigatória — é o que confere o valor lançado.
      </p>

      {/* Sob comodato não se pergunta quem paga: o contrato já respondeu, e
          "minha conta" e "comodatário" são a mesma pessoa com contas
          diferentes — a pergunta só produziria classificação errada. */}
      {emComodato ? (
        <p className="rounded-xl bg-info-soft px-4 py-3 text-xs text-info">
          Este veículo está em comodato: quem responde pelo combustível é o que
          está no contrato.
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
            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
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
            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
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
        rotuloEnviar={`Registrar ${formatarMoeda(centavos)}`}
        rotuloEnviando="Registrando…"
        enviando={enviando}
        podeEnviar={podeEnviar}
        temTrabalho={
          litrosNumero > 0 || centavos > 0 || notaFiscalId !== null
        }
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
