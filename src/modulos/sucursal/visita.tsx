import Image from "next/image";
import { ACCION, Boton } from "@/ui/boton";
import { enlaceMapa, type Negocio } from "./consultas";
import { EstadoHorario, ProximosCierres, TablaHorario } from "./estado-horario";
import { agruparHorarios, type Horario } from "./horario";

export function Visita({ negocio: n, horarios, conFoto }: { negocio: Negocio; horarios: Horario[]; conFoto: boolean }) {
  const foto = conFoto && n.lugar_url;
  return (
    <section id="visita" className={foto ? "grid md:grid-cols-2" : ""}>
      {foto && (
        <div className="relative h-[74vw] max-h-[620px] md:h-full md:max-h-none md:min-h-[720px]">
          <Image src={foto} alt={n.lugar_alt} fill quality={55} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-[50%_78%]" />
        </div>
      )}
      <div className="px-5 pt-13 pb-16 md:self-center md:px-14 md:py-20">
        <h2 className="titulo-2">{n.lugar_titulo}</h2>
        <p className="mt-3.5 mb-6 text-lg font-bold"><EstadoHorario horarios={horarios} zona={n.zona_horaria} cerrados={n.cerrados} /></p>
        <div className="mb-8 grid gap-6 text-lg">
          <address className="not-italic">
            {[n.calle, n.colonia].filter(Boolean).join(", ")}
            <br />
            {n.ciudad}, {n.estado}
          </address>
          <div>
            <TablaHorario grupos={agruparHorarios(horarios)} zona={n.zona_horaria} />
            <ProximosCierres cerrados={n.cerrados} zona={n.zona_horaria} />
          </div>
        </div>
        <div className="flex items-center gap-7">
          <Boton tono="oscuro" href={enlaceMapa(n)} target="_blank" rel="noopener">Abrir en el mapa</Boton>
          <a href={`tel:+52${n.telefono}`} className={`${ACCION} text-lg`}>Llamar</a>
        </div>
      </div>
    </section>
  );
}
