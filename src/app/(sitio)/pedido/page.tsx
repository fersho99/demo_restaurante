import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { FormularioPedido } from "@/modulos/pedido/formulario";
import { obtenerNegocio } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: "Datos del pedido", robots: { index: false }, alternates: { canonical: "/pedido" } };

export default async function Pedido() {
  const n = await obtenerNegocio();
  if (!capacidades(n.version).pedidos) notFound();
  return (
    <div className="mx-auto min-h-svh max-w-[1120px] px-5 pt-28 pb-20 md:px-10">
      <h1 className="titulo-2 mb-8">Datos del pedido</h1>
      <FormularioPedido ofreceDomicilio={n.ofrece_domicilio} costoEnvio={n.costo_envio} aceptaPedidos={n.acepta_pedidos} />
    </div>
  );
}
