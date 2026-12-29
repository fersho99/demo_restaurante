"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { aNumero, pesos } from "@/lib/formato";
import { fechaLarga } from "@/modulos/reservas/horas";
import { agruparHorarios } from "@/modulos/sucursal/horario";
import { ACCION, Boton } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { DIAS, esquemaContacto, esquemaHorario, esquemaLocal, esquemaPromocion, esquemaWifi, fallasDe, type MenuPanel, type PaginaPanel, type Promocion, SEMANA, type Turno } from "./administrar";
import type { Accion } from "./datos";
import { CampoFoto, useFoto } from "./foto";
import type { Hacer } from "./mesas";
import { alCorregir, Apartado, Encabezado, Marcar, useHoja } from "./partes";

type Abierta = { hoja: "horario" | "contacto" | "local" | "wifi" } | { hoja: "promocion"; promocion: Promocion | null };
type Props = { pagina: PaginaPanel; menu: MenuPanel; hoy: string; ocupado: boolean; hacer: Hacer; encabezado: ReactNode };

const telefono = (t: string) => t.slice(-10).replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3");
const listaDias = (dias: number[]) => (dias.length === 7 ? "Todos los días" : SEMANA.filter((d) => dias.includes(d)).map((d, i) => (i ? DIAS[d]!.toLowerCase() : DIAS[d])).join(", "));

export function Pagina({ pagina: p, menu, hoy, ocupado, hacer, encabezado }: Props) {
  const { hoja, abrir, cerrar } = useHoja<Abierta>();
  const abierta = hoja?.que;
  const comun = { abierta: !!hoja?.visible, ocupado, hacer, onCerrar: cerrar };
  return (
    <>
      {encabezado}
      <Encabezado titulo="Mi página"><Boton href="/" target="_blank" className="orilla">Ver mi página</Boton></Encabezado>
      <div className="grid grid-cols-1 items-start gap-x-16 gap-y-13 px-5 pb-14 text-lg md:px-8 lg:grid-cols-2">
        <div className="grid grid-cols-1 gap-13">
          <Apartado titulo="Horario" accion={{ texto: "Cambiar", leido: "Cambiar horario", hacer: () => abrir({ hoja: "horario" }) }}>
            <dl className="grid max-w-md gap-1.5">
              {agruparHorarios(p.horarios).map((g) => <div key={g.nombre} className="flex justify-between gap-6"><dt>{g.nombre}</dt><dd className="text-right tabular-nums">{g.horas}</dd></div>)}
            </dl>
          </Apartado>
          <Cerrados cerrados={p.cerrados} hoy={hoy} ocupado={ocupado} hacer={hacer} />
          <Apartado titulo="Promociones" accion={{ texto: "Agregar", leido: "Agregar una promoción", hacer: () => abrir({ hoja: "promocion", promocion: null }) }}>
            {!p.promociones.length && <p className="text-suave">No hay ninguna. En la página no aparece esa parte.</p>}
            <ul className="grid max-w-md gap-4">
              {p.promociones.map((x) => (
                <li key={x.id} className="flex items-start justify-between gap-5 leading-snug">
                  <div className="min-w-0">
                    <p className="font-bold wrap-anywhere">{x.titulo}</p>
                    <p className="text-base text-suave">{[listaDias(x.dias), !x.activa ? "apagada" : x.hasta && x.hasta < hoy ? "ya terminó" : x.desde && x.desde > hoy ? `empieza el ${fechaLarga(x.desde)}` : x.hasta && `hasta el ${fechaLarga(x.hasta)}`].filter(Boolean).join(", ")}</p>
                  </div>
                  <button type="button" onClick={() => abrir({ hoja: "promocion", promocion: x })} aria-label={`Cambiar la promoción ${x.titulo}`} className={`${ACCION} -mt-2 shrink-0 text-base`}>Cambiar</button>
                </li>
              ))}
            </ul>
          </Apartado>
        </div>
        <div className="grid grid-cols-1 gap-13">
          <Apartado titulo="Teléfono y dirección" accion={{ texto: "Cambiar", leido: "Cambiar teléfono y dirección", hacer: () => abrir({ hoja: "contacto" }) }}>
            <p className="tabular-nums">Llamadas {telefono(p.telefono)}</p>
            <p className="tabular-nums">WhatsApp {telefono(p.whatsapp)}</p>
            <p className="mt-2 wrap-anywhere">{[p.calle, p.colonia].filter(Boolean).join(", ")}<br />{p.ciudad}, {p.estado} {p.codigo_postal}</p>
          </Apartado>
          <Apartado titulo="Textos y foto del lugar" accion={{ texto: "Cambiar", leido: "Cambiar textos y foto del lugar", hacer: () => abrir({ hoja: "local" }) }}>
            <p className="wrap-anywhere">{p.descripcion}</p>
            <p className="mt-2 text-base text-suave wrap-anywhere">Junto a la foto del lugar dice: {p.titulo}</p>
          </Apartado>
          <Apartado titulo="Wi-Fi para clientes" accion={{ texto: p.wifi ? "Cambiar" : "Agregar", leido: `${p.wifi ? "Cambiar" : "Agregar"} Wi-Fi`, hacer: () => abrir({ hoja: "wifi" }) }}>
            {p.wifi ? <p className="wrap-anywhere">Red {p.wifi.red}<br />{p.wifi.clave ? `Contraseña ${p.wifi.clave}` : "Sin contraseña"}</p> : <p className="text-suave">Sin red. En las mesas no aparece el botón de Wi-Fi.</p>}
            <p className="mt-2 text-base text-suave">Solo lo ve quien escanea el QR de su mesa.</p>
          </Apartado>
          <p className="text-base leading-snug text-suave">La foto grande del inicio, los colores y la dirección web los cambia quien hizo tu página.</p>
        </div>
      </div>
      {abierta?.hoja === "horario" && <HojaHorario key={hoja!.vez} {...comun} horarios={p.horarios} />}
      {abierta?.hoja === "contacto" && <HojaContacto key={hoja!.vez} {...comun} pagina={p} />}
      {abierta?.hoja === "local" && <HojaLocal key={hoja!.vez} {...comun} pagina={p} />}
      {abierta?.hoja === "wifi" && <HojaWifi key={hoja!.vez} {...comun} wifi={p.wifi} />}
      {abierta?.hoja === "promocion" && <HojaPromocion key={hoja!.vez} {...comun} promocion={abierta.promocion} menu={menu} />}
    </>
  );
}

