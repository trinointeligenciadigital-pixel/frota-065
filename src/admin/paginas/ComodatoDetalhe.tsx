import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { formatarData, formatarDataHora } from "../../ui/datas";
import {
  mensagemErro,
  responsabilidadesContrato,
  rotuloAngulo,
  rotuloGravidade,
  rotuloNivelCombustivel,
  rotuloResponsavel,
  rotuloSituacaoItem,
  rotuloStatusContrato,
  rotuloTipoChecklist,
  itensChecklistPadrao,
} from "../../ui/labels";
import { EnvioArquivo } from "../EnvioArquivo";
import {
  ChecklistComodato,
  angulosFaltando,
  checklistVazio,
  paraMutation,
  type ValorChecklist,
} from "../ChecklistComodato";

// Chave vinda do banco é string: checklist antigo pode ter item que saiu da
// lista padrão, e a tela mostra a chave crua em vez de quebrar.
const rotuloItem = new Map<string, string>(
  itensChecklistPadrao.map((i) => [i.chave, i.rotulo]),
);

export function ComodatoDetalhe({ papel }: { papel: "admin" | "gestor" }) {
  const { id } = useParams<{ id: string }>();
  const [agora] = useState(() => Date.now());
  const contrato = useQuery(api.comodatos.obter, {
    contratoId: id as Id<"contratosComodato">,
    agora,
  });

  if (contrato === undefined) {
    return <p className="text-sm text-muted-ink">Carregando…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/veiculos/${contrato.veiculoId}`}
              className="font-mono text-2xl font-semibold tracking-wider hover:text-primary"
            >
              {contrato.placa}
            </Link>
            <Selo cor={contrato.status === "ativo" ? "amarelo" : "cinza"}>
              {rotuloStatusContrato[contrato.status]}
            </Selo>
          </div>
          <p className="text-sm text-muted-ink">
            Contrato {contrato.numero} ·{" "}
            <Link
              to={`/motoristas/${contrato.motoristaId}`}
              className="hover:text-primary"
            >
              {contrato.motorista?.nome ?? "—"}
            </Link>
          </p>
        </div>
        <div className="flex gap-2">
          <Link to={`/comodatos/${contrato._id}/termo`}>
            <Botao variante="secundario">Termo</Botao>
          </Link>
          <Link to="/comodatos">
            <Botao variante="fantasma">Voltar</Botao>
          </Link>
        </div>
      </div>

      {contrato.status === "ativo" && contrato.diasAtrasoCheckIn > 0 && (
        <div className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
          <strong className="font-semibold">
            Check-in atrasado há {contrato.diasAtrasoCheckIn} dia
            {contrato.diasAtrasoCheckIn === 1 ? "" : "s"}.
          </strong>{" "}
          A cadência combinada é de {contrato.checkInCadaDias} dias.
        </div>
      )}

      <Cartao className="p-5">
        <h2 className="text-sm font-semibold">Contrato</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-ink">Entrega</dt>
            <dd>{formatarData(contrato.inicioEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Fim previsto</dt>
            <dd>{formatarData(contrato.fimPrevistoEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Devolução</dt>
            <dd>{formatarData(contrato.encerradoEm)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Cidade de operação</dt>
            <dd>{contrato.cidadeOperacao ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Hodômetro na entrega</dt>
            <dd>{contrato.hodometroEntrega.toLocaleString("pt-BR")} km</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Hodômetro na devolução</dt>
            <dd>
              {contrato.hodometroDevolucao !== undefined
                ? `${contrato.hodometroDevolucao.toLocaleString("pt-BR")} km`
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Cadência de check-in</dt>
            <dd>{contrato.checkInCadaDias} dias</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-ink">Próximo check-in</dt>
            <dd>
              {contrato.status === "ativo"
                ? formatarData(contrato.proximoCheckInEm)
                : "—"}
            </dd>
          </div>
        </dl>

        {(contrato.revisaoCadaKm || contrato.revisaoCadaDias) && (
          <p className="mt-3 text-xs text-muted-ink">
            Revisão obrigatória:{" "}
            {contrato.revisaoCadaKm
              ? `a cada ${contrato.revisaoCadaKm.toLocaleString("pt-BR")} km`
              : ""}
            {contrato.revisaoCadaKm && contrato.revisaoCadaDias ? " ou " : ""}
            {contrato.revisaoCadaDias
              ? `a cada ${contrato.revisaoCadaDias} dias`
              : ""}
            .
          </p>
        )}

        {contrato.observacoes && (
          <p className="mt-3 rounded-lg bg-chip p-2.5 text-xs text-ink">
            {contrato.observacoes}
          </p>
        )}
      </Cartao>

      <Cartao className="p-5">
        <h2 className="text-sm font-semibold">Quem paga o quê</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {responsabilidadesContrato.map((r) => (
            <div key={r.chave}>
              <dt className="text-xs text-muted-ink">{r.rotulo}</dt>
              <dd className="font-medium">
                {rotuloResponsavel[contrato[r.chave]]}
              </dd>
            </div>
          ))}
        </dl>
      </Cartao>

      <Termo contrato={contrato} />

      <CheckIns contrato={contrato} />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Entrega e devolução</h2>
        {contrato.checklists.length === 0 ? (
          <Cartao className="p-5 text-sm text-muted-ink">
            Nenhum checklist registrado.
          </Cartao>
        ) : (
          contrato.checklists
            .slice()
            .sort((a, b) => a.registradoEm - b.registradoEm)
            .map((c) => (
              <Cartao key={c._id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {rotuloTipoChecklist[c.tipo]}
                  </h3>
                  <span className="text-xs text-muted-ink">
                    {formatarDataHora(c.registradoEm)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-ink">
                  Hodômetro: {c.hodometro.toLocaleString("pt-BR")} km
                  {c.nivelCombustivel
                    ? ` · combustível ${rotuloNivelCombustivel[c.nivelCombustivel]}`
                    : ""}
                </p>

                {c.itens.some((i) => i.situacao !== "ok") && (
                  <ul className="mt-3 space-y-1.5">
                    {c.itens
                      .filter((i) => i.situacao !== "ok")
                      .map((i) => (
                        <li
                          key={i.chave}
                          className="rounded-lg bg-crit-soft px-3 py-2 text-xs text-crit"
                        >
                          <span className="font-medium">
                            {rotuloItem.get(i.chave) ?? i.chave}
                          </span>{" "}
                          — {rotuloSituacaoItem[i.situacao]}
                          {i.gravidade ? ` (${rotuloGravidade[i.gravidade]})` : ""}
                          {i.observacao ? `: ${i.observacao}` : ""}
                        </li>
                      ))}
                  </ul>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {c.fotos.map((f, indice) =>
                    f.url ? (
                      <a
                        key={`${f.angulo}-${indice}`}
                        href={f.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group block"
                      >
                        <img
                          src={f.url}
                          alt={rotuloAngulo[f.angulo] ?? f.angulo}
                          className="h-28 w-full rounded-lg object-cover"
                        />
                        <span className="mt-1 block text-xs text-muted-ink group-hover:text-primary">
                          {rotuloAngulo[f.angulo] ?? f.angulo}
                        </span>
                      </a>
                    ) : null,
                  )}
                </div>
              </Cartao>
            ))
        )}
      </section>

      {contrato.status === "ativo" && (
        <Devolucao
          contratoId={contrato._id}
          hodometroAtual={contrato.veiculo?.hodometroAtual ?? 0}
          hodometroEntrega={contrato.hodometroEntrega}
          papel={papel}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────

function Termo({
  contrato,
}: {
  contrato: {
    _id: Id<"contratosComodato">;
    termoGeradoEm?: number;
    termoUrl: string | null;
  };
}) {
  const anexar = useMutation(api.comodatos.anexarTermo);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <Cartao className="space-y-3 p-5">
      <div>
        <h2 className="text-sm font-semibold">Termo de comodato</h2>
        <p className="text-xs text-muted-ink">
          O sistema gera o termo para impressão. O PDF assinado volta aqui como
          anexo — é ele que vale numa discussão.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-ink">
        {contrato.termoGeradoEm && (
          <span>Gerado em {formatarDataHora(contrato.termoGeradoEm)}.</span>
        )}
        {contrato.termoUrl ? (
          <a
            href={contrato.termoUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary hover:underline"
          >
            Ver termo assinado
          </a>
        ) : (
          <span className="text-warn">Termo assinado ainda não anexado.</span>
        )}
      </div>

      <EnvioArquivo
        rotulo="Termo assinado (PDF ou foto)"
        aceita="application/pdf,image/*"
        storageId={null}
        aoEnviar={async (storageId) => {
          if (!storageId) return;
          setErro(null);
          try {
            await anexar({ contratoId: contrato._id, storageId });
          } catch (err) {
            setErro(mensagemErro(err));
          }
        }}
      />
      {erro && <p className="text-sm text-crit">{erro}</p>}
    </Cartao>
  );
}

// ─────────────────────────────────────────────────────────────────────────

function CheckIns({
  contrato,
}: {
  contrato: {
    checkIns: {
      _id: Id<"checkIns">;
      hodometro: number;
      registradoEm: number;
      observacoes?: string;
      fotoUrl: string | null;
    }[];
  };
}) {
  return (
    <Cartao className="p-5">
      <h2 className="text-sm font-semibold">
        Check-ins{" "}
        <span className="font-normal text-muted-ink">
          ({contrato.checkIns.length})
        </span>
      </h2>
      {contrato.checkIns.length === 0 ? (
        <p className="mt-2 text-sm text-muted-ink">
          Nenhum check-in registrado. O comodatário registra pelo QR do veículo.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {contrato.checkIns.map((c) => (
            <li
              key={c._id}
              className="flex items-center gap-3 rounded-lg bg-ground p-2.5"
            >
              {c.fotoUrl && (
                <a href={c.fotoUrl} target="_blank" rel="noreferrer">
                  <img
                    src={c.fotoUrl}
                    alt="Hodômetro"
                    className="h-14 w-20 shrink-0 rounded-md object-cover"
                  />
                </a>
              )}
              <div className="min-w-0 text-sm">
                <div className="font-medium">
                  {c.hodometro.toLocaleString("pt-BR")} km
                </div>
                <div className="text-xs text-muted-ink">
                  {formatarDataHora(c.registradoEm)}
                </div>
                {c.observacoes && (
                  <div className="truncate text-xs text-muted-ink">
                    {c.observacoes}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

// ─────────────────────────────────────────────────────────────────────────

function Devolucao({
  contratoId,
  hodometroAtual,
  hodometroEntrega,
  papel,
}: {
  contratoId: Id<"contratosComodato">;
  hodometroAtual: number;
  hodometroEntrega: number;
  papel: "admin" | "gestor";
}) {
  const navegar = useNavigate();
  const encerrar = useMutation(api.comodatos.encerrar);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState<ValorChecklist>(() =>
    checklistVazio(hodometroAtual),
  );
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const faltando = angulosFaltando(valor);

  async function confirmar() {
    setErro(null);
    setEnviando(true);
    try {
      await encerrar({
        contratoId,
        devolucao: paraMutation(valor),
        observacoes: observacoes.trim() || undefined,
      });
      navegar("/comodatos");
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <Cartao className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Devolução</h2>
          <p className="text-xs text-muted-ink">
            Encerra o contrato, devolve o veículo ao uso comum e revoga o acesso
            do comodatário. Exige as seis fotos, como a entrega.
          </p>
        </div>
        <Botao
          variante={aberto ? "fantasma" : "secundario"}
          onClick={() => setAberto((v) => !v)}
        >
          {aberto ? "Cancelar" : "Registrar devolução"}
        </Botao>
      </div>

      {aberto && (
        <div className="space-y-4 border-t border-line pt-4">
          <p className="text-xs text-muted-ink">
            Hodômetro na entrega:{" "}
            {hodometroEntrega.toLocaleString("pt-BR")} km. A devolução não pode
            ser menor.
          </p>

          <ChecklistComodato
            valor={valor}
            aoMudar={setValor}
            hodometroAtual={hodometroAtual}
          />

          <Campo
            label="Observações da devolução"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />

          {erro && (
            <p className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit">
              {erro}
            </p>
          )}

          {papel !== "admin" && (
            <p className="text-xs text-muted-ink">
              Gestores também encerram comodato — a ação fica registrada em
              logsAuditoria com o seu nome.
            </p>
          )}

          <Botao
            variante="perigo"
            disabled={enviando || !valor.hodometro || faltando.length > 0}
            onClick={confirmar}
          >
            {enviando ? "Encerrando…" : "Encerrar comodato"}
          </Botao>
        </div>
      )}
    </Cartao>
  );
}
