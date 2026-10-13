import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useAgora } from "@/lib/agora";
import {
  EmptyState,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
} from "@/components/patterns";
import { Botao, Campo, Selecao } from "../ui/primitives";
import { formatarData, inputParaTimestamp } from "../ui/datas";
import { centavosParaTexto, digitosParaCentavos, formatarMoeda } from "../ui/moeda";
import {
  mensagemErro,
  responsaveisFinanceiros,
  rotuloResponsavel,
} from "../ui/labels";
import { EnvioArquivo } from "./EnvioArquivo";

// Peças de documento que a tela Documentos, o cadastro do veículo e os
// detalhes de veículo e motorista dividem. O documento é um só; o lugar de
// onde o gestor chega até ele é que muda.

export type DocumentoEnriquecido = FunctionReturnType<
  typeof api.documentos.porVeiculo
>[number];

type Responsavel = (typeof responsaveisFinanceiros)[number];

// Os do veículo que o cadastro pergunta, nesta ordem. "Outro" fica na tela
// Documentos: não tem linha fixa porque não tem nome fixo.
export const TIPOS_DO_VEICULO = [
  { valor: "crlv", rotulo: "CRLV" },
  { valor: "licenciamento", rotulo: "Licenciamento" },
  { valor: "ipva", rotulo: "IPVA" },
  { valor: "seguro", rotulo: "Seguro" },
] as const;

export type TipoDoVeiculo = (typeof TIPOS_DO_VEICULO)[number]["valor"];

// A situação sempre vem escrita junto da cor — sob sol, âmbar e verde viram o
// mesmo cinza claro.
export function SeloSituacao({
  situacao,
  dias,
}: {
  situacao: string;
  dias: number;
}) {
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

export function LinkArquivo({
  storageId,
  rotulo = "ver arquivo",
}: {
  storageId: Id<"_storage">;
  rotulo?: string;
}) {
  const url = useQuery(api.arquivos.urlDeArquivo, { storageId });
  if (!url) return <span>{rotulo}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-ink underline underline-offset-2 hover:text-muted-ink"
    >
      {rotulo}
    </a>
  );
}

