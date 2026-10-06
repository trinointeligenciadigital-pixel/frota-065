import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, Wrench, type LucideIcon } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  classificarFato,
  compararNaFila,
  type Classificacao,
  type FatoDaFila,
  type Severidade,
} from "../../convex/lib/fila";
import { plural } from "../../convex/lib/plural";
import { cn } from "@/lib/utils";
import { EmptyState, LoadingSkeleton, SectionCard } from "@/components/patterns";
import { Botao } from "../ui/primitives";
import { rotuloTipoAlerta } from "../ui/labels";
import { useAgora } from "@/lib/agora";
import { revisoesVencidas as filtrarRevisoesVencidas } from "./pendencias";

// ─────────────────────────────────────────────────────────────────────────
// Fila do dia — junta as fontes de urgência do painel numa lista só.
//
// A GRAVIDADE e a ORDEM não são decididas aqui: vêm de convex/lib/fila.ts
// (classificarFato + compararNaFila), uma função pura com os testes que
// exercitam cada nível. Este arquivo só traduz cada fonte num "fato" (o que
// aconteceu, em dias) e desenha o resultado.
//
// Os alertas do cron trazem o fato já calculado pelo servidor (alertas.listar).
// Os cinco sinais ao vivo — avaria crítica, prazo de multa, saída esquecida,
// revisão vencida, motorista sem veículo — são calculados aqui das mesmas
// consultas que o resto do app usa. Quatro tipos de alerta do cron têm versão
// ao vivo (a linha em `alertas` pode continuar "aberta" um dia depois de o
// problema acabar, porque o cron só revisita às 07h) e entram só por ela.
//
// Todo item tem um botão de ação. Os de `alertas` ganham "Resolver" (dá baixa
// depois de confirmar); os ao vivo resolvem sozinhos quando o dado de origem
// muda, então o botão deles leva à tela onde isso se faz.
// ─────────────────────────────────────────────────────────────────────────

const TIPOS_COM_FAIXA_PROPRIA = new Set([
  "preventiva_vencida",
  "multa_prazo_nic",
  "multa_prazo_expirado",
  "movimentacao_aberta_demais",
]);

// A barra de 3px à esquerda é o único portador de cor do item (nada de fundo
// atrás do texto). Crítico é o vermelho semântico; atenção é o âmbar da marca
// em tom de barra; informativo é cinza — só o que é urgente ganha cor.
const barraDaSeveridade: Record<Severidade, string> = {
  critico: "bg-barra-critico",
  atencao: "bg-barra-atencao",
  informativo: "bg-barra-informativo",
};

const corDoRotulo: Record<Severidade, string> = {
  critico: "text-crit",
  atencao: "text-warn",
  informativo: "text-muted-ink",
};

type AcaoDoItem =
  | { tipo: "resolver"; alertaId: Id<"alertas"> }
  | { tipo: "ir"; rotulo: string; para: string; estado?: unknown; icone?: LucideIcon };

type ItemFila = {
  id: string;
  classe: Classificacao;
  rotulo: string;
  mensagem: string;
  /** Para onde o texto do item leva. */
  href: string;
  acao: AcaoDoItem;
};

const DIA_MS = 24 * 60 * 60 * 1000;
const HORAS_36 = 36 * 60 * 60 * 1000;

const hrefPorReferencia: Record<string, string> = {
  documentos: "/documentos",
  motoristas: "/motoristas",
  contratosComodato: "/comodatos",
  manutencoes: "/manutencao",
  multas: "/multas",
  movimentacoes: "/movimentacoes",
  planosPreventivos: "/manutencao",
};

