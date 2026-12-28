const entero = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const centavos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export const pesos = (n: number) => (Number.isInteger(n) ? entero : centavos).format(n);

/** Suma en centavos para no arrastrar errores de punto flotante. */
export const importe = (precio: number, cantidad: number) => (Math.round(precio * 100) * cantidad) / 100;
export const sumar = (montos: number[]) => montos.reduce((t, m) => t + Math.round(m * 100), 0) / 100;

/** Lo que alguien escribe como cantidad: "$1,250.50". */
export const aNumero = (t: string) => Number(t.replace(/[$,\s]/g, "")) || 0;

export const ancla = (texto: string) =>
  texto.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Blanco u oscuro, el que se lea mejor sobre el color del restaurante. */
export function textoSobre(fondo: string, oscuro = "#1a120d") {
  const canal = (i: number) => {
    const c = parseInt(fondo.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luz = 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  return luz > 0.179 ? oscuro : "#ffffff";
}
