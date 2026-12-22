// Qué incluye cada versión contratada. La base también lo aplica: en Básico rechaza pedidos.
export type Version = "basico" | "avanzado" | "premier";

const avanzado = { fotos: true, portada: true, promociones: true, pedidos: true, reservas: true, mesas: true };

const CAPACIDADES: Record<Version, typeof avanzado> = {
  basico: { fotos: false, portada: false, promociones: false, pedidos: false, reservas: false, mesas: false },
  avanzado,
  premier: avanzado,
};

export const capacidades = (version: Version) => CAPACIDADES[version];