function Cerrados({ cerrados, hoy, ocupado, hacer }: { cerrados: PaginaPanel["cerrados"]; hoy: string; ocupado: boolean; hacer: Hacer }) {
  const [error, setError] = useState("");
  const [fecha, setFecha] = useState("");
  async function cambiar(dia: string, cerrado: boolean) {
    const r = await hacer({ tipo: "dia", fecha: dia, cerrado });
    setError(r.ok ? "" : r.mensaje);
    if (r.ok) setFecha("");
  }
  return (
    <Apartado titulo="Días cerrados">
      <p className="mb-4 max-w-md leading-snug text-suave">Vacaciones o festivos. Esos días la página dice que no abres y no se puede reservar.</p>
      <ul className="mb-4 grid gap-2 empty:hidden">
        {cerrados.map((c) => (
          <li key={c.fecha} className="leading-snug">
            <div className="flex max-w-md items-center justify-between gap-5">
              <span className="font-bold first-letter:uppercase">{fechaLarga(c.fecha)}</span>
              <button type="button" disabled={ocupado} onClick={() => void cambiar(c.fecha, false)} aria-label={`Sí abrir el ${fechaLarga(c.fecha)}`} className={`${ACCION} shrink-0 text-base`}>Sí abrir</button>
            </div>
            {c.reservas > 0 && <p className="max-w-md font-bold text-acento">{c.reservas === 1 ? "Ya había 1 reservación. Llámale: no se cancela sola." : `Ya había ${c.reservas} reservaciones. Llámales: no se cancelan solas.`}</p>}
          </li>
        ))}
      </ul>
      <form className="flex max-w-md items-end gap-5" onSubmit={(e) => { e.preventDefault(); if (fecha) void cambiar(fecha, true); else setError("Elige la fecha."); }}>
        <div className="min-w-0 flex-1"><Campo id="cerrado" etiqueta="Fecha"><input {...atributos("cerrado")} type="date" min={hoy} value={fecha} onChange={(e) => { setFecha(e.target.value); setError(""); }} /></Campo></div>
        <button type="submit" disabled={ocupado} className={`${ACCION} mb-1.5 shrink-0`}>Cerrar ese día</button>
      </form>
      <div className="mt-2"><Falla>{error}</Falla></div>
    </Apartado>
  );
}

type Comun = { abierta: boolean; ocupado: boolean; hacer: Hacer; onCerrar: () => void };

