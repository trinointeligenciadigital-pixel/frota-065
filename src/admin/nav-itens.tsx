import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  Car,
  FileSignature,
  FileText,
  Fuel,
  Gavel,
  History,
  LayoutDashboard,
  ShieldCheck,
  TriangleAlert,
  UserCog,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

// Rotas e rótulos idênticos aos que já existiam em Shell.tsx — só ganharam
// ícone e categoria. Fica em arquivo próprio porque tanto o Shell (trilho)
// quanto o Header (breadcrumb) e a PaletaComando (Ctrl K) precisam da mesma
// lista, e nenhum dos três deveria importar dos outros dois.
export type NavItem = {
  para: string;
  rotulo: string;
  fim: boolean;
  icone: LucideIcon;
  categoria?: string;
};

export const navItens: NavItem[] = [
  { para: "/", rotulo: "Painel", fim: true, icone: LayoutDashboard },
  { para: "/analise", rotulo: "Análise", fim: false, icone: BarChart3 },

  { para: "/veiculos", rotulo: "Veículos", fim: false, icone: Car, categoria: "Frota" },
  { para: "/movimentacoes", rotulo: "Movimentações", fim: false, icone: ArrowLeftRight, categoria: "Frota" },
  { para: "/comodatos", rotulo: "Comodatos", fim: false, icone: FileSignature, categoria: "Frota" },
  { para: "/abastecimentos", rotulo: "Abastecimentos", fim: false, icone: Fuel, categoria: "Frota" },
  { para: "/manutencao", rotulo: "Manutenção", fim: false, icone: Wrench, categoria: "Frota" },
  { para: "/avarias", rotulo: "Avarias", fim: false, icone: TriangleAlert, categoria: "Frota" },

  { para: "/multas", rotulo: "Multas", fim: false, icone: Gavel, categoria: "Conformidade" },
  { para: "/documentos", rotulo: "Documentos", fim: false, icone: FileText, categoria: "Conformidade" },

  { para: "/motoristas", rotulo: "Motoristas", fim: false, icone: Users, categoria: "Pessoas" },
  { para: "/usuarios", rotulo: "Usuários", fim: false, icone: UserCog, categoria: "Pessoas" },
  { para: "/perfis", rotulo: "Perfis", fim: false, icone: ShieldCheck, categoria: "Pessoas" },

  { para: "/auditoria", rotulo: "Auditoria", fim: false, icone: History, categoria: "Sistema" },
  { para: "/empresa", rotulo: "Empresa", fim: false, icone: Building2, categoria: "Sistema" },
];

// Listas, Painel e Análise ganham a largura ampla; formulários, detalhes,
// QR e a tela da empresa ficam na de leitura. A regra é por rota (e não por
// página) para o Shell decidir sem cada tela precisar saber.
const ROTAS_AMPLAS = new Set([
  "/",
  "/analise",
  "/veiculos",
  "/movimentacoes",
  "/comodatos",
  "/abastecimentos",
  "/manutencao",
  "/avarias",
  "/multas",
  "/documentos",
  "/motoristas",
  "/perfis",
  "/usuarios",
  "/auditoria",
  "/relatorios/mensal",
]);

export function larguraDaRota(pathname: string): "ampla" | "leitura" {
  const limpo = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return ROTAS_AMPLAS.has(limpo) ? "ampla" : "leitura";
}

// Categorias na ordem em que devem aparecer no trilho — derivada da ordem
// de primeira aparição em navItens, não alfabética.
export const categorias: string[] = Array.from(
  new Set(navItens.map((i) => i.categoria).filter((c): c is string => !!c)),
);

// Item de navegação cujo caminho corresponde à rota atual — usado pelo
// Header pra montar o breadcrumb. Root ("/") só bate com match exato
// (respeita o mesmo `fim` que o NavLink já usa pra "end").
export function itemAtivo(pathname: string): NavItem | undefined {
  return navItens.find((item) =>
    item.fim ? pathname === item.para : pathname.startsWith(item.para),
  );
}
