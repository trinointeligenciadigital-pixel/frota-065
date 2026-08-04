// Centraliza a leitura das variáveis de ambiente e diz, em um só lugar, se a
// integração de backend está configurada. Sem chave, o app sobe mesmo assim e
// mostra um aviso — nunca um erro no console.
export const CONVEX_URL = import.meta.env.VITE_CONVEX_URL as string | undefined;
export const CLERK_PUBLISHABLE_KEY = import.meta.env
  .VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as
  | string
  | undefined;

export const backendConfigurado = Boolean(CONVEX_URL && CLERK_PUBLISHABLE_KEY);
