import { DEMORA, espera, type PartidaCocina, type PedidoCocina, quien, titulo } from "./datos";

type Props = { pedido: PedidoCocina; onAbrir: () => void; onAvanzar: (cuando: number) => void; onTachar: (p: PartidaCocina) => void };

/** Un pedido, con lo único que toca hacer ahora. Rojo: nuevo. Oscuro: ya se está preparando. */
export function Comanda({ pedido: p, onAbrir, onAvanzar, onTachar }: Props) {
  const nuevo = p.estado === "recibido";
  const tono = nuevo ? "bg-acento text-sobre-acento" : "bg-oscuro text-white";
  const texto = nuevo ? "Empezar" : "Listo";
  return (
    <li data-pedido={p.folio} data-estado={p.estado} className="grid grid-cols-1">
      <button type="button" onClick={onAbrir} aria-label={`Ver pedido, ${titulo(p)}, ${quien(p)}`} className={`flex min-h-20 w-full items-center justify-between gap-3 px-4 py-2 text-left ${tono}`}>
        <Titulo texto={titulo(p)} />
        <span className={`shrink-0 text-xl font-bold tabular-nums ${p.minutos >= DEMORA ? "bg-white px-2.5 py-0.5 text-error" : ""}`}>{espera(p.minutos)}</span>
      </button>
      <div className="grid grid-cols-1 gap-2.5 pt-3">
        <p className="truncate px-4 text-lg text-suave">{quien(p)}</p>
        {p.notas && <p className="px-4 text-lg leading-snug font-bold break-words text-error">{p.notas}</p>}
        <ul>
          {p.partidas.map((x) => (
            <li key={x.id}>
              <button type="button" disabled={nuevo} aria-pressed={nuevo ? undefined : x.hecha} onClick={() => onTachar(x)} className={`grid min-h-12 w-full grid-cols-[2.25rem_minmax(0,1fr)] items-baseline px-4 py-1.5 text-left disabled:cursor-default ${nuevo ? "" : "active:bg-niebla"}`}>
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
        <button type="button" onClick={(e) => onAvanzar(e.timeStamp)} aria-label={`${texto}, ${titulo(p)}, ${quien(p)}`} className={`mt-1 min-h-17 px-4 text-left text-2xl font-bold active:opacity-85 ${tono}`}>{texto}</button>
      </div>
    </li>
  );
}

/** El número de mesa se lee desde la parrilla; «Para llevar» y «A domicilio» caben en un renglón. */
function Titulo({ texto }: { texto: string }) {
  const [, palabra, numero] = /^(\D+?) (\d+)$/.exec(texto) ?? [];
  if (!numero) return <span className="text-[1.75rem] leading-none font-bold">{texto}</span>;
  return <span className="flex items-baseline gap-2 font-bold"><span className="text-xl">{palabra} </span><span className="text-[3.5rem] leading-none tabular-nums">{numero}</span></span>;
}
