import { NavLink, Route, Routes } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import type { Doc } from "../../convex/_generated/dataModel";
import { useState } from "react";
import { Selo } from "../ui/primitives";
import { PaletaComando } from "./PaletaComando";
import { Dashboard } from "./paginas/Dashboard";
import { Veiculos } from "./paginas/Veiculos";
import { VeiculoForm } from "./paginas/VeiculoForm";
import { VeiculoDetalhe } from "./paginas/VeiculoDetalhe";
import { VeiculoQR } from "./paginas/VeiculoQR";
import { Movimentacoes } from "./paginas/Movimentacoes";
import { Comodatos } from "./paginas/Comodatos";
import { ComodatoForm } from "./paginas/ComodatoForm";
import { ComodatoDetalhe } from "./paginas/ComodatoDetalhe";
import { ComodatoTermo } from "./paginas/ComodatoTermo";
import { Multas } from "./paginas/Multas";
import { MultaForm } from "./paginas/MultaForm";
import { MultaDetalhe } from "./paginas/MultaDetalhe";
import { Motoristas } from "./paginas/Motoristas";
import { MotoristaForm } from "./paginas/MotoristaForm";
import { MotoristaDetalhe } from "./paginas/MotoristaDetalhe";
import { Perfis } from "./paginas/Perfis";
import { Usuarios } from "./paginas/Usuarios";
import { Empresa } from "./paginas/Empresa";
import { Auditoria } from "./paginas/Auditoria";
import { Documentos } from "./paginas/Documentos";
import { Abastecimentos } from "./paginas/Abastecimentos";
import { Manutencao } from "./paginas/Manutencao";
import { Avarias } from "./paginas/Avarias";
import { RelatorioMensal } from "./paginas/RelatorioMensal";

export const navItens = [
  { para: "/", rotulo: "Painel", fim: true },
  { para: "/movimentacoes", rotulo: "Movimentações", fim: false },
  { para: "/comodatos", rotulo: "Comodatos", fim: false },
  { para: "/abastecimentos", rotulo: "Abastecimentos", fim: false },
  { para: "/manutencao", rotulo: "Manutenção", fim: false },
  { para: "/avarias", rotulo: "Avarias", fim: false },
  { para: "/multas", rotulo: "Multas", fim: false },
  { para: "/documentos", rotulo: "Documentos", fim: false },
  { para: "/veiculos", rotulo: "Veículos", fim: false },
  { para: "/motoristas", rotulo: "Motoristas", fim: false },
  { para: "/perfis", rotulo: "Perfis", fim: false },
  { para: "/usuarios", rotulo: "Usuários", fim: false },
  { para: "/auditoria", rotulo: "Auditoria", fim: false },
  { para: "/empresa", rotulo: "Empresa", fim: false },
];

export function Shell({
  usuario,
  empresa,
}: {
  usuario: Doc<"usuarios">;
  empresa: Doc<"empresas"> | null;
}) {
  const [paletaAberta, setPaletaAberta] = useState(false);

  return (
    <div className="min-h-full bg-ground text-ink">
      {/* O shell ocupa a tela inteira; quem tem largura máxima é o CONTEÚDO,
          lá embaixo. Com o limite aqui em cima, o trilho escuro flutuava no
          meio da página em telas largas, com faixa de fundo dos dois lados. */}
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* shadow-apoiado: é o "cabeçalho/topo do painel" da Elevação
            (DESIGN.md §4) — a única chrome fixa que fica sobre o conteúdo
            rolando, no celular (topo) e no desktop (trilho sticky). */}
        <aside className="bg-rail text-rail-ink shadow-apoiado md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto">
          <div className="flex items-center justify-between p-4 md:block md:space-y-4">
            <div>
              <div className="text-lg font-semibold tracking-tight">
                Frota <span className="text-primary">065</span>
              </div>
              <div className="mt-0.5 truncate text-xs text-rail-muted">
                {empresa?.nome ?? "—"}
              </div>
            </div>
            <div className="md:hidden">
              <UserButton />
            </div>
          </div>
          <div className="px-2 md:px-3">
            <button
              type="button"
              onClick={() => setPaletaAberta(true)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-rail-line bg-white/5 px-3 py-2 text-left text-sm text-rail-muted transition hover:bg-white/10 hover:text-rail-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              Buscar…
              <kbd className="rounded border border-rail-line px-1.5 py-0.5 font-mono text-[11px] text-rail-muted">
                Ctrl K
              </kbd>
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3">
            {navItens.map((item) => (
              <NavLink
                key={item.para}
                to={item.para}
                end={item.fim}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
                    isActive
                      ? "bg-primary text-on-primary"
                      : "text-rail-muted hover:bg-white/5 hover:text-rail-ink"
                  }`
                }
              >
                {item.rotulo}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 border-t border-rail-line p-4 md:flex">
            <UserButton />
            <div className="min-w-0">
              <div className="truncate text-sm text-rail-ink">
                {usuario.nome}
              </div>
              <Selo cor={usuario.papel === "admin" ? "verde" : "azul"}>
                {usuario.papel === "admin" ? "Administrador" : "Gestor"}
              </Selo>
            </div>
          </div>
        </aside>

        <PaletaComando aberto={paletaAberta} aoMudar={setPaletaAberta} />

        {/* min-w-0 é o que impede uma tabela larga de empurrar o layout inteiro
            e criar rolagem horizontal na página: item de flex não encolhe
            abaixo do conteúdo sem isso. */}
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto w-full max-w-6xl">
            <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/veiculos" element={<Veiculos />} />
            <Route path="/veiculos/novo" element={<VeiculoForm />} />
            <Route path="/veiculos/:id" element={<VeiculoDetalhe papel={usuario.papel} />} />
            <Route path="/veiculos/:id/editar" element={<VeiculoForm />} />
            <Route path="/veiculos/:id/qr" element={<VeiculoQR />} />
            <Route
              path="/movimentacoes"
              element={<Movimentacoes papel={usuario.papel} />}
            />
            <Route path="/comodatos" element={<Comodatos />} />
            <Route path="/comodatos/novo" element={<ComodatoForm />} />
            <Route
              path="/comodatos/:id"
              element={<ComodatoDetalhe papel={usuario.papel} />}
            />
            <Route path="/comodatos/:id/termo" element={<ComodatoTermo />} />
            <Route
              path="/abastecimentos"
              element={<Abastecimentos papel={usuario.papel} />}
            />
            <Route
              path="/manutencao"
              element={<Manutencao papel={usuario.papel} />}
            />
            <Route path="/avarias" element={<Avarias />} />
            <Route path="/relatorios/mensal" element={<RelatorioMensal />} />
            <Route path="/multas" element={<Multas />} />
            <Route path="/multas/nova" element={<MultaForm />} />
            <Route path="/multas/:id" element={<MultaDetalhe />} />
            <Route path="/motoristas" element={<Motoristas />} />
            <Route path="/motoristas/novo" element={<MotoristaForm />} />
            <Route
              path="/motoristas/:id"
              element={<MotoristaDetalhe papel={usuario.papel} />}
            />
            <Route path="/motoristas/:id/editar" element={<MotoristaForm />} />
            <Route path="/perfis" element={<Perfis />} />
            <Route path="/usuarios" element={<Usuarios papel={usuario.papel} meuId={usuario._id} />} />
            <Route path="/documentos" element={<Documentos />} />
            <Route path="/auditoria" element={<Auditoria />} />
            <Route path="/empresa" element={<Empresa papel={usuario.papel} />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}
