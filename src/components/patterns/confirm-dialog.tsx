import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

// O "tem certeza?" padrão pra ação que não tem desfazer. Não decide QUANDO
// confirmar — cada tela continua dona da regra de negócio (a mutation, o
// motivo obrigatório, etc.); isto só padroniza COMO a pergunta aparece.
export function ConfirmDialog({
  aberto,
  aoMudar,
  titulo,
  descricao,
  textoConfirmar = "Confirmar",
  textoCancelar = "Cancelar",
  destrutivo = false,
  ocupado = false,
  aoConfirmar,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: ReactNode;
  descricao?: ReactNode;
  textoConfirmar?: string;
  textoCancelar?: string;
  destrutivo?: boolean;
  ocupado?: boolean;
  aoConfirmar: () => void;
}) {
  return (
    <AlertDialog open={aberto} onOpenChange={aoMudar}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          {descricao && <AlertDialogDescription>{descricao}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{textoCancelar}</AlertDialogCancel>
          <AlertDialogAction
            disabled={ocupado}
            onClick={aoConfirmar}
            className={cn(
              destrutivo && "border border-crit/30 bg-crit-soft text-crit hover:bg-crit/15",
            )}
          >
            {ocupado ? "Aguarde…" : textoConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
