// Diz ao Convex quais tokens confiar. O domínio do Clerk emite o JWT; o
// applicationID "convex" é o nome do JWT template no painel do Clerk.
// O domínio vem de env do deployment (`npx convex env set CLERK_JWT_ISSUER_DOMAIN ...`).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
