"use client";

import Image from "next/image";
import { useId, useState } from "react";
import { type Fallo, SIN_RED } from "@/modulos/personal/resultado";
import { ACCION } from "@/ui/boton";

const LADO = 1600;
const NO_ES_FOTO = "No pudimos abrir esa foto. Prueba con otra en JPG o PNG.";

/** La reduce en el navegador: sube rápido con datos del celular y se le quita la ubicación donde se tomó. */
async function reducir(archivo: File) {
  const mapa = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, LADO / Math.max(mapa.width, mapa.height));
  const lienzo = Object.assign(document.createElement("canvas"), { width: Math.round(mapa.width * escala), height: Math.round(mapa.height * escala) });
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  mapa.close();
  const como = (tipo: string) => new Promise<Blob | null>((listo) => lienzo.toBlob(listo, tipo, 0.84));
  const webp = await como("image/webp");
  // Un navegador que no sabe hacer WebP entrega PNG, que pesa muchísimo más.
  return webp?.type === "image/webp" ? webp : como("image/jpeg");
}

export function useFoto(inicial: string | null) {
  const [url, setUrl] = useState(inicial);
  const [subiendo, setSubiendo] = useState(false);
  const [falla, setFalla] = useState("");
  async function elegir(archivo: File) {
    setFalla("");
    setSubiendo(true);
    const foto = await reducir(archivo).catch(() => null);
    if (!foto) setFalla(NO_ES_FOTO);
    else {
      const r = await fetch("/panel/foto", { method: "POST", headers: { "content-type": foto.type }, body: foto })
        .then((x) => x.json() as Promise<{ ok: true; url: string } | Fallo>).catch(() => SIN_RED);
      if (r.ok) setUrl(r.url);
      else setFalla(r === SIN_RED ? "No se pudo subir. Revisa tu conexión y vuelve a elegirla." : r.mensaje);
    }
    setSubiendo(false);
  }
  return { url, subiendo, falla, elegir, quitar: () => setUrl(null) };
}

export function CampoFoto({ foto: f, etiqueta = "Foto (opcional)", ayuda }: { foto: ReturnType<typeof useFoto>; etiqueta?: string; ayuda?: string }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <p className="font-bold">{etiqueta}</p>
      {f.url && (
        <div className="relative aspect-4/3 overflow-hidden bg-niebla">
          <Image src={f.url} alt="Así se ve la foto" fill quality={55} sizes="560px" className="object-cover" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-7">
        <label htmlFor={id} className={`${ACCION} has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-acento`}>
          {f.subiendo ? "Subiendo la foto" : f.url ? "Cambiar foto" : "Elegir foto"}
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={f.subiendo} className="sr-only" aria-label={f.url ? "Cambiar foto" : "Elegir foto"}
            onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ""; if (a) void f.elegir(a); }} />
        </label>
        {f.url && !f.subiendo && <button type="button" onClick={f.quitar} className={ACCION}>Quitar foto</button>}
      </div>
      {f.falla && <p role="alert" className="font-bold text-error">{f.falla}</p>}
      {ayuda && <p className="text-suave">{ayuda}</p>}
    </div>
  );
}
