import { Fragment, lazy, Suspense, useState, type ComponentType } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import type { Doc } from "../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { LoadingSkeleton, PageContainer, StatusBadge } from "@/components/patterns";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Header } from "./Header";
import { navItens, categorias, type NavItem } from "./nav-itens";
import { PaletaComando } from "./PaletaComando";
// Dashboard fica fora do code-split: é a rota "/", a primeira coisa que
// qualquer sessão carrega — adiar ela só trocaria "baixa tudo de uma vez" por
// "baixa o Shell, espera, baixa o Painel", sem ganho nenhum no primeiro
// acesso. Toda outra página vira um chunk próprio, buscado só quando alguém
// navega até ela — é o que tira o aviso de "chunk maior que 500kB" do build.
import { Dashboard } from "./paginas/Dashboard";

// Import nomeado (não default): React.lazy só aceita módulo com default
// export, daí o `.then(m => ({ default: m[nome] }))`. `carregar` fica uma
// função (não a Promise já chamada) — é isso que garante que o import()
// realmente só dispara quando a rota é visitada, não no load do Shell.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pagina<Nome extends string>(
  carregar: () => Promise<Record<Nome, ComponentType<any>>>,
  nome: Nome,
) {
  return lazy(() => carregar().then((m) => ({ default: m[nome] })));
}

const Analise = pagina(() => import("./paginas/Analise"), "Analise");
const Veiculos = pagina(() => import("./paginas/Veiculos"), "Veiculos");
const VeiculoForm = pagina(() => import("./paginas/VeiculoForm"), "VeiculoForm");
const VeiculoDetalhe = pagina(() => import("./paginas/VeiculoDetalhe"), "VeiculoDetalhe");
const VeiculoQR = pagina(() => import("./paginas/VeiculoQR"), "VeiculoQR");
const Movimentacoes = pagina(() => import("./paginas/Movimentacoes"), "Movimentacoes");
const Comodatos = pagina(() => import("./paginas/Comodatos"), "Comodatos");
const ComodatoForm = pagina(() => import("./paginas/ComodatoForm"), "ComodatoForm");
const ComodatoDetalhe = pagina(() => import("./paginas/ComodatoDetalhe"), "ComodatoDetalhe");
const ComodatoTermo = pagina(() => import("./paginas/ComodatoTermo"), "ComodatoTermo");
const Multas = pagina(() => import("./paginas/Multas"), "Multas");
const MultaForm = pagina(() => import("./paginas/MultaForm"), "MultaForm");
const MultaDetalhe = pagina(() => import("./paginas/MultaDetalhe"), "MultaDetalhe");
const Motoristas = pagina(() => import("./paginas/Motoristas"), "Motoristas");
const MotoristaForm = pagina(() => import("./paginas/MotoristaForm"), "MotoristaForm");
const MotoristaDetalhe = pagina(() => import("./paginas/MotoristaDetalhe"), "MotoristaDetalhe");
const Perfis = pagina(() => import("./paginas/Perfis"), "Perfis");
const Usuarios = pagina(() => import("./paginas/Usuarios"), "Usuarios");
const Empresa = pagina(() => import("./paginas/Empresa"), "Empresa");
const Auditoria = pagina(() => import("./paginas/Auditoria"), "Auditoria");
const Documentos = pagina(() => import("./paginas/Documentos"), "Documentos");
const Abastecimentos = pagina(() => import("./paginas/Abastecimentos"), "Abastecimentos");
const Manutencao = pagina(() => import("./paginas/Manutencao"), "Manutencao");
const Avarias = pagina(() => import("./paginas/Avarias"), "Avarias");
const RelatorioMensal = pagina(() => import("./paginas/RelatorioMensal"), "RelatorioMensal");

export function Shell({
  usuario,
  empresa,
}: {
  usuario: Doc<"usuarios">;
  empresa: Doc<"empresas"> | null;
}) {
  const [paletaAberta, setPaletaAberta] = useState(false);

  const iniciais = usuario.nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-full bg-ground text-ink">
      {/* O shell ocupa a tela inteira; quem tem largura máxima é o CONTEÚDO,
          lá embaixo. Com o limite aqui em cima, o trilho escuro flutuava no
          meio da página em telas largas, com faixa de fundo dos dois lados. */}
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* shadow-apoiado: é o "cabeçalho/topo do painel" da Elevação
            (DESIGN.md §4) — a única chrome fixa que fica sobre o conteúdo
            rolando, no celular (topo) e no desktop (trilho sticky). */}
        <aside className="bg-rail text-rail-ink shadow-apoiado md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col print:hidden">
          <div className="p-4 md:space-y-0.5">
            <div className="text-lg font-semibold tracking-tight">
              Frota <span className="text-primary">065</span>
            </div>
            <div className="truncate text-xs text-rail-muted">
              {empresa?.nome ?? "—"}
            </div>
          </div>

          <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:gap-0.5 md:overflow-y-auto md:px-3 md:pb-3">
            {navItens
              .filter((item) => !item.categoria)
              .map((item) => (
                <ItemNav key={item.para} item={item} />
              ))}

            {categorias.map((categoria) => (
              <Fragment key={categoria}>
                <div className="hidden px-3 pt-4 pb-1 text-[11px] font-medium text-rail-muted/70 md:block">
                  {categoria}
                </div>
                {navItens
                  .filter((item) => item.categoria === categoria)
                  .map((item) => (
                    <ItemNav key={item.para} item={item} />
                  ))}
              </Fragment>
            ))}
          </nav>

          {/* Identidade, não controle: o menu de conta (sair, gerenciar
              perfil) mora só no Header agora, pra não ter dois UserButton
              do Clerk vivos na mesma tela fazendo a mesma coisa. */}
          <div className="hidden items-center gap-2.5 border-t border-rail-line p-4 md:flex">
            <Avatar className="bg-rail-line">
              <AvatarFallback className="bg-rail-line text-rail-ink">
                {iniciais}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate text-sm text-rail-ink">
                {usuario.nome}
              </div>
              <StatusBadge status={usuario.papel === "admin" ? "success" : "info"}>
                {usuario.papel === "admin" ? "Administrador" : "Gestor"}
              </StatusBadge>
            </div>
          </div>
        </aside>

        <PaletaComando aberto={paletaAberta} aoMudar={setPaletaAberta} />

        {/* min-w-0 é o que impede uma tabela larga de empurrar o layout inteiro
            e criar rolagem horizontal na página: item de flex não encolhe
            abaixo do conteúdo sem isso. */}
        <main className="min-w-0 flex-1">
          <Header onAbrirPesquisa={() => setPaletaAberta(true)} />

          <div className="p-4 md:p-8 print:p-0">
            <PageContainer className="print:max-w-none print:mx-0">
              {/* Menu e topo ficam fixos; só a área de conteúdo mostra
                  skeleton enquanto o chunk da página chega — nunca tela
                  cheia. */}
              <Suspense fallback={<LoadingSkeleton variant="block" count={3} />}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/analise" element={<Analise />} />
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
              </Suspense>
            </PageContainer>
          </div>
        </main>
      </div>
    </div>
  );
}

function ItemNav({ item }: { item: NavItem }) {
  const Icone = item.icone;
  return (
    <NavLink
      to={item.para}
      end={item.fim}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
          isActive
            ? "bg-rail-line text-rail-ink"
            : "text-rail-muted hover:bg-rail-line/50 hover:text-rail-ink",
        )
      }
    >
      <Icone className="size-4 shrink-0" />
      {item.rotulo}
    </NavLink>
  );
}