/** Título, formulario, avisos y botón: lo mismo en todas las hojas de la página. */
function Formulario({ titulo, abierta, ocupado, quieto = false, error, onCorregir, onEnviar, onCerrar, children }: Omit<Comun, "hacer"> & { titulo: string; quieto?: boolean; error: string; onCorregir?: (e: FormEvent<HTMLFormElement>) => void; onEnviar: (f: FormData) => void; children: ReactNode }) {
  return (
    <Hoja abierta={abierta} titulo={titulo} onCerrar={onCerrar}
      pie={<><Falla>{error}</Falla><Boton barra type="submit" form="f-pagina" disabled={ocupado || quieto}>{quieto ? "Subiendo la foto" : ocupado ? "Guardando" : "Guardar"}</Boton></>}
    >
      <form id="f-pagina" noValidate onChange={onCorregir} className="grid gap-5" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onEnviar(new FormData(e.currentTarget)); }}>{children}</form>
    </Hoja>
  );
}

type Validado = { success: true } | { success: false; error: Parameters<typeof fallasDe>[0] };
function useEnvio(hacer: Hacer, onCerrar: () => void) {
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  async function enviar(accion: Accion, r?: Validado) {
    setError("");
    if (r && !r.success) return setFallas(fallasDe(r.error));
    setFallas({});
    const res = await hacer(accion);
    if (res.ok) onCerrar();
    else setError(res.mensaje);
  }
  return { fallas, error, setError, enviar, corregir: alCorregir(setFallas) };
}
const texto = (f: FormData, n: string) => String(f.get(n) ?? "");

function HojaHorario({ horarios, ...c }: Comun & { horarios: Turno[] }) {
  const { error, setError, enviar } = useEnvio(c.hacer, c.onCerrar);
  const [semana, setSemana] = useState<Record<number, Turno[]>>(() => Object.fromEntries(SEMANA.map((d) => [d, horarios.filter((h) => h.dia === d)])));
  const poner = (dia: number, turnos: Turno[]) => { setError(""); setSemana((s) => ({ ...s, [dia]: turnos })); };
  const primero = SEMANA.find((d) => semana[d]!.length);
  const nuevo = (dia: number): Turno => ({ dia, abre: "08:00", cierra: "22:00" });
  function guardar() {
    const datos = SEMANA.flatMap((d) => semana[d]!);
    if (!esquemaHorario.safeParse(datos).success) return setError("Falta una hora. Revisa los días abiertos.");
    if (datos.some((t) => t.abre === t.cierra)) return setError("La hora de abrir y la de cerrar no pueden ser iguales.");
    void enviar({ tipo: "horario", datos });
  }
  return (
    <Formulario titulo="Horario" {...c} error={error} onEnviar={guardar}>
      <p className="leading-snug text-suave">Si cierras después de la medianoche, pon esa hora: de 6 p.m. a 2 a.m. cuenta como el mismo día.</p>
      {SEMANA.map((d) => (
        <fieldset key={d} className="grid min-w-0 gap-2">
          <legend className="sr-only">{DIAS[d]}</legend>
          <div className="flex flex-wrap items-center justify-between gap-x-5">
            <label className="flex min-h-11 items-center gap-3 text-lg font-bold">
              <input type="checkbox" checked={!!semana[d]!.length} onChange={(e) => poner(d, e.target.checked ? [nuevo(d)] : [])} className="size-6 shrink-0 accent-oscuro" />{DIAS[d]}{!semana[d]!.length && <span className="font-normal text-suave">cerrado</span>}
            </label>
            {d === primero && <button type="button" onClick={() => { setError(""); setSemana((s) => Object.fromEntries(SEMANA.map((x) => [x, s[d]!.map((t) => ({ ...t, dia: x }))]))); }} className={ACCION}>Igual toda la semana</button>}
          </div>
          {semana[d]!.map((t, i) => {
            const cambiar = (v: Partial<Turno>) => poner(d, semana[d]!.map((x, j) => (j === i ? { ...x, ...v } : x)));
            return (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
                <input type="time" className="campo min-w-0 max-sm:px-2" aria-label={`${DIAS[d]}, abre${i ? ", segundo turno" : ""}`} value={t.abre} onChange={(e) => cambiar({ abre: e.target.value })} />
                <span>a</span>
                <input type="time" className="campo min-w-0 max-sm:px-2" aria-label={`${DIAS[d]}, cierra${i ? ", segundo turno" : ""}`} value={t.cierra} onChange={(e) => cambiar({ cierra: e.target.value })} />
              </div>
            );
          })}
          {semana[d]!.length === 1 && <button type="button" onClick={() => poner(d, [...semana[d]!, { dia: d, abre: "", cierra: "" }])} aria-label={`Agregar otro turno el ${DIAS[d]!.toLowerCase()}`} className={`${ACCION} justify-self-start`}>Agregar otro turno</button>}
          {semana[d]!.length > 1 && <button type="button" onClick={() => poner(d, semana[d]!.slice(0, 1))} aria-label={`Quitar el segundo turno del ${DIAS[d]!.toLowerCase()}`} className={`${ACCION} justify-self-start`}>Quitar el segundo turno</button>}
        </fieldset>
      ))}
    </Formulario>
  );
}

