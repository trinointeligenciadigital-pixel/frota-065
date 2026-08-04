import { useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { formatarCpf } from "../../../convex/lib/cpf";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import { rotuloTipoMotorista } from "../../ui/labels";

export function Motoristas() {
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [busca, setBusca] = useState("");
  const motoristas = useQuery(api.motoristas.listar, { incluirInativos });
  const agora = Date.now();

  // Busca client-side, mesmo raciocínio de Veiculos.tsx: nome por trecho,
  // CPF só por dígito (a pessoa digita com ou sem pontuação).
  const termo = busca.trim().toLowerCase();
  const termoCpf = busca.replace(/\D/g, "");
  const filtrados = motoristas?.filter((m) =>
    termo === ""
      ? true
      : m.nome.toLowerCase().includes(termo) ||
        (termoCpf !== "" && m.cpf.includes(termoCpf)),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Motoristas</h1>
          <p className="text-sm text-muted-ink">
            Quem entra pelo QR do veículo, com CPF e PIN.
          </p>
        </div>
        <Link to="/motoristas/novo">
          <Botao>+ Novo motorista</Botao>
        </Link>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <Campo
          label="Buscar"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Nome ou CPF"
          className="max-w-xs"
        />
        <label className="inline-flex items-center gap-2 pb-2.5 text-sm text-muted-ink">
          <input
            type="checkbox"
            checked={incluirInativos}
            onChange={(e) => setIncluirInativos(e.target.checked)}
            className="size-4 rounded border-line bg-surface"
          />
          Mostrar inativos
        </label>
      </div>

      {motoristas === undefined ? (
        <p className="text-sm text-muted-ink">Carregando…</p>
      ) : motoristas.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          Nenhum motorista cadastrado. Comece por “Novo motorista”.
        </Cartao>
      ) : filtrados && filtrados.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          Nenhum motorista bate com “{busca}”.
        </Cartao>
      ) : (
        <Cartao className="divide-y divide-line">
          {(filtrados ?? []).map((m) => {
            const bloqueado =
              m.bloqueadoAte !== undefined && m.bloqueadoAte > agora;
            return (
              <Link
                key={m._id}
                to={`/motoristas/${m._id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 transition hover:bg-ground"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{m.nome}</span>
                    {!m.ativo && <Selo>Inativo</Selo>}
                    {bloqueado && <Selo cor="vermelho">Bloqueado</Selo>}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-muted-ink">
                    {formatarCpf(m.cpf)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Selo cor={m.tipo === "revendedor" ? "amarelo" : "azul"}>
                    {rotuloTipoMotorista[m.tipo]}
                  </Selo>
                  <Selo>{m.perfilNome}</Selo>
                  <Selo cor={m.veiculosLiberados === 0 ? "vermelho" : "verde"}>
                    {m.veiculosLiberados === 0
                      ? "sem veículo"
                      : `${m.veiculosLiberados} veículo${m.veiculosLiberados === 1 ? "" : "s"}`}
                  </Selo>
                </div>
              </Link>
            );
          })}
        </Cartao>
      )}
    </div>
  );
}
