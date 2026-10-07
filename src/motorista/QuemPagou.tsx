import { Segmentado } from "./Segmentado";

// "Quem pagou?" — a mesma pergunta, o mesmo controle, em abastecimento,
// manutenção e despesa. Antes eram três desenhos: dois cartões grandes com a
// frase "O gestor pode reclassificar depois" repetida em cada um, e um botão que
// trocava de lado a cada toque e já vinha respondido. Quem já vem respondido não
// é perguntado: o motorista pulava e a despesa dele virava "da empresa".
//
// Sem opção marcada de início, e o envio fica travado até ele escolher
// (`faltando: "quem pagou"`). `porMinhaConta` é `null` enquanto não respondeu.
type Resposta = "empresa" | "minha";

export function QuemPagou({
  porMinhaConta,
  aoMudar,
  rotuloEmpresa = "A empresa pagou",
}: {
  porMinhaConta: boolean | null;
  aoMudar: (porMinhaConta: boolean) => void;
  /** Despesa de viagem é reembolsada, não paga na hora: o rótulo acompanha. */
  rotuloEmpresa?: string;
}) {
  const valor: Resposta | "" =
    porMinhaConta === null ? "" : porMinhaConta ? "minha" : "empresa";

  return (
    <div className="space-y-1.5">
      <Segmentado<Resposta>
        rotulo="Quem pagou"
        opcoes={[
          { valor: "empresa", rotulo: rotuloEmpresa },
          { valor: "minha", rotulo: "Paguei do meu bolso" },
        ]}
        valor={valor}
        aoMudar={(v) => {
          if (v) aoMudar(v === "minha");
        }}
      />
      <p className="text-xs text-muted-ink">
        O gestor pode reclassificar depois.
      </p>
    </div>
  );
}
