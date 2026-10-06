import { Search } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

// A busca client-side que já existia (repetida) em Veiculos/Motoristas —
// campo de texto com ícone, sem label visível (o placeholder já diz o quê).
export function TableSearch({
  value,
  onChange,
  placeholder = "Buscar…",
  className,
}: {
  value: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <InputGroup
      className={cn(
        "h-11 max-w-xs rounded-controle border-line bg-surface md:h-10",
        className,
      )}
    >
      <InputGroupAddon>
        <Search className="size-4.5" />
      </InputGroupAddon>
      <InputGroupInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="text-base text-ink placeholder:text-muted-ink md:text-sm"
      />
    </InputGroup>
  );
}
