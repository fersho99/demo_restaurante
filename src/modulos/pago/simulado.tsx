export type Respuesta = "aprobado" | "rechazado";

const TARJETAS = [
  { respuesta: "aprobado", nombre: "Tarjeta que aprueba", final: "4242" },
  { respuesta: "rechazado", nombre: "Tarjeta que rechaza", final: "0002" },
] as const;

type Props = { elegida: Respuesta; onElegir: (r: Respuesta) => void; deshabilitado: boolean };

/**
 * Simulación para el demo. A propósito no hay campos de tarjeta: nadie debe escribir la suya aquí.
 * Con una pasarela real, este bloque se cambia por su página de cobro.
 */
export function PagoSimulado({ elegida, onElegir, deshabilitado }: Props) {
  const { final } = TARJETAS.find((t) => t.respuesta === elegida)!;
  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="rounded-lg bg-acento/10 p-4"><strong>Pago simulado.</strong> No se cobra nada y no se piden datos de tu tarjeta.</p>
      <div aria-hidden className="flex aspect-[1.586] w-full max-w-[360px] flex-col justify-between justify-self-center rounded-2xl bg-linear-to-br from-oscuro-claro to-oscuro p-6 text-white shadow-profunda sm:justify-self-start">
        <span className="flex items-start justify-between">
          <svg viewBox="0 0 40 30" className="w-11"><rect width="40" height="30" rx="5" fill="#d9b779" /><path d="M0 10h13v10H0M40 10H27v10h13M13 5v20M27 5v20" fill="none" stroke="#8a6a34" strokeWidth="1.4" /></svg>
          <span className="font-semibold">De prueba</span>
        </span>
        <span className="text-[1.375rem] tracking-wide tabular-nums">•••• •••• •••• {final}</span>
        <span className="flex justify-between text-white/80"><span>Cliente de prueba</span><span className="tabular-nums">12/30</span></span>
      </div>
      <fieldset disabled={deshabilitado}>
        <legend className="mb-2 font-semibold">Tarjeta de prueba</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {TARJETAS.map((t) => (
            <label key={t.respuesta} className="flex min-h-15 cursor-pointer items-center gap-3 rounded-lg bg-niebla px-4 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro">
              <input type="radio" name="tarjeta" checked={elegida === t.respuesta} onChange={() => onElegir(t.respuesta)} className="size-5 accent-acento" />
              <span><b className="block leading-tight">{t.nombre}</b>Termina en {t.final}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
