import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { obtenerMenuActual } from "@/modulos/menu/consultas";
import { leerMesa, leerWifi } from "@/modulos/mesa/consultas";
import { leerLlave } from "@/modulos/mesa/llave";
import { PaginaMesa } from "@/modulos/mesa/mesa";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";

// La dirección lleva el código de la mesa: no se indexa ni se comparte al salir del sitio.
export const metadata: Metadata = { title: "Tu mesa", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function EnMesa({ params }: PageProps<"/m/[codigo]">) {
  const { codigo } = await params;
  const llave = await leerLlave();
  const [n, estado, wifi, menu] = await Promise.all([obtenerNegocioActual(), leerMesa(codigo, llave), leerWifi(codigo), obtenerMenuActual()]);
  if (!estado || !capacidades(n.version).mesas) notFound();
  const productos = menu.map(({ id, nombre, descripcion, imagen_url, imagen_alt, disponible, precio, precio_regular, categoria_nombre }) => ({ id, nombre, descripcion, imagen_url, imagen_alt, disponible, precio, precio_regular, categoria_nombre }));
  return <PaginaMesa codigo={codigo} negocio={n.nombre} foto={n.lugar_url ?? n.portada_url} inicial={estado} productos={productos} wifi={wifi} />;
}
