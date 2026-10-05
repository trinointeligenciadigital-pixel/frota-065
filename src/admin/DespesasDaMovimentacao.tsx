import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Botao, Campo, Selecao } from "../ui/primitives";
import { formatarData, inputParaTimestamp, timestampParaInput } from "../ui/datas";
import { centavosParaTexto, digitosParaCentavos, formatarMoeda } from "../ui/moeda";
import {
  categoriasDespesa,
  mensagemErro,
  responsaveisFinanceiros,
  rotuloCategoriaDespesa,
  rotuloResponsavel,
  type CategoriaDespesa,
} from "../ui/labels";
import { EnvioArquivo } from "./EnvioArquivo";

type Responsavel = "empresa" | "comodatario" | "motorista";

// As despesas de uma movimentação, do lado do gestor.
//
// O que esta tela existe para resolver não é listar gasto — é separar o que a
// empresa pagou do que o comodatário ou o motorista pagou. Por isso o total
// aparece quebrado por responsável e nunca somado num número só: o número só
// interessa quando se sabe de quem ele é.
export function DespesasDaMovimentacao({
  movimentacaoId,
  papel,
}: {
  movimentacaoId: Id<"movimentacoes">;
  papel: "admin" | "gestor";
}) {
  const dados = useQuery(api.despesas.porMovimentacao, { movimentacaoId });
  const [lancando, setLancando] = useState(false);

  if (dados === undefined) {
    return <p className="text-xs text-muted-ink">Carregando despesas…</p>;
  }

  const { itens, totais } = dados;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span>
          <span className="text-xs text-muted-ink">Empresa </span>
          <span className="tabular-nums font-semibold">
            {formatarMoeda(totais.empresa)}
          </span>
        </span>
        <span className="text-muted-ink">
          <span className="text-xs">Comodatário </span>
          <span className="tabular-nums">{formatarMoeda(totais.comodatario)}</span>
        </span>
        <span className="text-muted-ink">
          <span className="text-xs">Motorista </span>
          <span className="tabular-nums">{formatarMoeda(totais.motorista)}</span>
        </span>
      </div>

      {itens.length === 0 ? (
        <p className="text-xs text-muted-ink">
          Nenhuma despesa lançada nesta movimentação.
        </p>
      ) : (
        <ul className="space-y-2">
          {itens.map((d) => (
            <LinhaDespesa key={d._id} despesa={d} papel={papel} />
          ))}
        </ul>
      )}

      {lancando ? (
        <FormularioDespesa
          movimentacaoId={movimentacaoId}
          aoFechar={() => setLancando(false)}
        />
      ) : (
        <Botao variante="secundario" onClick={() => setLancando(true)}>
          Lançar despesa
        </Botao>
      )}
    </div>
  );
}

type Despesa = {
  _id: Id<"despesasViagem">;
  categoria: CategoriaDespesa;
  descricao?: string;
  valor: number;
  dataEm: number;
  responsavelFinanceiro: Responsavel;
  comprovanteId?: Id<"_storage">;
  motoristaNome: string;
};

