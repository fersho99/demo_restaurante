"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { ACCION, Boton, OPCION } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { esquemaAlta, esquemaPersona, fallasDe, type Persona, proponerUsuario, PUESTOS, type Rol, ROLES } from "./administrar";
import type { Hacer } from "./mesas";
import { Encabezado, useHoja } from "./partes";

type Props = { equipo: Persona[]; esDueno: boolean; ocupado: boolean; hacer: Hacer; encabezado: ReactNode };
/** Lo que la persona necesita para entrar. Se muestra una sola vez. */
type Acceso = { nombre: string; usuario: string | null; rol: Rol; clave: string };

export function Equipo({ equipo, esDueno, ocupado, hacer, encabezado }: Props) {
  const { hoja, abrir, cerrar } = useHoja<Persona | null>();
  const activos = equipo.filter((p) => p.activo);
  const fuera = equipo.filter((p) => !p.activo);
  return (
    <>
      {encabezado}
      <Encabezado titulo={activos.length === 1 ? "1 persona" : `${activos.length} personas`}>
        <Boton onClick={() => abrir(null)} className="orilla">Dar de alta a alguien</Boton>
      </Encabezado>
      <div className="grid grid-cols-1 gap-x-14 gap-y-11 px-5 pb-14 md:grid-cols-2 md:px-8 xl:grid-cols-3">
        {(["dueno", ...ROLES] as Rol[]).map((rol) => {
          const suyos = activos.filter((p) => p.rol === rol);
          return suyos.length > 0 && <Grupo key={rol} titulo={PUESTOS[rol].varios} ayuda={<>{PUESTOS[rol].hace} <span className="whitespace-nowrap">Entra en {PUESTOS[rol].entra}</span></>} personas={suyos} onAbrir={abrir} />;
        })}
        {fuera.length > 0 && <Grupo titulo="Sin acceso" ayuda="Ya no pueden entrar. Sus ventas y cobros se conservan con su nombre." personas={fuera} onAbrir={abrir} />}
      </div>
      {hoja && <HojaPersona key={hoja.vez} abierta={hoja.visible} persona={hoja.que && (equipo.find((p) => p.id === hoja.que!.id) ?? hoja.que)} equipo={equipo} esDueno={esDueno} ocupado={ocupado} hacer={hacer} onCerrar={cerrar} />}
    </>
  );
}

