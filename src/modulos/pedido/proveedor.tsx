"use client";

import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { importe, sumar } from "@/lib/formato";
import type { EstadoPlatillo } from "@/modulos/menu/tipos";
import { actualizar, leerActual, leerMesa, leerServidor, olvidarMesa, suscribir, vaciar } from "./almacen";
import { cambiarCantidad, cambiarNotas } from "./carrito";

export type ProductoPedido = EstadoPlatillo & { nombre: string; imagen_url: string | null; categoria: string; complemento: boolean };
export type Linea = ProductoPedido & { cantidad: number; notas: string; importe: number };

function useEstadoPedido(productos: ProductoPedido[]) {
  const carrito = useSyncExternalStore(suscribir, leerActual, leerServidor);
  const mesa = useSyncExternalStore(suscribir, leerMesa, () => null);
  const [estados, setEstados] = useState<Map<string, EstadoPlatillo>>();
  const [aviso, setAviso] = useState("");
  const panel = useRef<HTMLDialogElement>(null);

  const refrescar = useCallback(async () => {
    try {
      const r = await fetch("/api/menu", { cache: "no-store" });
      if (r.ok) setEstados(new Map(((await r.json()) as EstadoPlatillo[]).map((p) => [p.id, p])));
    } catch {
      // Sin conexión se queda lo que ya se ve; la base valida al enviar.
    }
  }, []);

  useEffect(() => {
    const visible = () => document.visibilityState === "visible" && void refrescar();
    const inicio = setTimeout(visible, 1500);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(inicio);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refrescar]);

  return useMemo(() => {
    const base = new Map(productos.map((p) => [p.id, p]));
    // Un platillo que la base ya no devuelve fue ocultado: se trata como agotado.
    const estadoDe = (id: string) => {
      const p = base.get(id);
      return p && estados ? (estados.get(id) ?? { ...p, disponible: false }) : p;
    };
    const lineas: Linea[] = carrito.partidas.flatMap((x) => {
      const p = base.get(x.id);
      if (!p) return [];
      const actual = { ...p, ...estadoDe(x.id) };
      return [{ ...actual, cantidad: x.cantidad, notas: x.notas, importe: importe(actual.precio, x.cantidad) }];
    });
    const enCarrito = new Set(lineas.map((l) => l.id));
    const libres = productos.map((p) => ({ ...p, ...estadoDe(p.id) })).filter((p) => p.complemento && p.disponible && !enCarrito.has(p.id));
    // Una de cada categoría antes de repetir: entrada, acompañamiento, postre y bebida.
    const turnos = [...Map.groupBy(libres, (p) => p.categoria).values()].flatMap((lista) => lista.map((p, turno) => ({ p, turno })));
    const sugerencias = turnos.sort((a, b) => a.turno - b.turno).slice(0, 4).map(({ p }) => p);
    const pedibles = lineas.filter((l) => l.disponible);
    return {
      clave: carrito.clave,
      mesa,
      lineas,
      sugerencias,
      piezas: lineas.reduce((t, l) => t + l.cantidad, 0),
      subtotal: sumar(pedibles.map((l) => l.importe)),
      hayAgotados: pedibles.length < lineas.length,
      aviso,
      panel,
      estadoDe,
      cantidadDe: (id: string) => carrito.partidas.find((p) => p.id === id)?.cantidad ?? 0,
      cambiar(id: string, delta: number) {
        actualizar((c) => cambiarCantidad(c, id, delta));
        const cantidad = leerActual().partidas.find((p) => p.id === id)?.cantidad ?? 0;
        setAviso(`${base.get(id)?.nombre}: ${cantidad ? `llevas ${cantidad}` : "quitado del pedido"}.`);
      },
      anotar: (id: string, notas: string) => actualizar((c) => cambiarNotas(c, id, notas)),
      abrir() {
        void refrescar();
        panel.current?.showModal();
      },
      vaciar,
      olvidarMesa,
      refrescar,
    };
  }, [productos, estados, carrito, mesa, aviso, refrescar]);
}

const Contexto = createContext<ReturnType<typeof useEstadoPedido> | null>(null);

export function ProveedorPedido({ productos, children }: { productos: ProductoPedido[]; children: ReactNode }) {
  const pedido = useEstadoPedido(productos);
  return (
    <Contexto value={pedido}>
      {children}
      <p role="status" className="sr-only">{pedido.aviso}</p>
    </Contexto>
  );
}

export function usePedido() {
  const pedido = use(Contexto);
  if (!pedido) throw new Error("usePedido va dentro de ProveedorPedido");
  return pedido;
}
