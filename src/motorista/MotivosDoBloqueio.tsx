import { Lock } from "lucide-react";

// Por que um botão está desabilitado, escrito logo abaixo dele. Um motivo por
// linha: veículo parado na oficina E em comodato tem dois, e esconder um deles
// faz o motorista resolver o primeiro e dar de cara com o segundo.
//
// O texto vem do servidor (convex/lib/acoesDoMotorista.ts) — a tela não escreve
// motivo próprio, só mostra o que a mutation também diria ao recusar.
// `id` liga o botão a este texto por aria-describedby, para o leitor de tela
// dizer o motivo ao focar o botão desabilitado.
export function MotivosDoBloqueio({
  id,
  motivos,
}: {
  id: string;
  motivos: { mensagem: string }[];
}) {
  if (motivos.length === 0) return null;
  return (
    <ul id={id} role="status" className="space-y-1 px-1 pt-0.5">
      {motivos.map((m) => (
        <li
          key={m.mensagem}
          className="flex items-start gap-2 text-sm text-muted-ink"
        >
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{m.mensagem}</span>
        </li>
      ))}
    </ul>
  );
}
