export type Platillo = {
  id: string;
  categoria_nombre: string;
  slug: string;
  nombre: string;
  descripcion: string;
  imagen_url: string | null;
  imagen_alt: string | null;
  disponible: boolean;
  precio_regular: number;
  precio: number;
  destacado: boolean;
  destacado_orden: number;
  foco_x: number | null;
  foco_y: number | null;
  foco_ancho: number | null;
};

/** Lo que puede cambiar con la página abierta. */
export type EstadoPlatillo = Pick<Platillo, "id" | "disponible" | "precio" | "precio_regular">;
