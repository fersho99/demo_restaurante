import { pesos } from "@/lib/formato";
import type { Negocio } from "@/modulos/sucursal/consultas";
import { ProximosCierres, TablaHorario } from "@/modulos/sucursal/estado-horario";
import { agruparHorarios, type Horario } from "@/modulos/sucursal/horario";
import { FormularioReserva } from "./formulario";

export function Reservas({ negocio: n, horarios }: { negocio: Negocio; horarios: Horario[] }) {
  return (
    <section id="reservar" aria-labelledby="titulo-reservar" className="mx-auto max-w-[1440px] px-5 py-14 md:px-10 lg:py-24">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div>
          <h2 id="titulo-reservar" className="font-titulo text-[clamp(2.75rem,6vw,5.5rem)] leading-none">Reserva tu mesa</h2>
          <p className="mt-5 mb-9 max-w-[38ch] text-lg leading-snug text-pretty text-suave lg:text-xl">{n.reserva_texto}</p>
          {!!n.anticipo_por_persona && (
            <p className="-mt-4 mb-9 max-w-[38ch] text-lg leading-snug text-pretty"><strong>Anticipo de {pesos(n.anticipo_por_persona)} por persona.</strong> {n.anticipo_texto}</p>
          )}
          <h3 className="mb-2 text-lg font-bold">Horario de servicio</h3>
          <div className="text-lg"><TablaHorario grupos={agruparHorarios(horarios)} zona={n.zona_horaria} /><ProximosCierres cerrados={n.cerrados} zona={n.zona_horaria} /></div>
        </div>
        <div className="lg:pt-3">
          <FormularioReserva negocio={n.nombre} whatsapp={n.whatsapp} telefono={n.telefono} zonas={n.zonas_reserva ?? []} zonaHoraria={n.zona_horaria} horarios={horarios} cerrados={n.cerrados} conAnticipo={!!n.anticipo_por_persona} condiciones={n.anticipo_texto ?? ""} />
        </div>
      </div>
    </section>
  );
}