export function FilaDoDia() {
  const agora = useAgora();
  // Mesmos argumentos do resto do app: o Convex reaproveita as assinaturas.
  const alertasGerais = useQuery(api.alertas.listar, { agora });
  const avariasAbertas = useQuery(api.avarias.listar, { apenasAbertas: true });
  const multasPendentes = useQuery(api.multas.listar, {
    agora,
    apenasPendentes: true,
  });
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });
  const planos = useQuery(api.manutencoes.planos, { agora });
  const motoristas = useQuery(api.motoristas.listar, {});

  const resolver = useMutation(api.alertas.resolver);
  // Não existe "desfazer resolvido" na UI — por isso a confirmação em duas
  // etapas, em vez do botão disparar na hora. Só um item confirma por vez.
  const [confirmando, setConfirmando] = useState<Id<"alertas"> | null>(null);

  const itens = useMemo<ItemFila[]>(() => {
    if (!alertasGerais) return [];
    const lista: ItemFila[] = [];
    const todosOsPlanos = planos ?? [];
    const planoPorId = new Map(todosOsPlanos.map((p) => [p._id as string, p]));

    const adicionar = (item: Omit<ItemFila, "classe">, fato: FatoDaFila) => {
      const classe = classificarFato(fato);
      if (classe) lista.push({ ...item, classe });
    };

    const registrarServico = (p: (typeof todosOsPlanos)[number]): AcaoDoItem => ({
      tipo: "ir",
      rotulo: "Registrar serviço",
      icone: Wrench,
      para: "/manutencao",
      estado: {
        registrarServico: {
          veiculoId: p.veiculoId,
          planoId: p._id,
          tipoServico: p.tipoServico,
        },
      },
    });

    // ── Alertas do cron ─────────────────────────────────────────────────
    for (const a of alertasGerais) {
      if (TIPOS_COM_FAIXA_PROPRIA.has(a.tipo)) continue;

      // A "revisão próxima" é medida pelo plano, ao vivo: a ação certa é
      // registrar o serviço, não só dar baixa no aviso.
      const plano =
        a.tipo === "preventiva_vencendo"
          ? planoPorId.get(a.referenciaId)
          : undefined;
      const fato: FatoDaFila | undefined = plano
        ? {
            tipo: "revisao",
            vencida: plano.status === "vencida",
            diasParaVencer: plano.diasRestantes,
          }
        : a.fato;
      if (!fato) continue;

      const rotulo =
        fato.tipo === "cnh"
          ? fato.diasParaVencer < 0
            ? "CNH vencida"
            : "CNH vencendo"
          : fato.tipo === "documento_veiculo"
            ? fato.diasParaVencer < 0
              ? "Documento vencido"
              : "Documento vencendo"
            : (rotuloTipoAlerta[a.tipo] ?? a.tipo);

      adicionar(
        {
          id: `alerta:${a._id}`,
          rotulo,
          // Já vem do servidor na voz do gestor, com o nome de quem é o problema.
          mensagem: a.mensagem,
          href:
            a.referenciaTabela === "motoristas" ||
            a.referenciaTabela === "contratosComodato"
              ? `${hrefPorReferencia[a.referenciaTabela]}/${a.referenciaId}`
              : (hrefPorReferencia[a.referenciaTabela] ?? "/"),
          acao: plano
            ? registrarServico(plano)
            : { tipo: "resolver", alertaId: a._id },
        },
        fato,
      );
    }

    // ── Sinais ao vivo ──────────────────────────────────────────────────
    for (const a of avariasAbertas ?? []) {
      if (a.gravidade !== "critica") continue;
      adicionar(
        {
          id: `avaria:${a._id}`,
          rotulo: "Avaria crítica",
          mensagem: `${a.placa} — ${a.descricao}`,
          href: "/avarias",
          acao: { tipo: "ir", rotulo: "Tratar avaria", para: "/avarias" },
        },
        {
          tipo: "avaria_critica",
          diasEmAberto: (Date.now() - a.registradoEm) / DIA_MS,
        },
      );
    }

    // Prazo de indicação vencendo é a única coisa neste painel que custa
    // dinheiro por inação: sem indicar em 30 dias, a multa é paga em dobro.
    for (const m of multasPendentes ?? []) {
      if (m.severidade !== "critico" && m.severidade !== "expirado") continue;
      adicionar(
        {
          id: `multa:${m._id}`,
          rotulo: "Indicar condutor",
          mensagem: `${m.placa} — auto ${m.autoInfracao}`,
          href: `/multas/${m._id}`,
          acao: {
            tipo: "ir",
            rotulo: "Indicar condutor",
            para: `/multas/${m._id}`,
          },
        },
        { tipo: "prazo_multa", diasParaVencer: m.diasRestantes },
      );
    }

    // Saída aberta há mais de 36h é candidata a retorno esquecido.
    for (const m of abertas ?? []) {
      if (Date.now() - m.iniciadaEm <= HORAS_36) continue;
      const horas = Math.floor((Date.now() - m.iniciadaEm) / (60 * 60 * 1000));
      adicionar(
        {
          id: `movimentacao:${m._id}`,
          rotulo: "Saída esquecida",
          mensagem: `${m.placa} — ${m.motoristaNome}, aberta há ${plural(horas, "hora")}`,
          href: "/movimentacoes",
          acao: { tipo: "ir", rotulo: "Encerrar saída", para: "/movimentacoes" },
        },
        { tipo: "saida_esquecida", horasEmAberto: horas },
      );
    }

    // Revisão vencida é o único item que custa dinheiro em silêncio: não chega
    // boleto, chega motor. A definição de "vencida" é a mesma da lista de
    // Veículos (admin/pendencias.ts).
    for (const p of filtrarRevisoesVencidas(todosOsPlanos)) {
      adicionar(
        {
          id: `plano:${p._id}`,
          rotulo: "Revisão vencida",
          mensagem: `${p.placa} — ${p.tipoServico}, ${p.texto}`,
          href: "/manutencao",
          acao: registrarServico(p),
        },
        { tipo: "revisao", vencida: true, diasParaVencer: p.diasRestantes },
      );
    }

    // Motorista sem nenhum veículo liberado não consegue fazer nada ao ler o
    // QR. É o erro de cadastro mais fácil de cometer e o mais silencioso.
    for (const m of (motoristas ?? []).filter((x) => x.veiculosLiberados === 0)) {
      adicionar(
        {
          id: `motorista:${m._id}`,
          rotulo: "Sem veículo liberado",
          mensagem: m.nome,
          href: `/motoristas/${m._id}`,
          acao: {
            tipo: "ir",
            rotulo: "Liberar veículo",
            para: `/motoristas/${m._id}`,
          },
        },
        { tipo: "motorista_sem_veiculo" },
      );
    }

    return lista.sort((x, y) => compararNaFila(x.classe, y.classe));
  }, [
    alertasGerais,
    planos,
    avariasAbertas,
    multasPendentes,
    abertas,
    motoristas,
  ]);

  const visiveis = itens.slice(0, 10);

  return (
    <SectionCard
      title="Fila do dia"
      description="O que pede ação hoje, do mais urgente para o menos."
      action={
        itens.length > 0 && (
          <span className="text-xs text-muted-ink">
            {plural(itens.length, "item", "itens")}
          </span>
        )
      }
    >
      {alertasGerais === undefined ? (
        <LoadingSkeleton variant="block" />
      ) : itens.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={ClipboardList}
          title="Nada pedindo atenção agora."
        />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {visiveis.map((item, indice) => (
              <ItemDaFila
                key={item.id}
                item={item}
                // O primeiro é o que a pessoa faria se só desse tempo de
                // fazer um: maior que os demais.
                destaque={indice === 0}
                confirmando={
                  item.acao.tipo === "resolver" &&
                  confirmando === item.acao.alertaId
                }
                aoPedirConfirmacao={() => {
                  if (item.acao.tipo === "resolver") {
                    setConfirmando(item.acao.alertaId);
                  }
                }}
                aoCancelar={() => setConfirmando(null)}
                aoConfirmar={() => {
                  if (item.acao.tipo !== "resolver") return;
                  const alertaId = item.acao.alertaId;
                  setConfirmando(null);
                  void resolver({ alertaId });
                }}
              />
            ))}
          </ul>
          {itens.length > visiveis.length && (
            <p className="mt-3 text-xs text-muted-ink">
              e mais {itens.length - visiveis.length}.
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}

function ItemDaFila({
  item,
  destaque,
  confirmando,
  aoPedirConfirmacao,
  aoCancelar,
  aoConfirmar,
}: {
  item: ItemFila;
  destaque: boolean;
  confirmando: boolean;
  aoPedirConfirmacao: () => void;
  aoCancelar: () => void;
  aoConfirmar: () => void;
}) {
  const navigate = useNavigate();
  const { acao } = item;
  const severidade = item.classe.severidade;

  return (
    <li
      className={cn(
        // Celular: empilhado — rótulo, mensagem e, por último, o botão na
        // largura toda do item. Lado a lado, o botão espremia o rótulo numa
        // coluna de duas palavras por linha. Daí em diante: linha só.
        "relative flex flex-col gap-2.5 pr-1 pl-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-2",
        destaque ? "py-4" : "py-3",
      )}
    >
      <span
        aria-hidden="true"
        data-severidade={severidade}
        className={cn(
          "absolute left-0 w-[3px] rounded-full",
          destaque ? "inset-y-3" : "inset-y-2.5",
          barraDaSeveridade[severidade],
        )}
      />
      <Link
        to={item.href}
        className="min-w-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:flex-1"
      >
        <span
          className={cn("block text-xs font-semibold", corDoRotulo[severidade])}
        >
          {item.rotulo}
        </span>
        <span
          className={cn(
            "mt-0.5 block text-ink",
            destaque ? "text-base font-semibold" : "text-sm",
          )}
        >
          {item.mensagem}
        </span>
      </Link>

      {acao.tipo === "ir" ? (
        <Botao
          variante="secundario"
          className="w-full shrink-0 px-3 py-2 text-xs sm:w-auto sm:py-1.5"
          onClick={() => navigate(acao.para, { state: acao.estado })}
        >
          {acao.icone && <acao.icone data-icon="inline-start" />}
          {acao.rotulo}
        </Botao>
      ) : confirmando ? (
        <span className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="w-full text-xs font-medium text-ink sm:w-auto">
            Marcar resolvido?
          </span>
          <Botao
            variante="secundario"
            className="px-2.5 py-1 text-xs"
            onClick={aoConfirmar}
          >
            Sim
          </Botao>
          <Botao
            variante="fantasma"
            className="px-2.5 py-1 text-xs"
            onClick={aoCancelar}
          >
            Cancelar
          </Botao>
        </span>
      ) : (
        <Botao
          variante="secundario"
          className="w-full shrink-0 px-3 py-2 text-xs sm:w-auto sm:py-1.5"
          onClick={aoPedirConfirmacao}
        >
          Resolver
        </Botao>
      )}
    </li>
  );
}
