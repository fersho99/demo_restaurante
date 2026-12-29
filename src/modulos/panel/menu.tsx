"use client";

import Image from "next/image";
import { type FormEvent, type ReactNode, useState } from "react";
import { aNumero, pesos } from "@/lib/formato";
import { ACCION, Boton } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { type CategoriaPanel, esquemaCategoria, esquemaPlatillo, fallasDe, type MenuPanel, type PlatilloPanel } from "./administrar";
import { CampoFoto, useFoto } from "./foto";
import type { Hacer } from "./mesas";
import { alCorregir, Encabezado, Marcar, useHoja } from "./partes";

const sinAcentos = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
type Abierta = { hoja: "platillo"; platillo: PlatilloPanel | null; categoria: string } | { hoja: "categoria"; categoria: CategoriaPanel | null };

export function Menu({ menu, ocupado, hacer, encabezado }: { menu: MenuPanel; ocupado: boolean; hacer: Hacer; encabezado: ReactNode }) {
  const { hoja, abrir, cerrar } = useHoja<Abierta>();
  const [busca, setBusca] = useState("");
  const buscado = sinAcentos(busca);
  const ve = menu.platillos.filter((p) => sinAcentos(p.nombre).includes(buscado));
  const nuevo = (categoria: string) => abrir({ hoja: "platillo", platillo: null, categoria });
  return (
    <>
      {encabezado}
      <Encabezado titulo={menu.platillos.length === 1 ? "1 platillo" : `${menu.platillos.length} platillos`}>
        {menu.categorias.length
          ? <Boton onClick={() => nuevo(menu.categorias[0]!.id)} className="orilla">Agregar un platillo</Boton>
          : <Boton onClick={() => abrir({ hoja: "categoria", categoria: null })} className="orilla">Agregar una categoría</Boton>}
      </Encabezado>
      <div className="grid grid-cols-1 gap-12 px-5 pb-14 md:px-8">
        {!menu.categorias.length && <p className="text-lg">Empieza con una categoría, por ejemplo Bebidas. Después agrega sus platillos.</p>}
        {menu.platillos.length > 8 && (
          <div className="max-w-md">
            <Campo id="buscar" etiqueta="Buscar un platillo"><input {...atributos("buscar")} type="search" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} /></Campo>
          </div>
        )}
        {menu.categorias.map((c) => {
          const suyos = ve.filter((p) => p.categoria_id === c.id);
          if (buscado && !suyos.length) return null;
          return (
            <section key={c.id} aria-label={c.nombre}>
              <div className="mb-4 flex flex-wrap items-baseline gap-x-6">
                <h2 className="text-2xl leading-tight font-bold wrap-anywhere">{c.nombre}{!c.activa && <span className="font-normal text-suave">, oculta</span>}</h2>
                <button type="button" onClick={() => abrir({ hoja: "categoria", categoria: c })} aria-label={`Cambiar la categoría ${c.nombre}`} className={ACCION}>Cambiar</button>
                <button type="button" onClick={() => nuevo(c.id)} aria-label={`Agregar un platillo en ${c.nombre}`} className={ACCION}>Agregar aquí</button>
              </div>
              {!suyos.length && <p className="text-lg text-suave">Todavía no tiene platillos. En la página no aparece hasta que tenga uno.</p>}
              <ul className="grid gap-x-12 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
                {suyos.map((p) => <li key={p.id}><Renglon platillo={p} onAbrir={() => abrir({ hoja: "platillo", platillo: p, categoria: c.id })} /></li>)}
              </ul>
            </section>
          );
        })}
        {buscado && !ve.length && <p role="status" className="text-lg">Ningún platillo se llama así.</p>}
        {!!menu.categorias.length && !buscado && <button type="button" onClick={() => abrir({ hoja: "categoria", categoria: null })} className={`${ACCION} justify-self-start text-lg`}>Agregar una categoría</button>}
      </div>
      {hoja?.que.hoja === "platillo" && <HojaPlatillo key={hoja.vez} abierta={hoja.visible} platillo={hoja.que.platillo} categoria={hoja.que.categoria} menu={menu} ocupado={ocupado} hacer={hacer} onCerrar={cerrar} />}
      {hoja?.que.hoja === "categoria" && <HojaCategoria key={hoja.vez} abierta={hoja.visible} categoria={hoja.que.categoria} menu={menu} ocupado={ocupado} hacer={hacer} onCerrar={cerrar} />}
    </>
  );
}

