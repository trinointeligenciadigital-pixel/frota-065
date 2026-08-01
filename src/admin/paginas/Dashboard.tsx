import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { Cartao } from "../../ui/primitives";
import { rotuloStatusVeiculo } from "../../ui/labels";

export function Dashboard() {
  const veiculos = useQuery(api.veiculos.listar, {});
  const usuarios = useQuery(api.usuarios.listar);
  const motoristas = useQuery(api.motoristas.listar, {});
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });

  // Saída aberta há mais de 36h é candidata a retorno esquecido — o caso que o
  // encerramento administrativo existe para resolver.
  const esquecidas = (abertas ?? []).filter(
    (m) => Date.now() - m.iniciadaEm > 36 * 60 * 60 * 1000,
  );

  // Motorista sem nenhum veículo liberado não consegue fazer nada ao ler o QR.
  // É o erro de cadastro mais fácil de cometer e o mais silencioso.
  const semVeiculo = (motoristas ?? []).filter(
    (m) => m.veiculosLiberados === 0,
  );

  const porStatus = new Map<string, number>();
  for (const v of veiculos ?? []) {
    porStatus.set(v.status, (porStatus.get(v.status) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <p className="text-sm text-muted">Visão geral da frota.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Metrica
          rotulo="Veículos ativos"
          valor={veiculos?.length}
          destaque
        />
        <Metrica
          rotulo="Disponíveis"
          valor={porStatus.get("disponivel") ?? (veiculos ? 0 : undefined)}
        />
        <Metrica rotulo="Em rua agora" valor={abertas?.length} />
        <Metrica rotulo="Motoristas" valor={motoristas?.length} />
        <Metrica
          rotulo="Usuários"
          valor={usuarios?.filter((u) => u.ativo).length}
        />
      </div>

      {esquecidas.length > 0 && (
        <Link
          to="/movimentacoes"
          className="block rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {esquecidas.length} saída{esquecidas.length === 1 ? "" : "s"} aberta
            {esquecidas.length === 1 ? "" : "s"} há mais de 36 horas
          </strong>{" "}
          — provável retorno esquecido. Ver →
        </Link>
      )}

      {semVeiculo.length > 0 && (
        <Link
          to="/motoristas"
          className="block rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {semVeiculo.length} motorista{semVeiculo.length === 1 ? "" : "s"} sem
            veículo liberado
          </strong>{" "}
          — ao ler o QR, {semVeiculo.length === 1 ? "ele" : "eles"} não
          consegue{semVeiculo.length === 1 ? "" : "m"} entrar. Liberar →
        </Link>
      )}

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Frota por status</h2>
          <Link
            to="/veiculos"
            className="text-xs font-medium text-primary hover:text-primary-hover"
          >
            Ver veículos →
          </Link>
        </div>
        {veiculos === undefined ? (
          <p className="mt-4 text-sm text-muted">Carregando…</p>
        ) : porStatus.size === 0 ? (
          <p className="mt-4 text-sm text-muted">
            Nenhum veículo cadastrado ainda.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {[...porStatus.entries()].map(([status, qtd]) => (
              <li
                key={status}
                className="flex items-center justify-between text-sm"
              >
                <span className="text-ink">
                  {rotuloStatusVeiculo[status] ?? status}
                </span>
                <span className="font-medium text-ink">{qtd}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}

function Metrica({
  rotulo,
  valor,
  destaque = false,
}: {
  rotulo: string;
  valor: number | undefined;
  destaque?: boolean;
}) {
  return (
    <Cartao className="p-4">
      <div className="text-xs text-muted">{rotulo}</div>
      <div
        className={`mt-1 text-2xl font-semibold ${
          destaque ? "text-primary" : "text-ink"
        }`}
      >
        {valor === undefined ? "—" : valor}
      </div>
    </Cartao>
  );
}
