import type { ReactNode } from "react";

export const CLARO = "inline-flex min-h-13 items-center justify-center rounded-xl bg-white px-4 text-center font-semibold shadow-suave disabled:opacity-60 sm:px-5";
export const SUAVE = "inline-flex min-h-12 items-center justify-center rounded-lg bg-niebla px-4 text-center font-semibold disabled:opacity-60";
export const FUERTE = "inline-flex min-h-12 items-center justify-center rounded-lg bg-oscuro px-4 text-center font-semibold text-white disabled:opacity-60";
export const ENLACE = "min-h-11 underline underline-offset-5 disabled:opacity-60";
export const OPCION = "flex min-h-14 items-center justify-between gap-4 rounded-xl bg-niebla px-5 py-2 text-lg font-semibold transition-colors duration-150 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro";

export function Bloque({ titulo, oscuro = false, children }: { titulo: string; oscuro?: boolean; children: ReactNode }) {
  return (
    <section aria-label={titulo} className={`rounded-2xl p-5 sm:p-6 ${oscuro ? "bg-oscuro text-white" : "bg-white"}`}>
      <h2 className="mb-4 text-2xl leading-tight font-bold">{titulo}</h2>
      {children}
    </section>
  );
}

export const Dato = ({ nombre, valor, fuerte = false }: { nombre: string; valor: string; fuerte?: boolean }) => (
  <p className={`flex justify-between gap-4 ${fuerte ? "text-xl font-bold" : ""}`}><span>{nombre}</span><span className="tabular-nums">{valor}</span></p>
);
