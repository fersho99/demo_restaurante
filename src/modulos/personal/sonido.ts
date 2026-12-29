"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Zona } from "./resultado";

let audio: AudioContext | undefined;

/** Los navegadores solo dejan sonar después de un toque. */
export function prepararSonido() {
  try {
    if (!audio) {
      audio = new AudioContext();
      audio.onstatechange = avisar;
    }
    if (audio.state === "suspended") void audio.resume();
  } catch {}
}

/** Dos notas cortas. Sin archivo que descargar. */
export function sonar() {
  navigator.vibrate?.([180, 90, 180]);
  if (audio?.state !== "running") return;
  for (const [i, hz] of [784, 1047].entries()) {
    const [nota, volumen] = [audio.createOscillator(), audio.createGain()];
    const t = audio.currentTime + i * 0.17;
    nota.frequency.value = hz;
    volumen.gain.setValueAtTime(0.0001, t);
    volumen.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    nota.connect(volumen).connect(audio.destination);
    nota.start(t);
    nota.stop(t + 0.34);
  }
}

const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
const quiere = (zona: Zona) => {
  try {
    return localStorage.getItem(`${zona}_sonido`) !== "no";
  } catch {
    return true;
  }
};
export function cambiarSonido(zona: Zona, si: boolean) {
  try {
    localStorage.setItem(`${zona}_sonido`, si ? "si" : "no");
  } catch {}
  avisar();
  if (si) {
    prepararSonido();
    sonar();
  }
}
/** Si la persona quiere que suene. */
export const useSonido = (zona: Zona) => useSyncExternalStore(suscribir, () => quiere(zona), () => true);
/** Si de verdad puede sonar: al recargar, el navegador lo calla hasta el primer toque. */
export const useSuena = (zona: Zona) => useSyncExternalStore(suscribir, () => quiere(zona) && audio?.state === "running", () => false);

/** Si nadie atiende, vuelve a sonar. */
const REPETIR = 30_000;

/** Suena con cada pendiente nuevo, y cada 30 segundos mientras quede alguno; los de `unaVez` no se repiten. Mantiene la pantalla encendida. */
export function useAlertas(zona: Zona, titulo: string, ids: string[], unaVez: string[] = []) {
  const activo = useSonido(zona);
  const pendientes = ids.join();
  const sueltos = unaVez.join();
  const vistos = useRef(new Set<string>());

  useEffect(() => {
    const lista = [pendientes, sueltos].flatMap((x) => (x ? x.split(",") : []));
    document.title = lista.length ? `(${lista.length}) ${titulo}` : titulo;
    const nuevos = lista.some((i) => !vistos.current.has(i));
    vistos.current = new Set(lista);
    if (!activo || !lista.length) return;
    if (nuevos) sonar();
    if (!pendientes) return;
    const reloj = setInterval(sonar, REPETIR);
    return () => clearInterval(reloj);
  }, [pendientes, sueltos, activo, titulo]);

  useEffect(() => {
    addEventListener("pointerdown", prepararSonido);
    return () => removeEventListener("pointerdown", prepararSonido);
  }, []);

  // Con la pantalla apagada se deja de consultar: se mantiene encendida mientras esté a la vista.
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
