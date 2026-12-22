import Link from "next/link";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { Logo } from "@/ui/logo";
import { enlaceMapa, type Negocio } from "./consultas";
import { EstadoHorario } from "./estado-horario";
import type { Horario } from "./horario";

type Props = { negocio: Negocio; horarios: Horario[]; enlaces: [texto: string, href: string][]; conPedidos: boolean };

const ENLACE = "inline-block py-2.5 leading-6 underline-offset-6 hover:underline";

export function Pie({ negocio: n, horarios, enlaces, conPedidos }: Props) {
  const telefono = n.telefono.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3");
  return (
    <footer className="overflow-hidden bg-oscuro px-5 pt-14 pb-10 text-white max-lg:in-[body:has([data-resumen])]:pb-24 md:px-10 lg:pt-20">
      <div className="grid gap-x-10 gap-y-9 text-lg min-[480px]:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
        <div className="min-[480px]:col-span-full lg:col-span-1">
          <p className="max-w-[24ch] font-titulo text-3xl leading-tight text-balance lg:text-4xl">{n.descripcion}</p>
          <p className="mt-3 font-semibold text-acento-en-oscuro"><EstadoHorario horarios={horarios} zona={n.zona_horaria} /></p>
        </div>
        <nav aria-label="Pie de página">
          <ul>
            {enlaces.map(([texto, href]) => (
              <li key={href}><Link href={href} className={ENLACE}>{texto}</Link></li>
            ))}
            {conPedidos && <li><Link href="/aviso-de-privacidad" className={ENLACE}>Aviso de privacidad</Link></li>}
          </ul>
        </nav>
        <address className="not-italic">
          <ul>
            <li>
              <a href={enlaceMapa(n)} target="_blank" rel="noopener" className={ENLACE}>
                {[n.calle, n.colonia].filter(Boolean).join(", ")}
                <br />
                {n.ciudad}, {n.estado}
              </a>
            </li>
            <li><a href={`tel:+52${n.telefono}`} className={`${ENLACE} tabular-nums`}>{telefono}</a></li>
            <li><a href={enlaceWhatsApp(n.whatsapp, `Hola, ${n.nombre}.`)} target="_blank" rel="noopener" className={ENLACE}>WhatsApp</a></li>
          </ul>
        </address>
      </div>
      {/* El nombre llena el ancho del pie, sea corto o largo. */}
      <div className="@container">
        <Logo estilo={{ fontSize: `${Math.min(18, 188 / n.nombre.length)}cqw` }} className="mt-[.55em] mb-[.22em] -ml-[.04em] block font-titulo leading-[.95] tracking-[-.025em] whitespace-nowrap">{n.nombre}</Logo>
      </div>
      <div className="grid gap-1 text-white/80 lg:flex lg:justify-between lg:gap-10">
        {n.es_demo && <p><strong className="text-white">Demo con contenido ficticio.</strong> El restaurante, los precios, la dirección y el teléfono son de ejemplo.</p>}
        <p>Precios en pesos mexicanos, con IVA incluido.</p>
      </div>
    </footer>
  );
}
