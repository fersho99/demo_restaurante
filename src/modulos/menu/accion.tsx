import { enlaceWhatsApp } from "@/lib/whatsapp";
import { Agregar } from "@/modulos/pedido";
import type { Platillo } from "./tipos";

/** Cómo se pide un platillo: con el carrito o, en la versión Básica, por WhatsApp. */
export type Pedir = { conPedidos: boolean; whatsapp: string };

export function Accion({ platillo: p, conPedidos, whatsapp, compacta = false }: Pedir & { platillo: Platillo; compacta?: boolean }) {
  if (conPedidos) return <Agregar platillo={p} compacta={compacta} />;
  if (!p.disponible) return <span className="leading-11 font-semibold">Agotado</span>;
  return (
    <a
      href={enlaceWhatsApp(whatsapp, `Hola, quiero pedir: ${p.nombre}.`)}
      target="_blank"
      rel="noopener"
      aria-label={`Pedir ${p.nombre} por WhatsApp`}
      className={`grid h-11 place-items-center rounded-lg px-5 font-semibold ${compacta ? "bg-oscuro/8 hover:bg-oscuro/14" : "bg-oscuro text-white"}`}
    >
      Pedir
    </a>
  );
}
