export const Signo = ({ mas = false }) => (
  <svg viewBox="0 0 18 18" aria-hidden className="size-4.5 stroke-current stroke-[2.4] [stroke-linecap:round]">
    <path d={mas ? "M3 9h12M9 3v12" : "M3 9h12"} />
  </svg>
);

export function Cantidad({ valor, nombre, maximo, onCambio, className = "" }: { valor: number; nombre: string; maximo: number; onCambio: (delta: number) => void; className?: string }) {
  const boton = "grid h-11 min-w-9 flex-1 place-items-center rounded-lg disabled:opacity-40";
  return (
    <div className={`flex h-11 items-center rounded-lg font-bold ${className}`}>
      <button type="button" data-menos aria-label={`Quitar uno: ${nombre}`} onClick={() => onCambio(-1)} className={boton}><Signo /></button>
      <span className="min-w-6 text-center tabular-nums">{valor}</span>
      <button type="button" data-mas aria-label={`Agregar otro: ${nombre}`} disabled={valor >= maximo} onClick={() => onCambio(1)} className={boton}><Signo mas /></button>
    </div>
  );
}
