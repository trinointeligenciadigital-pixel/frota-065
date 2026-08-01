import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AdminApp } from "./admin/AdminApp";
import { MotoristaEntrada } from "./motorista/Entrada";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Destino do QR do veículo — fluxo do motorista (fatia futura). */}
        <Route path="/v/:token" element={<MotoristaEntrada />} />
        {/* Painel administrativo (Clerk). */}
        <Route path="/*" element={<AdminApp />} />
      </Routes>
    </BrowserRouter>
  );
}
