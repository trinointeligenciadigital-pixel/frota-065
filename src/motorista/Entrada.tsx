import { useParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { MotoristaLogin } from "./Login";
import { MotoristaPainel } from "./Painel";
import { useTokenSessao } from "./sessao";

// Destino do QR do veículo: /v/<tokenVeiculo>.
// O token identifica o veículo, não autoriza nada — a barreira é CPF + PIN.
export function MotoristaEntrada() {
  const { token: tokenVeiculo } = useParams<{ token: string }>();
  const chaveVeiculo = tokenVeiculo ?? "";
  const { token: tokenSessao, guardar, limpar } = useTokenSessao(chaveVeiculo);

  const qr = useQuery(api.acessoMotorista.veiculoDoQr, {
    tokenVeiculo: chaveVeiculo,
  });
  // "skip" evita uma consulta com token vazio antes do primeiro login.
  const sessao = useQuery(
    api.acessoMotorista.sessao,
    tokenSessao ? { token: tokenSessao } : "skip",
  );

  if (qr === undefined) {
    return <Aviso texto="Abrindo…" />;
  }
  if (!qr.valido) {
    return (
      <Aviso
        titulo="QR não reconhecido"
        texto="Este código não corresponde a nenhum veículo ativo. Fale com o gestor."
      />
    );
  }

  if (tokenSessao) {
    if (sessao === undefined) {
      return <Aviso texto="Retomando sessão…" />;
    }
    if (sessao.estado === "ativa") {
      return (
        <MotoristaPainel
          sessao={sessao}
          tokenSessao={tokenSessao}
          aoSair={limpar}
        />
      );
    }
    if (sessao.estado === "sem_acesso") {
      return (
        <Aviso
          titulo="Acesso removido"
          texto="Seu acesso a este veículo foi revogado. Fale com o gestor."
          acao={{ rotulo: "Entrar com outro CPF", aoClicar: limpar }}
        />
      );
    }
    // Expirada: volta para o login, mas dizendo por quê. Cair na tela de senha
    // sem explicação faz o motorista concluir que errou o PIN — e quem acha que
    // errou o PIN tenta de novo até bloquear a conta.
  }

  return (
    <MotoristaLogin
      tokenVeiculo={chaveVeiculo}
      veiculo={{ placa: qr.placa, modelo: qr.modelo }}
      expirada={sessao?.estado === "expirada"}
      aoEntrar={guardar}
    />
  );
}

function Aviso({
  titulo,
  texto,
  acao,
}: {
  titulo?: string;
  texto: string;
  acao?: { rotulo: string; aoClicar: () => void };
}) {
  return (
    <div className="grid min-h-full place-items-center bg-rail px-6 text-rail-ink">
      <div className="w-full max-w-sm space-y-3 rounded-2xl bg-surface p-6 text-center text-ink">
        <h1 className="text-lg font-semibold">
          {titulo ?? (
            <>
              Frota <span className="text-primary">065</span>
            </>
          )}
        </h1>
        <p className="text-sm text-muted-ink">{texto}</p>
        {acao && (
          <button
            onClick={acao.aoClicar}
            className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            {acao.rotulo}
          </button>
        )}
      </div>
    </div>
  );
}
