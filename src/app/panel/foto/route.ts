import { cliente } from "@/modulos/personal/sesion";
import { falloPanel } from "@/modulos/panel/datos";
import { conPermiso } from "@/modulos/panel/sesion";

export const dynamic = "force-dynamic";

/** El navegador ya la manda reducida: lo normal son 300 KB. */
const MAXIMO = 3_000_000;
const responder = (cuerpo: object, status: number) => Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });
const mal = (mensaje: string, status: number) => responder({ ok: false, codigo: "foto", mensaje }, status);

/** Por su contenido, no por el nombre ni por lo que diga el navegador. */
function tipoDe(b: Uint8Array) {
  const texto = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (texto(1, 3) === "PNG") return "png";
  return texto(0, 4) === "RIFF" && texto(8, 4) === "WEBP" ? "webp" : null;
}

/** Sube una foto con la sesión de quien entró: el almacén revisa que sea dueño o gerente. */
export async function POST(peticion: Request) {
  const sitio = peticion.headers.get("sec-fetch-site");
  if (sitio && sitio !== "same-origin") return mal("Petición no permitida.", 403);
  if (!(Number(peticion.headers.get("content-length")) <= MAXIMO)) return mal("Esa foto pesa demasiado. Prueba con otra.", 413);
  const bytes = new Uint8Array(await peticion.arrayBuffer());
  const tipo = tipoDe(bytes);
  if (!tipo || bytes.length > MAXIMO) return mal("Ese archivo no es una foto. Usa JPG, PNG o WebP.", 415);
  try {
    // Nombre nuevo cada vez: la foto anterior queda un mes en la memoria de los navegadores.
    const nombre = `${crypto.randomUUID()}.${tipo === "jpeg" ? "jpg" : tipo}`;
    const r = await conPermiso(async (token) => {
      const almacen = cliente(token).storage.from("menu");
      const { error } = await almacen.upload(nombre, bytes, { contentType: `image/${tipo}`, cacheControl: "31536000" });
      if (!error) return { ok: true as const, url: almacen.getPublicUrl(nombre).data.publicUrl };
      console.error("foto", error.message);
      return falloPanel(/jwt|"exp"/i.test(error.message) ? "sin_sesion" : /security|unauthorized/i.test(error.message) ? "sin_permiso" : "");
    });
    return responder(r, r.ok ? 200 : { sin_sesion: 401, sin_permiso: 403 }[r.codigo] ?? 503);
  } catch (e) {
    console.error(e);
    return mal("No pudimos subir la foto. Intenta de nuevo.", 503);
  }
}
