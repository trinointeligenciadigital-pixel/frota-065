import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao } from "../../ui/primitives";
import { QRCodeImg } from "../../ui/QRCode";
import { rotuloTipoVeiculo } from "../../ui/labels";

// A etiqueta do para-brisa.
//
// Um QR sozinho, impresso numa folha, é indistinguível de outro QR sozinho: na
// hora de colar cinco adesivos em cinco carros, alguém troca. Por isso a placa
// vem impressa em corpo grande junto do código, e a marca da empresa em cima —
// o motorista precisa reconhecer de relance que aquilo é do trabalho dele antes
// de apontar a câmera.
//
// Duas por folha, com margem de corte: é o formato que sai da impressora comum
// do escritório e cabe no canto inferior do para-brisa.
export function VeiculoQR() {
  const { id } = useParams<{ id: string }>();
  const veiculo = useQuery(api.veiculos.obter, {
    veiculoId: id as Id<"veiculos">,
  });
  const [copias, setCopias] = useState(2);

  if (veiculo === undefined) {
    return <p className="text-sm text-muted-ink">Carregando…</p>;
  }

  const linkAcesso = `${window.location.origin}/v/${veiculo.tokenAcesso}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          to={`/veiculos/${veiculo._id}`}
          className="text-xs font-medium text-muted-ink hover:text-ink"
        >
          ← {veiculo.placa}
        </Link>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-ink">
            Cópias
            <select
              value={copias}
              onChange={(e) => setCopias(Number(e.target.value))}
              className="ml-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
            >
              {[1, 2, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <Botao onClick={() => window.print()}>Imprimir</Botao>
        </div>
      </div>

      <p className="text-xs text-muted-ink print:hidden">
        Cole no canto inferior do para-brisa, pelo lado de dentro. O QR abre
        apenas a tela de autenticação — quem fotografa de fora não entra sem CPF
        e PIN.
      </p>

      <div className="grid gap-6 sm:grid-cols-2 print:gap-4">
        {Array.from({ length: copias }, (_, i) => (
          <article
            key={i}
            className="break-inside-avoid rounded-xl border-2 border-dashed border-line p-5 text-center print:border-solid print:border-black/30"
          >
            {veiculo.empresaLogoUrl ? (
              <img
                src={veiculo.empresaLogoUrl}
                alt={veiculo.empresaNome}
                className="mx-auto h-9 object-contain"
              />
            ) : (
              <div className="text-sm font-semibold tracking-tight text-ink">
                {veiculo.empresaNome || "Frota 065"}
              </div>
            )}

            <div className="mt-3 flex justify-center">
              {/* Fundo branco fixo: o QR precisa do contraste do papel, não do
                  fundo do cartão. */}
              <div className="rounded-lg bg-white p-2">
                <QRCodeImg texto={linkAcesso} tamanho={190} />
              </div>
            </div>

            {/* Token Plate exato (DESIGN.md §3): mono, 600, 1,5rem, tracking 0,05em. */}
            <div className="mt-3 font-mono text-2xl font-semibold tracking-[0.05em] text-ink">
              {veiculo.placa}
            </div>
            <div className="text-xs text-muted-ink">
              {veiculo.marca} {veiculo.modelo}
              {veiculo.cor ? ` · ${veiculo.cor}` : ""} ·{" "}
              {rotuloTipoVeiculo[veiculo.tipo]}
            </div>

            <div className="mt-3 border-t border-line pt-2 text-legenda leading-snug text-muted-ink">
              Aponte a câmera para registrar saída, retorno, abastecimento e
              manutenção deste veículo.
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
