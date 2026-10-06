// Camada de composição sobre os átomos do shadcn (src/components/ui) —
// layout e padrões de página específicos do Frota 065, mas sem regra de
// negócio nenhuma dentro. Nomeado em inglês de propósito, para não colidir
// com a casca em português de src/ui/primitives.tsx (Botao, Campo, Cartao,
// Selo), que continua servindo os call sites existentes sem mudança.
export { ActionBar } from "./action-bar";
export { ConfirmDialog } from "./confirm-dialog";
export { EmptyState } from "./empty-state";
export { FilterPills } from "./filter-pills";
export { FormDialog } from "./form-dialog";
export { FilterBar } from "./filter-bar";
export { LoadingSkeleton } from "./loading-skeleton";
export { PageContainer } from "./page-container";
export { PageHeader } from "./page-header";
export { RowActions, type RowAction } from "./row-actions";
export { SectionCard } from "./section-card";
export { SectionHeader } from "./section-header";
export { StatsCard } from "./stats-card";
export { StatusBadge, corParaTom, type StatusTone } from "./status-badge";
export { TablePagination } from "./table-pagination";
export { TableSearch } from "./table-search";
export { Timeline, TimelineItem } from "./timeline";
export { TooltipHint } from "./tooltip-hint";
export { AlertaCard } from "./alerta-card";
