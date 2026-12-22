import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { obtenerPedido } from "@/modulos/pedido/consultas";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { entrega, mensajeWhatsApp, textoPago } from "@/modulos/pedido/mensaje";
import { Seguimiento } from "@/modulos/pedido/seguimiento";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { Boton } from "@/ui/boton";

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
      <p role="status" className="mt-3 text-xl font-semibold">{ESTADOS[p.estado]}</p>
      <p className="mb-7 text-lg">{entrega(p)}</p>
      <div className="mb-8 flex flex-wrap gap-2.5">
        {abierto && <Boton href={enlaceWhatsApp(n.whatsapp, mensajeWhatsApp(p, n.nombre))} target="_blank" rel="noopener noreferrer">Enviar también por WhatsApp</Boton>}
        <Boton href={`tel:+52${n.telefono}`} tono="oscuro">Llamar</Boton>
      </div>
      <ul className="grid gap-3 rounded-xl bg-niebla p-5">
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
        <li className="mt-2 flex justify-between text-xl font-bold"><span>Total</span><span className="tabular-nums">{pesos(p.total)}</span></li>
      </ul>
      <p className="mt-5 text-suave">{textoPago(p) ? `${textoPago(p)}.` : "Pagas al recibir."} Guarda esta página para ver cómo va tu pedido.</p>
      <Seguimiento activo={abierto} />
    </div>
  );
}
