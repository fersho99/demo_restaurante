import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { FormularioPedido } from "@/modulos/pedido/formulario";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: "Datos del pedido", robots: { index: false }, alternates: { canonical: "/pedido" } };

// Sin caché: si la página y la base no coinciden en el pago o el envío, el pedido se rechaza.
export const dynamic = "force-dynamic";

export default async function Pedido() {
  const n = await obtenerNegocioActual();
  if (!capacidades(n.version).pedidos) notFound();
  return (
    <div className="mx-auto min-h-svh max-w-[1120px] px-5 pt-28 pb-20 md:px-10">
      <FormularioPedido ofreceDomicilio={n.ofrece_domicilio} costoEnvio={n.costo_envio} aceptaPedidos={n.acepta_pedidos} pagoAnticipado={!!n.pago_anticipado} />
    </div>
  );
}
