import { obtenerNegocio } from "@/modulos/sucursal/consultas";

/** Solo dura lo que tarde la mesa en abrir. */
export default async function Abriendo() {
  return (
    <div role="status" className="grid min-h-svh place-items-center bg-oscuro px-5 text-center text-white">
      <p className="font-titulo text-[clamp(2.5rem,12vw,5rem)] leading-none">{(await obtenerNegocio()).nombre}</p>
      <span className="sr-only">Abriendo tu mesa</span>
    </div>
  );
}
