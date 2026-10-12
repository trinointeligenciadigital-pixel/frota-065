import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../components/ui/command";
import { navItens } from "./nav-itens";

// Ctrl/Cmd+K em qualquer tela do admin. 14 itens de navegação sem
// agrupamento no trilho lateral não escalam por scan visual — isto é o
// atalho que resolve sem precisar reorganizar o menu inteiro.
//
// Veículos e motoristas só são consultados enquanto a paleta está aberta
// ("skip" o resto do tempo): não vale a pena manter essa assinatura viva em
// toda tela do admin só pra atender um atalho que a maioria das visitas
// nunca aciona.
//
// Estado controlado pelo Shell (não local): o botão "Buscar" no trilho
// lateral precisa conseguir abrir a mesma paleta que o atalho de teclado.
export function PaletaComando({
  aberto,
  aoMudar,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        aoMudar(!aberto);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto, aoMudar]);

  const veiculos = useQuery(api.veiculos.listar, aberto ? {} : "skip");
  const motoristas = useQuery(api.motoristas.listar, aberto ? {} : "skip");

  function ir(caminho: string) {
    aoMudar(false);
    navigate(caminho);
  }

  return (
    <CommandDialog
      open={aberto}
      onOpenChange={aoMudar}
      title="Busca"
      description="Ir para uma seção, veículo ou motorista"
    >
      <CommandInput placeholder="Seção, placa ou nome do motorista…" />
      <CommandList>
        <CommandEmpty>Nada encontrado.</CommandEmpty>

        <CommandGroup heading="Navegação">
          {navItens.map((item) => (
            <CommandItem key={item.para} onSelect={() => ir(item.para)}>
              {item.rotulo}
            </CommandItem>
          ))}
        </CommandGroup>

        {veiculos && veiculos.length > 0 && (
          <CommandGroup heading="Veículos">
            {veiculos.map((v) => (
              <CommandItem
                key={v._id}
                value={`${v.placa} ${v.marca} ${v.modelo}`}
                onSelect={() => ir(`/veiculos/${v._id}`)}
              >
                <span className="font-mono">{v.placa}</span>
                <span className="text-muted-foreground">
                  {v.marca} {v.modelo}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {motoristas && motoristas.length > 0 && (
          <CommandGroup heading="Motoristas">
            {motoristas.map((m) => (
              <CommandItem
                key={m._id}
                value={m.nome}
                onSelect={() => ir(`/motoristas/${m._id}`)}
              >
                {m.nome}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
