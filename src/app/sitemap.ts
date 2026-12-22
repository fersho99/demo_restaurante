import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/aviso-de-privacidad"].map((ruta) => ({ url: `${process.env.SITIO_URL}${ruta === "/" ? "" : ruta}` }));
}
