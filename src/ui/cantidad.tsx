export const Signo = ({ mas = false }) => (
  <svg viewBox="0 0 18 18" aria-hidden className="size-4.5 stroke-current stroke-[2.6]">
    <path d={mas ? "M2 9h14M9 2v14" : "M2 9h14"} />
  </svg>
);

/** Sin caja: los signos quedan a los lados del número y su orilla se alinea con el texto. */
export function Cantidad({ valor, nombre, maximo, onCambio, className = "" }: { valor: number; nombre: string; maximo: number; onCambio: (delta: number) => void; className?: string }) {
  const boton = "grid size-11 place-items-center disabled:opacity-40";
  return (
    <div className={`-mx-3 flex h-11 w-fit items-center text-xl font-bold ${className}`}>
      <button type="button" data-menos aria-label={`Quitar uno: ${nombre}`} onClick={() => onCambio(-1)} className={boton}><Signo /></button>
      <span className="min-w-6 text-center tabular-nums">{valor}</span>
      <button type="button" data-mas aria-label={`Agregar otro: ${nombre}`} disabled={valor >= maximo} onClick={() => onCambio(1)} className={boton}><Signo mas /></button>
    </div>
  );
}
