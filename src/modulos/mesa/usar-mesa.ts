"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { importe, sumar } from "@/lib/formato";
import type { EstadoPlatillo, Platillo } from "@/modulos/menu/tipos";
import { cambiar, comandaVacia, type Comanda, editar, leerComanda, type PartidaComanda } from "./comanda";
import { type EstadoMesa, fallo, type Resultado, SIN_CONEXION } from "./datos";

export type Producto = Pick<Platillo, "id" | "nombre" | "descripcion" | "imagen_url" | "imagen_alt" | "disponible" | "precio" | "precio_regular" | "categoria_nombre">;
export type Linea = Producto & PartidaComanda & { importe: number };

const LLAVE = "comanda";
const SIN_CUENTA: Comanda = { cuenta: 0, clave: "", partidas: [] };

let comanda: Comanda | undefined;
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
/** Se guarda en el celular: recargar o bloquear la pantalla no borra lo elegido. */
function comandaDe(cuenta: number) {
  if (!cuenta) return SIN_CUENTA;
  if (comanda?.cuenta !== cuenta) {
    let guardada: string | null = null;
    try {
      guardada = localStorage.getItem(LLAVE);
    } catch {}
    comanda = leerComanda(guardada, cuenta);
  }
  return comanda;
}
function guardarComanda(nueva: Comanda) {
  comanda = nueva;
  try {
    localStorage.setItem(LLAVE, JSON.stringify(nueva));
  } catch {}
  oyentes.forEach((f) => f());
}

export function useMesa(codigo: string, inicial: EstadoMesa, productos: Producto[]) {
  const [estado, setEstado] = useState(inicial);
  const [invalida, setInvalida] = useState(false);
  const [fallas, setFallas] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [vigentes, setVigentes] = useState<Map<string, EstadoPlatillo>>();
  // Cada acción sube el turno: una consulta que salió antes ya no puede pisar lo que la acción acaba de cambiar.
  const turno = useRef(0);
  const enAccion = useRef(false);

  const consultar = useCallback(async () => {
    if (enAccion.current) return;
    const mio = turno.current;
    try {
      const r = await fetch(`/m/${codigo}/estado`, { cache: "no-store" });
      if (mio !== turno.current) return;
      if (r.status === 404) return setInvalida(true);
      if (!r.ok) throw new Error();
      const nuevo = (await r.json()) as EstadoMesa;
      if (mio !== turno.current) return;
      setInvalida(false);
      setFallas(0);
      // Sin cambios no se vuelve a pintar nada.
      setEstado((previo) => (JSON.stringify(previo) === JSON.stringify(nuevo) ? previo : nuevo));
    } catch {
      if (mio === turno.current) setFallas((f) => f + 1);
    }
  }, [codigo]);

  const refrescarMenu = useCallback(async () => {
    try {
      const r = await fetch("/api/menu", { cache: "no-store" });
      if (r.ok) setVigentes(new Map(((await r.json()) as EstadoPlatillo[]).map((p) => [p.id, p])));
    } catch {
      // Sin conexión se queda lo que ya se ve; la base valida al enviar.
    }
  }, []);

  // Más seguido cuando alguien está esperando al mesero. Con la pantalla apagada no se consulta nada.
  const esperando = estado.fase === "por_abrir" || estado.avisos.length > 0 || ("cobros" in estado && estado.cobros.length > 0);
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    let vivo = true;
    const programar = () => {
      clearTimeout(reloj);
      if (vivo && document.visibilityState === "visible") reloj = setTimeout(() => void consultar().finally(programar), esperando ? 3000 : 6000);
    };
    const alVolver = () => {
      if (document.visibilityState !== "visible") return clearTimeout(reloj);
      void refrescarMenu();
      void consultar().finally(programar);
    };
    programar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [consultar, refrescarMenu, esperando]);

  /** Una acción a la vez. Si se cae la conexión, reintentar es seguro. */
  const ejecutar = useCallback(async (accion: () => Promise<Resultado>): Promise<Resultado> => {
    if (enAccion.current) return fallo("ocupado");
    enAccion.current = true;
    turno.current++;
    setOcupado(true);
    let r: Resultado;
    try {
      r = await accion();
    } catch {
      r = SIN_CONEXION;
    }
    turno.current++;
    enAccion.current = false;
    setOcupado(false);
    if (r.ok && r.estado) setEstado(r.estado);
    else if (!r.ok && r.codigo !== "conexion" && !r.campos) void consultar();
    if (!r.ok && ["platillo_agotado", "platillo_no_existe", "precio_cambio"].includes(r.codigo)) await refrescarMenu();
    return r;
  }, [consultar, refrescarMenu]);

  const cuenta = "yo" in estado && estado.yo ? estado.cuenta : 0;
  const actual = useSyncExternalStore(suscribir, () => comandaDe(cuenta), () => SIN_CUENTA);

  const carta = useMemo(() => productos.map((p) => (vigentes ? { ...p, ...(vigentes.get(p.id) ?? { disponible: false }) } : p)), [productos, vigentes]);
  const lineas = useMemo(() => {
    const porId = new Map(carta.map((p) => [p.id, p]));
    return actual.partidas.flatMap<Linea>((x) => {
      const p = porId.get(x.id);
      return p ? [{ ...p, ...x, importe: importe(p.precio, x.cantidad) }] : [];
    });
  }, [carta, actual]);

  return {
    estado, invalida, ocupado, ejecutar, refrescarMenu, carta, lineas,
    sinConexion: fallas > 1,
    clave: actual.clave,
    piezas: lineas.reduce((t, l) => t + l.cantidad, 0),
    subtotal: sumar(lineas.map((l) => l.importe)),
    /** Se lee la cuenta en el momento: sirve también justo después de unirse. */
    cambiarCantidad: (id: string, delta: number, enCuenta = cuenta) => enCuenta && guardarComanda(cambiar(comandaDe(enCuenta), id, delta)),
    editarLinea: (id: string, cambio: Parameters<typeof editar>[2]) => cuenta && guardarComanda(editar(comandaDe(cuenta), id, cambio)),
    vaciar: () => cuenta && guardarComanda(comandaVacia(cuenta)),
  };
}
export type Mesa = ReturnType<typeof useMesa>;
