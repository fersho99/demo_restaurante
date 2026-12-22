"use client";

import { type MouseEvent, useSyncExternalStore } from "react";

export type Vista = "inicio" | "menu" | "cuenta";

/**
 * La vista va en la dirección (#menu, #cuenta): Atrás y recargar funcionan como se espera.
 * Se cambia con pushState porque Next lo vigila; con un ancla normal, al guardar la llave regresaba al inicio.
 */
const oyentes = new Set<() => void>();
export function irA(vista: Vista) {
  if (leer() === vista) return;
  history.pushState(null, "", `#${vista}`);
  oyentes.forEach((f) => f());
}

const leer = (): Vista => (location.hash === "#menu" ? "menu" : location.hash === "#cuenta" ? "cuenta" : "inicio");
function suscribir(f: () => void) {
  oyentes.add(f);
  addEventListener("popstate", f);
  addEventListener("hashchange", f);
  return () => {
    oyentes.delete(f);
    removeEventListener("popstate", f);
    removeEventListener("hashchange", f);
  };
}
export const useVista = () => useSyncExternalStore(suscribir, leer, (): Vista => "inicio");

/** Para el contenedor: atiende cualquier enlace a una vista que esté dentro. */
export function alTocarEnlace(e: MouseEvent) {
  const destino = (e.target as Element).closest('a[href^="#"]')?.getAttribute("href")?.slice(1);
  if (!destino || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  irA(destino as Vista);
}
