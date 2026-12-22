import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { variable } from "./entorno";
import { redDe } from "./red";

/**
 * Huella de la conexión para limitar pedidos masivos, sin guardar la IP.
 * Confía en los encabezados del hosting: Vercel los sobrescribe. En un servidor propio,
 * el proxy debe hacer lo mismo o cualquiera podría inventarlos.
 */
export async function huellaDeOrigen() {
  const h = await headers();
  const red = redDe(h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "");
  return red && createHmac("sha256", variable("SUPABASE_SECRET_KEY")).update(`origen:${red}`).digest("hex");
}
