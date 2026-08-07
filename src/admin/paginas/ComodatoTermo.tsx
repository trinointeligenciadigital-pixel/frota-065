import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Botao } from "../../ui/primitives";
import { formatarData } from "../../ui/datas";
import { responsabilidadesContrato, rotuloResponsavel } from "../../ui/labels";

// O termo imprimível (decisão v1.2). O sistema gera; o PDF assinado volta como
// anexo pela tela de detalhe. Nada aqui é jurídico-definitivo: é o documento
// operacional que a 065 leva para a assinatura, com os números que o sistema
// já conhece, para ninguém redigitar placa e hodômetro à mão.
export function ComodatoTermo() {
  const { id } = useParams<{ id: string }>();
  const [agora] = useState(() => Date.now());
  const contrato = useQuery(api.comodatos.obter, {
    contratoId: id as Id<"contratosComodato">,
    agora,
  });
  const marcarGerado = useMutation(api.comodatos.marcarTermoGerado);

  if (contrato === undefined) {
    return <p className="text-sm text-muted-ink">Carregando…</p>;
  }

  const veiculo = contrato.veiculo;
  const motorista = contrato.motorista;

  // Arrow depois da guarda, não function declaration: declaração é içada para
  // antes do early return e o TypeScript perde a garantia de que o contrato
  // carregou.
  const imprimir = async () => {
    await marcarGerado({ contratoId: contrato._id });
    window.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link to={`/comodatos/${contrato._id}`}>
          <Botao variante="fantasma">Voltar ao contrato</Botao>
        </Link>
        <Botao onClick={imprimir}>Imprimir termo</Botao>
      </div>

      <article className="mx-auto max-w-3xl space-y-5 rounded-xl border border-line bg-surface p-8 text-sm leading-relaxed text-ink print:border-0 print:p-0">
        <header className="space-y-1 text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide">
            Termo de comodato de veículo
          </h1>
          <p className="text-xs text-muted-ink">
            Contrato {contrato.numero}
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="font-semibold">1. Partes</h2>
          <p>
            <strong>Comodante:</strong> {contrato.empresaNome}
            {contrato.empresaCnpj ? `, CNPJ ${contrato.empresaCnpj}` : ""}.
          </p>
          <p>
            <strong>Comodatário:</strong> {motorista?.nome ?? "—"}, CPF{" "}
            {motorista?.cpf ?? "—"}
            {motorista?.cnhNumero
              ? `, CNH ${motorista.cnhNumero}${motorista.cnhCategoria ? ` categoria ${motorista.cnhCategoria}` : ""}`
              : ""}
            {motorista?.telefone ? `, telefone ${motorista.telefone}` : ""}
            {motorista?.cidade ? `, ${motorista.cidade}` : ""}.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">2. Objeto</h2>
          <p>
            O comodante entrega ao comodatário, a título gratuito, o veículo{" "}
            <strong>{veiculo ? `${veiculo.marca} ${veiculo.modelo}` : "—"}</strong>
            , ano {veiculo?.ano ?? "—"}
            {veiculo?.cor ? `, cor ${veiculo.cor}` : ""}, placa{" "}
            <strong>{contrato.placa}</strong>
            {veiculo?.renavam ? `, RENAVAM ${veiculo.renavam}` : ""}
            {veiculo?.chassi ? `, chassi ${veiculo.chassi}` : ""}, com hodômetro
            em <strong>{contrato.hodometroEntrega.toLocaleString("pt-BR")} km</strong>{" "}
            na data da entrega.
          </p>
          {contrato.cidadeOperacao && (
            <p>
              Cidade de operação: <strong>{contrato.cidadeOperacao}</strong>.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">3. Vigência</h2>
          <p>
            Início em <strong>{formatarData(contrato.inicioEm)}</strong>
            {contrato.fimPrevistoEm
              ? `, com término previsto em ${formatarData(contrato.fimPrevistoEm)}`
              : ", por prazo indeterminado"}
            . A restituição do veículo ocorre mediante checklist de devolução com
            registro fotográfico, nos mesmos seis ângulos exigidos na entrega.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">4. Responsabilidades financeiras</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <tbody>
                {responsabilidadesContrato.map((r) => (
                  <tr key={r.chave} className="border-b border-line">
                    <th className="py-1.5 pr-4 font-normal text-muted-ink">
                      {r.rotulo}
                    </th>
                    <td className="py-1.5 font-medium">
                      {rotuloResponsavel[contrato[r.chave]]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-ink">
            &quot;Comodatário&quot; indica que a despesa corre por conta de quem
            recebe o veículo.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">5. Obrigações do comodatário</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Registrar check-in a cada{" "}
              <strong>{contrato.checkInCadaDias} dias</strong>, informando o
              hodômetro com foto, pelo QR afixado no veículo.
            </li>
            <li>
              Conservar o veículo, utilizando-o apenas para a atividade
              acordada e não o cedendo a terceiros.
            </li>
            {(contrato.revisaoCadaKm || contrato.revisaoCadaDias) && (
              <li>
                Realizar revisão preventiva{" "}
                {contrato.revisaoCadaKm
                  ? `a cada ${contrato.revisaoCadaKm.toLocaleString("pt-BR")} km`
                  : ""}
                {contrato.revisaoCadaKm && contrato.revisaoCadaDias
                  ? " ou "
                  : ""}
                {contrato.revisaoCadaDias
                  ? `a cada ${contrato.revisaoCadaDias} dias`
                  : ""}
                , comprovando ao comodante.
              </li>
            )}
            <li>
              Comunicar imediatamente sinistro, avaria ou infração de trânsito,
              observando que a indicação do condutor tem prazo legal de 30 dias
              contados da notificação.
            </li>
            <li>
              Restituir o veículo no estado em que o recebeu, ressalvado o
              desgaste natural de uso.
            </li>
          </ol>
        </section>

        {contrato.observacoes && (
          <section className="space-y-2">
            <h2 className="font-semibold">6. Observações</h2>
            <p>{contrato.observacoes}</p>
          </section>
        )}

        <section className="space-y-1 pt-4">
          <p>
            As partes declaram que o estado do veículo na entrega está
            documentado no checklist fotográfico anexo, parte integrante deste
            termo.
          </p>
          <p className="pt-2">
            ____________________, {formatarData(contrato.inicioEm)}.
          </p>
        </section>

        <section className="grid grid-cols-2 gap-8 pt-10">
          <div className="border-t border-ink pt-2 text-center text-xs">
            {contrato.empresaNome}
            <br />
            Comodante
          </div>
          <div className="border-t border-ink pt-2 text-center text-xs">
            {motorista?.nome ?? "—"}
            <br />
            Comodatário
          </div>
        </section>
      </article>
    </div>
  );
}
