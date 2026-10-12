import { Fragment, lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { Doc } from "../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { LoadingSkeleton, PageContainer, StatusBadge } from "@/components/patterns";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Header } from "./Header";
import { navItens, categorias, larguraDaRota, type NavItem } from "./nav-itens";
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
  const [menuAberto, setMenuAberto] = useState(false);

  // Navegou por qualquer caminho (toque no item, voltar do navegador, atalho
  // da paleta): a gaveta fecha.
  const { pathname } = useLocation();
  useEffect(() => setMenuAberto(false), [pathname]);

  // Girou o celular ou alargou a janela até o desktop: a gaveta (e a trava de
  // rolagem dela) não pode ficar aberta atrás do trilho que apareceu.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const aoMudar = () => {
      if (desktop.matches) setMenuAberto(false);
    };
    desktop.addEventListener("change", aoMudar);
    return () => desktop.removeEventListener("change", aoMudar);
  }, []);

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
        {/* Desktop: o trilho fixo de sempre. shadow-apoiado: é o "topo do
            painel" da Elevação (DESIGN.md §4) — chrome fixa sobre o conteúdo
            rolando. No celular ele não existe: o mesmo menu abre numa gaveta. */}
        <aside className="hidden bg-rail text-rail-ink shadow-apoiado md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col print:hidden">
          <MenuDoPainel usuario={usuario} empresa={empresa} iniciais={iniciais} />
        </aside>

        {/* Celular: o menu completo numa gaveta. Antes eram 14 destinos numa
            faixa horizontal que rolava de lado, com metade escondida e sem
            nada que dissesse que havia mais. O Dialog do Base UI traz de
            graça o que a gaveta precisa: Esc fecha, toque fora fecha, o foco
            fica preso dentro e a página atrás não rola. */}
        <DialogPrimitive.Root open={menuAberto} onOpenChange={setMenuAberto}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Backdrop className="fixed inset-0 z-40 bg-ink/50 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 md:hidden print:hidden" />
            <DialogPrimitive.Popup
              className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-rail text-rail-ink shadow-flutuante outline-none duration-200 data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left md:hidden print:hidden"
            >
              <DialogPrimitive.Title className="sr-only">
                Menu de navegação
              </DialogPrimitive.Title>
              <MenuDoPainel
                usuario={usuario}
                empresa={empresa}
                iniciais={iniciais}
                aoNavegar={() => setMenuAberto(false)}
              />
            </DialogPrimitive.Popup>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>

        <PaletaComando aberto={paletaAberta} aoMudar={setPaletaAberta} />

        {/* min-w-0 é o que impede uma tabela larga de empurrar o layout inteiro
            e criar rolagem horizontal na página: item de flex não encolhe
            abaixo do conteúdo sem isso. */}
        <main className="min-w-0 flex-1">
          <Header
            onAbrirPesquisa={() => setPaletaAberta(true)}
            onAbrirMenu={() => setMenuAberto(true)}
          />

          {/* Margem de 16px no celular, 24px no tablet e 32px quando a tela
              passa de 1100px — daí em diante quem limita é o PageContainer. */}
          <div className="p-4 md:p-6 min-[1100px]:p-8 print:p-0">
            <PageContainer
              largura={larguraDaRota(pathname)}
              className="print:max-w-none print:mx-0"
            >
              {/* Menu e topo ficam fixos; só a área de conteúdo mostra
                  skeleton enquanto o chunk da página chega — nunca tela
                  cheia. */}
              {/* key por rota: a página nova entra com um fade de 120ms (ver
                  .entrada-de-pagina em index.css). Troca sem animação de
                  slide — o conteúdo aparece, não viaja. */}
              <div key={pathname} className="entrada-de-pagina">
              <Suspense fallback={<LoadingSkeleton variant="pagina" />}>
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
              </div>
            </PageContainer>
          </div>
        </main>
      </div>
    </div>
  );
}

// O conteúdo do menu, uma vez só: o trilho do desktop e a gaveta do celular
// mostram exatamente a mesma coisa (marca, destinos por categoria, quem está
// logado). Antes o celular tinha uma versão encolhida e sem as categorias.
function MenuDoPainel({
  usuario,
  empresa,
  iniciais,
  aoNavegar,
}: {
  usuario: Doc<"usuarios">;
  empresa: Doc<"empresas"> | null;
  iniciais: string;
  aoNavegar?: () => void;
}) {
  return (
    <>
      <div className="space-y-0.5 p-4">
        <div className="text-lg font-semibold tracking-tight">
          Frota <span className="text-primary">065</span>
        </div>
        <div className="truncate text-xs text-rail-muted">
          {empresa?.nome ?? "—"}
        </div>
      </div>

      <nav
        aria-label="Navegação principal"
        className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3"
      >
        {navItens
          .filter((item) => !item.categoria)
          .map((item) => (
            <ItemNav key={item.para} item={item} aoNavegar={aoNavegar} />
          ))}

        {categorias.map((categoria) => (
          <Fragment key={categoria}>
            <div className="px-3 pt-4 pb-1 text-legenda font-medium text-rail-muted">
              {categoria}
            </div>
            {navItens
              .filter((item) => item.categoria === categoria)
              .map((item) => (
                <ItemNav key={item.para} item={item} aoNavegar={aoNavegar} />
              ))}
          </Fragment>
        ))}
      </nav>

      {/* Identidade, não controle: o menu de conta (sair, gerenciar perfil)
          mora só no Header, pra não ter dois UserButton do Clerk vivos na
          mesma tela fazendo a mesma coisa. */}
      <div className="flex items-center gap-2.5 border-t border-rail-line p-4">
        <Avatar className="bg-rail-line">
          <AvatarFallback className="bg-rail-line text-rail-ink">
            {iniciais}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="truncate text-sm text-rail-ink">{usuario.nome}</div>
          <StatusBadge status={usuario.papel === "admin" ? "success" : "info"}>
            {usuario.papel === "admin" ? "Administrador" : "Gestor"}
          </StatusBadge>
        </div>
      </div>
    </>
  );
}

function ItemNav({
  item,
  aoNavegar,
}: {
  item: NavItem;
  aoNavegar?: () => void;
}) {
  const Icone = item.icone;
  return (
    <NavLink
      to={item.para}
      end={item.fim}
      onClick={aoNavegar}
      className={({ isActive }) =>
        cn(
          // Quatro estados, todos legíveis: repouso, hover (fundo leve),
          // pressionado (fundo mais fundo) e foco por teclado (anel âmbar com
          // respiro de 2px sobre o trilho). O ativo ganha fundo claro, barra e
          // ícone âmbar — o âmbar aqui é "o item selecionado" do DESIGN.md.
          "group/nav relative flex items-center gap-3 whitespace-nowrap rounded-controle px-3 py-2.5 text-sm font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-rail",
          isActive
            ? "bg-rail-ativo text-rail-ink"
            : "text-rail-muted hover:bg-rail-line/60 hover:text-rail-ink active:bg-rail-line",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute inset-y-2 left-0 w-[3px] rounded-pilula bg-primary"
            />
          )}
          <Icone
            className={cn(
              "size-[18px] shrink-0 transition-colors duration-150",
              isActive ? "text-primary" : "group-hover/nav:text-rail-ink",
            )}
          />
          {item.rotulo}
        </>
      )}
    </NavLink>
  );
}
