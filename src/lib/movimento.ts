// Quem pediu menos movimento no sistema (prefers-reduced-motion) não recebe
// rolagem animada: o CSS já zera transições e animações, mas a rolagem pedida
// por script (window.scrollTo com behavior "smooth") não obedece o CSS.
export function prefereMenosMovimento(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function rolarAoTopo() {
  window.scrollTo({
    top: 0,
    behavior: prefereMenosMovimento() ? "auto" : "smooth",
  });
}
