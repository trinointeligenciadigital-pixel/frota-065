import { Bell, ChevronRight, Menu, Search } from "lucide-react";
import { useQuery } from "convex/react";
import { Link, useLocation } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import { api } from "../../convex/_generated/api";
import { Separator } from "@/components/ui/separator";
import { TooltipHint } from "@/components/patterns";
import { itemAtivo } from "./nav-itens";

// Header global — o mesmo em toda rota do admin (Shell só o renderiza uma
// vez, fora das <Routes>). Breadcrumb dobra de título: o último item vem
// em Headline (DESIGN.md §3, 600/1.125rem) — um degrau abaixo do Display
// que cada página já usa no próprio h1, pra não duplicar o mesmo peso duas
// vezes na tela.
//
// A busca aqui só abre a PaletaComando que já existia (Ctrl K) — nenhuma
// lógica nova. O sino de notificação lê a mesma api.alertas.listar que o
// painel "Precisa de atenção" do Dashboard já consulta; não é feature nova,
// é a mesma contagem virando um atalho visível em toda tela.
export function Header({
  onAbrirPesquisa,
  onAbrirMenu,
}: {
  onAbrirPesquisa: () => void;
  onAbrirMenu: () => void;
}) {
  const location = useLocation();
  const ehRaiz = location.pathname === "/";
  const ativo = itemAtivo(location.pathname);

  // Só o número: este cabeçalho existe em TODA tela, e a lista de alertas
  // enriquecida (motorista, contrato, veículo de cada um) é trabalho do servidor
  // que não precisa rodar para acender um sino.
  const contagem = useQuery(api.alertas.contagem);
  const totalAlertas = contagem?.total ?? 0;

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-3 shadow-apoiado backdrop-blur md:px-6 min-[1100px]:px-8 print:hidden">
      <div className="flex min-w-0 items-center gap-2">
        {/* Só no celular: é a porta do menu completo. No desktop o trilho já
            está na tela. 44px de alvo de toque. */}
        <button
          type="button"
          onClick={onAbrirMenu}
          aria-label="Abrir menu"
          aria-haspopup="dialog"
          className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg text-ink transition hover:bg-ground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 md:hidden"
        >
          <Menu className="size-4.5" />
        </button>
        <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-muted-ink md:flex">
          <Link to="/" className="transition hover:text-ink">
            Painel
          </Link>
          {!ehRaiz && ativo && (
            <>
              <ChevronRight className="size-3 shrink-0" />
              <span className="truncate text-ink">{ativo.rotulo}</span>
            </>
          )}
        </nav>
        <h1 className="truncate text-lg font-semibold tracking-tight text-ink">
          {ehRaiz ? "Painel" : (ativo?.rotulo ?? "Frota 065")}
        </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onAbrirPesquisa}
          className="hidden items-center gap-2 rounded-lg border border-line bg-ground px-3 py-2 text-sm text-muted-ink transition hover:text-ink sm:flex"
        >
          <Search className="size-4.5" />
          Pesquisar…
          <kbd className="ml-2 rounded-md border border-line px-1.5 py-0.5 font-mono text-legenda text-muted-ink">
            Ctrl K
          </kbd>
        </button>
        <TooltipHint
          texto="Pesquisar"
          render={
            <button
              type="button"
              onClick={onAbrirPesquisa}
              aria-label="Pesquisar"
              className="grid size-11 place-items-center rounded-controle text-muted-ink transition hover:bg-ground hover:text-ink active:bg-chip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:hidden"
            />
          }
        >
          <Search className="size-4.5" />
        </TooltipHint>

        <TooltipHint
          texto={totalAlertas > 0 ? `${totalAlertas} pendentes` : "Notificações"}
          render={
            <Link
              to="/"
              aria-label={
                totalAlertas > 0
                  ? `Notificações, ${totalAlertas} pendentes`
                  : "Notificações"
              }
              className="relative grid size-11 place-items-center rounded-controle text-muted-ink transition hover:bg-ground hover:text-ink active:bg-chip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:size-10"
            />
          }
        >
          <Bell className="size-4.5" />
          {totalAlertas > 0 && (
            <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-crit text-legenda font-semibold text-white">
              {totalAlertas > 9 ? "9+" : totalAlertas}
            </span>
          )}
        </TooltipHint>

        <Separator orientation="vertical" className="mx-1 h-6" />

        {/* O menu da conta é do Clerk: a elevação md e o raio de cartão entram
            pelo appearance, com os tokens do tema (var, não valor solto). */}
        <UserButton
          appearance={{
            elements: {
              userButtonPopoverCard: {
                boxShadow: "var(--shadow-md)",
                borderRadius: "var(--radius-card)",
              },
            },
          }}
        />
      </div>
    </header>
  );
}
