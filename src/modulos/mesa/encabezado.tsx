import type { ReactNode } from "react";

export function Encabezado({ titulo, mesa, angosto = false, children }: { titulo: string; mesa: number; angosto?: boolean; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-5 bg-papel/92 backdrop-blur-md">
      <div className={`mx-auto px-5 pt-2 ${angosto ? "max-w-[680px]" : "max-w-[1120px] md:px-10"}`}>
        <div className="flex items-center justify-between gap-4 py-1.5">
          <h1 className="font-titulo text-[1.75rem] leading-tight">{titulo}</h1>
          <a href="#inicio" className="min-h-11 leading-11 font-semibold underline underline-offset-5">Mesa {mesa}</a>
        </div>
        {children}
      </div>
    </header>
  );
}
