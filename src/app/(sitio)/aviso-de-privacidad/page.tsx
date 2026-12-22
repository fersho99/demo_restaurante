import type { Metadata } from "next";
import { obtenerNegocio } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: "Aviso de privacidad", alternates: { canonical: "/aviso-de-privacidad" } };

export default async function Aviso() {
  const n = await obtenerNegocio();
  return (
    <div className="mx-auto min-h-svh max-w-[68ch] px-5 pt-28 pb-20">
      <h1 className="titulo-2 mb-6">Aviso de privacidad</h1>
      <p className="whitespace-pre-line">{n.aviso_privacidad}</p>
    </div>
  );
}