function Renglon({ platillo: p, onAbrir }: { platillo: PlatilloPanel; onAbrir: () => void }) {
  const nota = !p.activo ? "Oculto" : !p.disponible ? "Agotado" : p.en_portada ? "Sale en la portada" : "";
  return (
    <button type="button" onClick={onAbrir} aria-label={`Editar ${p.nombre}, ${pesos(p.precio)}${nota && `, ${nota}`}`} className="flex w-full items-center gap-4 text-left active:opacity-80">
      <span className={`relative size-19 shrink-0 overflow-hidden bg-niebla ${p.activo ? "" : "opacity-45"}`}>
        {p.foto ? <Image src={p.foto} alt="" fill quality={55} sizes="76px" className="object-cover" /> : <span className="grid size-full place-items-center text-sm text-suave">Sin foto</span>}
      </span>
      <span className="min-w-0 leading-snug">
        <span className="block text-lg leading-tight font-bold wrap-anywhere">{p.nombre}</span>
        <span className="tabular-nums">{pesos(p.precio)}</span>
        {nota && <span className={`ml-3 ${!p.activo || p.disponible ? "text-suave" : "font-bold text-error"}`}>{nota}</span>}
      </span>
    </button>
  );
}

type Comun = { abierta: boolean; menu: MenuPanel; ocupado: boolean; hacer: Hacer; onCerrar: () => void };
/** Al final, aunque alguien más agregue otro mientras tanto. */
const AL_FINAL = "00000000-0000-4000-8000-000000000000";

/** Detrás de cuál va. Vacío es al principio. */
function Lugar({ id, etiqueta, otros, valor, onCambio }: { id: string; etiqueta: string; otros: { id: string; nombre: string }[]; valor: string; onCambio: (v: string) => void }) {
  if (!otros.length) return null;
  const ultimo = otros.at(-1)!.id;
  return (
    <Campo id={id} etiqueta={etiqueta}>
      <select {...atributos(id)} value={valor === ultimo ? AL_FINAL : valor} onChange={(e) => onCambio(e.target.value)}>
        <option value="">Al principio</option>
        {otros.slice(0, -1).map((o) => <option key={o.id} value={o.id}>Después de {o.nombre}</option>)}
        <option value={AL_FINAL}>Al final</option>
      </select>
    </Campo>
  );
}
const anterior = (lista: { id: string }[], id: string) => lista[lista.findIndex((x) => x.id === id) - 1]?.id ?? "";

