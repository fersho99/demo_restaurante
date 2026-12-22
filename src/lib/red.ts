import { isIP } from "node:net";

/** Una casa recibe millones de direcciones IPv6: se agrupan por su red (/64). */
export function redDe(texto: string) {
  const ip = texto.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  if (isIP(ip) !== 6) return isIP(ip) ? ip : "";
  const [inicio = "", fin] = ip.split("::");
  const a = inicio.split(":").filter(Boolean);
  const b = fin?.split(":").filter(Boolean) ?? [];
  const grupos = fin === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}
