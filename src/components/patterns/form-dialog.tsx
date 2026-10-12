import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// O modal padrão pra "+ Novo X" / edição — substitui o cartão que crescia
// inline empurrando a lista pra baixo. Mesmos campos, mesma mutation, só a
// moldura muda. sm:max-w-xl porque os formulários daqui têm grid de até 3
// colunas — o max-w-sm do Dialog cru espremeria tudo numa coluna só.
export function FormDialog({
  aberto,
  aoMudar,
  titulo,
  descricao,
  children,
  className,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: ReactNode;
  descricao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Dialog open={aberto} onOpenChange={aoMudar}>
      <DialogContent className={cn("sm:max-w-xl", className)}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descricao && <DialogDescription>{descricao}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
