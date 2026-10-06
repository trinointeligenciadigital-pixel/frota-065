import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useAgora } from "@/lib/agora";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { FileText, Plus } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao } from "../../ui/primitives";
import {
  PageHeader,
  ActionBar,
  FormDialog,
  StatusBadge,
  EmptyState,
  LoadingSkeleton,
  AlertaCard,
} from "@/components/patterns";
import { formatarData, inputParaTimestamp, timestampParaInput } from "../../ui/datas";
import { centavosParaTexto, digitosParaCentavos, formatarMoeda } from "../../ui/moeda";
import {
  mensagemErro,
  responsaveisFinanceiros,
  rotuloResponsavel,
  rotuloTipoDocumento,
  tiposDocumento,
} from "../../ui/labels";
import { EnvioArquivo } from "../EnvioArquivo";

type Tipo = (typeof tiposDocumento)[number]["valor"];

// Documentos e seguro, ordenados por vencimento.
//
// Multa é dinheiro que já saiu; documento vencido é veículo que não pode rodar.
// Por isso a ordem aqui é a mesma das multas — quem vence primeiro, primeiro —
// e o vencido fica no topo, em vermelho, com os dias por extenso.
export function Documentos() {
  const agora = useAgora();
  const [criando, setCriando] = useState(false);
  const documentos = useQuery(api.documentos.listar, { agora });

  const vencidos = (documentos ?? []).filter((d) => d.situacao === "vencido");
  const vencendo = (documentos ?? []).filter((d) => d.situacao === "vencendo");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Documentos"
        description="CRLV, IPVA, licenciamento, seguro e CNH. Documento vencido é veículo que não roda."
      />

      <ActionBar>
        <Botao onClick={() => setCriando(true)}>
          <Plus data-icon="inline-start" />
          Novo documento
        </Botao>
      </ActionBar>

      <FormDialog aberto={criando} aoMudar={setCriando} titulo="Novo documento">
        <NovoDocumento aoTerminar={() => setCriando(false)} />
      </FormDialog>

      {(vencidos.length > 0 || vencendo.length > 0) && (
        <div className="flex flex-wrap gap-3">
          {vencidos.length > 0 && (
            <AlertaCard severidade="critico" className="flex-1">
              <strong className="font-semibold">
                {vencidos.length} vencido{vencidos.length === 1 ? "" : "s"}
              </strong>{" "}
              — regularize antes de a próxima blitz decidir por você.
            </AlertaCard>
          )}
          {vencendo.length > 0 && (
            <AlertaCard severidade="atencao" className="flex-1">
              <strong className="font-semibold">
                {vencendo.length} vencendo em até 30 dias
              </strong>{" "}
              — dá tempo de resolver sem correria.
            </AlertaCard>
          )}
        </div>
      )}

      {documentos === undefined ? (
        <LoadingSkeleton variant="row" count={3} />
      ) : documentos.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Nenhum documento cadastrado."
          description="Comece pelo CRLV dos veículos — é o que para a operação numa fiscalização."
          action={
            <Button onClick={() => setCriando(true)}>
              <Plus data-icon="inline-start" />
              Novo documento
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {documentos.map((d) => (
            <LinhaDocumento key={d._id} documento={d} />
          ))}
        </div>
      )}
    </div>
  );
}

type Documento = {
  _id: Id<"documentos">;
  tipo: string;
  identificador?: string;
  emissora?: string;
  vencimentoEm: number;
  valor?: number;
  responsavelFinanceiro: string;
  situacao: string;
  diasRestantes: number;
  de: string;
  veiculoId?: Id<"veiculos">;
  motoristaId?: Id<"motoristas">;
};

