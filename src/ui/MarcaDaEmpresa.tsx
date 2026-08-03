import { useEffect } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

// Troca o ícone e o título pela marca da empresa, em tempo de execução.
//
// O que isto alcança e o que não alcança, porque a diferença importa na hora de
// prometer:
//
// ✓ Ícone da aba do navegador (`rel="icon"`).
// ✓ Ícone do atalho no iPhone e iPad — o iOS lê `apple-touch-icon` do DOM no
//   momento em que a pessoa toca em "Adicionar à Tela de Início".
// ✓ Nome do atalho, no iOS e na aba.
// ✗ Ícone do app INSTALADO no Android e no desktop. Esse vem do manifest, que
//   é um arquivo estático gerado no build — o navegador o lê antes deste código
//   rodar. Trocar aquele ícone exige o arquivo do cliente em `public/` (e um
//   novo build) ou servir o manifest dinamicamente.
export function MarcaDaEmpresa() {
  const identidade = useQuery(api.empresas.identidade);

  useEffect(() => {
    if (!identidade) return;

    if (identidade.iconeUrl) {
      definirIcone("icon", identidade.iconeUrl);
      definirIcone("apple-touch-icon", identidade.iconeUrl);
    }

    if (identidade.nome) {
      document.title = `Frota — ${identidade.nome}`;
      document
        .querySelector('meta[name="apple-mobile-web-app-title"]')
        ?.setAttribute("content", identidade.nome);
    }
  }, [identidade]);

  return null;
}

function definirIcone(rel: string, href: string) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }
  // O `type` do HTML estático anuncia SVG. Se a empresa subiu um PNG, o
  // atributo passa a mentir e o navegador ignora o ícone inteiro — por isso
  // ele sai em vez de ser corrigido: o navegador fareja o formato sozinho.
  link.removeAttribute("type");
  link.href = href;
}
