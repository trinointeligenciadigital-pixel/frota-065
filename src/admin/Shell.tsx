import { NavLink, Route, Routes } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import type { Doc } from "../../convex/_generated/dataModel";
import { Selo } from "../ui/primitives";
import { Dashboard } from "./paginas/Dashboard";
import { Veiculos } from "./paginas/Veiculos";
import { VeiculoForm } from "./paginas/VeiculoForm";
import { VeiculoDetalhe } from "./paginas/VeiculoDetalhe";
import { Movimentacoes } from "./paginas/Movimentacoes";
import { Motoristas } from "./paginas/Motoristas";
import { MotoristaForm } from "./paginas/MotoristaForm";
import { MotoristaDetalhe } from "./paginas/MotoristaDetalhe";
import { Perfis } from "./paginas/Perfis";
import { Usuarios } from "./paginas/Usuarios";
import { Empresa } from "./paginas/Empresa";

const navItens = [
  { para: "/", rotulo: "Painel", fim: true },
  { para: "/movimentacoes", rotulo: "Movimentações", fim: false },
  { para: "/veiculos", rotulo: "Veículos", fim: false },
  { para: "/motoristas", rotulo: "Motoristas", fim: false },
  { para: "/perfis", rotulo: "Perfis", fim: false },
  { para: "/usuarios", rotulo: "Usuários", fim: false },
  { para: "/empresa", rotulo: "Empresa", fim: false },
];

export function Shell({
  usuario,
  empresa,
}: {
  usuario: Doc<"usuarios">;
  empresa: Doc<"empresas"> | null;
}) {
  return (
    <div className="min-h-full bg-ground text-ink">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col md:flex-row">
        <aside className="bg-rail text-rail-ink md:w-60">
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
          <nav className="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-3">
            {navItens.map((item) => (
              <NavLink
                key={item.para}
                to={item.para}
                end={item.fim}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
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

        <main className="flex-1 p-4 md:p-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/veiculos" element={<Veiculos />} />
            <Route path="/veiculos/novo" element={<VeiculoForm />} />
            <Route path="/veiculos/:id" element={<VeiculoDetalhe papel={usuario.papel} />} />
            <Route path="/veiculos/:id/editar" element={<VeiculoForm />} />
            <Route
              path="/movimentacoes"
              element={<Movimentacoes papel={usuario.papel} />}
            />
            <Route path="/motoristas" element={<Motoristas />} />
            <Route path="/motoristas/novo" element={<MotoristaForm />} />
            <Route
              path="/motoristas/:id"
              element={<MotoristaDetalhe papel={usuario.papel} />}
            />
            <Route path="/motoristas/:id/editar" element={<MotoristaForm />} />
            <Route path="/perfis" element={<Perfis />} />
            <Route path="/usuarios" element={<Usuarios papel={usuario.papel} meuId={usuario._id} />} />
            <Route path="/empresa" element={<Empresa papel={usuario.papel} />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