function LinhaDocumento({ documento: d }: { documento: Documento }) {
  const [renovando, setRenovando] = useState(false);

  return (
    <Cartao
      className={`p-4 ${
        d.situacao === "vencido"
          ? "border-crit/40"
          : d.situacao === "vencendo"
            ? "border-warn/40"
            : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">
              {rotuloTipoDocumento[d.tipo] ?? d.tipo}
            </span>
            {d.veiculoId ? (
              <Link
                to={`/veiculos/${d.veiculoId}`}
                className="font-mono text-sm hover:text-primary"
              >
                {d.de}
              </Link>
            ) : d.motoristaId ? (
              <Link
                to={`/motoristas/${d.motoristaId}`}
                className="text-sm hover:text-primary"
              >
                {d.de}
              </Link>
            ) : (
              <span className="text-sm text-muted-ink">{d.de}</span>
            )}
            <SeloSituacao situacao={d.situacao} dias={d.diasRestantes} />
          </div>
          <p className="mt-1 text-xs text-muted-ink">
            {d.identificador ? `nº ${d.identificador}` : "sem identificador"}
            {d.emissora ? ` · ${d.emissora}` : ""}
            {d.valor !== undefined ? ` · ${formatarMoeda(d.valor)}` : ""} · paga
            por {rotuloResponsavel[d.responsavelFinanceiro]?.toLowerCase()}
          </p>
        </div>

        <div className="flex items-center gap-3 text-right">
          <div>
            <div className="text-xs text-muted-ink">Vence em</div>
            <div className="tabular-nums text-sm font-semibold">
              {formatarData(d.vencimentoEm)}
            </div>
          </div>
          {d.situacao !== "renovado" && (
            <Botao
              variante="secundario"
              onClick={() => setRenovando((v) => !v)}
            >
              {renovando ? "Cancelar" : "Renovar"}
            </Botao>
          )}
        </div>
      </div>

      {renovando && (
        <FormularioRenovacao
          documento={d}
          aoTerminar={() => setRenovando(false)}
        />
      )}
    </Cartao>
  );
}

// A situação sempre vem escrita junto da cor — sob sol, âmbar e verde viram o
// mesmo cinza claro.
function SeloSituacao({ situacao, dias }: { situacao: string; dias: number }) {
  if (situacao === "renovado") return <StatusBadge status="neutral">Renovado</StatusBadge>;
  if (situacao === "vencido") {
    return (
      <StatusBadge status="critical">
        Vencido há {Math.abs(dias)} dia{Math.abs(dias) === 1 ? "" : "s"}
      </StatusBadge>
    );
  }
  if (situacao === "vencendo") {
    return (
      <StatusBadge status="warning">
        {dias === 0 ? "Vence hoje" : `Vence em ${dias} dia${dias === 1 ? "" : "s"}`}
      </StatusBadge>
    );
  }
  return <StatusBadge status="success">Vigente</StatusBadge>;
}

// Renovar cria o documento novo e arquiva o antigo, com o vínculo entre os
// dois. Editar a data do velho apagaria a história — e é a história que
// responde "desde quando esse veículo está irregular?".
function FormularioRenovacao({
  documento: d,
  aoTerminar,
}: {
  documento: Documento;
  aoTerminar: () => void;
}) {
  const renovar = useMutation(api.documentos.renovar);
  const [vencimento, setVencimento] = useState("");
  const [identificador, setIdentificador] = useState(d.identificador ?? "");
  const [centavos, setCentavos] = useState(d.valor ?? 0);
  const [arquivoId, setArquivoId] = useState<Id<"_storage"> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <p className="text-xs text-muted-ink">
        O documento atual é arquivado como renovado e o novo entra no lugar,
        ligado a ele.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo
          label="Novo vencimento"
          type="date"
          value={vencimento}
          onChange={(e) => setVencimento(e.target.value)}
        />
        <Campo
          label="Identificador"
          value={identificador}
          onChange={(e) => setIdentificador(e.target.value)}
        />
        <Campo
          label="Valor pago (R$)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
      </div>
      <EnvioArquivo
        rotulo="Documento novo"
        aceita="image/*,application/pdf"
        storageId={arquivoId}
        aoEnviar={setArquivoId}
      />
      {erro && <p className="text-sm text-crit">{erro}</p>}
      <div className="flex gap-2">
        <Botao
          disabled={ocupado || !vencimento}
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await renovar({
                documentoId: d._id,
                vencimentoEm: inputParaTimestamp(vencimento)!,
                identificador: identificador || undefined,
                valor: centavos > 0 ? centavos : undefined,
                arquivoId: arquivoId ?? undefined,
              });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Registrar renovação
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

function NovoDocumento({ aoTerminar }: { aoTerminar: () => void }) {
  const registrar = useMutation(api.documentos.registrar);
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});

  const [escopo, setEscopo] = useState<"veiculo" | "motorista">("veiculo");
  const [alvoId, setAlvoId] = useState("");
  const [tipo, setTipo] = useState<Tipo>("crlv");
  const [identificador, setIdentificador] = useState("");
  const [emissora, setEmissora] = useState("");
  const [vencimento, setVencimento] = useState(timestampParaInput(Date.now()));
  const [centavos, setCentavos] = useState(0);
  const [responsavel, setResponsavel] = useState<
    (typeof responsaveisFinanceiros)[number]
  >("empresa");
  const [arquivoId, setArquivoId] = useState<Id<"_storage"> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // CNH é do motorista; CRLV, IPVA e licenciamento são do veículo. Deixar as
  // duas listas abertas convida a cadastrar CRLV de pessoa.
  const tiposDoEscopo = tiposDocumento.filter((t) =>
    escopo === "motorista"
      ? t.valor === "cnh" || t.valor === "outro"
      : t.valor !== "cnh",
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Selecao
          label="De quem é o documento"
          value={escopo}
          onChange={(e) => {
            const novo = e.target.value as "veiculo" | "motorista";
            setEscopo(novo);
            setAlvoId("");
            setTipo(novo === "motorista" ? "cnh" : "crlv");
          }}
        >
          <option value="veiculo">Veículo</option>
          <option value="motorista">Motorista</option>
        </Selecao>

        <Selecao
          label={escopo === "veiculo" ? "Veículo" : "Motorista"}
          value={alvoId}
          onChange={(e) => setAlvoId(e.target.value)}
        >
          <option value="">Escolha</option>
          {escopo === "veiculo"
            ? (veiculos ?? []).map((v) => (
                <option key={v._id} value={v._id}>
                  {v.placa} — {v.marca} {v.modelo}
                </option>
              ))
            : (motoristas ?? []).map((m) => (
                <option key={m._id} value={m._id}>
                  {m.nome}
                </option>
              ))}
        </Selecao>

        <Selecao
          label="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as Tipo)}
        >
          {tiposDoEscopo.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </Selecao>

        <Campo
          label="Vencimento"
          type="date"
          value={vencimento}
          onChange={(e) => setVencimento(e.target.value)}
        />
        <Campo
          label={tipo === "seguro" ? "Nº da apólice" : "Identificador"}
          value={identificador}
          onChange={(e) => setIdentificador(e.target.value)}
        />
        {tipo === "seguro" && (
          <Campo
            label="Seguradora"
            value={emissora}
            onChange={(e) => setEmissora(e.target.value)}
          />
        )}
        <Campo
          label="Valor (R$, opcional)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
        <Selecao
          label="Quem paga"
          value={responsavel}
          onChange={(e) =>
            setResponsavel(
              e.target.value as (typeof responsaveisFinanceiros)[number],
            )
          }
        >
          {responsaveisFinanceiros.map((r) => (
            <option key={r} value={r}>
              {rotuloResponsavel[r]}
            </option>
          ))}
        </Selecao>
      </div>

      <EnvioArquivo
        rotulo="Arquivo do documento"
        aceita="image/*,application/pdf"
        storageId={arquivoId}
        aoEnviar={setArquivoId}
      />

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex gap-2">
        <Botao
          disabled={ocupado || !alvoId || !vencimento}
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await registrar({
                escopo,
                veiculoId:
                  escopo === "veiculo" ? (alvoId as Id<"veiculos">) : undefined,
                motoristaId:
                  escopo === "motorista"
                    ? (alvoId as Id<"motoristas">)
                    : undefined,
                tipo,
                identificador: identificador || undefined,
                emissora: emissora || undefined,
                vencimentoEm: inputParaTimestamp(vencimento)!,
                valor: centavos > 0 ? centavos : undefined,
                responsavelFinanceiro: responsavel,
                arquivoId: arquivoId ?? undefined,
              });
              aoTerminar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Cadastrar documento
        </Botao>
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}
