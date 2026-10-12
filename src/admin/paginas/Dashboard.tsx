import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import { PageHeader, StatsCard } from "@/components/patterns";
import { FilaDoDia } from "../FilaDoDia";
import { EmAndamento } from "../EmAndamento";

// O Painel responde uma pergunta: o que preciso fazer agora? Por isso tem só
// quatro números, a Fila do dia (o que pede ação) e o que está em andamento.
// Os blocos de leitura — custos, últimas despesas, últimos serviços e
// abastecimentos, frota por status — moram nas telas próprias (Análise,
// Movimentações, Manutenção, Abastecimentos, Veículos): ali eles têm filtro e
// histórico, e aqui só ocupavam o lugar do que pede ação.
export function Dashboard() {
  const veiculos = useQuery(api.veiculos.listar, {});
  const motoristas = useQuery(api.motoristas.listar, {});
  const abertas = useQuery(api.movimentacoes.listar, { apenasAbertas: true });

  const disponiveis = (veiculos ?? []).filter(
    (v) => v.status === "disponivel",
  ).length;

  return (
    <div className="space-y-8">
      <PageHeader title="Painel" description="Visão geral da frota." />

      {/* Quatro números que decidem o dia. 2×2 no celular e no tablet; quatro
          na mesma linha no desktop. */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard label="Veículos ativos" value={veiculos?.length} />
        <StatsCard
          label="Disponíveis"
          value={veiculos ? disponiveis : undefined}
        />
        <StatsCard label="Em rua agora" value={abertas?.length} />
        <StatsCard label="Motoristas" value={motoristas?.length} />
      </div>

      {/* Fila (2/3) ao lado do que está em andamento (1/3); empilhados no
          celular. grid-cols-1 + min-w-0: a coluna precisa poder encolher. */}
      <div className="grid grid-cols-1 gap-6 min-[1100px]:grid-cols-3 min-[1100px]:items-start">
        <div className="min-w-0 min-[1100px]:col-span-2">
          <FilaDoDia />
        </div>
        <div className="min-w-0">
          <EmAndamento />
        </div>
      </div>

      <p className="text-right">
        <Link
          to="/analise"
          className="rounded-md text-sm font-medium text-muted-ink outline-none transition hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          Ver análise completa →
        </Link>
      </p>
    </div>
  );
}
