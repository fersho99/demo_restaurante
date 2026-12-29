"use client";

import { type Dispatch, type FormEvent, type ReactNode, type SetStateAction, useState } from "react";
import { ACCION } from "@/ui/boton";

/** La hoja abierta y qué se está editando. Al cerrar sigue montada, para que el foco regrese a su botón. */
export function useHoja<T>() {
  const [hoja, setHoja] = useState<{ que: T; visible: boolean; vez: number }>();
  return {
    hoja,
    abrir: (que: T) => setHoja((h) => ({ que, visible: true, vez: (h?.vez ?? 0) + 1 })),
    cerrar: () => setHoja((h) => h && { ...h, visible: false }),
  };
}

/** Al corregir un campo se quita su aviso, sin esperar a guardar otra vez. */
export const alCorregir = (poner: Dispatch<SetStateAction<Record<string, string>>>) => (e: FormEvent<HTMLFormElement>) => {
  const { name } = e.target as HTMLInputElement;
  poner((f) => (name in f ? Object.fromEntries(Object.entries(f).filter(([n]) => n !== name)) : f));
};

export const Encabezado = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 px-5 pt-4 pb-8 md:px-8">
    <h1 className="text-[clamp(2.375rem,6vw,4.5rem)] leading-none font-bold tracking-[-.03em]">{titulo}</h1>
    {children}
  </div>
);

/** Un apartado con su única acción junto al título. */
export const Apartado = ({ titulo, accion, children }: { titulo: string; accion?: { texto: string; leido?: string; hacer: () => void }; children: ReactNode }) => (
  <section aria-label={titulo}>
    <div className="mb-3 flex flex-wrap items-baseline gap-x-6">
      <h2 className="text-2xl leading-tight font-bold">{titulo}</h2>
      {accion && <button type="button" onClick={accion.hacer} aria-label={accion.leido} className={ACCION}>{accion.texto}</button>}
    </div>
    {children}
  </section>
);

export function Marcar({ titulo, ayuda, ...props }: { titulo: string; ayuda?: string } & React.ComponentProps<"input">) {
  return (
    <label className="flex items-start gap-3 py-2 text-lg leading-snug">
      <input type="checkbox" {...props} className="mt-0.5 size-6 shrink-0 accent-oscuro" />
      <span>{titulo}{ayuda && <span className="block text-base text-suave">{ayuda}</span>}</span>
    </label>
  );
}
