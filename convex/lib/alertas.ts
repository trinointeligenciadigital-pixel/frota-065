import type { Doc } from "../_generated/dataModel";
import { corrigirPluralNoTexto, dias } from "./plural";
import { diasParaVencerCnh } from "./acoesDoMotorista";

// Quem lê a fila do dia é o gestor, mas o alerta nasce para quem ele avisa: o
// da CNH e o do check-in atrasado são gravados para o MOTORISTA ("Sua CNH
// venceu...") e é esse texto que sai no push do celular dele. Na fila do
// gestor, "Sua CNH" é a voz errada — lê como se o painel falasse com a pessoa
// errada, e não diz de quem é a CNH.
//
// Em vez de gravar dois textos (o que pediria campo novo no schema), o texto do
// gestor é montado na leitura, a partir dos fatos. O texto do motorista
// continua exatamente como o cron o grava.

export type FatosDoAlerta = {
  tipo: Doc<"alertas">["tipo"];
  /** O texto como foi gravado pelo cron. */
  mensagem: string;
  motoristaNome?: string;
  cnhValidade?: number;
  /** Check-in: número do contrato e dias de atraso, já calculados. */
  contratoNumero?: string;
  diasAtrasoCheckIn?: number;
  /** Relógio do cliente — query não lê relógio. */
  agora?: number;
};

function prazo(n: number): string {
  if (n < 0) return `venceu há ${dias(Math.abs(n))}`;
  if (n === 0) return "vence hoje";
  return `vence em ${dias(n)}`;
}

export function mensagemParaGestor(f: FatosDoAlerta): string {
  const nome = f.motoristaNome ?? "motorista";

  if (f.tipo === "cnh_vencendo") {
    // Sem a validade ou sem o relógio não há conta a fazer: texto neutro, e
    // nunca o "Sua CNH" do motorista.
    if (f.cnhValidade === undefined || f.agora === undefined) {
      return `CNH de ${nome}: confira a validade no cadastro.`;
    }
    return `CNH de ${nome} ${prazo(diasParaVencerCnh(f.cnhValidade, f.agora))}.`;
  }

  if (
    f.tipo === "checkin_atrasado" &&
    f.contratoNumero !== undefined &&
    f.diasAtrasoCheckIn !== undefined
  ) {
    return `Check-in do comodato ${f.contratoNumero} (${nome}) atrasado há ${dias(f.diasAtrasoCheckIn)}.`;
  }

  // Os demais já nascem na voz do gestor ("IPVA de ABC1D23 venceu há 72 dias").
  return corrigirPluralNoTexto(f.mensagem);
}
