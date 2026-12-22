import Link from "next/link";
import type { ReactNode } from "react";
import { capacidades } from "@/config/versiones";
import { obtenerMenu } from "@/modulos/menu/consultas";
import { BotonPedido, PanelPedido, ProveedorPedido, ResumenPedido } from "@/modulos/pedido";
import { obtenerNegocio } from "@/modulos/sucursal/consultas";

export default async function Sitio({ children }: { children: ReactNode }) {
  const [n, menu] = await Promise.all([obtenerNegocio(), obtenerMenu()]);
  const c = capacidades(n.version);
  const productos = menu.map(({ id, nombre, imagen_url, disponible, precio, precio_regular }) => ({ id, nombre, imagen_url, disponible, precio, precio_regular }));
  const enlaces = [["Menú", "/#menu"], ...(c.promociones ? [["Promociones", "/#promociones"]] : []), ["Ubicación y horario", "/#visita"]] as [string, string][];

  return (
    <ProveedorPedido productos={productos}>
      <a href="#contenido" className="sr-only z-20 rounded-lg bg-white p-4 text-oscuro focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir al contenido</a>
      <header className="fixed inset-x-2.5 top-2.5 z-10 flex items-center gap-4 rounded-[14px] bg-oscuro/85 py-1.5 pr-1.5 pl-3.5 text-white backdrop-blur-lg backdrop-saturate-125 min-[360px]:pl-4.5 lg:inset-x-6 lg:top-4 lg:gap-7">
        <Link href="/" className="mr-auto truncate font-titulo text-lg leading-11">{n.nombre}</Link>
        <nav aria-label="Principal" className={c.pedidos ? "hidden gap-6 lg:flex" : "flex gap-4 pr-3"}>
          {enlaces.map(([texto, href]) => (
            <Link key={href} href={href} className="leading-11 whitespace-nowrap underline-offset-6 hover:underline">
              {c.pedidos ? texto : texto.split(" ")[0]}
            </Link>
          ))}
        </nav>
        {c.pedidos && <BotonPedido />}
      </header>
      <main id="contenido">{children}</main>
      <footer className="bg-oscuro px-5 pt-11 pb-28 text-white/88 md:px-10 lg:pb-12">
        <p className="mb-3 font-titulo text-3xl text-white">{n.nombre}</p>
        <div className="grid max-w-[62ch] gap-3">
          {n.es_demo && <p><strong>Demo con contenido ficticio.</strong> El restaurante, los precios, la dirección y el teléfono son de ejemplo.</p>}
          <p>Precios en pesos mexicanos, con IVA incluido.</p>
          {c.pedidos && <Link href="/aviso-de-privacidad" className="justify-self-start leading-11 underline underline-offset-5">Aviso de privacidad</Link>}
        </div>
      </footer>
      {c.pedidos && (
        <>
          <PanelPedido aceptaPedidos={n.acepta_pedidos} />
          <ResumenPedido />
        </>
      )}
    </ProveedorPedido>
  );
}
