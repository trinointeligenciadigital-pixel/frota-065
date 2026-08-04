import { useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { Botao, Campo, Cartao, Selo } from "../../ui/primitives";
import {
  corStatusVeiculo,
  rotuloCombustivel,
  rotuloStatusVeiculo,
  rotuloTipoVeiculo,
} from "../../ui/labels";

export function Veiculos() {
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [busca, setBusca] = useState("");
  const veiculos = useQuery(api.veiculos.listar, { incluirInativos });

  // Busca client-side: a frota tem poucos veículos hoje, não vale infra de
  // busca no servidor por isto. Placa, marca e modelo — o que alguém digita
  // de cabeça, sem abrir cada cartão pra conferir.
  const termo = busca.trim().toLowerCase();
  const filtrados = veiculos?.filter((v) =>
    termo === ""
      ? true
      : v.placa.toLowerCase().includes(termo) ||
        v.marca.toLowerCase().includes(termo) ||
        v.modelo.toLowerCase().includes(termo),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Veículos</h1>
          <p className="text-sm text-muted-ink">Frota cadastrada.</p>
        </div>
        <Link to="/veiculos/novo">
          <Botao>+ Novo veículo</Botao>
        </Link>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <Campo
          label="Buscar"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Placa, marca ou modelo"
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

      {veiculos === undefined ? (
        <p className="text-sm text-muted-ink">Carregando…</p>
      ) : veiculos.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          Nenhum veículo cadastrado. Comece por “Novo veículo”.
        </Cartao>
      ) : filtrados && filtrados.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          Nenhum veículo bate com “{busca}”.
        </Cartao>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(filtrados ?? []).map((v) => (
            <Link key={v._id} to={`/veiculos/${v._id}`}>
              {/* Cartão parado não tem sombra (DESIGN.md §4, Regra do Rente
                  por Padrão) — o feedback de hover é a borda, não elevação. */}
              <Cartao className="h-full p-4 transition hover:border-primary/50">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-mono text-lg font-semibold tracking-wider">
                    {v.placa}
                  </div>
                  <Selo cor={v.ativo ? corStatusVeiculo(v.status) : "cinza"}>
                    {v.ativo ? rotuloStatusVeiculo[v.status] : "Inativo"}
                  </Selo>
                </div>
                <div className="mt-1 text-sm text-ink">
                  {v.marca} {v.modelo}{" "}
                  <span className="text-muted-ink">· {v.ano}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted-ink">
                  <Selo>{rotuloTipoVeiculo[v.tipo]}</Selo>
                  <Selo>{rotuloCombustivel[v.combustivel]}</Selo>
                  <Selo>{v.hodometroAtual.toLocaleString("pt-BR")} km</Selo>
                </div>
              </Cartao>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
