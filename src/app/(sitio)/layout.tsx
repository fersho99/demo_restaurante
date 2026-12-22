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
        <noscript><style>{"[data-aparece]{opacity:1!important;transform:none!important}"}</style></noscript>
        <a href="#contenido" className="sr-only z-20 rounded-lg bg-white p-4 text-oscuro focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir al contenido</a>
        <header className="fixed inset-x-2.5 top-2.5 z-10 flex items-center gap-4 rounded-[14px] bg-oscuro/85 py-1.5 pr-1.5 pl-3.5 text-white backdrop-blur-lg backdrop-saturate-125 min-[360px]:pl-4.5 lg:inset-x-6 lg:top-4 lg:gap-7">
          <Logo className="mr-auto truncate font-titulo text-lg leading-11">{n.nombre}</Logo>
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
