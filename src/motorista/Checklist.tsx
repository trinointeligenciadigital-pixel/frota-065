import { useId, useState } from "react";
import { ChevronDown, CircleAlert } from "lucide-react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  angulosObrigatorios,
  angulosObrigatoriosUsoComum,
  itemCamaraFria,
  itensChecklistPadrao,
  mensagemErro,
  niveisCombustivel,
  opcoesCombustivel,
  opcoesGravidade,
  opcoesSituacaoCamaraFria,
  opcoesSituacaoItem,
  rotuloAngulo,
} from "../ui/labels";
import { FotoCampo } from "./FotoCampo";
import { Segmentado } from "./Segmentado";
import { AvisoRascunho, BarraFormulario, faltandoDe } from "./BarraFormulario";
import {
  limparRascunho,
  temConteudo,
  useRascunhoAuto,
  useRascunhoInicial,
} from "./rascunho";

// Os 8 itens em 3 grupos, na ordem em que se anda ao redor do carro — de fora
// para dentro. Antes eram uma lista só: 8 itens simultâneos passa do piso de
// "sobrecarga" da Regra da Memória de Trabalho (Cowan, 2001), e no comodato
// eles ainda dividem a tela com 6 fotos obrigatórias.
const GRUPOS_CHECKLIST = [
  { titulo: "Exterior", chaves: ["pneus", "para_brisa", "lataria", "luzes"] },
  { titulo: "Mecânica", chaves: ["oleo_agua", "freios"] },
  { titulo: "Interior e documentos", chaves: ["interior", "documentos"] },
] as const;

// Veículo com baú refrigerado ganha um quarto grupo, por último: é o fim da
// volta em torno do carro, na traseira, onde fica a porta do baú.
const GRUPO_CARGA = { titulo: "Carga", chaves: [itemCamaraFria.chave] } as const;

type Situacao = "ok" | "avaria" | "ausente";
type Gravidade = "leve" | "media" | "critica";
type Nivel = (typeof niveisCombustivel)[number];
type Tipo = "saida" | "retorno" | "entrega" | "devolucao";
// As 6 posições fixas, mais a foto do problema (ângulo "avaria" do servidor).
type AnguloFoto = (typeof angulosObrigatorios)[number] | "avaria";

type EstadoItem = {
  // "" = ainda não conferido. Nasce assim de propósito — ver decisão abaixo,
  // em torno da inicialização de `itens`.
  situacao: Situacao | "";
  gravidade?: Gravidade;
  observacao?: string;
};

/** O preenchimento pronto para o servidor — o que `movimentacoes.abrir` recebe. */
export type PreenchimentoDoChecklist = {
  hodometro: number;
  nivelCombustivel?: Nivel;
  itens: {
    chave: string;
    situacao: Situacao;
    gravidade?: Gravidade;
    observacao?: string;
  }[];
  fotos: { storageId: Id<"_storage">; angulo: AnguloFoto }[];
};

/** Campo preenchido e menor que o último registrado. Vazio não é erro: é falta. */
export function hodometroAbaixoDoMinimo(valor: string, minimo: number) {
  return valor !== "" && Number(valor) < minimo;
}

// A ajuda do campo de hodômetro, que vira erro (vermelho, ícone e o mínimo em
// número) quando o valor fica abaixo do último registrado — nunca só a borda.
export function MensagemHodometroMinimo({
  id,
  abaixo,
  minimo,
}: {
  id: string;
  abaixo: boolean;
  minimo: number;
}) {
  if (abaixo) {
    return (
      <p
        id={id}
        role="alert"
        className="flex items-start gap-1.5 text-sm font-medium text-crit"
      >
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>Mínimo {minimo.toLocaleString("pt-BR")} km</span>
      </p>
    );
  }
  return (
    <span id={id} className="block text-xs text-muted-ink">
      Último registrado: {minimo.toLocaleString("pt-BR")} km. Não pode ser
      menor.
    </span>
  );
}

type Rascunho = {
  hodometro: string;
  combustivel: Nivel | "";
  itens: Record<string, EstadoItem>;
  fotos: Record<string, Id<"_storage"> | null>;
};

