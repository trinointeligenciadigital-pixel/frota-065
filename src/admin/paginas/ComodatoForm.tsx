import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao, Selo } from "../../ui/primitives";
import { inputParaTimestamp, timestampParaInput } from "../../ui/datas";
import {
  corStatusVeiculo,
  mensagemErro,
  responsabilidadesContrato,
  responsaveisFinanceiros,
  rotuloResponsavel,
  rotuloStatusVeiculo,
  rotuloTipoMotorista,
} from "../../ui/labels";
import {
  ChecklistComodato,
  angulosFaltando,
  checklistVazio,
  paraMutation,
  type ValorChecklist,
} from "../ChecklistComodato";

type Responsavel = (typeof responsaveisFinanceiros)[number];

// O padrão que a 065 pratica: o revendedor toca o custo de rodar, a empresa
// mantém o que é do ativo. É sugestão de partida — cada contrato pode divergir,
// e é por isso que o campo existe em cada lançamento e não só aqui.
const RESPONSABILIDADES_PADRAO: Record<string, Responsavel> = {
  manutencaoPorConta: "comodatario",
  combustivelPorConta: "comodatario",
  multasPorConta: "comodatario",
  avariasPorConta: "comodatario",
  seguroPorConta: "empresa",
  documentacaoPorConta: "empresa",
};

