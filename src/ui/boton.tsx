import Link from "next/link";
import type { ComponentProps } from "react";

const TONOS = {
  acento: "bg-acento text-sobre-acento hover:bg-acento-fuerte",
  claro: "bg-white text-oscuro hover:bg-niebla",
  oscuro: "bg-oscuro text-white hover:bg-oscuro-claro",
};
const BASE = "items-center leading-tight font-bold no-underline disabled:opacity-60";
/** Al pie de una hoja o de la pantalla: de orilla a orilla. */
const BARRA = "barra flex w-full justify-between gap-4 text-left";

/** Lo que se puede hacer sin ser lo principal de la pantalla: texto, no otro botón. */
export const ACCION = "inline-flex min-h-11 items-center text-left font-bold underline decoration-2 underline-offset-5 disabled:opacity-60";
export const OPCION = "flex min-h-16 cursor-pointer items-center gap-4 bg-niebla px-5 py-2 text-lg leading-snug has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-acento";

type Comun = { tono?: keyof typeof TONOS; barra?: boolean };

export function Boton({ tono = "acento", barra = false, className = "", ...props }: Comun & (ComponentProps<"a"> | (ComponentProps<"button"> & { href?: undefined }))) {
  const clases = `${BASE} ${barra ? BARRA : "inline-flex min-h-15 justify-center px-6 text-center text-lg"} ${TONOS[tono]} transition-colors duration-150 active:opacity-85 ${className}`;
  if (props.href === undefined) return <button type="button" {...(props as ComponentProps<"button">)} className={clases} />;
  const { href, ...resto } = props as ComponentProps<"a"> & { href: string };
  return href.startsWith("/") ? <Link href={href} {...resto} className={clases} /> : <a href={href} {...resto} className={clases} />;
}
