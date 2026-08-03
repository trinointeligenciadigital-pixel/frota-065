import { SignOutButton } from "@clerk/clerk-react";
import { Botao, Cartao } from "../ui/primitives";

export function Pendente() {
  return (
    <div className="grid min-h-full place-items-center bg-ground px-6 py-12 text-ink">
      <Cartao className="w-full max-w-md space-y-3 p-6 text-center">
        <h1 className="text-xl font-semibold">Acesso em análise</h1>
        <p className="text-sm text-muted-ink">
          Seu registro existe, mas ainda não foi ativado por um administrador.
        </p>
        <SignOutButton>
          <Botao variante="secundario" className="w-full">
            Sair
          </Botao>
        </SignOutButton>
      </Cartao>
    </div>
  );
}
