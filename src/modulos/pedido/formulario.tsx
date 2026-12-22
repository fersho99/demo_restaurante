"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { pesos, sumar } from "@/lib/formato";
import { Boton } from "@/ui/boton";
import { enviarPedido } from "./acciones";
import type { Resultado, TipoEntrega } from "./datos";
import { usePedido } from "./proveedor";

type Props = { ofreceDomicilio: boolean; costoEnvio: number; aceptaPedidos: boolean };
type Fallo = Extract<Resultado, { ok: false }>;

export function FormularioPedido({ ofreceDomicilio, costoEnvio, aceptaPedidos }: Props) {
  const { lineas, subtotal, mesa, hayAgotados, clave, vaciar, olvidarMesa, refrescar } = usePedido();
  const [elegida, setElegida] = useState<TipoEntrega>("recoger");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<Fallo>();
  const formulario = useRef<HTMLFormElement>(null);
  const router = useRouter();

  const tipo = mesa ? "mesa" : elegida;
  const envio = tipo === "domicilio" ? costoEnvio : 0;
  const total = sumar([subtotal, envio]);

  useEffect(() => {
    if (error) formulario.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-error]")?.focus();
  }, [error]);

  if (!lineas.length && !enviando) {
    return (
      <div className="grid justify-items-start gap-5">
        <p className="text-lg">Todavía no agregas nada a tu pedido.</p>
        <Boton href="/#menu">Ver el menú</Boton>
      </div>
    );
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    const texto = (n: string) => String(f.get(n) ?? "");
    setEnviando(true);
    setError(undefined);
    let r: Resultado;
    try {
      r = await enviarPedido({
        clave, tipo, mesa, total,
        nombre: texto("nombre"),
        telefono: texto("telefono"),
        direccion: texto("direccion"),
        notas: texto("notas"),
        aviso: (f.get("aviso") === "on") as true,
        partidas: lineas.map(({ id, cantidad, notas }) => ({ id, cantidad, notas })),
      });
    } catch {
      r = { ok: false, codigo: "conexion", mensaje: "No hay conexión. Intenta de nuevo; tu pedido no se va a duplicar." };
    }
    if (r.ok) {
      router.push(`/pedido/${r.token}`);
      vaciar();
      return;
    }
    if (["platillo_agotado", "platillo_no_existe", "precio_cambio"].includes(r.codigo)) await refrescar();
    setError(r);
    setEnviando(false);
  }

  const campo = (nombre: string) => ({
    id: nombre,
    name: nombre,
    className: "campo",
    "aria-invalid": !!error?.campos?.[nombre] || undefined,
    "aria-describedby": error?.campos?.[nombre] ? `${nombre}-error` : undefined,
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_400px] lg:gap-16">
      <form ref={formulario} onSubmit={enviar} noValidate className="grid gap-6">
        {mesa ? (
          <div className="flex flex-wrap items-center justify-between gap-x-5">
            <p className="text-xl font-bold">Mesa {mesa}</p>
            <button type="button" onClick={olvidarMesa} className="leading-11 underline underline-offset-5">No estoy en la mesa</button>
          </div>
        ) : (
          <fieldset>
            <legend className="mb-2 font-semibold">¿Cómo lo quieres?</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Opcion nombre="Paso por él" detalle="Sin costo" marcada={elegida === "recoger"} onElegir={() => setElegida("recoger")} />
              {ofreceDomicilio && (
                <Opcion nombre="A domicilio" detalle={costoEnvio ? `Envío ${pesos(costoEnvio)}` : "Envío sin costo"} marcada={elegida === "domicilio"} onElegir={() => setElegida("domicilio")} />
              )}
            </div>
          </fieldset>
        )}
        <Campo nombre="nombre" etiqueta="Nombre" error={error}>
          <input {...campo("nombre")} autoComplete="name" maxLength={80} />
        </Campo>
        {tipo !== "mesa" && (
          <Campo nombre="telefono" etiqueta="Teléfono" error={error}>
            <input {...campo("telefono")} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="662 123 4567" maxLength={20} />
          </Campo>
        )}
        {tipo === "domicilio" && (
          <Campo nombre="direccion" etiqueta="Dirección de entrega" error={error}>
            <textarea {...campo("direccion")} rows={2} autoComplete="street-address" placeholder="Calle, número, colonia y referencias" maxLength={300} />
          </Campo>
        )}
        <Campo nombre="notas" etiqueta="Notas del pedido (opcional)" error={error}>
          <textarea {...campo("notas")} rows={2} maxLength={500} />
        </Campo>
        <div>
          <label className="flex items-start gap-3 py-2">
            <input type="checkbox" name="aviso" className="mt-0.5 size-6 shrink-0 accent-oscuro" aria-invalid={!!error?.campos?.aviso || undefined} aria-describedby={error?.campos?.aviso ? "aviso-error" : undefined} />
            <span>
              Leí y acepto el{" "}
              <a href="/aviso-de-privacidad" target="_blank" className="underline underline-offset-4">aviso de privacidad</a>.
            </span>
          </label>
          <TextoError nombre="aviso" error={error} />
        </div>
        {error && !error.campos && (
          <p role="alert" tabIndex={-1} data-error className="rounded-lg bg-error/10 p-4 font-semibold text-error">{error.mensaje}</p>
        )}
        {hayAgotados && <p className="font-semibold">Quita los platillos agotados desde “Mi pedido” para poder enviarlo.</p>}
        {aceptaPedidos ? (
          <Boton type="submit" disabled={enviando || hayAgotados} className="w-full">{enviando ? "Enviando tu pedido" : `Enviar pedido de ${pesos(total)}`}</Boton>
        ) : (
          <p className="font-semibold">Por ahora no estamos recibiendo pedidos en línea.</p>
        )}
        <p className="text-suave">Pagas al recibir tu pedido.</p>
      </form>
      <aside aria-label="Resumen del pedido" className="-order-1 self-start rounded-xl bg-niebla p-5 lg:order-none">
        <ul className="grid gap-3">
          {lineas.map((l) => (
            <li key={l.id} className="flex justify-between gap-4">
              <span>
                {l.cantidad} x {l.nombre}
                {l.notas && <span className="block text-suave">{l.notas}</span>}
              </span>
              <span className="tabular-nums">{l.disponible ? pesos(l.importe) : "Se agotó"}</span>
            </li>
          ))}
          {envio > 0 && <li className="flex justify-between"><span>Envío</span><span className="tabular-nums">{pesos(envio)}</span></li>}
        </ul>
        <p className="mt-4 flex justify-between text-xl font-bold" data-total-final><span>Total</span><span className="tabular-nums">{pesos(total)}</span></p>
      </aside>
    </div>
  );
}

function Opcion({ nombre, detalle, marcada, onElegir }: { nombre: string; detalle: string; marcada: boolean; onElegir: () => void }) {
  return (
    <label className="flex min-h-15 cursor-pointer items-center gap-3 rounded-lg bg-niebla px-4 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro">
      <input type="radio" name="tipo" checked={marcada} onChange={onElegir} className="size-5 accent-acento" />
      <span>
        <b className="block leading-tight">{nombre}</b>
        {detalle}
      </span>
    </label>
  );
}

function Campo({ nombre, etiqueta, error, children }: { nombre: string; etiqueta: string; error?: Fallo; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={nombre} className="font-semibold">{etiqueta}</label>
      {children}
      <TextoError nombre={nombre} error={error} />
    </div>
  );
}

function TextoError({ nombre, error }: { nombre: string; error?: Fallo }) {
  const texto = error?.campos?.[nombre];
  return texto ? <p id={`${nombre}-error`} className="font-semibold text-error">{texto}</p> : null;
}
