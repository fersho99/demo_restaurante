"use client";

import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

const cargar = () => import("./animaciones").then((x) => x.default);

/** Con movimiento reducido solo queda el cambio de opacidad. */
export function Movimiento({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={cargar} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
