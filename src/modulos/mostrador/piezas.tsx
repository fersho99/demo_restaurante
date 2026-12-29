import type { ReactNode } from "react";

/** Sangría de las listas, para que los nombres queden alineados bajo los números grandes. */
export const FILA = "relative grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 px-5 sm:grid-cols-[92px_minmax(0,1fr)_auto] sm:gap-x-0 md:px-8";

export const Dato = ({ nombre, valor, children }: { nombre: string; valor: string; children?: ReactNode }) => (
  <p className="flex justify-between gap-4"><span className="min-w-0 wrap-anywhere">{nombre}{children}</span><span className="text-right tabular-nums">{valor}</span></p>
);
