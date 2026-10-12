import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatarDataHora } from "../ui/datas";
import { formatarMoeda } from "../ui/moeda";
import { Selo } from "../ui/primitives";

// O log de um registro, para embutir na tela dele. É a consulta que a discussão
// real exige: não "o que aconteceu no sistema", mas "o que aconteceu com ESTE
// contrato" — com autor e hora, que é o que responde quando alguém diz que o
// horário de retorno foi mexido depois da multa chegar.

export const rotuloAcao: Record<string, string> = {
  criar: "Criou",
  alterar: "Alterou",
  inativar: "Removeu",
  encerrar_admin: "Encerrou pelo painel",
  redefinir_pin: "Redefiniu o PIN",
  revogar_acesso: "Revogou acesso",
  indicar_condutor: "Indicou o condutor",
};

export const rotuloTabela: Record<string, string> = {
  multas: "Multa",
  movimentacoes: "Movimentação",
  contratosComodato: "Comodato",
  despesasViagem: "Despesa de viagem",
  checkIns: "Check-in",
  checklists: "Checklist",
  motoristas: "Motorista",
  veiculos: "Veículo",
  usuarios: "Usuário",
  perfisPermissao: "Perfil de permissão",
  permissoesVeiculo: "Acesso a veículo",
  empresas: "Empresa",
};

// Campos cujo valor bruto não diz nada para quem lê. O nome legível e a
// formatação certa moram aqui para não repetir em cada tela.
const rotuloCampo: Record<string, string> = {
  statusIndicacao: "Situação da indicação",
  motoristaIndicadoId: "Condutor indicado",
  motoristaIndicadoNome: "Condutor indicado",
  motoristaSugeridoId: "Condutor sugerido",
  origemSugestao: "Origem da sugestão",
  hodometroAtual: "Hodômetro do veículo",
  hodometroSaida: "Hodômetro na saída",
  hodometroRetorno: "Hodômetro no retorno",
  kmPercorridos: "Km percorridos",
  responsavelFinanceiro: "Quem paga",
  statusPagamento: "Pagamento",
  statusRecurso: "Recurso",
  encerradaEm: "Encerrada em",
  iniciadaEm: "Iniciada em",
  registradoEm: "Registrado em",
  prazoIndicacaoEm: "Prazo de indicação",
  notificadaEm: "Notificada em",
  cometidaEm: "Infração em",
  dataEm: "Data",
  valor: "Valor",
  motivo: "Motivo",
  placa: "Placa",
  destino: "Destino",
  divergiuDaSugestao: "Divergiu da sugestão",
  foraDoPrazo: "Fora do prazo",
  consequencia: "Consequência",
  removida: "Removida",
};

const CAMPOS_DATA = new Set([
  "encerradaEm",
  "iniciadaEm",
  "registradoEm",
  "prazoIndicacaoEm",
  "notificadaEm",
  "cometidaEm",
  "dataEm",
  "indicadaEm",
  "cienciaConfirmadaEm",
  "ocorridoEm",
]);

const CAMPOS_DINHEIRO = new Set(["valor", "valorTotal"]);

function formatarValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined) return "—";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (typeof valor === "number") {
    if (CAMPOS_DATA.has(campo)) return formatarDataHora(valor);
    if (CAMPOS_DINHEIRO.has(campo)) return formatarMoeda(valor);
    return valor.toLocaleString("pt-BR");
  }
  return String(valor);
}

type Registro = {
  _id: string;
  tabela: string;
  registroId: string;
  acao: string;
  autorTipo: string;
  autorNome: string;
  autorPapel: string;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  ocorridoEm: number;
};

export function LinhaAuditoria({
  registro: r,
  mostrarTabela = false,
}: {
  registro: Registro;
  mostrarTabela?: boolean;
}) {
  // Os campos que mudaram, com o valor de antes ao lado do de depois. Sem o
  // "antes" o log responde o que ficou, não o que foi trocado — e é a troca
  // que interessa numa disputa.
  const chaves = [
    ...new Set([
      ...Object.keys(r.depois ?? {}),
      ...Object.keys(r.antes ?? {}),
    ]),
  ];

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm">
          <span className="font-medium text-ink">
            {rotuloAcao[r.acao] ?? r.acao}
          </span>
          {mostrarTabela && (
            <span className="text-muted-ink">
              {" "}
              · {rotuloTabela[r.tabela] ?? r.tabela}
            </span>
          )}
          <span className="text-muted-ink"> · {r.autorNome}</span>
          <span className="text-xs text-muted-ink"> ({r.autorPapel})</span>
        </div>
        <div className="flex items-center gap-2">
          {r.autorTipo === "sistema" && <Selo cor="azul">automático</Selo>}
          <time className="tabular-nums text-xs text-muted-ink">
            {formatarDataHora(r.ocorridoEm)}
          </time>
        </div>
      </div>

      {chaves.length > 0 && (
        <dl className="mt-3 space-y-1 border-t border-line pt-3">
          {chaves.map((campo) => {
            const antes = r.antes?.[campo];
            const depois = r.depois?.[campo];
            const mudou =
              r.antes !== null && JSON.stringify(antes) !== JSON.stringify(depois);
            return (
              <div
                key={campo}
                className="flex flex-wrap items-baseline gap-x-2 text-xs"
              >
                <dt className="text-muted-ink">
                  {rotuloCampo[campo] ?? campo}:
                </dt>
                {mudou && antes !== undefined && (
                  <>
                    <dd className="text-muted-ink line-through">
                      {formatarValor(campo, antes)}
                    </dd>
                    <span className="text-muted-ink">→</span>
                  </>
                )}
                <dd className="font-medium text-ink">
                  {formatarValor(campo, depois ?? antes)}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </li>
  );
}

// Histórico embutido na tela de um registro.
export function HistoricoDoRegistro({
  tabela,
  registroId,
}: {
  tabela: string;
  registroId: string;
}) {
  const registros = useQuery(api.auditoria.doRegistro, { tabela, registroId });

  if (registros === undefined) {
    return <div className="h-20 animate-pulse rounded-xl bg-chip" />;
  }
  if (registros.length === 0) {
    return (
      <p className="text-sm text-muted-ink">
        Nenhum registro de auditoria para este item.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {registros.map((r) => (
        <LinhaAuditoria key={r._id} registro={r} />
      ))}
    </ul>
  );
}
