"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { pesos } from "@/lib/formato";
import { Boton } from "@/ui/boton";
import { avisarLlegada, salir } from "./acciones";
import { CartaMesa } from "./carta";
import { CuentaMesa } from "./cuenta";
import { Encabezado } from "./encabezado";
import type { EstadoMesa, EstadoUnido, Wifi } from "./datos";
import { estaUnido, HojaAyuda, HojaComanda, HojaPagar, HojaPlatillo, HojaReservacion, HojaUnirse, HojaWifi, lista } from "./hojas";
import { type Producto, useMesa } from "./usar-mesa";
import { alTocarEnlace, irA, useVista, type Vista } from "./vista";

type Props = { codigo: string; negocio: string; foto: string | null; inicial: EstadoMesa; productos: Producto[]; wifi: Wifi };
type NombreHoja = "wifi" | "unirse" | "reservacion" | "ayuda" | "comanda" | "pagar" | "platillo";

export function PaginaMesa({ codigo, negocio, foto, inicial, productos, wifi }: Props) {
  const mesa = useMesa(codigo, inicial, productos);
  const { estado, ejecutar } = mesa;
  const vista = useVista();
  const [hoja, setHoja] = useState<NombreHoja>();
  const [visto, setVisto] = useState<string>();
  /** Lo que acaba de pasar. Va en Mi cuenta, donde se ve el resultado, hasta que salga de ahí. */
  const [noticia, setNoticia] = useState("");
  /** Qué quería hacer cuando se le pidió el nombre: agregar un platillo o ver la cuenta. */
  const despues = useRef<{ agregar?: string; ir?: Vista; hoja?: NombreHoja }>({});

  const unido = estaUnido(estado) ? estado : undefined;
  const porAbrir = estado.fase === "por_abrir";
  const avisado = estado.avisos.find((a) => a.tipo === "abrir");
  const cerrar = () => setHoja(undefined);

  // Una vez por visita. Si el mesero descarta el aviso, no se insiste solo: queda el botón.
  const avise = useRef(false);
  useEffect(() => {
    if (avise.current || !porAbrir) return;
    avise.current = true;
    if (!avisado) void ejecutar(() => avisarLlegada(codigo));
  }, [porAbrir, avisado, codigo, ejecutar]);

  useLayoutEffect(() => {
    scrollTo({ top: 0, behavior: "instant" });
    if (vista === "cuenta") return () => setNoticia("");
  }, [vista]);
  function verCuenta(texto: string) {
    cerrar();
    setNoticia(texto);
    irA("cuenta");
  }

  function pedirNombre(motivo: typeof despues.current) {
    despues.current = motivo;
    setHoja("unirse");
  }
  function alUnirse(cuenta: number) {
    const { agregar, ir, hoja: siguiente } = despues.current;
    despues.current = {};
    if (agregar) mesa.cambiarCantidad(agregar, 1, cuenta);
    if (ir) irA(ir);
    setHoja(siguiente);
  }

  if (mesa.invalida) return <Portada foto={foto} negocio={negocio} titulo="Este código cambió"><p className="text-lg">Vuelve a escanear el de tu mesa o pide ayuda a tu mesero.</p></Portada>;
  if (estado.fase === "cerrada") {
    return (
      <Portada foto={foto} negocio={negocio} titulo={`Gracias, ${estado.nombre}`}>
        <p className="text-lg">La cuenta de la mesa {estado.mesa} quedó cerrada{estado.total > 0 ? `, con un total de ${pesos(estado.total)}` : ""}.</p>
        <button type="button" disabled={mesa.ocupado} onClick={() => { irA("inicio"); void ejecutar(() => salir(codigo)); }} className="mt-3 min-h-11 underline underline-offset-5">Empezar otra cuenta</button>
      </Portada>
    );
  }

  const otros = estado.fase === "abierta" ? estado.comensales.filter((c) => c.id !== estado.yo).map((c) => c.nombre) : [];
  const ayuda = estado.avisos.filter((a) => a.tipo === "ayuda");
  const agregar = (id: string) => (unido ? mesa.cambiarCantidad(id, 1) : pedirNombre({ agregar: id }));
  const platillo = mesa.carta.find((p) => p.id === visto);
  const conPedido = vista === "menu" && mesa.piezas > 0;

  return (
    <div onClick={alTocarEnlace}>
      {mesa.sinConexion && <p role="alert" className="fixed inset-x-3 top-3 z-20 rounded-xl bg-error px-4 py-3 text-center font-semibold text-white">Sin conexión. Seguimos intentando.</p>}
      <main className={vista === "inicio" ? "" : conPedido ? "pb-44" : "pb-32"}>
        {vista === "inicio" && (
          <Portada foto={foto} negocio={negocio} titulo={`Mesa ${estado.mesa}`} conBarra>
            <p role="status" className="min-h-[3lh] max-w-[34ch] text-lg leading-snug sm:min-h-0">
              {porAbrir
                ? avisado?.estado === "en_camino" ? "Tu mesero ya va en camino. En cuanto abra la mesa podrás pedir desde aquí."
                  : avisado || mesa.ocupado ? "Avisamos a tu mesero. En cuanto abra la mesa podrás pedir desde aquí."
                  : "Tu mesa todavía no está abierta."
                : unido ? (otros.length ? `Estás en la cuenta con ${lista(otros)}.` : `Hola, ${unido.comensales[0]?.nombre}. Pide cuando quieras; quien escanee la mesa entra a esta misma cuenta.`)
                  : otros.length ? `${lista(otros)} ya ${otros.length > 1 ? "están" : "está"} en la cuenta de esta mesa.` : "Tu mesa está lista. Pide desde aquí y llega directo a la cocina."}
            </p>
            <div className={`mt-4 grid max-w-md gap-2.5 ${wifi ? "grid-cols-2" : ""}`}>
              {wifi && <Boton tono="claro" onClick={() => setHoja("wifi")}>Wi-Fi</Boton>}
              <Boton href="#menu">Menú</Boton>
            </div>
            <div className="mt-1.5 flex max-w-md flex-wrap justify-between gap-x-6">
              {porAbrir && !avisado && !mesa.ocupado && <Enlace onClick={() => void ejecutar(() => avisarLlegada(codigo))}>Avisar a mi mesero</Enlace>}
              {estado.fase === "abierta" && !unido && <Enlace onClick={() => pedirNombre({})}>Entrar a la cuenta</Enlace>}
              {estado.fase === "abierta" && !unido?.reservacion && !unido?.cobrado && <Enlace onClick={() => (unido ? setHoja("reservacion") : pedirNombre({ hoja: "reservacion" }))}>Tengo una reservación</Enlace>}
            </div>
          </Portada>
        )}
        {vista === "menu" && <CartaMesa mesa={mesa} puedePedir={!porAbrir} onAgregar={agregar} onVer={(id) => { setVisto(id); setHoja("platillo"); }} />}
        {vista === "cuenta" && (unido ? (
          <CuentaMesa codigo={codigo} mesa={mesa} cuenta={unido} noticia={noticia} onPagar={() => setHoja("pagar")} onReservacion={() => setHoja("reservacion")} />
        ) : (
          <>
            <Encabezado titulo="Mi cuenta" mesa={estado.mesa} angosto />
            <div className="mx-auto grid max-w-[680px] justify-items-start gap-5 px-5 pt-6">
            <p className="text-lg">{porAbrir ? "Tu mesero todavía no abre la mesa. Cuando pidan algo, lo verás aquí." : "Entra con tu nombre para ver lo que han pedido en la mesa."}</p>
            {porAbrir ? <Boton href="#menu">Ver el menú</Boton> : <Boton onClick={() => pedirNombre({})}>Entrar a la cuenta</Boton>}
            </div>
          </>
        ))}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-9">
        {conPedido && (
          <button type="button" onClick={() => { void mesa.refrescarMenu(); setHoja("comanda"); }} className="resumen mx-3 mb-2 flex min-h-14 w-[calc(100%-24px)] items-center justify-between rounded-xl bg-acento px-5 font-bold text-sobre-acento shadow-profunda md:mx-auto md:max-w-md">
            <span>Ver mi pedido ({mesa.piezas})</span>
            <span className="tabular-nums">{pesos(mesa.subtotal)}</span>
          </button>
        )}
        <nav aria-label="Tu mesa" className="bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-10px_rgb(28_25_23/.28)]">
          <div className="mx-auto grid max-w-[680px] grid-cols-2">
            {unido || porAbrir ? <a href="#cuenta" aria-current={vista === "cuenta" ? "page" : undefined} className={BARRA}><TextoCuenta cuenta={unido} /></a>
              : <button type="button" onClick={() => pedirNombre({ ir: "cuenta" })} className={BARRA}>Mi cuenta</button>}
            <button type="button" onClick={() => setHoja("ayuda")} className={BARRA}>
              Solicitar ayuda
              {ayuda.length > 0 && <span className="text-[.9375rem] font-normal text-acento-fuerte">{ayuda.some((a) => a.estado === "en_camino") ? "Ya va en camino" : "Avisamos a tu mesero"}</span>}
            </button>
          </div>
        </nav>
      </div>

      {wifi && <HojaWifi abierta={hoja === "wifi"} onCerrar={cerrar} wifi={wifi} />}
      <HojaAyuda abierta={hoja === "ayuda"} onCerrar={cerrar} codigo={codigo} mesa={mesa} />
      {platillo && (
        <HojaPlatillo
          abierta={hoja === "platillo"}
          onCerrar={() => hoja === "platillo" && cerrar()}
          producto={platillo}
          cantidad={mesa.lineas.find((l) => l.id === platillo.id)?.cantidad ?? 0}
          puedePedir={!porAbrir}
          onAgregar={() => { cerrar(); agregar(platillo.id); }}
          onCambio={(d) => mesa.cambiarCantidad(platillo.id, d)}
        />
      )}
      {estado.fase === "abierta" && (
        <>
          <HojaUnirse abierta={hoja === "unirse"} onCerrar={() => hoja === "unirse" && cerrar()} codigo={codigo} mesa={mesa} onUnido={alUnirse} />
          <HojaReservacion abierta={hoja === "reservacion"} onCerrar={cerrar} codigo={codigo} mesa={mesa} onLista={() => verCuenta("Listo. Tu reservación quedó en esta cuenta.")} />
          <HojaComanda abierta={hoja === "comanda"} onCerrar={cerrar} codigo={codigo} mesa={mesa} onEnviada={() => verCuenta("Tu pedido ya está en la cocina.")} />
        </>
      )}
      {unido && <HojaPagar abierta={hoja === "pagar"} onCerrar={cerrar} onAvisado={() => { cerrar(); setNoticia(""); scrollTo({ top: 0, behavior: "instant" }); }} codigo={codigo} mesa={mesa} cuenta={unido} />}
    </div>
  );
}