export function ComodatoForm() {
  const navegar = useNavigate();
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});
  const abrir = useMutation(api.comodatos.abrir);

  const [veiculoId, setVeiculoId] = useState<string>("");
  const [motoristaId, setMotoristaId] = useState<string>("");
  const [numero, setNumero] = useState("");
  const [cidadeOperacao, setCidadeOperacao] = useState("");
  const [inicio, setInicio] = useState(timestampParaInput(Date.now()));
  const [fimPrevisto, setFimPrevisto] = useState("");
  const [responsabilidades, setResponsabilidades] = useState(
    RESPONSABILIDADES_PADRAO,
  );
  const [checkInCadaDias, setCheckInCadaDias] = useState("7");
  const [revisaoCadaKm, setRevisaoCadaKm] = useState("");
  const [revisaoCadaDias, setRevisaoCadaDias] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [entrega, setEntrega] = useState<ValorChecklist>(() => checklistVazio(0));
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const veiculo = veiculos?.find((v) => v._id === veiculoId);
  const motorista = motoristas?.find((m) => m._id === motoristaId);
  const faltando = angulosFaltando(entrega);

  // Trocar de veículo troca o hodômetro sugerido: manter o número do carro
  // anterior é o caminho mais curto para registrar a entrega com a quilometragem
  // errada — e o hodômetro de entrega é a base de tudo que vier depois.
  function escolherVeiculo(id: string) {
    setVeiculoId(id);
    const novo = veiculos?.find((v) => v._id === id);
    setEntrega(checklistVazio(novo?.hodometroAtual ?? 0));
  }

  const podeEnviar =
    veiculoId !== "" &&
    motoristaId !== "" &&
    inicio !== "" &&
    entrega.hodometro !== "" &&
    faltando.length === 0 &&
    !enviando;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { contratoId } = await abrir({
        veiculoId: veiculoId as Id<"veiculos">,
        motoristaId: motoristaId as Id<"motoristas">,
        numero: numero.trim() || undefined,
        cidadeOperacao: cidadeOperacao.trim() || undefined,
        inicioEm: inputParaTimestamp(inicio) ?? Date.now(),
        fimPrevistoEm: inputParaTimestamp(fimPrevisto),
        manutencaoPorConta: responsabilidades.manutencaoPorConta,
        combustivelPorConta: responsabilidades.combustivelPorConta,
        multasPorConta: responsabilidades.multasPorConta,
        seguroPorConta: responsabilidades.seguroPorConta,
        documentacaoPorConta: responsabilidades.documentacaoPorConta,
        avariasPorConta: responsabilidades.avariasPorConta,
        checkInCadaDias: Number(checkInCadaDias),
        revisaoCadaKm: revisaoCadaKm ? Number(revisaoCadaKm) : undefined,
        revisaoCadaDias: revisaoCadaDias ? Number(revisaoCadaDias) : undefined,
        observacoes: observacoes.trim() || undefined,
        entrega: paraMutation(entrega),
      });
      navegar(`/comodatos/${contratoId}`);
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Novo comodato</h1>
        <p className="text-sm text-muted-ink">
          A entrega e o contrato são gravados juntos. Sem as seis fotos, o
          contrato não abre.
        </p>
      </div>

      <Cartao className="space-y-4 p-5">
        <h2 className="text-sm font-semibold">Partes</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Selecao
            label="Veículo"
            value={veiculoId}
            onChange={(e) => escolherVeiculo(e.target.value)}
            required
          >
            <option value="">Selecione…</option>
            {veiculos?.map((v) => (
              <option
                key={v._id}
                value={v._id}
                disabled={v.status === "em_comodato"}
              >
                {v.placa} · {v.marca} {v.modelo} ·{" "}
                {rotuloStatusVeiculo[v.status] ?? v.status}
              </option>
            ))}
          </Selecao>

          <Selecao
            label="Comodatário"
            value={motoristaId}
            onChange={(e) => setMotoristaId(e.target.value)}
            required
          >
            <option value="">Selecione…</option>
            {motoristas?.map((m) => (
              <option key={m._id} value={m._id}>
                {m.nome} · {rotuloTipoMotorista[m.tipo]}
              </option>
            ))}
          </Selecao>
        </div>

        {veiculo && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-ink">
            <Selo cor={corStatusVeiculo(veiculo.status)}>
              {rotuloStatusVeiculo[veiculo.status] ?? veiculo.status}
            </Selo>
            <span>
              Hodômetro atual:{" "}
              {veiculo.hodometroAtual.toLocaleString("pt-BR")} km
            </span>
          </div>
        )}

        {motorista && motorista.tipo !== "revendedor" && (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            {motorista.nome} está cadastrado como motorista interno. O comodato
            costuma ser de revendedor — confira antes de seguir.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Campo
            label="Número do contrato"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            placeholder="Gerado automaticamente"
            hint="Deixe vazio para o sistema numerar."
          />
          <Campo
            label="Cidade de operação"
            value={cidadeOperacao}
            onChange={(e) => setCidadeOperacao(e.target.value)}
          />
          <Campo
            label="Check-in a cada (dias)"
            value={checkInCadaDias}
            onChange={(e) =>
              setCheckInCadaDias(e.target.value.replace(/\D/g, ""))
            }
            inputMode="numeric"
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            label="Início do contrato"
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            required
          />
          <Campo
            label="Fim previsto (opcional)"
            type="date"
            value={fimPrevisto}
            onChange={(e) => setFimPrevisto(e.target.value)}
          />
        </div>
      </Cartao>

      <Cartao className="space-y-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Quem paga o quê</h2>
          <p className="text-xs text-muted-ink">
            Define o padrão do contrato. Cada lançamento herda como sugestão e
            pode divergir — o histórico não muda quando o combinado muda.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {responsabilidadesContrato.map((r) => (
            <Selecao
              key={r.chave}
              label={r.rotulo}
              value={responsabilidades[r.chave]}
              onChange={(e) =>
                setResponsabilidades((atual) => ({
                  ...atual,
                  [r.chave]: e.target.value as Responsavel,
                }))
              }
            >
              {responsaveisFinanceiros.map((v) => (
                <option key={v} value={v}>
                  {rotuloResponsavel[v]}
                </option>
              ))}
            </Selecao>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            label="Revisão a cada (km, opcional)"
            value={revisaoCadaKm}
            onChange={(e) => setRevisaoCadaKm(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
          />
          <Campo
            label="Revisão a cada (dias, opcional)"
            value={revisaoCadaDias}
            onChange={(e) =>
              setRevisaoCadaDias(e.target.value.replace(/\D/g, ""))
            }
            inputMode="numeric"
          />
        </div>

        <Campo
          label="Observações"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
        />
      </Cartao>

      <Cartao className="space-y-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Checklist de entrega</h2>
          <p className="text-xs text-muted-ink">
            O estado do veículo no momento em que sai da mão da empresa.
          </p>
        </div>
        {veiculo ? (
          <ChecklistComodato
            valor={entrega}
            aoMudar={setEntrega}
            hodometroAtual={veiculo.hodometroAtual}
          />
        ) : (
          <p className="text-sm text-muted-ink">
            Selecione o veículo para preencher a entrega.
          </p>
        )}
      </Cartao>

      {erro && (
        <p className="rounded-lg bg-crit-soft px-3 py-2 text-sm text-crit">
          {erro}
        </p>
      )}

      <div className="flex gap-2">
        <Link to="/comodatos">
          <Botao variante="secundario" type="button">
            Cancelar
          </Botao>
        </Link>
        <Botao type="submit" disabled={!podeEnviar}>
          {enviando ? "Abrindo…" : "Abrir comodato"}
        </Botao>
      </div>
    </form>
  );
}
