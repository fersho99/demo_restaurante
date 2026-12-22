// Estado que vive en el teléfono: el carrito entre visitas y la mesa solo durante esta.
import { type Carrito, carritoVacio, leerCarrito } from "./carrito";

const LLAVE = "pedido";
const LLAVE_MESA = "mesa";
const VACIO: Carrito = { clave: "", partidas: [] };

let carrito: Carrito | undefined;
let mesa: number | null | undefined;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

// En navegación privada o con el almacenamiento bloqueado, el pedido sigue funcionando en memoria.
const guardar = (tienda: () => Storage, llave: string, valor: string | null) => {
  try {
    if (valor === null) tienda().removeItem(llave);
    else tienda().setItem(llave, valor);
  } catch {}
};
const leer = (tienda: () => Storage, llave: string) => {
  try {
    return tienda().getItem(llave);
  } catch {
    return null;
  }
};

export function suscribir(f: () => void) {
  oyentes.add(f);
  const otraPestana = (e: StorageEvent) => {
    if (e.key !== LLAVE) return;
    carrito = leerCarrito(e.newValue);
    f();
  };
  addEventListener("storage", otraPestana);
  return () => {
    oyentes.delete(f);
    removeEventListener("storage", otraPestana);
  };
}

export const leerActual = () => (carrito ??= leerCarrito(leer(() => localStorage, LLAVE)));
export const leerServidor = () => VACIO;

export function actualizar(cambio: (c: Carrito) => Carrito) {
  carrito = cambio(leerActual());
  guardar(() => localStorage, LLAVE, JSON.stringify(carrito));
  avisar();
}

export const vaciar = () => actualizar(carritoVacio);

export function leerMesa() {
  if (mesa === undefined) {
    const n = Number(new URLSearchParams(location.search).get("mesa") ?? leer(() => sessionStorage, LLAVE_MESA));
    mesa = Number.isInteger(n) && n > 0 && n < 10_000 ? n : null;
    if (mesa) guardar(() => sessionStorage, LLAVE_MESA, String(mesa));
  }
  return mesa;
}

export function olvidarMesa() {
  mesa = null;
  guardar(() => sessionStorage, LLAVE_MESA, null);
  avisar();
}
