"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { ACCION } from "./boton";

type Props = { abierta: boolean; titulo: string; onCerrar: () => void; children: ReactNode; pie?: ReactNode };

/** Hoja que sube desde abajo en celular y entra de lado en escritorio. Escape y tocar fuera la cierran. */
export function Hoja({ abierta, titulo, onCerrar, children, pie }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dialogo.current;
    if (abierta && !d?.open) d?.showModal();
    if (!abierta && d?.open) d.close();
  }, [abierta]);
  return (
    <dialog ref={dialogo} aria-labelledby={id} className="panel" onClose={onCerrar} onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 md:px-8 md:pt-7">
        <h2 id={id} className="font-titulo text-[2rem] leading-[1.08]">{titulo}</h2>
        <button type="button" onClick={onCerrar} className={`${ACCION} shrink-0`}>Cerrar</button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-[max(24px,env(safe-area-inset-bottom))] md:px-8">{children}</div>
      {pie && <footer className="pie">{pie}</footer>}
    </dialog>
  );
}

export const Falla = ({ children }: { children?: ReactNode }) =>
  children ? <p role="alert" className="text-lg leading-snug font-bold text-error">{children}</p> : null;

export function Campo({ id, etiqueta, falla, children }: { id: string; etiqueta: string; falla?: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className="font-bold">{etiqueta}</label>
      {children}
      {falla && <p id={`${id}-falla`} className="font-bold text-error">{falla}</p>}
    </div>
  );
}
export const atributos = (id: string, falla?: string) => ({ id, className: "campo", "aria-invalid": !!falla || undefined, "aria-describedby": falla ? `${id}-falla` : undefined });
