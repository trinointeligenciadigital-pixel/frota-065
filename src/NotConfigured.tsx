// Mostrada quando o .env.local não tem as chaves do Convex/Clerk. Sobe sem erro
// no console e diz o que falta, em vez de quebrar.
export function NotConfigured() {
  return (
    <div className="grid min-h-full place-items-center bg-ground px-6 text-ink">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-warn/40 bg-surface p-6">
        <h1 className="text-xl font-semibold">
          Frota <span className="text-primary">065</span>
        </h1>
        <p className="text-sm font-medium text-warn">Backend não configurado.</p>
        <p className="text-sm text-muted-ink">
          Copie <code className="text-ink">.env.local.example</code> para{" "}
          <code className="text-ink">.env.local</code>, rode{" "}
          <code className="text-ink">npx convex dev</code> e preencha a chave do
          Clerk.
        </p>
      </div>
    </div>
  );
}