function HojaPlatillo({ abierta, platillo: p, categoria: suya, menu, ocupado, hacer, onCerrar }: Comun & { platillo: PlatilloPanel | null; categoria: string }) {
  /** El mismo en cada intento: si se cae la conexión, no se agrega dos veces. */
  const [id, setId] = useState(() => p?.id ?? crypto.randomUUID());
  const de = (c: string) => menu.platillos.filter((x) => x.categoria_id === c);
  const [categoria, setCategoria] = useState(suya);
  const [despues, setDespues] = useState(p ? anterior(de(suya), p.id) : AL_FINAL);
  const [vez, setVez] = useState(0);
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const foto = useFoto(p?.foto ?? null);

  async function guardar(f: FormData, otro: boolean) {
    const texto = (n: string) => String(f.get(n) ?? "");
    const datos = {
      id, categoria_id: categoria, nombre: texto("nombre"), descripcion: texto("descripcion"), precio: aNumero(texto("precio")),
      foto: foto.url, activo: f.get("activo") === "on", disponible: f.get("disponible") === "on", despues,
    };
    const r = esquemaPlatillo.safeParse(datos);
    setError("");
    setHecho("");
    if (!r.success) return setFallas(fallasDe(r.error));
    setFallas({});
    const res = await hacer({ tipo: "platillo", datos });
    if (!res.ok) return setError(res.mensaje);
    if (!otro) return onCerrar();
    setHecho(`Guardado: ${r.data.nombre}.`);
    setId(crypto.randomUUID());
    foto.quitar();
    setDespues(AL_FINAL);
    setVez((v) => v + 1);
  }
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const boton = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    void guardar(new FormData(e.currentTarget), boton?.value === "otro");
  };
  const quieto = ocupado || foto.subiendo;
  return (
    <Hoja abierta={abierta} titulo={p?.nombre ?? "Agregar un platillo"} onCerrar={onCerrar}
      pie={(
        <>
          <Falla>{error}</Falla>
          <p role="status" className="text-lg font-bold empty:hidden">{hecho}</p>
          {!p && <button type="submit" form="f-platillo" value="otro" disabled={quieto} className={`${ACCION} justify-self-start`}>Guardar y agregar otro</button>}
          <Boton barra type="submit" form="f-platillo" disabled={quieto}>{foto.subiendo ? "Subiendo la foto" : ocupado ? "Guardando" : "Guardar"}</Boton>
        </>
      )}
    >
      <form id="f-platillo" key={vez} onSubmit={enviar} onChange={alCorregir(setFallas)} noValidate className="grid gap-5">
        <Campo id="p-nombre" etiqueta="Nombre" falla={fallas.nombre}><input {...atributos("p-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={80} defaultValue={p?.nombre} /></Campo>
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <Campo id="p-precio" etiqueta="Precio" falla={fallas.precio}><input {...atributos("p-precio", fallas.precio)} name="precio" inputMode="decimal" autoComplete="off" maxLength={10} defaultValue={p?.precio} placeholder="$" /></Campo>
          <Campo id="p-categoria" etiqueta="Categoría" falla={fallas.categoria_id}>
            <select {...atributos("p-categoria", fallas.categoria_id)} value={categoria} onChange={(e) => { setCategoria(e.target.value); setDespues(p && e.target.value === suya ? anterior(de(suya), p.id) : AL_FINAL); }}>
              {menu.categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
        </div>
        <Campo id="p-descripcion" etiqueta="Qué lleva (opcional)" falla={fallas.descripcion}><textarea {...atributos("p-descripcion", fallas.descripcion)} name="descripcion" rows={3} maxLength={300} defaultValue={p?.descripcion} /></Campo>
        <CampoFoto foto={foto} ayuda="De cerca, con luz de día y sin texto encima. En tu página, la primera categoría luce todas sus fotos y las demás solo algunas." />
        <Lugar id="p-lugar" etiqueta="Lugar en la categoría" otros={de(categoria).filter((x) => x.id !== p?.id)} valor={despues} onCambio={setDespues} />
        <div>
          <Marcar name="disponible" defaultChecked={p?.disponible ?? true} titulo="Hay" ayuda="Sin marcar, aparece como agotado y no se puede pedir." />
          <Marcar name="activo" defaultChecked={p?.activo ?? true} titulo="Se ve en el menú" ayuda="Sin marcar, nadie lo ve. Sus ventas se conservan." />
        </div>
        {p?.en_portada && <p className="text-suave">Este platillo sale en la foto grande del inicio. Si lo ocultas o se agota, deja de aparecer ahí.</p>}
      </form>
    </Hoja>
  );
}

function HojaCategoria({ abierta, categoria: c, menu, ocupado, hacer, onCerrar }: Comun & { categoria: CategoriaPanel | null }) {
  const [id] = useState(() => c?.id ?? crypto.randomUUID());
  const [despues, setDespues] = useState(c ? anterior(menu.categorias, c.id) : AL_FINAL);
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const datos = { id, nombre: String(f.get("nombre")), activa: f.get("activa") === "on", despues };
    const r = esquemaCategoria.safeParse(datos);
    setError("");
    if (!r.success) return setFallas(fallasDe(r.error));
    setFallas({});
    const res = await hacer({ tipo: "categoria", datos });
    if (res.ok) onCerrar();
    else setError(res.mensaje);
  }
  return (
    <Hoja abierta={abierta} titulo={c?.nombre ?? "Agregar una categoría"} onCerrar={onCerrar}
      pie={<><Falla>{error}</Falla><Boton barra type="submit" form="f-categoria" disabled={ocupado}>{ocupado ? "Guardando" : "Guardar"}</Boton></>}
    >
      <form id="f-categoria" onSubmit={enviar} onChange={alCorregir(setFallas)} noValidate className="grid gap-5">
        <Campo id="c-nombre" etiqueta="Nombre" falla={fallas.nombre}><input {...atributos("c-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={60} defaultValue={c?.nombre} placeholder="Bebidas" /></Campo>
        <Lugar id="c-lugar" etiqueta="Lugar en el menú" otros={menu.categorias.filter((x) => x.id !== c?.id)} valor={despues} onCambio={setDespues} />
        <Marcar name="activa" defaultChecked={c?.activa ?? true} titulo="Se ve en el menú" ayuda="Sin marcar, se ocultan todos sus platillos." />
      </form>
    </Hoja>
  );
}
