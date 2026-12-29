import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { obtenerPedido } from "@/modulos/pedido/consultas";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { entrega, mensajeWhatsApp, textoPago } from "@/modulos/pedido/mensaje";
import { Seguimiento } from "@/modulos/pedido/seguimiento";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { ACCION, Boton } from "@/ui/boton";

// La dirección lleva el token del cliente: no se indexa ni se comparte al salir del sitio.
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false }, referrer: "no-referrer", alternates: { canonical: "/pedido" } };
export const dynamic = "force-dynamic";

const ESTADOS: Record<EstadoPedido, string> = {
  recibido: "El restaurante ya lo recibió.",
  en_cocina: "Lo están preparando.",
  listo: "Está listo.",
  entregado: "Entregado. Gracias por tu compra.",
  cancelado: "Fue cancelado. Llama al restaurante si tienes dudas.",
};

export default async function PedidoEnviado({ params }: PageProps<"/pedido/[token]">) {
  const [p, n] = await Promise.all([obtenerPedido((await params).token), obtenerNegocioActual()]);
  if (!p) notFound();
  const abierto = p.estado !== "entregado" && p.estado !== "cancelado";
  return (
    <div className="mx-auto min-h-svh max-w-[680px] px-5 pt-28 pb-20">
      <h1 className="titulo-2">Pedido {p.folio}</h1>
      <p role="status" className="mt-4 text-2xl leading-tight font-bold">{ESTADOS[p.estado]}</p>
      <p className="mt-1 mb-8 text-lg">{entrega(p)}</p>
      <ul className="grid gap-4 text-lg leading-snug">
        {p.partidas.map((x, i) => (
          <li key={i} className="flex justify-between gap-4">
            <span>
              {x.cantidad} x {x.nombre}
              {x.notas && <span className="block text-suave">{x.notas}</span>}
            </span>
            <span className="tabular-nums">{pesos(x.importe)}</span>
          </li>
        ))}
        {p.costo_envio > 0 && <li className="flex justify-between"><span>Envío</span><span className="tabular-nums">{pesos(p.costo_envio)}</span></li>}
        <li className="mt-2 flex justify-between items-baseline font-titulo text-[2rem] leading-none"><span>Total</span><span className="tabular-nums">{pesos(p.total)}</span></li>
      </ul>
      <p className="mt-5 text-suave">{textoPago(p) ? `${textoPago(p)}.` : "Pagas al recibir."} Guarda esta página para ver cómo va tu pedido.</p>
      <div className="mt-8 grid gap-3 sm:flex sm:items-center sm:gap-8">
        {abierto && <Boton href={enlaceWhatsApp(n.whatsapp, mensajeWhatsApp(p, n.nombre))} target="_blank" rel="noopener noreferrer" className="orilla">Enviar también por WhatsApp</Boton>}
        <a href={`tel:+52${n.telefono}`} className={`${ACCION} justify-self-start`}>Llamar al restaurante</a>
      </div>
      <Seguimiento activo={abierto} />
    </div>
  );
}
