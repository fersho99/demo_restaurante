import Link from "next/link";
import type { ComponentProps } from "react";

const TONOS = {
  acento: "bg-acento text-sobre-acento hover:bg-acento-fuerte",
  claro: "bg-white text-oscuro hover:bg-niebla",
  oscuro: "bg-oscuro text-white hover:bg-oscuro-claro",
};
const BASE =
  "inline-flex min-h-13 items-center justify-center rounded-lg px-6 text-center font-semibold no-underline transition-[scale,background-color] duration-150 active:scale-[.97] disabled:opacity-60 motion-reduce:transition-none";

type Comun = { tono?: keyof typeof TONOS };

export function Boton({ tono = "acento", className = "", ...props }: Comun & (ComponentProps<"a"> | (ComponentProps<"button"> & { href?: undefined }))) {
  const clases = `${BASE} ${TONOS[tono]} ${className}`;
  if (props.href === undefined) return <button type="button" {...(props as ComponentProps<"button">)} className={clases} />;
  const { href, ...resto } = props as ComponentProps<"a"> & { href: string };
  return href.startsWith("/") ? <Link href={href} {...resto} className={clases} /> : <a href={href} {...resto} className={clases} />;
}