const BARRA = "grid min-h-17 content-center justify-items-center px-2 text-center leading-tight font-bold aria-[current]:text-acento-fuerte";
/** Lo que le toca a quien la ve, igual que arriba en Mi cuenta. El total de la mesa está dentro. */
const TextoCuenta = ({ cuenta: c }: { cuenta?: EstadoUnido }) => <>Mi cuenta{!!c?.mio && c.saldo > 0 && <span className="font-normal text-suave tabular-nums">{c.comensales.length > 1 ? `Te toca ${pesos(c.mio)}` : pesos(c.saldo)}</span>}</>;
const Enlace = (p: { onClick: () => void; children: ReactNode }) => <button type="button" onClick={p.onClick} className="min-h-11 underline underline-offset-5">{p.children}</button>;

/** Foto del lugar a pantalla completa, con el título tan grande como quepa. */
function Portada({ foto, negocio, titulo, conBarra = false, children }: { foto: string | null; negocio: string; titulo: string; conBarra?: boolean; children: ReactNode }) {
  // Por palabra más larga si son varias líneas; "Mesa 5" siempre va en una.
  const deMesa = titulo.startsWith("Mesa ");
  const ancho = deMesa ? 148 / titulo.length : 170 / Math.max(...titulo.split(" ").map((p) => p.length), 7);
  return (
    <section className={`relative isolate flex min-h-svh flex-col justify-between bg-oscuro px-5 pt-6 text-white md:px-10 ${conBarra ? "pb-26" : "pb-10"}`}>
      {foto && <Image src={foto} alt="" fill priority sizes="100vw" quality={55} className="-z-2 object-cover" />}
      <div className="absolute inset-0 -z-1 bg-linear-to-t from-oscuro from-22% via-oscuro/70 via-52% to-oscuro/35" />
      <p className="font-titulo text-xl">{negocio}</p>
      <div>
        <h1 className={`mb-3 font-titulo leading-[.95] ${deMesa ? "whitespace-nowrap" : ""}`} style={{ fontSize: `min(${ancho}vw, 11rem, 26svh)` }}>{titulo}</h1>
        {children}
      </div>
    </section>
  );
}
