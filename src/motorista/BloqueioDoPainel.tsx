import { AlertaCard } from "@/components/patterns";

type Bloqueio = {
  motivo: "cnh_vencida" | "manutencao" | "comodato";
  mensagem: string;
  caminho?: string;
};

// Por que o painel está com botões bloqueados, escrito UMA vez. Antes cada botão
// tinha o seu cadeado e o seu motivo — num veículo em comodato eram três linhas
// idênticas, e o motorista lia mais "não" do que ação. Aqui os motivos das três
// ações se juntam, os repetidos somem, e cada um traz o que fazer a respeito
// (o caminho). Os botões bloqueados apontam para este bloco por aria-describedby.
//
// O texto vem do servidor (convex/lib/acoesDoMotorista.ts), a mesma função que
// as mutations usam para recusar: a tela não escreve motivo próprio.
const GRAVIDADE = { cnh_vencida: 2, manutencao: 1, comodato: 0 } as const;

export function BloqueioDoPainel({
  id,
  bloqueios,
}: {
  id: string;
  bloqueios: Bloqueio[];
}) {
  const unicos = [
    ...new Map(
      bloqueios.map((b) => [`${b.mensagem}|${b.caminho ?? ""}`, b] as const),
    ).values(),
  ];
  if (unicos.length === 0) return null;

  const pior = unicos.reduce(
    (p, b) => (GRAVIDADE[b.motivo] > GRAVIDADE[p] ? b.motivo : p),
    unicos[0].motivo,
  );
  const severidade =
    pior === "cnh_vencida"
      ? "critico"
      : pior === "manutencao"
        ? "atencao"
        : "informativo";

  return (
    <AlertaCard id={id} severidade={severidade} role="status">
      <ul className="space-y-2">
        {unicos.map((b) => (
          <li key={`${b.mensagem}|${b.caminho ?? ""}`}>
            <span className="font-medium">{b.mensagem}</span>
            {b.caminho && (
              <span className="mt-0.5 block text-muted-ink">{b.caminho}</span>
            )}
          </li>
        ))}
      </ul>
    </AlertaCard>
  );
}
