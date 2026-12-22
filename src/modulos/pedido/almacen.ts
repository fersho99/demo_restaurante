// Estado que vive en el teléfono: el carrito entre visitas.
import { type Carrito, carritoVacio, leerCarrito } from "./carrito";

const LLAVE = "pedido";
const VACIO: Carrito = { clave: "", partidas: [] };

let carrito: Carrito | undefined;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

// En navegación privada o con el almacenamiento bloqueado, el pedido sigue funcionando en memoria.
const guardar = (valor: string) => {
  try {
    localStorage.setItem(LLAVE, valor);
  } catch {}
};
const leer = () => {
  try {
    return localStorage.getItem(LLAVE);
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

export const leerActual = () => (carrito ??= leerCarrito(leer()));
export const leerServidor = () => VACIO;

export function actualizar(cambio: (c: Carrito) => Carrito) {
  carrito = cambio(leerActual());
  guardar(JSON.stringify(carrito));
  avisar();
}

export const vaciar = () => actualizar(carritoVacio);
