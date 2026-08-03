import { SignInButton } from "@clerk/clerk-react";
import { Botao } from "../ui/primitives";

export function Login() {
  return (
    <div className="grid min-h-full place-items-center bg-ground px-6 text-ink">
      <div className="w-full max-w-sm space-y-6 text-center">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted-ink">
            <span className="size-1.5 rounded-full bg-primary" />
            Painel de gestão
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Frota <span className="text-primary">065</span>
          </h1>
          <p className="text-sm text-muted-ink">
            Acesso de administrador e gestor.
          </p>
        </div>
        <SignInButton mode="modal">
          <Botao className="w-full">Entrar</Botao>
        </SignInButton>
        <p className="text-xs text-muted-ink">
          Motoristas acessam pelo QR do veículo, não por aqui.
        </p>
      </div>
    </div>
  );
}
