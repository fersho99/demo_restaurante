import Link from "next/link";
import type { ComponentProps } from "react";

const TONOS = {
  acento: "bg-acento text-sobre-acento hover:bg-acento-fuerte",
  claro: "bg-white text-oscuro hover:bg-niebla",
  oscuro: "bg-oscuro text-white hover:bg-oscuro-claro",
};
const BASE =
  "inline-flex min-h-13 items-center justify-center rounded-lg px-6 text-center font-semibold no-underline disabled:opacity-60";

/** El hundido al tocar va aparte: "Agregar" lo hace con su propia animación. */
const AL_TOCAR = "transition-[scale,background-color] duration-150 active:scale-[.97] motion-reduce:transition-none";

export const clasesBoton = (tono: keyof typeof TONOS) => `${BASE} ${TONOS[tono]}`;

type Comun = { tono?: keyof typeof TONOS };

export function Boton({ tono = "acento", className = "", ...props }: Comun & (ComponentProps<"a"> | (ComponentProps<"button"> & { href?: undefined }))) {
  const clases = `${clasesBoton(tono)} ${AL_TOCAR} ${className}`;
  if (props.href === undefined) return <button type="button" {...(props as ComponentProps<"button">)} className={clases} />;
  const { href, ...resto } = props as ComponentProps<"a"> & { href: string };
  return href.startsWith("/") ? <Link href={href} {...resto} className={clases} /> : <a href={href} {...resto} className={clases} />;
}
