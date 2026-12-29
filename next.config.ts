import type { NextConfig } from "next";
import { SITIO } from "./src/lib/sitio";

const supabase = process.env.SUPABASE_URL;

const desarrollo = process.env.NODE_ENV === "development";

// El sitio es estático, así que no puede llevar un nonce por visita: los scripts en línea de Next
// necesitan 'unsafe-inline'. Todo lo demás queda cerrado al propio dominio y a su Supabase (tablero).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${desarrollo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase ?? ""}`,
  "font-src 'self'",
  `connect-src 'self' ${supabase ? `${supabase} ${supabase.replace(/^http/, "ws")}` : ""} ${desarrollo ? "ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  ...(SITIO.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].map((d) => d.trim()).join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // Next no debe crear archivos por su cuenta en el proyecto.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // El pedido más grande posible ocupa mucho menos.
    serverActions: { bodySizeLimit: "64kb" },
  },
  images: {
    // Solo la base local de pruebas; en Supabase nunca se cumple.
    dangerouslyAllowLocalIP: supabase?.startsWith("http://127.0.0.1:") ?? false,
    formats: ["image/avif", "image/webp"],
    qualities: [55, 70],
    // Las fotos del menú cambian de nombre al reemplazarse, así que pueden vivir un mes en caché.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    localPatterns: [{ pathname: "/demo/**", search: "" }],
    remotePatterns: supabase ? [new URL("/storage/v1/object/public/menu/**", supabase)] : [],
  },
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
    },
    // La dirección lleva la llave del pedido de un cliente o el código de una mesa. Mesero y cocina son solo del personal.
    ...["/pedido/:token", "/m/:codigo*", "/mesero/:ruta*", "/cocina/:ruta*", "/mostrador/:ruta*", "/panel/:ruta*"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    })),
  ],
};

export default config;
