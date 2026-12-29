import { OPCION } from "@/ui/boton";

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
  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="text-lg leading-snug"><strong>Pago simulado.</strong> No se cobra nada y no se piden datos de tu tarjeta.</p>
      <fieldset disabled={deshabilitado}>
        <legend className="mb-2 font-bold">Tarjeta de prueba</legend>
        <div className="grid">
          {TARJETAS.map((t) => (
            <label key={t.respuesta} className={OPCION}>
              <input type="radio" name="tarjeta" checked={elegida === t.respuesta} onChange={() => onElegir(t.respuesta)} className="size-5 shrink-0 accent-acento" />
              <b className="flex-1">{t.nombre}</b>
              <span className="tabular-nums max-[359px]:hidden">Termina en {t.final}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
