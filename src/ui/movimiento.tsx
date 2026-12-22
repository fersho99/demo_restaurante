"use client";

import { LazyMotion, MotionConfig, type Variants } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

const CURVA = [0.23, 1, 0.32, 1] as const;
const cargar = () => import("./animaciones").then((x) => x.default);
const grupo: Variants = { visible: { transition: { staggerChildren: 0.07 } } };
const elemento: Variants = { oculto: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: CURVA } } };

/** Con movimiento reducido solo queda el cambio de opacidad. */
export function Movimiento({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={cargar} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

/** Lista cuyos elementos aparecen en cascada, una sola vez, al llegar a ella. */
export function Grupo({ children, className }: { children: ReactNode; className?: string }) {
  return <m.ul className={className} variants={grupo} initial="oculto" whileInView="visible" viewport={{ once: true, margin: "0px 0px -60px" }}>{children}</m.ul>;
}

export function Elemento({ children, className }: { children: ReactNode; className?: string }) {
  return <m.li data-aparece className={className} variants={elemento}>{children}</m.li>;
}

/** Lo mismo para bloques que no son una lista. */
export function Cascada({ children, className }: { children: ReactNode; className?: string }) {
  return <m.div className={className} variants={grupo} initial="oculto" whileInView="visible" viewport={{ once: true, margin: "0px 0px -60px" }}>{children}</m.div>;
}

export function Bloque({ children, className }: { children: ReactNode; className?: string }) {
  return <m.div data-aparece className={className} variants={elemento}>{children}</m.div>;
}