function LinhaDespesa({
  despesa: d,
  papel,
}: {
  despesa: Despesa;
  papel: "admin" | "gestor";
}) {
  const reclassificar = useMutation(api.despesas.reclassificar);
  const remover = useMutation(api.despesas.remover);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function trocarResponsavel(valor: Responsavel) {
    setErro(null);
    setOcupado(true);
    try {
      await reclassificar({ despesaId: d._id, responsavelFinanceiro: valor });
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className="rounded-lg bg-chip p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {rotuloCategoriaDespesa[d.categoria]}
            {d.descricao ? (
              <span className="font-normal text-muted-ink"> · {d.descricao}</span>
            ) : null}
          </p>
          <p className="text-xs text-muted-ink">
            {formatarData(d.dataEm)} · {d.motoristaNome}
            {d.comprovanteId ? (
              <>
                {" · "}
                <LinkComprovante storageId={d.comprovanteId} />
              </>
            ) : (
              " · sem comprovante"
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="tabular-nums text-sm font-semibold">
            {formatarMoeda(d.valor)}
          </span>
          <select
            value={d.responsavelFinanceiro}
            disabled={ocupado}
            onChange={(e) =>
              void trocarResponsavel(e.target.value as Responsavel)
            }
            className="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink focus:border-primary focus:outline-none"
          >
            {responsaveisFinanceiros.map((r) => (
              <option key={r} value={r}>
                {rotuloResponsavel[r]}
              </option>
            ))}
          </select>
          {papel === "admin" && (
            <Botao
              variante="fantasma"
              className="px-2 py-1 text-xs"
              onClick={() => setMotivo(motivo === null ? "" : null)}
            >
              {motivo === null ? "Excluir" : "Cancelar"}
            </Botao>
          )}
        </div>
      </div>

      {motivo !== null && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <p className="text-xs text-muted-ink">
            A despesa some da lista, mas o registro inteiro fica em
            logsAuditoria com o motivo. Use para lançamento duplicado — para
            valor errado, corrija no lugar.
          </p>
          <Campo
            label="Motivo da exclusão"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Lançamento duplicado"
          />
          <Botao
            variante="perigo"
            disabled={ocupado || motivo.trim().length < 5}
            onClick={async () => {
              setErro(null);
              setOcupado(true);
              try {
                await remover({ despesaId: d._id, motivo });
              } catch (err) {
                setErro(mensagemErro(err));
                setOcupado(false);
              }
            }}
          >
            Excluir despesa
          </Botao>
        </div>
      )}

      {erro && <p className="mt-2 text-xs text-crit">{erro}</p>}
    </li>
  );
}

function LinkComprovante({ storageId }: { storageId: Id<"_storage"> }) {
  const url = useQuery(api.arquivos.urlDeArquivo, { storageId });
  if (!url) return <span>comprovante</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-primary hover:underline"
    >
      ver comprovante
    </a>
  );
}

// Lançamento pelo gestor: o comprovante que chegou no papel, depois da viagem.
// A data é editável aqui justamente porque o gasto é antigo — no celular do
// motorista ela é sempre a do servidor.
function FormularioDespesa({
  movimentacaoId,
  aoFechar,
}: {
  movimentacaoId: Id<"movimentacoes">;
  aoFechar: () => void;
}) {
  const registrar = useMutation(api.despesas.registrarPeloGestor);
  const [categoria, setCategoria] = useState<CategoriaDespesa>("pedagio");
  const [centavos, setCentavos] = useState(0);
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState(timestampParaInput(Date.now()));
  const [responsavel, setResponsavel] = useState<Responsavel>("empresa");
  const [comprovanteId, setComprovanteId] = useState<Id<"_storage"> | null>(
    null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const faltaDescricao = categoria === "outro" && !descricao.trim();

  return (
    <div className="space-y-3 rounded-lg border border-line p-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Selecao
          label="Categoria"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as CategoriaDespesa)}
        >
          {categoriasDespesa.map((c) => (
            <option key={c.chave} value={c.chave}>
              {c.rotulo}
            </option>
          ))}
        </Selecao>
        <Campo
          label="Valor (R$)"
          value={centavosParaTexto(centavos)}
          onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
          inputMode="numeric"
          className="text-right tabular-nums"
        />
        <Campo
          label="Data da despesa"
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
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
        <Campo
          label={
            categoria === "outro" ? "Descrição (obrigatória)" : "Descrição"
          }
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Praça do km 120"
        />
      </div>

      <EnvioArquivo
        rotulo="Comprovante"
        aceita="image/*,application/pdf"
        storageId={comprovanteId}
        aoEnviar={setComprovanteId}
      />

      {erro && <p className="text-sm text-crit">{erro}</p>}

      <div className="flex gap-2">
        <Botao variante="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao
          disabled={ocupado || centavos <= 0 || faltaDescricao}
          onClick={async () => {
            setErro(null);
            setOcupado(true);
            try {
              await registrar({
                movimentacaoId,
                categoria,
                valor: centavos,
                descricao: descricao.trim() || undefined,
                dataEm: inputParaTimestamp(data),
                responsavelFinanceiro: responsavel,
                comprovanteId: comprovanteId ?? undefined,
              });
              aoFechar();
            } catch (err) {
              setErro(mensagemErro(err));
            } finally {
              setOcupado(false);
            }
          }}
        >
          Lançar despesa
        </Botao>
      </div>
    </div>
  );
}