export function MotoristaChecklist({
  token,
  tipo,
  hodometroAtual,
  temCamaraFria = false,
  movimentacaoId,
  chaveRascunho,
  adiarGravacao = false,
  aoConcluir,
  aoCancelar,
}: {
  token: string;
  tipo: Tipo;
  hodometroAtual: number;
  /** Baú refrigerado: acrescenta o item "Câmara fria", no grupo Carga. */
  temCamaraFria?: boolean;
  movimentacaoId?: Id<"movimentacoes">;
  chaveRascunho: string;
  /**
   * Não grava no servidor: entrega o preenchimento a quem chamou. É o checklist
   * que antecede a saída — ele só passa a existir junto com a saída aceita
   * (`movimentacoes.abrir`), nunca antes.
   */
  adiarGravacao?: boolean;
  aoConcluir: (resultado: {
    checklistId?: Id<"checklists">;
    avarias: number;
    preenchimento?: PreenchimentoDoChecklist;
  }) => void;
  aoCancelar: () => void;
}) {
  const registrar = useMutation(api.checklists.registrar);
  const rascunho = useRascunhoInicial<Rascunho>(chaveRascunho);
  const [retomado] = useState(() => temConteudo(rascunho));
  const [hodometro, setHodometro] = useState(
    rascunho.hodometro ?? "",
  );
  const [combustivel, setCombustivel] = useState<Nivel | "">(
    rascunho.combustivel ?? "",
  );
  // Nasce sem nenhum item marcado: pré-selecionar "OK" permitia enviar o
  // checklist inteiro sem o motorista de fato olhar o carro, o que anula o
  // valor do documento. Quem conferiu tudo usa o botão "Marcar tudo OK" — uma
  // ação deliberada, não o estado padrão da tela.
  const itensDoVeiculo = temCamaraFria
    ? [...itensChecklistPadrao, itemCamaraFria]
    : itensChecklistPadrao;
  const grupos = temCamaraFria
    ? [...GRUPOS_CHECKLIST, GRUPO_CARGA]
    : GRUPOS_CHECKLIST;
  // Um rascunho anterior à câmara fria (ou de antes de o gestor marcar o baú)
  // não tem a chave dela: completa o que faltar em branco, sem perder o resto.
  const [itens, setItens] = useState<Record<string, EstadoItem>>(() =>
    Object.fromEntries(
      itensDoVeiculo.map((i) => [
        i.chave,
        rascunho.itens?.[i.chave] ?? { situacao: "" as const },
      ]),
    ),
  );
  const [fotos, setFotos] = useState<Record<string, Id<"_storage"> | null>>(
    rascunho.fotos ?? {},
  );
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // As fotos são o que mais dói perder: já subiram para o storage e recuperá-las
  // custa uma volta inteira em torno do veículo.
  useRascunhoAuto(chaveRascunho, { hodometro, combustivel, itens, fotos });

  // Entrega e devolução de comodato exigem os 6 ângulos. Saída e retorno de uso
  // comum exigem só frente e hodômetro — o checklist é a prova do estado do
  // veículo, e sem foto ele vira só uma lista de marcações. As outras quatro
  // seguem opcionais, para não treinar o motorista a fotografar o chão seis
  // vezes.
  const exigeSeisAngulos = tipo === "entrega" || tipo === "devolucao";
  const obrigatorias: readonly (typeof angulosObrigatorios)[number][] =
    exigeSeisAngulos ? angulosObrigatorios : angulosObrigatoriosUsoComum;
  const faltando = obrigatorias.filter((a) => !fotos[a]);

  // Em saída e retorno de uso comum só Frente e Hodômetro ficam à vista; as
  // outras quatro esperam atrás de um toque. Seis cartões de foto numa tela de
  // ~2.250px faziam do que é opcional o que mais pesa na pressa. Quem já tirou
  // alguma delas (rascunho retomado) vê todas abertas.
  const extras = exigeSeisAngulos
    ? []
    : angulosObrigatorios.filter(
        (a) => !(obrigatorias as readonly string[]).includes(a),
      );
  const extrasJaTiradas = extras.some((a) => Boolean(rascunho.fotos?.[a]));

  // Item marcado como Avaria ou Falta precisa de prova do problema, além das
  // fotos fixas: a foto da frente não mostra o farol quebrado.
  const temProblema = Object.values(itens).some(
    (i) => i.situacao === "avaria" || i.situacao === "ausente",
  );
  const faltaFotoDoProblema = temProblema && !fotos.avaria;

  function definirItem(chave: string, mudanca: Partial<EstadoItem>) {
    setItens((atual) => ({ ...atual, [chave]: { ...atual[chave], ...mudanca } }));
  }

  // Só preenche o que ainda está em branco — um item já marcado como Avaria
  // ou Falta não é sobrescrito por um toque aqui. É atalho para quem conferiu
  // tudo, não uma borracha para o que já foi apontado.
  // A câmara fria fica de fora: "está gelando" se confere abrindo o baú, não
  // num toque junto com os pneus — carga perdida custa mais que um item a mais.
  function marcarTudoOk() {
    setItens((atual) =>
      Object.fromEntries(
        Object.entries(atual).map(([chave, item]) => [
          chave,
          item.situacao === "" && chave !== itemCamaraFria.chave
            ? { situacao: "ok" as const }
            : item,
        ]),
      ),
    );
  }

  const todosConferidos = Object.values(itens).every((i) => i.situacao !== "");

  // O servidor recusa hodômetro abaixo do atual (lib/hodometro.ts). Avisar só
  // no fim, depois do checklist inteiro e das fotos, era o pior momento.
  const hodometroAbaixo = hodometroAbaixoDoMinimo(hodometro, hodometroAtual);
  const idMensagemHodometro = `${useId()}-hodometro`;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!todosConferidos) return;
    setErro(null);
    setEnviando(true);
    try {
      const preenchimento: PreenchimentoDoChecklist = {
        hodometro: Number(hodometro),
        nivelCombustivel: combustivel || undefined,
        itens: itensDoVeiculo.map((i) => ({
          chave: i.chave,
          situacao: itens[i.chave].situacao as Situacao,
          gravidade:
            itens[i.chave].situacao === "ok"
              ? undefined
              : itens[i.chave].gravidade,
          observacao: itens[i.chave].observacao,
        })),
        fotos: Object.entries(fotos)
          // A foto do problema só vai se ainda existir um item com problema:
          // desmarcar a avaria depois de fotografar não deixa foto solta.
          .filter(([angulo, id]) => id !== null && (angulo !== "avaria" || temProblema))
          .map(([angulo, id]) => ({
            storageId: id as Id<"_storage">,
            angulo: angulo as AnguloFoto,
          })),
      };
      const avarias = preenchimento.itens.filter((i) => i.situacao !== "ok").length;

      if (adiarGravacao) {
        limparRascunho(chaveRascunho);
        aoConcluir({ avarias, preenchimento });
        return;
      }

      const resultado = await registrar({
        token,
        tipo,
        movimentacaoId,
        ...preenchimento,
      });
      limparRascunho(chaveRascunho);
      aoConcluir({ checklistId: resultado.checklistId, avarias: resultado.avarias });
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <AvisoRascunho visivel={retomado} />

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-ink">
          Hodômetro (km) <span className="text-crit">*</span>
        </span>
        <input
          value={hodometro}
          onChange={(e) => setHodometro(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          required
          placeholder={String(hodometroAtual)}
          aria-invalid={hodometroAbaixo}
          aria-describedby={idMensagemHodometro}
          className={`w-full rounded-lg border bg-surface px-4 py-3 text-center tabular-nums text-2xl text-ink placeholder:text-muted-ink foco-campo ${hodometroAbaixo ? "border-crit" : "border-line"}`}
        />
        <MensagemHodometroMinimo
          id={idMensagemHodometro}
          abaixo={hodometroAbaixo}
          minimo={hodometroAtual}
        />
      </label>

      <Segmentado
        rotulo="Combustível"
        opcoes={opcoesCombustivel}
        valor={combustivel}
        aoMudar={setCombustivel}
        permiteLimpar
      />

      {/* Atalho deliberado, não padrão: quem realmente olhou o carro inteiro
          toca aqui uma vez em vez de tocar "OK" oito vezes. Item já marcado
          como Avaria ou Falta fica como está. */}
      <button
        type="button"
        onClick={marcarTudoOk}
        className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink foco-toque"
      >
        {temCamaraFria ? "Marcar tudo OK, menos a câmara fria" : "Marcar tudo OK"}
      </button>

      {grupos.map((grupo) => (
        <section key={grupo.titulo} className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">{grupo.titulo}</h2>
          {itensDoVeiculo
            .filter((item) =>
              (grupo.chaves as readonly string[]).includes(item.chave),
            )
            .map((item) => {
              const estado = itens[item.chave];
              return (
                <div
                  key={item.chave}
                  className="rounded-xl border border-line bg-surface p-3"
                >
                  {/* Rótulo em cima e os três estados ocupando a linha
                      inteira: no arranjo anterior os botões dividiam a linha
                      com o nome do item e sobravam 30px de altura para o dedo. */}
                  <span className="block text-sm font-medium text-ink">
                    {item.rotulo}
                  </span>
                  <div className="mt-2">
                    <Segmentado
                      opcoes={
                        item.chave === itemCamaraFria.chave
                          ? opcoesSituacaoCamaraFria
                          : opcoesSituacaoItem
                      }
                      valor={estado.situacao}
                      aoMudar={(s) => definirItem(item.chave, { situacao: s })}
                      compacto
                    />
                  </div>

                  {(estado.situacao === "avaria" ||
                    estado.situacao === "ausente") && (
                    <div className="mt-2 space-y-2">
                      <Segmentado
                        rotulo="Gravidade"
                        opcoes={opcoesGravidade}
                        valor={estado.gravidade ?? ""}
                        aoMudar={(g) =>
                          definirItem(item.chave, {
                            gravidade: (g || undefined) as
                              | Gravidade
                              | undefined,
                          })
                        }
                        compacto
                        tom="alerta"
                      />
                      {/* Campo de texto de verdade: fundo de campo (surface),
                          não o cinza da página, que o fazia parecer
                          desabilitado; 80px de altura mínima para escrever
                          mais de meia linha. */}
                      <textarea
                        value={estado.observacao ?? ""}
                        onChange={(e) =>
                          definirItem(item.chave, {
                            observacao: e.target.value,
                          })
                        }
                        placeholder="O que houve?"
                        aria-label={`O que houve com ${item.rotulo}?`}
                        rows={3}
                        className="min-h-20 w-full rounded-lg border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-muted-ink foco-campo"
                      />
                    </div>
                  )}
                </div>
              );
            })}
        </section>
      ))}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">
          Fotos{" "}
          <span className="font-normal text-muted-ink">
            {exigeSeisAngulos
              ? "(as 6 são obrigatórias)"
              : "(frente e hodômetro são obrigatórias)"}
          </span>
        </h2>
        {(exigeSeisAngulos ? angulosObrigatorios : obrigatorias).map((angulo) => (
          <FotoCampo
            key={angulo}
            token={token}
            rotulo={rotuloAngulo[angulo]}
            obrigatoria={(obrigatorias as readonly string[]).includes(angulo)}
            storageId={fotos[angulo] ?? null}
            aoEnviar={(id) => setFotos((f) => ({ ...f, [angulo]: id }))}
          />
        ))}
        {/* <details> nativo: o foco fica no resumo ao abrir (um botão que
            some depois do toque deixa o foco no vazio), o teclado e o leitor de
            tela já sabem abrir e fechar, e o rascunho retomado abre sozinho. */}
        {extras.length > 0 && (
          <details open={extrasJaTiradas} className="group space-y-2">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink foco-toque [&::-webkit-details-marker]:hidden">
              Mais {extras.length} fotos (opcional)
              <ChevronDown
                aria-hidden="true"
                className="size-[18px] shrink-0 text-muted-ink transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="space-y-2 pt-2">
              {extras.map((angulo) => (
                <FotoCampo
                  key={angulo}
                  token={token}
                  rotulo={rotuloAngulo[angulo]}
                  obrigatoria={false}
                  storageId={fotos[angulo] ?? null}
                  aoEnviar={(id) => setFotos((f) => ({ ...f, [angulo]: id }))}
                />
              ))}
            </div>
          </details>
        )}
        {temProblema && (
          <FotoCampo
            token={token}
            rotulo="Foto do problema"
            obrigatoria
            storageId={fotos.avaria ?? null}
            aoEnviar={(id) => setFotos((f) => ({ ...f, avaria: id }))}
          />
        )}
      </section>

      {erro && (
        <AlertaCard severidade="critico" role="alert">
          {erro}
        </AlertaCard>
      )}

      <BarraFormulario
        // Antes da saída o checklist não grava nada: entrega os dados ao passo 2.
        // "Registrar" prometia um registro que ainda não existe.
        rotuloEnviar={adiarGravacao ? "Continuar" : "Registrar checklist"}
        enviando={enviando}
        podeEnviar={
          Boolean(hodometro) &&
          !hodometroAbaixo &&
          faltando.length === 0 &&
          !faltaFotoDoProblema &&
          todosConferidos
        }
        faltando={faltandoDe([
          [!hodometro, "hodômetro"],
          [
            hodometroAbaixo,
            `hodômetro de pelo menos ${hodometroAtual.toLocaleString("pt-BR")} km`,
          ],
          [
            !todosConferidos,
            `conferir os itens (faltam ${Object.values(itens).filter((i) => i.situacao === "").length})`,
          ],
          [
            faltando.length > 0,
            `fotos: ${faltando.map((a) => rotuloAngulo[a]).join(" e ")}`,
          ],
          [faltaFotoDoProblema, "foto do item com avaria ou falta"],
        ])}
        temTrabalho={
          Object.values(fotos).some(Boolean) ||
          Object.values(itens).some((i) => i.situacao !== "")
        }
        aoCancelar={() => {
          limparRascunho(chaveRascunho);
          aoCancelar();
        }}
      />
    </form>
  );
}
