import { DEMORA, espera, type PartidaCocina, type PedidoCocina, quien, titulo } from "./datos";

type Props = { pedido: PedidoCocina; onAbrir: () => void; onAvanzar: (cuando: number) => void; onTachar: (p: PartidaCocina) => void };

/** Un pedido, con lo único que toca hacer ahora. Terracota: nuevo. Oscuro: ya se está preparando. */
export function Comanda({ pedido: p, onAbrir, onAvanzar, onTachar }: Props) {
  const nuevo = p.estado === "recibido";
  const tono = nuevo ? "bg-acento text-sobre-acento" : "bg-oscuro text-white";
  const texto = nuevo ? "Empezar" : "Listo";
  return (
    <li data-pedido={p.folio} data-estado={p.estado} className="overflow-hidden rounded-2xl bg-white shadow-suave">
      <button type="button" onClick={onAbrir} aria-label={`Ver pedido, ${titulo(p)}, ${quien(p)}`} className={`flex min-h-16 w-full items-center justify-between gap-3 px-5 py-2.5 text-left ${tono}`}>
        <span className="font-titulo text-[1.625rem] leading-none">{titulo(p)}</span>
        <span className={`shrink-0 text-lg font-bold tabular-nums ${p.minutos >= DEMORA ? "rounded-md bg-white px-2.5 py-0.5 text-error" : ""}`}>{espera(p.minutos)}</span>
      </button>
      <div className="grid grid-cols-1 gap-3 px-3.5 pt-3 pb-3.5">
        <p className="truncate px-1.5 text-suave">{quien(p)}</p>
        {p.notas && <p className="px-1.5 text-lg leading-snug font-bold break-words text-error">{p.notas}</p>}
        <ul>
          {p.partidas.map((x) => (
            <li key={x.id}>
              <button type="button" disabled={nuevo} aria-pressed={nuevo ? undefined : x.hecha} onClick={() => onTachar(x)} className={`grid min-h-12 w-full grid-cols-[2.25rem_minmax(0,1fr)] items-baseline rounded-lg px-1.5 py-1.5 text-left disabled:cursor-default ${nuevo ? "" : "active:bg-niebla"}`}>
                <span className={`text-[1.375rem] font-bold tabular-nums ${x.hecha ? "text-suave line-through" : ""}`}>{x.cantidad}</span>
                <span className="min-w-0">
                  <span className={`block text-[1.375rem] leading-snug font-semibold break-words ${x.hecha ? "text-suave line-through" : ""}`}>{x.nombre}</span>
                  {x.notas && <span className={`block text-lg leading-snug font-bold break-words ${x.hecha ? "text-suave" : "text-error"}`}>{x.notas}</span>}
                  {x.compartida && <span className="block text-suave">Para toda la mesa</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={(e) => onAvanzar(e.timeStamp)} aria-label={`${texto}, ${titulo(p)}, ${quien(p)}`} className={`min-h-16 rounded-xl text-[1.375rem] font-bold transition-[scale] duration-150 active:scale-[.98] motion-reduce:transition-none ${tono}`}>{texto}</button>
      </div>
    </li>
  );
}
