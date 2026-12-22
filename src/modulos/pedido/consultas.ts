import "server-only";
import { clienteServicio } from "@/lib/supabase";
import type { PedidoGuardado } from "./mensaje";

export async function obtenerPedido(token: string): Promise<PedidoGuardado | null> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) return null;
  const { data, error } = await clienteServicio().rpc("consultar_pedido", { token });
  if (error) throw new Error(`No se pudo consultar el pedido: ${error.message}`);
  return data;
}
