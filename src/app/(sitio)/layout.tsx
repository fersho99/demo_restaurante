import Link from "next/link";
import type { ReactNode } from "react";
import { capacidades } from "@/config/versiones";
import { obtenerMenu } from "@/modulos/menu/consultas";
import { BotonPedido, PanelPedido, ProveedorPedido, ResumenPedido } from "@/modulos/pedido";
import { obtenerHorarios, obtenerNegocio } from "@/modulos/sucursal/consultas";
import { Pie } from "@/modulos/sucursal/pie";
import { Logo } from "@/ui/logo";
import { Movimiento } from "@/ui/movimiento";

export default async function Sitio({ children }: { children: ReactNode }) {
  const [n, menu, horarios] = await Promise.all([obtenerNegocio(), obtenerMenu(), obtenerHorarios()]);
  const c = capacidades(n.version);
  const productos = menu.map(({ id, nombre, imagen_url, disponible, precio, precio_regular, categoria_nombre }) => ({
    id, nombre, imagen_url, disponible, precio, precio_regular,
    categoria: categoria_nombre,
    complemento: categoria_nombre !== menu[0]?.categoria_nombre,
  }));
  const enlaces = [["Menú", "/#menu"], ...(c.promociones ? [["Promociones", "/#promociones"]] : []), ...(c.reservas && n.acepta_reservaciones ? [["Reservar", "/#reservar"]] : []), ["Ubicación y horario", "/#visita"]] as [string, string][];

  return (
    <Movimiento>
      <ProveedorPedido productos={productos}>
        <a href="#contenido" className="sr-only z-20 rounded-lg bg-white p-4 text-oscuro focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir al contenido</a>
        <header className="fixed inset-x-0 top-0 z-10 flex h-14 items-center gap-4 bg-oscuro px-5 text-white md:px-10 lg:h-16 lg:gap-7">
          <Logo className="mr-auto min-w-0 truncate font-titulo text-lg leading-11">{n.nombre}</Logo>
          <nav aria-label="Principal" className={c.pedidos ? "hidden gap-6 lg:flex" : "flex gap-4"}>
            {enlaces.map(([texto, href]) => (
              <Link key={href} href={href} className="leading-11 whitespace-nowrap underline-offset-6 hover:underline">
                {c.pedidos ? texto : texto.split(" ")[0]}
              </Link>
            ))}
          </nav>
          {c.pedidos && (
            <BotonPedido>
              {/* En celular caben los dos que más se buscan; el pedido se ve abajo en cuanto hay algo. */}
              <nav aria-label="Accesos" className="flex gap-4 lg:hidden">
                {enlaces.filter(([t]) => t === "Menú" || t === "Reservar").map(([texto, href]) => <Link key={href} href={href} className="leading-11 font-semibold underline-offset-6 hover:underline">{texto}</Link>)}
              </nav>
            </BotonPedido>
          )}
        </header>
        <main id="contenido">{children}</main>
        <Pie negocio={n} horarios={horarios} enlaces={enlaces} conPedidos={c.pedidos} />
        {c.pedidos && (
          <>
            <PanelPedido aceptaPedidos={n.acepta_pedidos} />
            <ResumenPedido />
          </>
        )}
      </ProveedorPedido>
    </Movimiento>
  );
}
