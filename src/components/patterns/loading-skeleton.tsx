import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// O Skeleton cru do shadcn sai em bg-muted (cinza genérico do tema shadcn).
// Aqui recolore pra bg-chip — o mesmo tom neutro que Selo/chip já usam —
// pra não introduzir uma segunda cor de "placeholder" no sistema. As formas
// abaixo cobrem o que já existia ad-hoc (o `h-24 rounded-xl bg-chip` da
// lista de alertas em Dashboard.tsx era isto, escrito à mão).
const SHAPES = {
  block: "h-24 w-full rounded-xl",
  text: "h-4 w-full rounded-md",
  row: "h-10 w-full rounded-lg",
  stat: "h-16 w-full rounded-xl",
} as const;

export function LoadingSkeleton({
  variant = "block",
  count = 1,
  className,
}: {
  variant?: keyof typeof SHAPES;
  count?: number;
  className?: string;
}) {
  const shape = cn(SHAPES[variant], "bg-chip", className);

  if (count <= 1) {
    return <Skeleton className={shape} />;
  }

  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={shape} />
      ))}
    </div>
  );
}
