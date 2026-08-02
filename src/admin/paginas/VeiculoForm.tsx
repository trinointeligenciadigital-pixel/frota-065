import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao, Campo, Cartao, Selecao } from "../../ui/primitives";
import { mascararChassi, mascararPlaca, mascararRenavam } from "../../ui/mascaras";
import { mensagemErro, rotuloCombustivel, rotuloTipoVeiculo } from "../../ui/labels";

type Tipo = "van" | "caminhonete" | "leve" | "caminhao" | "outro";
type Combustivel =
  | "gasolina"
  | "etanol"
  | "flex"
  | "diesel"
  | "diesel_s10"
  | "gnv";

const tipos: Tipo[] = ["van", "caminhonete", "leve", "caminhao", "outro"];
const combustiveis: Combustivel[] = [
  "gasolina",
  "etanol",
  "flex",
  "diesel",
  "diesel_s10",
  "gnv",
];

export function VeiculoForm() {
  const { id } = useParams<{ id: string }>();
  const editando = Boolean(id);
  const veiculoId = id as Id<"veiculos"> | undefined;
  const navigate = useNavigate();

  const existente = useQuery(
    api.veiculos.obter,
    veiculoId ? { veiculoId } : "skip",
  );
  const criar = useMutation(api.veiculos.criar);
  const atualizar = useMutation(api.veiculos.atualizar);

  const [form, setForm] = useState({
    placa: "",
    marca: "",
    modelo: "",
    ano: new Date().getFullYear(),
    tipo: "leve" as Tipo,
    combustivel: "flex" as Combustivel,
    hodometroAtual: 0,
    renavam: "",
    chassi: "",
    cor: "",
    cidadeBase: "",
    observacoes: "",
  });
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (existente) {
      setForm({
        placa: existente.placa,
        marca: existente.marca,
        modelo: existente.modelo,
        ano: existente.ano,
        tipo: existente.tipo,
        combustivel: existente.combustivel,
        hodometroAtual: existente.hodometroAtual,
        renavam: existente.renavam ?? "",
        chassi: existente.chassi ?? "",
        cor: existente.cor ?? "",
        cidadeBase: existente.cidadeBase ?? "",
        observacoes: existente.observacoes ?? "",
      });
    }
  }, [existente]);

  function set<K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      if (editando && veiculoId) {
        await atualizar({
          veiculoId,
          tipo: form.tipo,
          marca: form.marca,
          modelo: form.modelo,
          ano: form.ano,
          combustivel: form.combustivel,
          renavam: form.renavam || undefined,
          chassi: form.chassi || undefined,
          cor: form.cor || undefined,
          cidadeBase: form.cidadeBase || undefined,
          observacoes: form.observacoes || undefined,
        });
        navigate(`/veiculos/${veiculoId}`);
      } else {
        const { veiculoId: novoId } = await criar({
          placa: form.placa,
          tipo: form.tipo,
          marca: form.marca,
          modelo: form.modelo,
          ano: form.ano,
          combustivel: form.combustivel,
          hodometroAtual: form.hodometroAtual,
          renavam: form.renavam || undefined,
          chassi: form.chassi || undefined,
          cor: form.cor || undefined,
          cidadeBase: form.cidadeBase || undefined,
          observacoes: form.observacoes || undefined,
        });
        navigate(`/veiculos/${novoId}`);
      }
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {editando ? "Editar veículo" : "Novo veículo"}
      </h1>

      <Cartao className="p-6">
        <form onSubmit={enviar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              label="Placa"
              value={form.placa}
              onChange={(e) => set("placa", mascararPlaca(e.target.value))}
              disabled={editando}
              hint={editando ? "A placa não é editável." : undefined}
              required
            />
            <Campo
              label="Ano"
              type="number"
              value={form.ano}
              onChange={(e) => set("ano", Number(e.target.value))}
              required
            />
            <Campo
              label="Marca"
              value={form.marca}
              onChange={(e) => set("marca", e.target.value)}
              required
            />
            <Campo
              label="Modelo"
              value={form.modelo}
              onChange={(e) => set("modelo", e.target.value)}
              required
            />
            <Selecao
              label="Tipo"
              value={form.tipo}
              onChange={(e) => set("tipo", e.target.value as Tipo)}
            >
              {tipos.map((t) => (
                <option key={t} value={t}>
                  {rotuloTipoVeiculo[t]}
                </option>
              ))}
            </Selecao>
            <Selecao
              label="Combustível"
              value={form.combustivel}
              onChange={(e) =>
                set("combustivel", e.target.value as Combustivel)
              }
            >
              {combustiveis.map((c) => (
                <option key={c} value={c}>
                  {rotuloCombustivel[c]}
                </option>
              ))}
            </Selecao>
            {!editando && (
              <Campo
                label="Hodômetro atual (km)"
                type="number"
                value={form.hodometroAtual}
                onChange={(e) => set("hodometroAtual", Number(e.target.value))}
                required
              />
            )}
            <Campo
              label="Cor (opcional)"
              value={form.cor}
              onChange={(e) => set("cor", e.target.value)}
            />
            <Campo
              label="RENAVAM (opcional)"
              value={form.renavam}
              onChange={(e) => set("renavam", mascararRenavam(e.target.value))}
            />
            <Campo
              label="Chassi (opcional)"
              value={form.chassi}
              onChange={(e) => set("chassi", mascararChassi(e.target.value))}
            />
            <Campo
              label="Cidade base (opcional)"
              value={form.cidadeBase}
              onChange={(e) => set("cidadeBase", e.target.value)}
            />
          </div>
          <Campo
            label="Observações (opcional)"
            value={form.observacoes}
            onChange={(e) => set("observacoes", e.target.value)}
          />

          {erro && <p className="text-sm text-crit">{erro}</p>}

          <div className="flex gap-3 pt-2">
            <Botao type="submit" disabled={enviando}>
              {enviando ? "Salvando…" : editando ? "Salvar" : "Cadastrar"}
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
