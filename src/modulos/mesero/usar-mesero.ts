"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hacer } from "./acciones";
import { type Datos, type EstadoMesero, type FalloMesero, type Funcion, meToca, type ResultadoMesero, SIN_RED } from "./datos";
import { prepararSonido, sonar } from "./sonido";

const PAUSA = 3500;
/** Si nadie atiende, vuelve a sonar. */
const REPETIR = 30_000;

export function useMesero(inicial: EstadoMesero | null, alSalir: (motivo?: string) => void) {
  const [estado, setEstado] = useState(inicial);
  const [fallas, setFallas] = useState(0);
  const [falla, setFalla] = useState<FalloMesero>();
  const [ocupado, setOcupado] = useState(false);
  const turno = useRef(0);
  const enAccion = useRef(false);

  const consultar = useCallback(async () => {
    if (enAccion.current) return;
    const mio = turno.current;
    try {
      const r = await fetch("/mesero/estado", { cache: "no-store" });
      const cuerpo = (await r.json()) as ResultadoMesero;
      if (mio !== turno.current) return;
      if (cuerpo.ok) {
        setFallas(0);
        setFalla(undefined);
        if (cuerpo.estado) setEstado(cuerpo.estado);
      } else if (r.status === 401) alSalir(cuerpo.mensaje);
      else if (r.status === 403) setFalla(cuerpo);
      else setFallas((f) => f + 1);
    } catch {
      if (mio === turno.current) setFallas((f) => f + 1);
    }
  }, [alSalir]);

  // También con la pestaña atrás, para que el aviso suene; el navegador la espacia por su cuenta.
  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout>;
    const seguir = () => void consultar().finally(() => { if (vivo) reloj = setTimeout(seguir, PAUSA); });
    reloj = setTimeout(seguir, inicial ? PAUSA : 0);
    const alVolver = () => document.visibilityState === "visible" && void consultar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [consultar, inicial]);

  const ejecutar = useCallback(async <F extends Funcion>(funcion: F, datos: Datos<F>): Promise<ResultadoMesero> => {
    if (enAccion.current) return { ok: false, codigo: "ocupado", mensaje: "Espera un momento." };
    enAccion.current = true;
    turno.current++;
    setOcupado(true);
    let r: ResultadoMesero;
    try {
      r = await hacer(funcion, datos);
    } catch {
      r = SIN_RED;
    }
    turno.current++;
    enAccion.current = false;
    setOcupado(false);
    if (r.ok && r.estado) setEstado(r.estado);
    else if (!r.ok && r.codigo === "sin_sesion") alSalir(r.mensaje);
    else if (!r.ok && r.codigo !== "conexion") void consultar();
    return r;
  }, [consultar, alSalir]);

  return { estado, ocupado, ejecutar, falla, sinConexion: fallas > 1 };
}
export type Mesero = ReturnType<typeof useMesero>;

const LLAVE = "mesero_sonido";
const oyentes = new Set<() => void>();
const conSonido = () => {
  try {
    return localStorage.getItem(LLAVE) !== "no";
  } catch {
    return true;
  }
};
export function cambiarSonido(si: boolean) {
  try {
    localStorage.setItem(LLAVE, si ? "si" : "no");
  } catch {}
  oyentes.forEach((f) => f());
  if (si) {
    prepararSonido();
    sonar();
  }
}
export const useSonido = () => useSyncExternalStore((f) => { oyentes.add(f); return () => void oyentes.delete(f); }, conSonido, () => true);

/** Suena con cada aviso nuevo que me toca, y cada 30 segundos mientras siga sin atender. */
export function useAlertas(estado: EstadoMesero | null) {
  const activo = useSonido();
  const pendientes = estado?.avisos.filter((a) => a.estado === "pendiente" && meToca(a, estado.mesas)).map((a) => a.id).join() ?? "";
  const vistos = useRef(new Set<string>());

  useEffect(() => {
    const ids = pendientes ? pendientes.split(",") : [];
    document.title = ids.length ? `(${ids.length}) Mesas` : "Mesas";
    const nuevos = ids.filter((i) => !vistos.current.has(i));
    vistos.current = new Set(ids);
    if (!activo || !ids.length) return;
    if (nuevos.length) sonar();
    const reloj = setInterval(sonar, REPETIR);
    return () => clearInterval(reloj);
  }, [pendientes, activo]);

  useEffect(() => {
    addEventListener("pointerdown", prepararSonido);
    return () => removeEventListener("pointerdown", prepararSonido);
  }, []);

  // Con la pantalla apagada el celular deja de consultar: se mantiene encendida mientras esté a la vista.
  useEffect(() => {
    let candado: WakeLockSentinel | undefined;
    const pedir = async () => {
      if (document.visibilityState !== "visible") return;
      candado = await navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      document.removeEventListener("visibilitychange", pedir);
      void candado?.release();
    };
  }, []);
}
