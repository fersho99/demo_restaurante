"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Fallo, type Resultado, SIN_RED, type Zona } from "./resultado";

const PAUSA = 3500;
const OCUPADO: Fallo = { ok: false, codigo: "ocupado", mensaje: "Espera un momento." };

type Opciones<E> = {
  zona: Zona;
  inicial: E | null;
  alSalir: (motivo?: string) => void;
  /** Permite tocar varias cosas seguidas: se mandan una por una. Sin esto, la segunda espera su turno. */
  enFila?: boolean;
  /** Milisegundos entre consultas. */
  cada?: number;
};

/** Consulta el estado cada pocos segundos y manda las acciones de una pantalla del personal. */
export function usePantalla<E>({ zona, inicial, alSalir, enFila = false, cada = PAUSA }: Opciones<E>) {
  const [estado, setEstado] = useState(inicial);
  const [fallas, setFallas] = useState(0);
  const [falla, setFalla] = useState<Fallo>();
  const [ocupado, setOcupado] = useState(false);
  const turno = useRef(0);
  const enAccion = useRef(0);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  /** Lo último que dijo la base, para regresar a ello si una acción falla. */
  const confirmado = useRef(inicial);

  const consultar = useCallback(async () => {
    if (enAccion.current) return;
    const mio = turno.current;
    try {
      const r = await fetch(`/${zona}/estado`, { cache: "no-store" });
      const cuerpo = (await r.json()) as Resultado<E>;
      if (mio !== turno.current) return;
      if (cuerpo.ok) {
        setFallas(0);
        setFalla(undefined);
        if (cuerpo.estado) {
          confirmado.current = cuerpo.estado;
          setEstado(cuerpo.estado);
        }
      } else if (r.status === 401) alSalir(cuerpo.mensaje);
      else if (r.status === 403) setFalla(cuerpo);
      else setFallas((f) => f + 1);
    } catch {
      if (mio === turno.current) setFallas((f) => f + 1);
    }
  }, [alSalir, zona]);

  // También con la pestaña atrás, para que el aviso suene; el navegador la espacia por su cuenta.
  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout>;
    const seguir = () => void consultar().finally(() => { if (vivo) reloj = setTimeout(seguir, cada); });
    reloj = setTimeout(seguir, inicial ? cada : 0);
    const alVolver = () => document.visibilityState === "visible" && void consultar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [consultar, inicial, cada]);

  /** `anticipar` pinta el cambio al tocar, sin esperar a la base. */
  const mandar = useCallback(async (tarea: () => Promise<Resultado<E>>, anticipar?: (e: E) => E): Promise<Resultado<E>> => {
    if (enAccion.current && !enFila) return OCUPADO;
    enAccion.current++;
    turno.current++;
    setOcupado(true);
    if (anticipar) setEstado((e) => e && anticipar(e));
    const vez = fila.current.then(tarea).catch(() => SIN_RED);
    fila.current = vez;
    const r = await vez;
    turno.current++;
    enAccion.current--;
    if (r.ok && r.estado) confirmado.current = r.estado;
    // Mientras falten otras por mandar, se queda lo anticipado.
    if (!enAccion.current) {
      setOcupado(false);
      setEstado(confirmado.current);
    }
    if (!r.ok && r.codigo === "sin_sesion") alSalir(r.mensaje);
    else if (!r.ok && r.codigo !== "conexion") void consultar();
    return r;
  }, [consultar, alSalir, enFila]);

  return { estado, ocupado, mandar, falla, sinConexion: fallas > 1 };
}
