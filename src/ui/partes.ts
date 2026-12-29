/** Lo que hay que atender a la izquierda; lo que se consulta, en oscuro a la derecha y siempre a la vista. */
export const DOS_PARTES = "grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_344px]";
export const LADO = "flex flex-col bg-oscuro text-white lg:sticky lg:top-0 lg:h-svh lg:overflow-y-auto";
export const TITULO = "text-[2.125rem] leading-[1.05] font-bold tracking-[-.02em]";
/** Para elegir entre dos o tres vistas: la elegida en negrita, las demás subrayadas. */
export const elegible = (activa: boolean) => `min-h-12 text-lg ${activa ? "font-bold" : "text-suave underline underline-offset-5"}`;