function HojaContacto({ pagina: p, ...c }: Comun & { pagina: PaginaPanel }) {
  const { fallas, error, enviar, corregir } = useEnvio(c.hacer, c.onCerrar);
  const campo = (nombre: string, etiqueta: string, valor: string | null, mas: React.ComponentProps<"input"> = {}) => (
    <Campo id={`k-${nombre}`} etiqueta={etiqueta} falla={fallas[nombre]}><input {...atributos(`k-${nombre}`, fallas[nombre])} name={nombre} autoComplete="off" defaultValue={valor ?? ""} {...mas} /></Campo>
  );
  return (
    <Formulario titulo="Teléfono y dirección" {...c} error={error} onCorregir={corregir} onEnviar={(f) => {
      const datos = { telefono: texto(f, "telefono"), whatsapp: texto(f, "whatsapp"), calle: texto(f, "calle"), colonia: texto(f, "colonia"), ciudad: texto(f, "ciudad"), estado: texto(f, "estado"), codigo_postal: texto(f, "codigo_postal") };
      void enviar({ tipo: "contacto", datos }, esquemaContacto.safeParse(datos));
    }}>
      {campo("telefono", "Teléfono para llamadas", telefono(p.telefono), { type: "tel", maxLength: 20 })}
      {campo("whatsapp", "WhatsApp", telefono(p.whatsapp), { type: "tel", maxLength: 20 })}
      {campo("calle", "Calle y número", p.calle, { maxLength: 120 })}
      <div className="grid grid-cols-[3fr_2fr] gap-3">
        {campo("colonia", "Colonia (opcional)", p.colonia, { maxLength: 80 })}
        {campo("codigo_postal", "Código postal", p.codigo_postal, { inputMode: "numeric", maxLength: 5 })}
        {campo("ciudad", "Ciudad", p.ciudad, { maxLength: 60 })}
        {campo("estado", "Estado", p.estado, { maxLength: 60 })}
      </div>
      <p className="leading-snug text-suave">Después de cambiar la dirección, toca Abrir en el mapa en tu página y revisa que llegue bien.</p>
    </Formulario>
  );
}

function HojaLocal({ pagina: p, ...c }: Comun & { pagina: PaginaPanel }) {
  const { fallas, error, enviar, corregir } = useEnvio(c.hacer, c.onCerrar);
  const foto = useFoto(p.foto);
  return (
    <Formulario titulo="Textos y foto del lugar" {...c} quieto={foto.subiendo} error={error} onCorregir={corregir} onEnviar={(f) => {
      const datos = { descripcion: texto(f, "descripcion"), titulo: texto(f, "titulo"), foto: foto.url };
      void enviar({ tipo: "local", datos }, esquemaLocal.safeParse(datos));
    }}>
      <Campo id="l-descripcion" etiqueta="Tu restaurante en una frase" falla={fallas.descripcion}><textarea {...atributos("l-descripcion", fallas.descripcion)} name="descripcion" rows={2} maxLength={200} defaultValue={p.descripcion} /></Campo>
      <Campo id="l-titulo" etiqueta="Título junto a la foto del lugar" falla={fallas.titulo}><textarea {...atributos("l-titulo", fallas.titulo)} name="titulo" rows={2} maxLength={80} defaultValue={p.titulo} /></Campo>
      <CampoFoto foto={foto} etiqueta="Foto del lugar (opcional)" ayuda="De la terraza, el salón o la entrada." />
    </Formulario>
  );
}

function HojaWifi({ wifi, ...c }: Comun & { wifi: PaginaPanel["wifi"] }) {
  const { fallas, error, enviar, corregir } = useEnvio(c.hacer, c.onCerrar);
  return (
    <Formulario titulo="Wi-Fi para clientes" {...c} error={error} onCorregir={corregir} onEnviar={(f) => {
      const datos = { red: texto(f, "red"), clave: texto(f, "clave") };
      void enviar({ tipo: "wifi", datos }, esquemaWifi.safeParse(datos));
    }}>
      <p className="leading-snug">Usa una red solo para clientes, distinta a la de la caja y las tabletas.</p>
      <Campo id="w-red" etiqueta="Nombre de la red" falla={fallas.red}><input {...atributos("w-red", fallas.red)} name="red" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={32} defaultValue={wifi?.red} /></Campo>
      <Campo id="w-clave" etiqueta="Contraseña" falla={fallas.clave}><input {...atributos("w-clave", fallas.clave)} name="clave" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={63} defaultValue={wifi?.clave ?? ""} /></Campo>
      {wifi && <button type="button" disabled={c.ocupado} onClick={() => void enviar({ tipo: "wifi", datos: null })} className={`${ACCION} justify-self-start`}>Dejar de mostrarlo</button>}
    </Formulario>
  );
}

