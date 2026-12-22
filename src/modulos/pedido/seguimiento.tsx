"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Vuelve a pedir el estado mientras la pestaña está a la vista. */
export function Seguimiento({ activo }: { activo: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!activo) return;
    const leer = () => document.visibilityState === "visible" && router.refresh();
    const reloj = setInterval(leer, 15_000);
    document.addEventListener("visibilitychange", leer);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", leer);
    };
  }, [activo, router]);
  return null;
}
