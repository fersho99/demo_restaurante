import { SITIO } from "@/lib/sitio";
import type { Platillo } from "@/modulos/menu/tipos";
import type { Negocio } from "./consultas";
import type { Horario } from "./horario";

const DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function datosEstructurados(n: Negocio, horarios: Horario[], menu: Platillo[], sitio = SITIO) {
  const absoluta = (ruta: string) => (ruta.startsWith("/") ? sitio + ruta : ruta);
  const datos = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: n.nombre,
    description: n.descripcion,
    servesCuisine: n.tipo_cocina,
    url: sitio,
    telephone: `+52${n.telefono}`,
    image: [n.portada_url, n.lugar_url].flatMap((x) => (x ? [absoluta(x)] : [])),
    address: {
      "@type": "PostalAddress",
      streetAddress: [n.calle, n.colonia].filter(Boolean).join(", "),
      addressLocality: n.ciudad,
      addressRegion: n.estado,
      postalCode: n.codigo_postal ?? undefined,
      addressCountry: "MX",
    },
    geo: n.latitud !== null && n.longitud !== null ? { "@type": "GeoCoordinates", latitude: n.latitud, longitude: n.longitud } : undefined,
    openingHoursSpecification: horarios.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DIAS[h.dia], opens: h.abre.slice(0, 5), closes: h.cierra.slice(0, 5) })),
    specialOpeningHoursSpecification: n.cerrados.length ? n.cerrados.map((f) => ({ "@type": "OpeningHoursSpecification", validFrom: f, validThrough: f, opens: "00:00", closes: "00:00" })) : undefined,
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: [...Map.groupBy(menu, (p) => p.categoria_nombre)].map(([name, lista]) => ({
        "@type": "MenuSection",
        name,
        hasMenuItem: lista.map((p) => ({ "@type": "MenuItem", name: p.nombre, description: p.descripcion, offers: { "@type": "Offer", price: p.precio, priceCurrency: "MXN" } })),
      })),
    },
  };
  // Un nombre con "</script>" no debe poder cerrar la etiqueta.
  return JSON.stringify(datos).replace(/</g, "\\u003c");
}
