import { pesos } from "@/lib/formato";
import { Mesa } from "@/ui/mesa";
import type { MesaMesero } from "./datos";

/** Las mesas como se ven en el salón, por zona. El color dice el estado de un vistazo; el texto, a quien no distingue colores. */
export function Plano({ mesas, llaman, onAbrir }: { mesas: MesaMesero[]; llaman: Set<number>; onAbrir: (numero: number) => void }) {
  const zonas = [...Map.groupBy(mesas, (m) => m.zona ?? "")];
  return zonas.map(([zona, lista]) => (
    <section key={zona} aria-label={zona || "Mesas"} className="grid gap-5">
      {(zona || zonas.length > 1) && <h2 className="font-semibold text-suave">{zona || "Sin zona"}</h2>}
      <ul className="flex flex-wrap items-center gap-x-7 gap-y-5 md:[zoom:1.3]">
        {lista.map((m) => {
          const [c, llama] = [m.cuenta, llaman.has(m.id)];
          const texto = llama ? "Te llaman" : !c ? "Libre" : c.saldo > 0 ? pesos(c.saldo) : c.total > 0 ? "Pagada" : "Abierta";
          return <li key={m.id}><Mesa numero={m.numero} asientos={m.asientos ?? null} color={llama ? "acento" : c ? "oscura" : "clara"} etiqueta={`Mesa ${m.numero}, ${texto}`} texto={c || llama ? texto : undefined} onAbrir={() => onAbrir(m.numero)} /></li>;
        })}
      </ul>
    </section>
  ));
}
