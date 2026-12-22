"use client";

import { useEffect, useRef } from "react";
import { esEscritorio, type Parada } from "./encuadre";

type Props = { paradas: Parada[]; detalle: { celular: string; escritorio: string } };

/** Carga la animación y la foto con más detalle cuando la página ya se ve y se puede usar. */
export function Recorrido({ paradas, detalle }: Props) {
  const marca = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const seccion = marca.current?.closest("section");
    if (!seccion || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    let limpiar: (() => void) | undefined;
    let cancelado = false;
    let iniciado = false;

    const iniciar = async () => {
      if (iniciado) return;
      iniciado = true;
      const imagen = seccion.querySelector<HTMLImageElement>("[data-foto] img")!;
      const { iniciarRecorrido } = await import("./animacion");
      await imagen.decode().catch(() => {});
      if (cancelado) return;
      limpiar = iniciarRecorrido(seccion, paradas, imagen.naturalWidth / imagen.naturalHeight || 1.5);

      const grande = new Image();
      grande.src = esEscritorio({ ancho: innerWidth, alto: innerHeight }) ? detalle.escritorio : detalle.celular;
      await grande.decode().catch(() => {});
      if (cancelado || !grande.naturalWidth) return;
      imagen.parentElement?.querySelectorAll("source").forEach((s) => s.remove());
      imagen.src = grande.src;
    };

    // En cuanto el visitante baja, o poco después de cargar, lo que ocurra primero.
    const programar = () => setTimeout(iniciar, 600);
    let espera: ReturnType<typeof setTimeout> | undefined;
    const alCargar = () => (espera = programar());
    addEventListener("scroll", iniciar, { once: true, passive: true });
    if (document.readyState === "complete") alCargar();
    else addEventListener("load", alCargar, { once: true });

    return () => {
      cancelado = true;
      clearTimeout(espera);
      removeEventListener("scroll", iniciar);
      removeEventListener("load", alCargar);
      limpiar?.();
    };
  }, [paradas, detalle]);

  return <span ref={marca} hidden />;
}
