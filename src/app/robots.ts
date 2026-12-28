import type { MetadataRoute } from "next";
import { SITIO } from "@/lib/sitio";
import { obtenerNegocio } from "@/modulos/sucursal/consultas";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if ((await obtenerNegocio()).es_demo) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/pedido", "/m/", "/mesero", "/cocina", "/mostrador", "/panel", "/api"] }, sitemap: `${SITIO}/sitemap.xml` };
}
