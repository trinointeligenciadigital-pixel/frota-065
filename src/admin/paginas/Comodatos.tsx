import { useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { Botao, Cartao, Selo } from "../../ui/primitives";
import { formatarData } from "../../ui/datas";

export function Comodatos() {
  const [apenasAtivos, setApenasAtivos] = useState(true);
  // O relógio é do cliente: a query não lê hora, senão o atraso do check-in
  // congela no valor do cache.
  const [agora] = useState(() => Date.now());
  const contratos = useQuery(api.comodatos.listar, { agora, apenasAtivos });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comodatos</h1>
          <p className="text-sm text-muted-ink">
            Veículos entregues a revendedores. Quem está em comodato não abre
            saída — presta check-in periódico.
          </p>
        </div>
        <Link to="/comodatos/novo">
          <Botao>Novo comodato</Botao>
        </Link>
      </div>

      <div className="flex gap-2">
        <Botao
          variante={apenasAtivos ? "primario" : "secundario"}
          onClick={() => setApenasAtivos(true)}
        >
          Ativos
        </Botao>
        <Botao
          variante={apenasAtivos ? "secundario" : "primario"}
          onClick={() => setApenasAtivos(false)}
        >
          Histórico
        </Botao>
      </div>

      {contratos === undefined ? (
        <p className="text-sm text-muted-ink">Carregando…</p>
      ) : contratos.length === 0 ? (
        <Cartao className="p-8 text-center text-sm text-muted-ink">
          {apenasAtivos
            ? "Nenhum comodato ativo — toda a frota está no uso comum."
            : "Nenhum contrato de comodato registrado ainda."}
        </Cartao>
      ) : (
        <div className="space-y-3">
          {contratos.map((c) => (
            <Cartao
              key={c._id}
              className={`p-5 ${c.diasAtrasoCheckIn > 0 ? "border-warn/40" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/comodatos/${c._id}`}
                      className="font-mono text-lg font-semibold tracking-wider hover:text-primary"
                    >
                      {c.placa}
                    </Link>
                    <Selo cor={c.status === "ativo" ? "amarelo" : "cinza"}>
                      {c.status === "ativo" ? "Ativo" : "Encerrado"}
                    </Selo>
                    <span className="text-xs text-muted-ink">{c.numero}</span>
                  </div>
                  <p className="mt-1 text-sm text-ink">{c.motoristaNome}</p>
                  <p className="text-xs text-muted-ink">
                    {c.veiculoDescricao}
                    {c.cidadeOperacao ? ` · ${c.cidadeOperacao}` : ""}
                  </p>
                </div>
                <Link to={`/comodatos/${c._id}`}>
                  <Botao variante="secundario">Abrir</Botao>
                </Link>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-ink">Entrega</dt>
                  <dd>{formatarData(c.inicioEm)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">
                    {c.status === "ativo" ? "Fim previsto" : "Devolução"}
                  </dt>
                  <dd>
                    {c.status === "ativo"
                      ? formatarData(c.fimPrevistoEm)
                      : formatarData(c.encerradoEm)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Rodado no contrato</dt>
                  <dd>
                    {c.kmRodados !== undefined
                      ? `${c.kmRodados.toLocaleString("pt-BR")} km`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-ink">Último check-in</dt>
                  <dd>
                    {c.ultimoCheckInEm ? formatarData(c.ultimoCheckInEm) : "—"}
                  </dd>
                </div>
              </dl>

              {c.status === "ativo" && (
                <p
                  className={`mt-3 rounded-lg px-3 py-2 text-xs ${
                    c.diasAtrasoCheckIn > 0
                      ? "bg-warn-soft text-warn"
                      : "bg-chip text-chip-ink"
                  }`}
                >
                  {c.diasAtrasoCheckIn > 0
                    ? `Check-in atrasado há ${c.diasAtrasoCheckIn} dia${c.diasAtrasoCheckIn === 1 ? "" : "s"} — cadência de ${c.checkInCadaDias} dias.`
                    : `Próximo check-in: ${formatarData(c.proximoCheckInEm)} — a cada ${c.checkInCadaDias} dias.`}
                </p>
              )}

              {!c.temTermoAssinado && c.status === "ativo" && (
                <p className="mt-2 text-xs text-muted-ink">
                  Termo assinado ainda não anexado.
                </p>
              )}
            </Cartao>
          ))}
        </div>
      )}
    </div>
  );
}