function Grupo({ titulo, ayuda, personas, onAbrir }: { titulo: string; ayuda: ReactNode; personas: Persona[]; onAbrir: (p: Persona) => void }) {
  return (
    <section aria-label={titulo}>
      <h2 className="text-2xl leading-tight font-bold">{titulo}</h2>
      <p className="mt-1 leading-snug text-suave">{ayuda}</p>
      <ul className="mt-4 grid gap-4">
        {personas.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-5 leading-snug">
            <div className="min-w-0">
              <p className="text-lg font-bold wrap-anywhere">{p.nombre}{p.yo && <span className="font-normal">, eres tú</span>}</p>
              <p className="text-suave wrap-anywhere">{p.usuario ? `Usuario ${p.usuario}` : "Entra con su correo"}{p.temporal && p.activo && ". Falta que elija su contraseña"}</p>
            </div>
            {p.editable && <button type="button" onClick={() => onAbrir(p)} aria-label={`Cambiar a ${p.nombre}`} className={`${ACCION} -mt-2 shrink-0`}>Cambiar</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

type PropsHoja = Omit<Props, "encabezado"> & { abierta: boolean; persona: Persona | null; onCerrar: () => void };

function HojaPersona({ abierta, persona: p, equipo, esDueno, ocupado, hacer, onCerrar }: PropsHoja) {
  const [nombre, setNombre] = useState(p?.nombre ?? "");
  /** Vacío mientras no lo escriba: se propone uno con su nombre. */
  const [escrito, setEscrito] = useState<string>();
  const [rol, setRol] = useState<Rol | "">(p?.rol ?? "");
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [acceso, setAcceso] = useState<Acceso>();
  const usuario = escrito ?? proponerUsuario(nombre, equipo.map((x) => x.usuario));

  function limpiar() {
    setError("");
    setFallas({});
  }
  async function alta() {
    const r = esquemaAlta.safeParse({ nombre, usuario, rol });
    limpiar();
    if (!r.success) return setFallas(fallasDe(r.error));
    const res = await hacer({ tipo: "alta", datos: r.data });
    if (!res.ok) return setError(res.mensaje);
    setAcceso({ ...r.data, clave: res.clave! });
  }
  async function guardar(activo: boolean) {
    const r = esquemaPersona.safeParse({ id: p!.id, nombre, rol, activo });
    limpiar();
    if (!r.success) return setFallas(fallasDe(r.error));
    const res = await hacer({ tipo: "persona", datos: r.data });
    if (res.ok) onCerrar();
    else setError(res.mensaje);
  }
  async function otraClave() {
    limpiar();
    const res = await hacer({ tipo: "clave", id: p!.id });
    if (!res.ok) return setError(res.mensaje);
    setAcceso({ nombre: p!.nombre, usuario: p!.usuario, rol: p!.rol, clave: res.clave! });
  }
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void (p ? guardar(true) : alta());
  }
  if (acceso) return <Datos abierta={abierta} acceso={acceso} onCerrar={onCerrar} />;
  return (
    <Hoja abierta={abierta} titulo={p?.nombre ?? "Dar de alta a alguien"} onCerrar={onCerrar}
      pie={<><Falla>{error}</Falla><Boton barra type="submit" form="f-persona" disabled={ocupado}>{ocupado ? "Guardando" : !p ? "Dar de alta" : p.activo ? "Guardar" : "Devolver el acceso"}</Boton></>}
    >
      <form id="f-persona" onSubmit={enviar} noValidate className="grid gap-5">
        <Campo id="e-nombre" etiqueta="Nombre" falla={fallas.nombre}><input {...atributos("e-nombre", fallas.nombre)} autoComplete="off" maxLength={60} value={nombre} onChange={(e) => { setNombre(e.target.value); setFallas({}); }} /></Campo>
        {!p && (
          <Campo id="e-usuario" etiqueta="Usuario, con el que va a entrar" falla={fallas.usuario}>
            <input {...atributos("e-usuario", fallas.usuario)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} value={usuario} onChange={(e) => { setEscrito(e.target.value); setFallas({}); }} />
          </Campo>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-bold">Puesto</legend>
          <div className="grid">
            {ROLES.filter((r) => esDueno || r !== "encargado").map((r) => (
              <label key={r} className={OPCION}>
                <input type="radio" name="rol" value={r} checked={rol === r} onChange={() => { setRol(r); setFallas({}); }} className="sr-only" />
                <span><span className="block font-bold">{PUESTOS[r].nombre}</span><span className="block text-base">{PUESTOS[r].hace}</span></span>
              </label>
            ))}
          </div>
          {fallas.rol && <p className="mt-2 font-bold text-error">{fallas.rol}</p>}
        </fieldset>
        {p?.activo && (
          <div className="grid justify-items-start">
            <button type="button" onClick={() => void otraClave()} disabled={ocupado} className={ACCION}>Darle otra contraseña</button>
            <p className="mb-3 text-suave">Si la olvidó. La que tiene deja de servir.</p>
            <button type="button" onClick={() => void guardar(false)} disabled={ocupado} className={ACCION}>Quitarle el acceso</button>
            <p className="text-suave">Deja de entrar en ese momento. Se lo puedes devolver después.</p>
          </div>
        )}
      </form>
    </Hoja>
  );
}

function Datos({ abierta, acceso: a, onCerrar }: { abierta: boolean; acceso: Acceso; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState<boolean>();
  const direccion = `${location.host}${PUESTOS[a.rol].entra}`;
  const filas = [["Entra en", direccion], ["Usuario", a.usuario ?? "su correo"], ["Contraseña", a.clave]];
  const copiar = () => navigator.clipboard.writeText(filas.map(([n, v]) => `${n}: ${v}`).join("\n")).then(() => setCopiado(true), () => setCopiado(false));
  return (
    <Hoja abierta={abierta} titulo={`${a.nombre} ya puede entrar`} onCerrar={onCerrar}
      pie={<><p role="status" className="text-lg font-bold empty:hidden">{copiado === undefined ? "" : copiado ? "Copiado. Pégalo en su WhatsApp." : "No se pudo copiar. Anótalos."}</p><Boton barra onClick={() => void copiar()}>Copiar los datos</Boton></>}
    >
      <dl className="grid gap-5">
        {filas.map(([n, v]) => <div key={n}><dt className="text-suave">{n}</dt><dd className="text-2xl leading-tight font-bold wrap-anywhere">{v}</dd></div>)}
      </dl>
      <p className="mt-7 text-lg leading-snug">Pásaselos ahora: esta contraseña no se vuelve a mostrar. La primera vez que entre va a elegir la suya.</p>
    </Hoja>
  );
}
