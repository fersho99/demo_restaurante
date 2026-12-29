import type { ReactNode } from "react";
import { ACCION } from "@/ui/boton";

export function Encabezado({ titulo, mesa, angosto = false, children }: { titulo: string; mesa: number; angosto?: boolean; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-5 bg-white">
      <div className={`mx-auto px-5 pt-2 ${angosto ? "max-w-[680px]" : "max-w-[1120px] md:px-10"}`}>
        <div className="flex items-center justify-between gap-4 py-1.5">
          <h1 className="font-titulo text-[2.1875rem] leading-tight">{titulo}</h1>
          <a href="#inicio" className={ACCION}>Mesa {mesa}</a>
        </div>
        {children}
      </div>
    </header>
  );
}
