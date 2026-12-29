"use server";

import { randomInt } from "node:crypto";
import { revalidateTag } from "next/cache";
import { capacidades } from "@/config/versiones";
import { fotoPropia } from "@/lib/fotos";
import { clienteServicio, ETIQUETA_SITIO } from "@/lib/supabase";
import { correoDe, credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import type { Persona } from "./administrar";
import { type Accion, esquemaAccion, falloPanel, type ResultadoPanel } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string, nueva?: string): Promise<ResultadoPanel> {
  const r = credenciales.safeParse({ correo, clave, nueva });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloPanel("no_activada");
  return iniciar(r.data);
}

export async function salirPanel() {
  await terminar();
}

type Alta = { nombre: string; usuario: string; rol: Persona["rol"] };

/** Fácil de dictar y de escribir en un celular, sin letras que se confundan. Solo sirve para entrar la primera vez. */
function claveTemporal() {
  const [letras, numeros] = ["abcdefghjkmnpqrstuvwxyz", "23456789"];
  const grupo = (de: string) => Array.from({ length: 4 }, () => de[randomInt(de.length)]).join("");
  return `${grupo(letras)}-${grupo(numeros)}-${grupo(letras)}`;
}

/** La base revisa primero, con la sesión de quien llama, si puede dar ese puesto. La clave secreta solo crea la cuenta. */
async function darDeAlta({ nombre, usuario, rol }: Alta): Promise<ResultadoPanel> {
  const permiso = await llamar("panel_revisar_alta", { p_usuario: usuario, p_rol: rol });
  if (!permiso.ok) return permiso;
  const clave = claveTemporal();
  const { admin } = clienteServicio().auth;
  const { data, error } = await admin.createUser({ email: correoDe(usuario), password: clave, email_confirm: true });
  if (!data.user) {
    if (error?.code === "email_exists") return falloPanel("usuario_repetido");
    console.error("createUser", error?.code, error?.message);
    return falloPanel("");
  }
  const r = await llamar("panel_alta", { p_id: data.user.id, p_nombre: nombre, p_usuario: usuario, p_rol: rol }).catch(() => falloPanel(""));
  if (r.ok) return { ...r, clave };
  // Sin su puesto, la cuenta no sirve y apartaría el nombre de usuario.
  await admin.deleteUser(data.user.id);
  return r;
}

async function cambiarClave(id: string): Promise<ResultadoPanel> {
  const permiso = await llamar("panel_pedir_clave", { p_id: id });
  if (!permiso.ok) return permiso;
  const clave = claveTemporal();
  const { error } = await clienteServicio().auth.admin.updateUserById(id, { password: clave });
  if (!error) return { ...permiso, clave };
  console.error("updateUserById", error.code, error.message);
  return falloPanel("");
}

/** Aquí se valida la forma; la base revisa quién puede hacer cada cosa. */
export async function hacer(accion: Accion): Promise<ResultadoPanel> {
  const r = esquemaAccion.safeParse(accion);
  if (!r.success) return falloPanel("datos_invalidos");
  const a = r.data;
  switch (a.tipo) {
    case "mesa": return llamar("panel_guardar_mesa", { datos: a.datos });
    case "cobro": return llamar("panel_cobro", { p_mesero: a.mesero });
    case "apartar": return llamar("panel_apartar", { p_minutos: a.minutos });
    case "alta": return darDeAlta(a.datos);
    case "clave": return cambiarClave(a.id);
    case "persona": return llamar("panel_guardar_persona", { p_id: a.datos.id, p_nombre: a.datos.nombre, p_rol: a.datos.rol, p_activo: a.datos.activo });
  }
  // Lo que sigue se ve en la página, que está guardada: se vuelve a armar sin depender del webhook.
  if ("datos" in a && a.datos && "foto" in a.datos && a.datos.foto && !fotoPropia(a.datos.foto)) return falloPanel("datos_invalidos");
  const hecho = await (() => {
    switch (a.tipo) {
      case "categoria": return llamar("panel_guardar_categoria", { datos: a.datos });
      case "platillo": return llamar("panel_guardar_platillo", { datos: a.datos });
      case "promocion": return llamar("panel_guardar_promocion", { datos: a.datos });
      case "horario": return llamar("panel_guardar_horario", { datos: a.datos });
      case "dia": return llamar("panel_cerrar_dia", { p_fecha: a.fecha, p_cerrado: a.cerrado });
      case "contacto": return llamar("panel_guardar_contacto", { datos: a.datos });
      case "local": return llamar("panel_guardar_local", { datos: a.datos });
      case "wifi": return llamar("panel_guardar_wifi", { p_red: a.datos?.red ?? "", p_clave: a.datos?.clave ?? "" });
    }
  })();
  if (hecho.ok) revalidateTag(ETIQUETA_SITIO, { expire: 0 });
  return hecho;
}
