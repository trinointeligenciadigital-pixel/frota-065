import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Renderiza o QR de um texto (o link do veículo) como imagem local. Sem chamada
// de rede — a geração é toda no cliente.
export function QRCodeImg({
  texto,
  tamanho = 200,
}: {
  texto: string;
  tamanho?: number;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    QRCode.toDataURL(texto, {
      width: tamanho,
      margin: 1,
      // Carvão da paleta, não um slate qualquer: este QR vai impresso no
      // para-brisa e é a primeira coisa que o motorista vê da marca.
      color: { dark: "#101820", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelado) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelado) setDataUrl(null);
      });
    return () => {
      cancelado = true;
    };
  }, [texto, tamanho]);

  if (!dataUrl) {
    return (
      <div
        className="grid place-items-center rounded-lg bg-chip text-xs text-chip-ink"
        style={{ width: tamanho, height: tamanho }}
      >
        gerando…
      </div>
    );
  }
  return (
    <img
      src={dataUrl}
      width={tamanho}
      height={tamanho}
      alt="QR de acesso do veículo"
      className="rounded-lg"
    />
  );
}
