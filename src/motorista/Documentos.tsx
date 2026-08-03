import { formatarData } from "../ui/datas";
import { rotuloTipoDocumento } from "../ui/labels";

type Documento = {
  _id: string;
  tipo: string;
  escopo: "veiculo" | "motorista";
  vencimentoEm: number;
  situacao: "vigente" | "vencendo" | "vencido";
  diasRestantes: number;
};

// Documentos do veículo da sessão, e a CNH do próprio motorista.
//
// `podeVerDocumentos` existia como permissão desde o cadastro de perfil e
// nunca teve tela: quem dirige com o CRLV vencido é ele, na blitz — o gestor
// só descobre depois. Ordenado por quem vence primeiro, mesma lógica da tela
// do gestor.
export function MotoristaDocumentos({
  documentos,
}: {
  documentos: Documento[];
}) {
  if (documentos.length === 0) return null;

  const problematicos = documentos.filter((d) => d.situacao !== "vigente");

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Documentos</h2>
        {problematicos.length > 0 && (
          <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
            {problematicos.length} pedindo atenção
          </span>
        )}
      </div>

      <ul className="mt-3 space-y-1.5">
        {documentos.map((d) => (
          <li
            key={d._id}
            className="flex items-baseline justify-between gap-3 text-xs"
          >
            <span className="min-w-0 truncate text-ink">
              {rotuloTipoDocumento[d.tipo] ?? d.tipo}
              {d.escopo === "motorista" ? " (sua CNH)" : ""}
            </span>
            <span
              className={`shrink-0 ${
                d.situacao === "vencido"
                  ? "font-semibold text-crit"
                  : d.situacao === "vencendo"
                    ? "font-semibold text-warn"
                    : "text-muted-ink"
              }`}
            >
              {d.situacao === "vencido"
                ? `vencido há ${Math.abs(d.diasRestantes)} dia${Math.abs(d.diasRestantes) === 1 ? "" : "s"}`
                : d.situacao === "vencendo"
                  ? `vence em ${d.diasRestantes} dia${d.diasRestantes === 1 ? "" : "s"}`
                  : `válido até ${formatarData(d.vencimentoEm)}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