// Renovar cria o documento novo e arquiva o antigo, com o vínculo entre os
// dois. Editar a data do velho apagaria a história — e é a história que
// responde "desde quando esse veículo está irregular?".
//
// Os botões são `type="button"`: este formulário também mora dentro do
// cadastro do veículo, e um submit ali salvaria o veículo no lugar.
export function FormularioRenovacao({
  documento: d,
  aoTerminar,
}: {
  documento: {
    _id: Id<"documentos">;
    identificador?: string;
    valor?: number;
  };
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
          type="button"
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
        <Botao type="button" variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// No cadastro do veículo
// ─────────────────────────────────────────────────────────────────────────

export type RascunhoDocumento = {
  vencimento: string;
  identificador: string;
  emissora: string;
  centavos: number;
  responsavel: Responsavel;
  arquivoId: Id<"_storage"> | null;
};

export type RascunhoDocumentos = Record<TipoDoVeiculo, RascunhoDocumento>;

const vazio = (): RascunhoDocumento => ({
  vencimento: "",
  identificador: "",
  emissora: "",
  centavos: 0,
  responsavel: "empresa",
  arquivoId: null,
});

export function rascunhoDocumentosVazio(): RascunhoDocumentos {
  return { crlv: vazio(), licenciamento: vazio(), ipva: vazio(), seguro: vazio() };
}

// Linha sem vencimento não é documento: é o gestor dizendo "depois".
export function documentosDoRascunho(rascunho: RascunhoDocumentos) {
  return TIPOS_DO_VEICULO.flatMap(({ valor: tipo }) => {
    const r = rascunho[tipo];
    if (!r.vencimento) return [];
    return [
      {
        tipo,
        vencimentoEm: inputParaTimestamp(r.vencimento)!,
        identificador: r.identificador || undefined,
        emissora: tipo === "seguro" ? r.emissora || undefined : undefined,
        valor: r.centavos > 0 ? r.centavos : undefined,
        responsavelFinanceiro: r.responsavel,
        arquivoId: r.arquivoId ?? undefined,
      },
    ];
  });
}

// Uma linha por tipo, divididas por traço — sem cartão dentro do cartão do
// formulário. Tipo já em vigor (na edição) mostra a situação e "Renovar";
// tipo sem documento pede só o vencimento, e o resto aparece quando ele vem.
export function DocumentosNoCadastro({
  veiculoId,
  rascunho,
  aoMudar,
}: {
  veiculoId?: Id<"veiculos">;
  rascunho: RascunhoDocumentos;
  aoMudar: (r: RascunhoDocumentos) => void;
}) {
  const agora = useAgora();
  const existentes = useQuery(
    api.documentos.porVeiculo,
    veiculoId ? { veiculoId, agora } : "skip",
  );
  const ativos = (existentes ?? []).filter((d) => d.situacao !== "renovado");

  function mudar(tipo: TipoDoVeiculo, campos: Partial<RascunhoDocumento>) {
    aoMudar({ ...rascunho, [tipo]: { ...rascunho[tipo], ...campos } });
  }

  return (
    <section
      aria-labelledby="documentos-do-cadastro"
      className="space-y-1 border-t border-line pt-5"
    >
      <h2 id="documentos-do-cadastro" className="text-base font-semibold text-ink">
        Documentos
      </h2>
      <p className="text-xs text-muted-ink">
        Opcional. Preencha o vencimento de cada um para cadastrar junto com o
        veículo; dá para fazer depois, aqui ou em Documentos.
      </p>
      {veiculoId && existentes === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : (
        <ul className="divide-y divide-line">
          {TIPOS_DO_VEICULO.map(({ valor: tipo, rotulo }) => {
            const ativo = ativos.find((d) => d.tipo === tipo);
            return (
              <li key={tipo} className="py-4">
                {ativo ? (
                  <DocumentoEmVigor rotulo={rotulo} documento={ativo} />
                ) : (
                  <DocumentoNovo
                    tipo={tipo}
                    rotulo={rotulo}
                    valor={rascunho[tipo]}
                    aoMudar={(campos) => mudar(tipo, campos)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DocumentoEmVigor({
  rotulo,
  documento: d,
}: {
  rotulo: string;
  documento: DocumentoEnriquecido;
}) {
  const [renovando, setRenovando] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-ink">{rotulo}</span>
            <SeloSituacao situacao={d.situacao} dias={d.diasRestantes} />
          </div>
          <p className="mt-1 text-xs text-muted-ink">
            Vence em{" "}
            <span className="tabular-nums">{formatarData(d.vencimentoEm)}</span>
            {d.identificador ? ` · nº ${d.identificador}` : ""}
            {d.emissora ? ` · ${d.emissora}` : ""}
            {d.arquivoId && (
              <>
                {" · "}
                <LinkArquivo storageId={d.arquivoId} />
              </>
            )}
          </p>
        </div>
        <Botao
          type="button"
          variante="secundario"
          onClick={() => setRenovando((v) => !v)}
        >
          {renovando ? "Cancelar" : "Renovar"}
        </Botao>
      </div>
      {renovando && (
        <FormularioRenovacao documento={d} aoTerminar={() => setRenovando(false)} />
      )}
    </div>
  );
}

function DocumentoNovo({
  tipo,
  rotulo,
  valor: r,
  aoMudar,
}: {
  tipo: TipoDoVeiculo;
  rotulo: string;
  valor: RascunhoDocumento;
  aoMudar: (campos: Partial<RascunhoDocumento>) => void;
}) {
  const preenchendo = r.vencimento !== "";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          label={`${rotulo}: vencimento`}
          type="date"
          value={r.vencimento}
          onChange={(e) => aoMudar({ vencimento: e.target.value })}
          hint={preenchendo ? undefined : "Em branco: não cadastra agora."}
        />
        {preenchendo && (
          <Campo
            label={tipo === "seguro" ? "Nº da apólice" : "Nº (opcional)"}
            value={r.identificador}
            onChange={(e) => aoMudar({ identificador: e.target.value })}
          />
        )}
        {preenchendo && tipo === "seguro" && (
          <Campo
            label="Seguradora"
            value={r.emissora}
            onChange={(e) => aoMudar({ emissora: e.target.value })}
          />
        )}
        {preenchendo && (
          <Campo
            label="Valor (R$, opcional)"
            value={centavosParaTexto(r.centavos)}
            onChange={(e) =>
              aoMudar({ centavos: digitosParaCentavos(e.target.value) })
            }
            inputMode="numeric"
            className="text-right tabular-nums"
          />
        )}
        {preenchendo && (
          <Selecao
            label="Quem paga"
            value={r.responsavel}
            onChange={(e) =>
              aoMudar({ responsavel: e.target.value as Responsavel })
            }
          >
            {responsaveisFinanceiros.map((resp) => (
              <option key={resp} value={resp}>
                {rotuloResponsavel[resp]}
              </option>
            ))}
          </Selecao>
        )}
      </div>
      {preenchendo && (
        <EnvioArquivo
          rotulo={`Arquivo do ${rotulo} (opcional)`}
          aceita="image/*,application/pdf"
          storageId={r.arquivoId}
          aoEnviar={(arquivoId) => aoMudar({ arquivoId })}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// No detalhe do veículo
// ─────────────────────────────────────────────────────────────────────────

export function DocumentosDoVeiculo({ veiculoId }: { veiculoId: Id<"veiculos"> }) {
  const agora = useAgora();
  const documentos = useQuery(api.documentos.porVeiculo, { veiculoId, agora });
  const ativos = (documentos ?? [])
    .filter((d) => d.situacao !== "renovado")
    .sort((a, b) => a.vencimentoEm - b.vencimentoEm);
  const faltando = TIPOS_DO_VEICULO.filter(
    (t) => !ativos.some((d) => d.tipo === t.valor),
  );

  return (
    <SectionCard
      title="Documentos"
      action={
        <Link
          to={`/veiculos/${veiculoId}/editar`}
          className="text-xs font-medium text-ink hover:text-muted-ink"
        >
          Cadastrar ou renovar →
        </Link>
      }
    >
      {documentos === undefined ? (
        <LoadingSkeleton variant="row" count={2} />
      ) : ativos.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={FileText}
          title="Nenhum documento deste veículo."
          description="CRLV, licenciamento, IPVA e seguro entram no cadastro do veículo."
          action={
            <Link to={`/veiculos/${veiculoId}/editar`}>
              <Botao variante="secundario">Cadastrar documentos</Botao>
            </Link>
          }
        />
      ) : (
        <>
          <ul className="space-y-2">
            {ativos.map((d) => (
              <li
                key={d._id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <span className="text-ink">
                    {TIPOS_DO_VEICULO.find((t) => t.valor === d.tipo)?.rotulo ??
                      "Outro"}
                  </span>
                  <SeloSituacao situacao={d.situacao} dias={d.diasRestantes} />
                </span>
                <span className="text-xs text-muted-ink">
                  vence em{" "}
                  <span className="tabular-nums">
                    {formatarData(d.vencimentoEm)}
                  </span>
                  {d.valor !== undefined && ` · ${formatarMoeda(d.valor)}`}
                  {d.arquivoId && (
                    <>
                      {" · "}
                      <LinkArquivo storageId={d.arquivoId} />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {faltando.length > 0 && (
            <p className="mt-3 text-xs text-muted-ink">
              Sem {faltando.map((t) => t.rotulo).join(", ")} cadastrado
              {faltando.length === 1 ? "" : "s"}.
            </p>
          )}
        </>
      )}
    </SectionCard>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// No detalhe do motorista
// ─────────────────────────────────────────────────────────────────────────

// A data mora no cadastro; a situação e o arquivo, no documento CNH que o
// cadastro mantém. Esta linha junta os dois onde o gestor olha.
export function SituacaoDaCnh({ motoristaId }: { motoristaId: Id<"motoristas"> }) {
  const agora = useAgora();
  const documentos = useQuery(api.documentos.porMotorista, { motoristaId, agora });
  const cnh = (documentos ?? [])
    .filter((d) => d.tipo === "cnh" && d.situacao !== "renovado")
    .sort((a, b) => b.vencimentoEm - a.vencimentoEm)[0];
  if (!cnh) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-ink">
      <span>Documento CNH</span>
      <SeloSituacao situacao={cnh.situacao} dias={cnh.diasRestantes} />
      {cnh.arquivoId && <LinkArquivo storageId={cnh.arquivoId} />}
    </p>
  );
}
