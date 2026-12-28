import { capacidades } from "@/config/versiones";
import { obtenerMenu } from "@/modulos/menu/consultas";
import { Carta } from "@/modulos/menu/carta";
import { destacadosDe } from "@/modulos/portada/destacados";
import { Portada } from "@/modulos/portada/portada";
import { obtenerPromociones } from "@/modulos/promociones/consultas";
import { Promociones } from "@/modulos/promociones/promociones";
import { cuandoVuelve, ordenarVigentes } from "@/modulos/promociones/vigentes";
import { Reservas } from "@/modulos/reservas/reservas";
import { obtenerHorarios, obtenerNegocio } from "@/modulos/sucursal/consultas";
import { datosEstructurados } from "@/modulos/sucursal/datos-estructurados";
import { ahoraEn } from "@/modulos/sucursal/horario";
import { Visita } from "@/modulos/sucursal/visita";

// Se regenera cada hora para que cambien las promociones, y al instante cuando el webhook avisa de un cambio.
export const revalidate = 3600;

export default async function Inicio() {
  const [n, menu, horarios] = await Promise.all([obtenerNegocio(), obtenerMenu(), obtenerHorarios()]);
  const c = capacidades(n.version);
  const ahora = new Date();
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: n.zona_horaria }).format(ahora);
  const { dia } = ahoraEn(n.zona_horaria, ahora);
  const promociones = c.promociones ? ordenarVigentes(await obtenerPromociones(), dia, fecha).map((p) => ({ ...p, cuando: cuandoVuelve(p, dia, fecha) })) : [];
  const conReservas = c.reservas && !!n.acepta_reservaciones;
  const portada = c.portada && n.portada_url;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: datosEstructurados(n, horarios, menu) }} />
      {portada ? (
        <Portada negocio={n} foto={portada} platillos={menu} horarios={horarios} conReservas={conReservas} />
      ) : (
        <div className="bg-oscuro px-5 pt-28 pb-12 text-white md:px-10">
          <h1 className="font-titulo text-[clamp(3rem,10vw,7rem)] leading-[.95]">{n.nombre}</h1>
          <p className="mt-4 text-lg">{n.descripcion}</p>
        </div>
      )}
      <Carta platillos={menu} conFotos={c.fotos} enPortada={portada ? destacadosDe(menu).map((p) => p.id) : []} conPedidos={c.pedidos} whatsapp={n.whatsapp} />
      <Promociones promociones={promociones} platillos={menu} conReservas={conReservas} />
      {conReservas && <Reservas negocio={n} horarios={horarios} />}
      <Visita negocio={n} horarios={horarios} conFoto={c.fotos} />
    </>
  );
}
