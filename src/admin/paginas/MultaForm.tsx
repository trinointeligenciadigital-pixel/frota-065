import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao } from "../../ui/primitives";
import { inputParaTimestamp, timestampParaInput } from "../../ui/datas";
import { centavosParaTexto, digitosParaCentavos } from "../../ui/moeda";
import {
  gravidadesMulta,
  mensagemErro,
  responsaveisFinanceiros,
  rotuloResponsavel,
} from "../../ui/labels";
import { EnvioArquivo } from "../EnvioArquivo";

type Gravidade = (typeof gravidadesMulta)[number]["valor"];

export function MultaForm() {
  const navigate = useNavigate();
  const veiculos = useQuery(api.veiculos.listar, {});
  const registrar = useMutation(api.multas.registrar);

  const hoje = timestampParaInput(Date.now());
  const [form, setForm] = useState({
    veiculoId: "",
    autoInfracao: "",
    orgaoAutuador: "",
    cometidaEm: "",
    notificadaEm: hoje,
    local: "",
    descricao: "",
    pontos: "",
    gravidade: "media" as Gravidade,
    responsavelFinanceiro: "empresa" as (typeof responsaveisFinanceiros)[number],
  });
  const [centavos, setCentavos] = useState(0);
  const [anexoId, setAnexoId] = useState<Id<"_storage"> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function set<K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  // A gravidade já sugere os pontos da tabela do CTB, mas o campo continua
  // editável: o auto é que manda, e ele às vezes diverge.
  function escolherGravidade(g: Gravidade) {
    const padrao = gravidadesMulta.find((x) => x.valor === g);
    setForm((f) => ({
      ...f,
      gravidade: g,
      pontos: f.pontos === "" ? String(padrao?.pontos ?? "") : f.pontos,
    }));
  }

  const prazoPrevisto = form.notificadaEm
    ? inputParaTimestamp(form.notificadaEm)
    : undefined;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const cometidaEm = inputParaTimestamp(form.cometidaEm);
    const notificadaEm = inputParaTimestamp(form.notificadaEm);
    if (!form.veiculoId || !cometidaEm || !notificadaEm) {
      setErro("Veículo, data da infração e data da notificação são obrigatórios.");
      return;
    }
    setEnviando(true);
    try {
      const r = await registrar({
        veiculoId: form.veiculoId as Id<"veiculos">,
        autoInfracao: form.autoInfracao,
        orgaoAutuador: form.orgaoAutuador,
        cometidaEm,
        notificadaEm,
        local: form.local,
        descricao: form.descricao,
        valor: centavos,
        pontos: Number(form.pontos || 0),
        gravidade: form.gravidade,
        responsavelFinanceiro: form.responsavelFinanceiro,
        anexoId: anexoId ?? undefined,
      });
      navigate(`/multas/${r.multaId}`);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Lançar multa</h1>

      <Cartao className="p-6">
        <form onSubmit={enviar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Selecao
              label="Veículo"
              value={form.veiculoId}
              onChange={(e) => set("veiculoId", e.target.value)}
              className="sm:col-span-2"
            >
              <option value="">Escolha o veículo autuado</option>
              {(veiculos ?? []).map((v) => (
                <option key={v._id} value={v._id}>
                  {v.placa} — {v.marca} {v.modelo}
                </option>
              ))}
            </Selecao>

            <Campo
              label="Auto de infração"
              value={form.autoInfracao}
              onChange={(e) =>
                set("autoInfracao", e.target.value.toUpperCase().trim())
              }
              required
            />
            <Campo
              label="Órgão autuador"
              value={form.orgaoAutuador}
              onChange={(e) => set("orgaoAutuador", e.target.value)}
              placeholder="DETRAN-MT, PRF, Prefeitura…"
              required
            />

            <Campo
              label="Data da infração"
              type="date"
              value={form.cometidaEm}
              onChange={(e) => set("cometidaEm", e.target.value)}
              hint="É esta data que identifica quem estava com o veículo."
              required
            />
            <Campo
              label="Data da notificação"
              type="date"
              value={form.notificadaEm}
              onChange={(e) => set("notificadaEm", e.target.value)}
              hint="O prazo de 30 dias conta daqui — não da infração."
              required
            />

            <Campo
              label="Local"
              value={form.local}
              onChange={(e) => set("local", e.target.value)}
              className="sm:col-span-2"
              placeholder="BR-070, km 12, sentido Cuiabá"
              required
            />
            <Campo
              label="Descrição da infração"
              value={form.descricao}
              onChange={(e) => set("descricao", e.target.value)}
              className="sm:col-span-2"
              placeholder="Excesso de velocidade em até 20%"
              required
            />

            <Selecao
              label="Gravidade"
              value={form.gravidade}
              onChange={(e) => escolherGravidade(e.target.value as Gravidade)}
            >
              {gravidadesMulta.map((g) => (
                <option key={g.valor} value={g.valor}>
                  {g.rotulo} — {g.pontos} pontos
                </option>
              ))}
            </Selecao>
            <Campo
              label="Pontos na CNH"
              value={form.pontos}
              onChange={(e) =>
                set("pontos", e.target.value.replace(/\D/g, "").slice(0, 1))
              }
              inputMode="numeric"
            />

            <Campo
              label="Valor (R$)"
              value={centavosParaTexto(centavos)}
              onChange={(e) => setCentavos(digitosParaCentavos(e.target.value))}
              inputMode="numeric"
              className="text-right font-mono"
            />
            <Selecao
              label="Quem paga"
              value={form.responsavelFinanceiro}
              onChange={(e) =>
                set(
                  "responsavelFinanceiro",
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
            rotulo="Cópia da notificação"
            aceita="image/*,application/pdf"
            storageId={anexoId}
            aoEnviar={setAnexoId}
          />

          {prazoPrevisto && (
            <p className="rounded-lg bg-info-soft px-3 py-2 text-sm text-info">
              Prazo para indicar o condutor:{" "}
              <strong className="font-semibold">
                {new Date(prazoPrevisto + 30 * 24 * 60 * 60 * 1000).toLocaleDateString(
                  "pt-BR",
                  { timeZone: "America/Cuiaba" },
                )}
              </strong>
              . Ao salvar, o sistema sugere quem estava com o veículo na data da
              infração — mas a indicação só é gravada quando você confirmar.
            </p>
          )}

          {erro && <p className="text-sm text-crit">{erro}</p>}

          <div className="flex gap-3 pt-2">
            <Botao type="submit" disabled={enviando || centavos <= 0}>
              {enviando ? "Salvando…" : "Lançar multa"}
            </Botao>
            <Botao
              type="button"
              variante="secundario"
              onClick={() => navigate(-1)}
            >
              Cancelar
            </Botao>
          </div>
        </form>
      </Cartao>
    </div>
  );
}
