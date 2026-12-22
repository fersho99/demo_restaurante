"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

/** Lleva al inicio. Si ya estás en esa página, sube hasta arriba: el enlace solo no lo haría. */
export function Logo({ children, className, estilo }: { children: ReactNode; className: string; estilo?: CSSProperties }) {
  const enInicio = usePathname() === "/";
  const subir = (e: MouseEvent) => {
    if (!enInicio || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(history.state, "", "/");
    scrollTo({ top: 0, behavior: "instant" });
  };
  return <Link href="/" onClick={subir} className={className} style={estilo}>{children}</Link>;
}
