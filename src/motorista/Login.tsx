import { useEffect, useRef, useState } from "react";
import { AlertaCard } from "@/components/patterns";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { mensagemErro } from "../ui/labels";
import { cpfLembrado, lembrarCpf, mascararCpf } from "./sessao";

type Localizacao = { latitude: number; longitude: number; precisaoMetros: number };

// Tela do QR. Mobile-first, alvo de toque grande: quem usa isso está em pé, no
// sol, ao lado do veículo — não sentado.
export function MotoristaLogin({
  tokenVeiculo,
  veiculo,
  expirada = false,
  aoEntrar,
}: {
  tokenVeiculo: string;
  /** Do QR lido: para o motorista conferir que escaneou o carro certo. */
  veiculo: { placa: string; modelo: string };
  /** Chegou aqui porque a sessão de 12h venceu, não por escolha dele. */
  expirada?: boolean;
  aoEntrar: (token: string) => void;
}) {
  const salvo = cpfLembrado();
  const [cpf, setCpf] = useState(() => mascararCpf(salvo));
  const [lembrar, setLembrar] = useState(() => salvo !== "");
  const [pin, setPin] = useState("");
  const [mostrarPin, setMostrarPin] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Erros de CPF/PIN contados NESTE celular, não lidos do servidor: o servidor
  // só conta tentativas de CPF cadastrado, e devolver "restam 2" denunciaria
  // quais CPFs existem (regra 5b). Contado aqui, sobe igual para qualquer CPF.
  // Zera quando o CPF muda — é outra pessoa tentando, ou o erro era o CPF.
  const [errosNesteCelular, setErrosNesteCelular] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const entrar = useMutation(api.acessoMotorista.entrar);

  // Pede a localização assim que a tela abre, não só no envio: o motorista
  // gasta alguns segundos digitando CPF e PIN, e é nesse tempo que o GPS
  // resolve. Guardada em ref, não em state — não precisa re-renderizar nada,
  // só estar disponível quando o formulário for enviado. Sem permissão, sem
  // sinal ou API ausente, o login segue normal — nada aqui é obrigatório.
  const localizacaoRef = useRef<Localizacao | null>(null);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (posicao) => {
        localizacaoRef.current = {
          latitude: posicao.coords.latitude,
          longitude: posicao.coords.longitude,
          precisaoMetros: posicao.coords.accuracy,
        };
      },
      () => {
        // Negada, indisponível ou sem sinal — sem retentativa automática.
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }, []);

  const cpfCompleto = cpf.replace(/\D/g, "").length === 11;
  const pinCompleto = pin.length === 6;

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      // Falha de credencial volta como resultado, não como exceção: é o que
      // permite ao servidor gravar a tentativa antes de responder.
      const resultado = await entrar({
        tokenVeiculo,
        cpf,
        pin,
        ...(localizacaoRef.current ?? {}),
      });
      if (!resultado.ok) {
        setErro(resultado.mensagem);
        setErrosNesteCelular((n) =>
          resultado.motivo === "credenciais" ? n + 1 : 0,
        );
        setPin("");
        return;
      }
      lembrarCpf(cpf.replace(/\D/g, ""), lembrar);
      // O PIN sai da memória junto com o componente. Nunca é persistido.
      setPin("");
      aoEntrar(resultado.token);
    } catch (e) {
      setErro(mensagemErro(e));
      setPin("");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-full bg-rail px-5 py-10 text-rail-ink">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <header className="space-y-1 text-center">
          <div className="text-2xl font-semibold tracking-tight">
            Frota <span className="text-primary">065</span>
          </div>
          {/* Antes do formulário, não depois: quem escaneou o adesivo errado
              percebe aqui, antes de digitar CPF e PIN no carro que não é o
              dele. */}
          <p
            aria-label={`Veículo ${veiculo.placa}, ${veiculo.modelo}`}
            className="inline-flex items-center gap-2 rounded-full border border-rail-line px-4 py-1.5 text-sm text-rail-ink"
          >
            <span className="font-mono font-semibold tracking-wider">
              {veiculo.placa}
            </span>
            <span aria-hidden="true" className="text-rail-muted">
              ·
            </span>
            <span>{veiculo.modelo}</span>
          </p>
          <p className="text-sm text-rail-muted">
            Identifique-se para usar este veículo.
          </p>
        </header>

        {expirada && (
          <AlertaCard severidade="informativo">
            Sua sessão de 12 horas venceu. Entre de novo para continuar — nada
            do que você registrou foi perdido.
          </AlertaCard>
        )}

        <form
          onSubmit={enviar}
          className="space-y-5 rounded-2xl bg-surface p-5 text-ink shadow-flutuante"
        >
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-ink">CPF</span>
            <input
              value={cpf}
              onChange={(e) => {
                setCpf(mascararCpf(e.target.value));
                setErrosNesteCelular(0);
              }}
              inputMode="numeric"
              autoComplete="username"
              placeholder="000.000.000-00"
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-lg tracking-wide text-ink placeholder:text-muted-ink foco-campo"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center justify-between text-sm font-medium text-ink">
              PIN de 6 dígitos
              <button
                type="button"
                onClick={() => setMostrarPin((v) => !v)}
                aria-pressed={mostrarPin}
                className="-my-2 min-h-11 rounded-md px-2 font-semibold text-muted-ink underline underline-offset-2 foco-toque"
              >
                {mostrarPin ? "ocultar" : "mostrar"}
              </button>
            </span>
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              type={mostrarPin ? "text" : "password"}
              inputMode="numeric"
              autoComplete="off"
              placeholder="······"
              className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-ink placeholder:tracking-[0.4em] placeholder:text-muted-ink foco-campo"
            />
          </label>

          {/* O rótulo inteiro é o alvo de toque: 44px de altura mínima, na
              largura toda da linha, e a caixa a 20px (era 16px) — o dedo de
              quem está em pé, no sol, não acerta um quadradinho. */}
          <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-muted-ink has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ink">
            <input
              type="checkbox"
              checked={lembrar}
              onChange={(e) => setLembrar(e.target.checked)}
              className="size-5 shrink-0 rounded-md border-line accent-primary focus:outline-none"
            />
            Lembrar meu CPF neste celular
          </label>

          {erro && (
            <AlertaCard severidade="critico" role="alert" compacto>
              <p>{erro}</p>
              {/* "Recusa explica" vale também antes da recusa: o bloqueio de
                  15 minutos não pode ser surpresa na beira da estrada. */}
              {errosNesteCelular >= 3 ? (
                <p className="mt-1">
                  Já são {errosNesteCelular} erros seguidos neste celular. No
                  5º, o acesso fica bloqueado por 15 minutos — se não lembra o
                  PIN, peça ao gestor para redefinir antes de tentar de novo.
                </p>
              ) : errosNesteCelular > 0 ? (
                <p className="mt-1 text-muted-ink">
                  Depois de 5 erros seguidos, o acesso fica bloqueado por 15
                  minutos.
                </p>
              ) : null}
            </AlertaCard>
          )}

          {/* O PIN some depois de um erro, e o botão fica cinza: a linha diz
              o que falta, como nos formulários, em vez de um botão mudo. */}
          {!enviando && (!cpfCompleto || !pinCompleto) && (
            <p id="login-falta" className="text-sm text-muted-ink">
              Falta:{" "}
              {[!cpfCompleto && "CPF", !pinCompleto && "PIN"]
                .filter(Boolean)
                .join(", ")}
              .
            </p>
          )}

          <button
            type="submit"
            disabled={enviando || !cpfCompleto || !pinCompleto}
            aria-describedby={
              !enviando && (!cpfCompleto || !pinCompleto)
                ? "login-falta"
                : undefined
            }
            // Desabilitado vira cinza neutro com texto legível (≈5,5:1), não
            // o ouro com 50% de opacidade, que ficava amarelo-claro quase
            // invisível sob sol forte — mesmo tratamento da BarraFormulario.
            className="w-full rounded-lg border border-transparent bg-primary px-4 py-3.5 text-base font-semibold text-on-primary transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:border-line disabled:bg-chip disabled:text-chip-ink disabled:hover:bg-chip foco-toque"
          >
            {enviando ? "Verificando…" : "Entrar"}
          </button>

          <p className="text-center text-xs text-muted-ink">
            Esqueceu o PIN? Só o gestor pode redefinir.
          </p>
        </form>
      </div>
    </div>
  );
}
