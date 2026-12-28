"use client";

import { type ReactNode, useCallback, useState } from "react";
import { pesos } from "@/lib/formato";
import { usePantalla } from "@/modulos/personal/usar-pantalla";
import { fechaLarga } from "@/modulos/reservas/horas";
import { hora12 } from "@/modulos/sucursal/horario";
import { hacer, salirPanel } from "./acciones";
import { type Barra, Barras } from "./barras";
import { type Ahora, type EstadoPanel, type MeseroVenta, paraContador, type Rango } from "./datos";
import { type Hacer, Mesas } from "./mesas";

const NOMBRES = ["Hoy", "7 días", "4 semanas"];
const ENLACE = "min-h-11 underline underline-offset-5";
const BOTON = "inline-flex min-h-12 items-center justify-center rounded-xl bg-niebla px-4 font-semibold sm:px-5";

const horaDe = (h: number) => hora12(`${String(h).padStart(2, "0")}:00`);
const diaDe = (fecha: string, estilo: "long" | "short") => new Intl.DateTimeFormat("es-MX", { weekday: estilo, timeZone: "UTC" }).format(new Date(`${fecha}T12:00:00Z`));
const varios = (n: number, uno: string, muchos: string) => `${n} ${n === 1 ? uno : muchos}`;

export function Pantalla({ negocio, inicial, onSalir }: { negocio: string; inicial: EstadoPanel | null; onSalir: (motivo?: string) => void }) {
  const { estado, falla, sinConexion, ocupado, mandar } = usePantalla({ zona: "panel", inicial, alSalir: onSalir, cada: 60_000 });
  const [cual, setCual] = useState(0);
  const [vista, setVista] = useState<"ventas" | "mesas">("ventas");
  const ejecutar = useCallback<Hacer>((a) => mandar(() => hacer(a), a.tipo === "apartar" ? (e) => ({ ...e, sala: e.sala && { ...e.sala, dura: a.minutos } }) : undefined), [mandar]);

  async function salir() {
    await salirPanel().catch(() => {});
    onSalir();
  }

  if (!estado) {
    return (
      <main role="status" className="mx-auto grid min-h-svh max-w-md content-center justify-items-start gap-5 px-5">
        <h1 className="titulo-2">Panel</h1>
        <p className="text-lg">{falla?.mensaje ?? (sinConexion ? "Sin conexión. Seguimos intentando." : "Sumando las ventas")}</p>
        {(falla || sinConexion) && <button type="button" onClick={salir} className={ENLACE}>Entrar con otra cuenta</button>}
      </main>
    );
  }
  const r = estado.rangos[cual]!;

  function descargar() {
    const url = URL.createObjectURL(new Blob([paraContador(r, estado!.ejemplos)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `ventas-${r.por_dia[0]!.fecha}-a-${estado!.hoy}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="min-h-svh bg-papel">
      {sinConexion && <p role="alert" className="sticky top-0 z-20 bg-error px-4 py-3 text-center text-lg font-semibold text-white">Sin conexión. Estas cifras son de las {hora12(estado.hora)}.</p>}
      <main className="mx-auto w-full max-w-[1320px] px-4 pt-5 pb-14 md:px-8">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <p className="leading-snug"><strong>{negocio}</strong>, {fechaLarga(estado.hoy)}, {hora12(estado.hora)}{estado.ejemplos && <span className="block font-semibold text-acento-fuerte">Incluye ventas de ejemplo</span>}</p>
          {estado.sala && (
            <div role="group" aria-label="Qué ver" className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 shadow-suave max-sm:w-full">
              {(["ventas", "mesas"] as const).map((v) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className="min-h-11 rounded-lg px-6 font-semibold text-suave aria-pressed:bg-oscuro aria-pressed:text-white">{v === "ventas" ? "Ventas" : "Mesas"}</button>)}
            </div>
          )}
        </header>

        {vista === "mesas" && estado.sala ? <Mesas sala={estado.sala} ocupado={ocupado} hacer={ejecutar} /> : <>
          <div className="mt-5 flex flex-wrap justify-between gap-2.5">
            <div role="group" aria-label="Periodo" className="grid grid-cols-3 gap-2.5 max-sm:w-full">
              {NOMBRES.map((n, i) => <button key={n} type="button" aria-pressed={cual === i} onClick={() => setCual(i)} className={`${BOTON} whitespace-nowrap aria-pressed:bg-oscuro aria-pressed:text-white`}>{n}</button>)}
            </div>
            <button type="button" onClick={descargar} className={`${BOTON} max-sm:w-full`}>Descargar para el contador</button>
          </div>

        <div className="mt-8 grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          <Venta rango={r} hoy={estado.hoy} abiertas={estado.ahora.abiertas} />
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><Atencion ahora={estado.ahora} hoy={estado.rangos[0]!} /></div>
          <div className="grid grid-cols-1 gap-10">
            {r.dias > 1 && <Barras pregunta={r.dias === 7 ? "¿Qué día se vendió más?" : "¿Qué día de la semana se vende más?"} columna="Día" datos={porDia(r)} />}
            <Barras pregunta={r.dias === 1 ? "¿A qué hora se vendió más?" : "¿A qué hora se vende más?"} columna="Hora" datos={porHora(r)} />
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-2">
          <Meseros rango={r} />
          <div className="grid grid-cols-1 content-start gap-12">
            <Seccion titulo="¿Cómo va la cocina?"><Cocina rango={r} /></Seccion>
            <Seccion titulo="Lo que más se vendió">
              {!r.platillos.length && <p className="text-lg text-suave">Todavía no hay ventas.</p>}
              <ol className="grid gap-3.5 text-lg">
                {r.platillos.map((p) => (
                  <li key={p.nombre} className="grid grid-cols-[minmax(0,1fr)_auto_5.5rem] gap-3 tabular-nums"><span className="break-words">{p.nombre}</span><span className="text-suave">{p.cantidad}</span><span className="text-right">{pesos(p.venta)}</span></li>
                ))}
              </ol>
            </Seccion>
          </div>
        </div>

        </>}

        <div className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-suave">
          <p>{vista === "ventas" && "Se actualiza cada minuto. Las ventas cuentan lo que ya se pidió, menos lo cancelado."}</p>
          <p>{estado.yo.nombre}, <button type="button" onClick={salir} className={ENLACE}>salir</button></p>
        </div>
      </main>
    </div>
  );
}

const Seccion = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section><h2 className="mb-4 text-2xl leading-tight font-bold">{titulo}</h2>{children}</section>
);

function Venta({ rango: r, hoy, abiertas }: { rango: Rango; hoy: string; abiertas: Ahora["abiertas"] }) {
  const dif = r.antes === null ? null : r.venta - r.antes;
  const contra = r.dias === 1 ? `el ${diaDe(hoy, "long")} pasado a esta misma hora` : r.dias === 7 ? "los 7 días anteriores" : "las 4 semanas anteriores";
  return (
    <section>
      <h1 className="text-[clamp(3.5rem,11vw,7.5rem)] leading-none font-bold tracking-tight tabular-nums">{pesos(Math.round(r.venta))}</h1>
      <p className="mt-3 max-w-2xl text-xl leading-snug sm:text-2xl">
        vendidos {r.dias === 1 ? "hoy" : r.dias === 7 ? "en 7 días" : "en 4 semanas"}.{" "}
        {dif === null ? "Todavía no hay con qué comparar." : Math.round(dif) === 0 ? `Igual que ${contra}.` : <>Son <strong>{pesos(Math.abs(Math.round(dif)))} {dif > 0 ? "más" : "menos"}</strong> que {contra}.</>}
      </p>
      <p className="mt-2 max-w-2xl text-lg leading-snug text-suave">
        Cobrado: {pesos(r.efectivo)} en efectivo y {pesos(r.tarjeta)} con tarjeta{r.en_linea > 0 && `, más ${pesos(r.en_linea)} de pagos de prueba en línea`}.
        {abiertas.saldo > 0 && ` Falta cobrar ${pesos(abiertas.saldo)} en ${varios(abiertas.n, "mesa abierta", "mesas abiertas")}.`}
      </p>
    </section>
  );
}

function porHora(r: Rango): Barra[] {
  if (!r.horas.length) return [];
  const [desde, hasta] = [r.horas[0]!.hora, r.horas.at(-1)!.hora];
  return Array.from({ length: hasta - desde + 1 }, (_, i) => {
    const h = desde + i;
    const media = h === desde || h === 12 ? horaDe(h).replace(":00", "") : String(h % 12 || 12);
    return { id: String(h), corto: media, largo: `de ${horaDe(h)} a ${horaDe((h + 1) % 24)}`, venta: r.horas.find((x) => x.hora === h)?.venta ?? 0 };
  });
}
function porDia(r: Rango): Barra[] {
  if (r.dias === 7) return r.por_dia.map((d) => ({ id: d.fecha, corto: diaDe(d.fecha, "short"), largo: fechaLarga(d.fecha), venta: d.mesas + d.llevar }));
  // Cuatro de cada día: el promedio dice cómo es un día normal.
  return r.por_dia.slice(0, 7).map((_, i) => {
    const iguales = r.por_dia.filter((_, j) => j % 7 === i);
    return { id: String(i), corto: diaDe(iguales[0]!.fecha, "short"), largo: `${diaDe(iguales[0]!.fecha, "long")}, en promedio`, venta: Math.round(iguales.reduce((t, d) => t + d.mesas + d.llevar, 0) / iguales.length) };
  });
}

/** Siempre es de ahora, sin importar el periodo elegido. */
function Atencion({ ahora: a, hoy }: { ahora: Ahora; hoy: Rango }) {
  const casos: { id: string; titulo: string; detalle: string }[] = [
    ...a.avisos.map((x, i) => ({ id: `a${i}`, titulo: `La mesa ${x.mesa} llama desde hace ${x.minutos} min`, detalle: "Ningún mesero ha respondido" })),
    ...a.lentos.map((x) => ({ id: `l${x.folio}`, titulo: `${x.mesa ? `La mesa ${x.mesa}` : `El pedido ${x.folio}`} lleva ${x.minutos} min esperando`, detalle: `${varios(x.piezas, "platillo", "platillos")} en cocina` })),
    ...(a.por_confirmar.n ? [{ id: "r", titulo: `${varios(a.por_confirmar.n, "reservación", "reservaciones")} de hoy sin confirmar`, detalle: a.por_confirmar.hora ? `La primera es a las ${hora12(a.por_confirmar.hora)}` : "" }] : []),
    ...(a.corte && a.corte.diferencia !== 0 ? [{ id: "c", titulo: `En el último corte ${a.corte.diferencia < 0 ? "faltaron" : "sobraron"} ${pesos(Math.abs(a.corte.diferencia))}`, detalle: [a.corte.quien, `${fechaLarga(a.corte.fecha)}, ${hora12(a.corte.hora)}`, a.corte.nota].filter(Boolean).join(", ") }] : []),
    ...(hoy.sin_cobrar.n ? [{ id: "s", titulo: `Se cerró sin cobrar ${pesos(hoy.sin_cobrar.importe)}`, detalle: varios(hoy.sin_cobrar.n, "cuenta de hoy", "cuentas de hoy") }] : []),
    ...(hoy.anulados.n ? [{ id: "n", titulo: `Se anularon ${pesos(hoy.anulados.importe)} ya cobrados`, detalle: varios(hoy.anulados.n, "cobro de hoy", "cobros de hoy") }] : []),
    ...(hoy.cancelados.n ? [{ id: "x", titulo: `Se cancelaron ${pesos(hoy.cancelados.importe)} en pedidos`, detalle: varios(hoy.cancelados.n, "pedido de hoy", "pedidos de hoy") }] : []),
    ...(a.agotados.length ? [{ id: "g", titulo: `${varios(a.agotados.length, "platillo agotado", "platillos agotados")}`, detalle: a.agotados.join(", ") }] : []),
  ];
  return (
    <section aria-label="Requiere tu atención" className="rounded-2xl bg-oscuro p-6 text-white sm:p-7">
      <h2 className="mb-5 text-2xl leading-tight font-bold">Requiere tu atención</h2>
      {!casos.length && <p className="text-lg">Nada por ahora. Aquí aparecen mesas que esperan, reservaciones sin confirmar y diferencias de caja.</p>}
      <ul className="grid gap-5">
        {casos.map((c) => <li key={c.id} className="leading-snug"><p className="text-lg font-bold">{c.titulo}</p><p className="break-words text-white/80">{c.detalle}</p></li>)}
      </ul>
    </section>
  );
}

const tarda = (s: number | null) => (s === null ? "Sin avisos" : s < 60 ? "Menos de 1 min" : `${Math.round(s / 60)} min`);

function Meseros({ rango: r }: { rango: Rango }) {
  const filas: (MeseroVenta & { llevar?: boolean })[] = [...r.meseros, ...(r.llevar.cuentas ? [{ nombre: "Para llevar y domicilio", ...r.llevar, segundos: null, llevar: true }] : [])];
  const th = "pb-2 pl-3 text-right font-normal";
  const td = "py-2.5 pl-3 text-right align-top";
  return (
    <Seccion titulo="¿Quién atendió las ventas?">
      {!filas.length ? <p className="text-lg text-suave">Todavía no hay ventas.</p> : (
        <table className="w-full tabular-nums sm:text-lg">
          <thead>
            <tr className="text-base text-suave"><th scope="col" className="pb-2 text-left font-normal">Mesero</th><th scope="col" className={th}>Vendió</th><th scope="col" className={th}>Cuentas</th><th scope="col" className={`${th} max-sm:hidden`}>Por cuenta</th><th scope="col" className={th}>Tarda en ir</th></tr>
          </thead>
          <tbody>
            {filas.map((m, i) => (
              <tr key={i}>
                <th scope="row" className="py-2.5 text-left align-top font-bold break-words">{m.nombre ?? "Sin mesero"}</th>
                <td className={td}>{pesos(Math.round(m.venta))}</td><td className={td}>{m.cuentas}</td><td className={`${td} max-sm:hidden`}>{pesos(Math.round(m.venta / m.cuentas))}</td>
                <td className={`${td} ${(m.segundos ?? 0) >= 180 ? "font-bold text-error" : ""}`}>{!m.llevar && tarda(m.segundos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-suave">Tarda en ir: lo normal desde que la mesa llama hasta que alguien responde. En rojo, 3 minutos o más.</p>
      {(r.cancelados.n > 0 || r.anulados.n > 0 || r.sin_cobrar.n > 0 || r.no_vinieron > 0) && (
        <p className="mt-6 text-lg leading-relaxed">
          {r.dias === 1 ? "Hoy" : r.dias === 7 ? "En 7 días" : "En 4 semanas"}: {[
            r.cancelados.n > 0 && `${varios(r.cancelados.n, "pedido cancelado", "pedidos cancelados")} por ${pesos(r.cancelados.importe)}`,
            r.anulados.n > 0 && `${varios(r.anulados.n, "cobro anulado", "cobros anulados")} por ${pesos(r.anulados.importe)}`,
            r.sin_cobrar.n > 0 && `${varios(r.sin_cobrar.n, "cuenta cerrada", "cuentas cerradas")} sin cobrar ${pesos(r.sin_cobrar.importe)}`,
            r.no_vinieron > 0 && `${varios(r.no_vinieron, "reservación que no vino", "reservaciones que no vinieron")}`,
          ].filter(Boolean).join("; ")}.
        </p>
      )}
    </Seccion>
  );
}

function Cocina({ rango: { cocina: c } }: { rango: Rango }) {
  if (!c.pedidos || c.minutos === null) return <p className="text-lg text-suave">Todavía no sale ningún pedido.</p>;
  return (
    <p className="text-lg leading-relaxed">
      Lo normal es que un pedido salga en <strong>{Math.max(1, Math.round(c.minutos))} min</strong>.{" "}
      {c.lentos ? <>De {c.pedidos}, <strong>{c.lentos} {c.lentos === 1 ? "tardó" : "tardaron"} más de 20</strong>{c.hora_lenta !== null && c.lentos > 1 && `, sobre todo entre ${horaDe(c.hora_lenta)} y ${horaDe((c.hora_lenta + 1) % 24).replace(/\.$/, "")}`}.</> : `De ${c.pedidos}, ninguno tardó más de 20.`}
    </p>
  );
}
