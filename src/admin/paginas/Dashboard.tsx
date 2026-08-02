import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { Cartao } from "../../ui/primitives";
import {
  rotuloCategoriaDespesa,
  rotuloStatusVeiculo,
  rotuloTipoAlerta,
} from "../../ui/labels";
import { formatarData } from "../../ui/datas";
import { formatarMoeda } from "../../ui/moeda";

export function Dashboard() {
  const veiculos = useQuery(api.veiculos.listar, {});
  const usuarios = useQuery(api.usuarios.listar);
  const motoristas = useQuery(api.motoristas.listar, {});
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });
  const despesas = useQuery(api.despesas.listar, { limite: 20 });
  const [agora] = useState(() => Date.now());
  const multasPendentes = useQuery(api.multas.listar, {
    agora,
    apenasPendentes: true,
  });

  // Prazo de indicação vencendo é a única coisa neste painel que custa dinheiro
  // por inação: sem indicar em 30 dias, a multa é paga em dobro.
  const prazoCritico = (multasPendentes ?? []).filter(
    (m) => m.severidade === "critico" || m.severidade === "expirado",
  );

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

      <Alertas />

      {prazoCritico.length > 0 && (
        <Link
          to="/multas"
          className="block rounded-xl bg-crit-soft px-4 py-3 text-sm text-crit transition hover:brightness-95"
        >
          <strong className="font-semibold">
            {prazoCritico.length} multa{prazoCritico.length === 1 ? "" : "s"} sem
            condutor indicado
            {prazoCritico.some((m) => m.severidade === "expirado")
              ? " — prazo já vencido em alguma"
              : " e com 5 dias ou menos de prazo"}
          </strong>{" "}
          — sem indicar, a empresa paga em dobro. Ver →
        </Link>
      )}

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

      <Cartao className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">
            Despesas de viagem — últimos lançamentos
          </h2>
          <Link
            to="/movimentacoes"
            className="text-xs font-medium text-primary hover:text-primary-hover"
          >
            Ver movimentações →
          </Link>
        </div>

        {despesas === undefined ? (
          <p className="mt-4 text-sm text-muted">Carregando…</p>
        ) : despesas.itens.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            Nenhuma despesa de viagem lançada ainda.
          </p>
        ) : (
          <>
            {/* O total em destaque é só o da empresa. Somar junto o que o
                comodatário e o motorista pagaram daria um número maior e
                errado — é decisão de negócio, não de layout. */}
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
              <div>
                <div className="text-xs text-muted">Por conta da empresa</div>
                <div className="font-mono text-2xl font-semibold text-primary">
                  {formatarMoeda(despesas.totais.empresa)}
                </div>
              </div>
              <div className="text-xs text-muted">
                Comodatário {formatarMoeda(despesas.totais.comodatario)} ·
                Motorista {formatarMoeda(despesas.totais.motorista)}
              </div>
            </div>

            <ul className="mt-4 space-y-2">
              {despesas.itens.slice(0, 5).map((d) => (
                <li
                  key={d._id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="min-w-0 truncate text-ink">
                    <span className="font-mono">{d.placa}</span> ·{" "}
                    {rotuloCategoriaDespesa[d.categoria]}
                    <span className="text-muted">
                      {" "}
                      · {d.motoristaNome} · {formatarData(d.dataEm)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono font-medium">
                    {formatarMoeda(d.valor)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Cartao>
    </div>
  );
}

// A lista da manhã. Antes disto, "o que vai me morder esta semana?" exigia
// abrir multas, documentos e o cartão do comodato — e ninguém abre as três.
//
// Alerta resolvido some da lista. Fila que nunca esvazia é fila que se aprende
// a ignorar, e aí o alerta que importa passa junto.
function Alertas() {
  const alertas = useQuery(api.alertas.listar, {});
  const resolver = useMutation(api.alertas.resolver);

  if (alertas === undefined) {
    return <div className="h-24 animate-pulse rounded-xl bg-chip" />;
  }
  if (alertas.length === 0) return null;

  return (
    <Cartao className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-ink">Precisa de atenção</h2>
        <span className="text-xs text-muted">
          {alertas.length} {alertas.length === 1 ? "item" : "itens"}
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {alertas.slice(0, 8).map((a) => (
          <li
            key={a._id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm ${
              a.severidade === "critico"
                ? "bg-crit-soft text-crit"
                : a.severidade === "atencao"
                  ? "bg-warn-soft text-warn"
                  : "bg-info-soft text-info"
            }`}
          >
            <span className="min-w-0">
              {/* A palavra do tipo vem junto da cor, sempre. */}
              <span className="font-semibold">
                {rotuloTipoAlerta[a.tipo] ?? a.tipo}
              </span>
              <span className="ml-2">{a.mensagem}</span>
              {a.motoristaNome && (
                <span className="ml-1 opacity-80">({a.motoristaNome})</span>
              )}
            </span>
            <button
              onClick={() => void resolver({ alertaId: a._id })}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium underline underline-offset-2 hover:opacity-80"
            >
              resolvido
            </button>
          </li>
        ))}
      </ul>

      {alertas.length > 8 && (
        <p className="mt-2 text-xs text-muted">
          e mais {alertas.length - 8}.
        </p>
      )}
    </Cartao>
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
