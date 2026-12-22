const dominioVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** Dirección pública, sin diagonal al final. En Vercel se toma sola; SITIO_URL la reemplaza. */
export const SITIO = process.env.SITIO_URL?.replace(/\/+$/, "") || (dominioVercel ? `https://${dominioVercel}` : "http://localhost:3000");
