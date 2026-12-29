import { enlaceWhatsApp } from "@/lib/whatsapp";
import { Agregar } from "@/modulos/pedido";
import { ACCION } from "@/ui/boton";
import type { Platillo } from "./tipos";

/** Cómo se pide un platillo: con el carrito o, en la versión Básica, por WhatsApp. */
export type Pedir = { conPedidos: boolean; whatsapp: string };

export function Accion({ platillo: p, conPedidos, whatsapp }: Pedir & { platillo: Platillo }) {
  if (conPedidos) return <Agregar platillo={p} />;
  if (!p.disponible) return <span className="leading-11 text-suave">Agotado</span>;
  return (
    <a
      href={enlaceWhatsApp(whatsapp, `Hola, quiero pedir: ${p.nombre}.`)}
      target="_blank"
      rel="noopener"
      aria-label={`Pedir ${p.nombre} por WhatsApp`}
      className={ACCION}
    >
      Pedir
    </a>
  );
}