function HojaPromocion({ promocion: p, menu, ...c }: Comun & { promocion: Promocion | null; menu: MenuPanel }) {
  const { fallas, error, enviar, corregir } = useEnvio(c.hacer, c.onCerrar);
  const [id] = useState(() => p?.id ?? crypto.randomUUID());
  const [platillo, setPlatillo] = useState(p?.platillo_id ?? "");
  const [dias, setDias] = useState(p?.dias ?? [0, 1, 2, 3, 4, 5, 6]);
  const foto = useFoto(p?.foto ?? null);
  const elegido = menu.platillos.find((x) => x.id === platillo);
  return (
    <Formulario titulo={p?.titulo ?? "Agregar una promoción"} {...c} quieto={foto.subiendo} error={error} onCorregir={corregir} onEnviar={(f) => {
      const precio = texto(f, "precio").trim();
      const datos = {
        id, titulo: texto(f, "titulo"), descripcion: texto(f, "descripcion"), platillo_id: platillo || null, precio: platillo && precio ? aNumero(precio) : null,
        dias, desde: texto(f, "desde") || null, hasta: texto(f, "hasta") || null, foto: foto.url, activa: f.get("activa") === "on",
      };
      void enviar({ tipo: "promocion", datos }, esquemaPromocion.safeParse(datos));
    }}>
      <Campo id="o-titulo" etiqueta="Título" falla={fallas.titulo}><input {...atributos("o-titulo", fallas.titulo)} name="titulo" autoComplete="off" maxLength={80} defaultValue={p?.titulo} placeholder="Taco a $75" /></Campo>
      <Campo id="o-descripcion" etiqueta="Explicación (opcional)" falla={fallas.descripcion}><textarea {...atributos("o-descripcion", fallas.descripcion)} name="descripcion" rows={2} maxLength={200} defaultValue={p?.descripcion} /></Campo>
      <Campo id="o-platillo" etiqueta="Platillo">
        <select {...atributos("o-platillo")} value={platillo} onChange={(e) => setPlatillo(e.target.value)}>
          <option value="">Ninguno, solo es un anuncio</option>
          {menu.categorias.map((k) => <optgroup key={k.id} label={k.nombre}>{menu.platillos.filter((x) => x.categoria_id === k.id).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}
        </select>
      </Campo>
      {elegido && (
        <Campo id="o-precio" etiqueta={`Precio de promoción, el normal es ${pesos(elegido.precio)}`} falla={fallas.precio}>
          <input {...atributos("o-precio", fallas.precio)} name="precio" inputMode="decimal" autoComplete="off" maxLength={10} defaultValue={p?.precio ?? ""} />
        </Campo>
      )}
      <fieldset className="min-w-0">
        <legend className="mb-2 font-bold">Días</legend>
        <div className="grid grid-cols-7">
          {SEMANA.map((d) => (
            <label key={d} className="grid min-h-13 cursor-pointer place-items-center bg-niebla font-semibold has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-acento">
              <input type="checkbox" aria-label={DIAS[d]} checked={dias.includes(d)} onChange={(e) => setDias((x) => (e.target.checked ? [...x, d] : x.filter((y) => y !== d)))} className="sr-only" />{DIAS[d]!.slice(0, 3)}
            </label>
          ))}
        </div>
        {fallas.dias && <p className="mt-2 font-bold text-error">{fallas.dias}</p>}
      </fieldset>
      <div className="grid gap-5 min-[400px]:grid-cols-2 min-[400px]:gap-3">
        <Campo id="o-desde" etiqueta="Desde (opcional)" falla={fallas.desde}><input {...atributos("o-desde", fallas.desde)} name="desde" type="date" defaultValue={p?.desde ?? ""} /></Campo>
        <Campo id="o-hasta" etiqueta="Hasta (opcional)" falla={fallas.hasta}><input {...atributos("o-hasta", fallas.hasta)} name="hasta" type="date" defaultValue={p?.hasta ?? ""} /></Campo>
      </div>
      <CampoFoto foto={foto} />
      <Marcar name="activa" defaultChecked={p?.activa ?? true} titulo="Encendida" ayuda="Sin marcar, no se ve ni cambia el precio." />
    </Formulario>
  );
}
