import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const id = (n: number) => `${String(n).repeat(8)}-3333-4333-8333-333333333333`;
const CUENTAS = { dueno: id(1), encargado: id(2), mesero: id(3), caja: id(4), recepcion: id(5) };
type Quien = keyof typeof CUENTAS;
let db: PGlite;
let cuenta: string, codigo: string, solicitud: number;

const uno = async <T = Record<string, unknown>>(q: string) => (await db.query<T>(q)).rows[0]!;
async function como<T = unknown>(quien: Quien | "anon" | "service_role", funcion: string, ...args: unknown[]) {
  const usuario = quien in CUENTAS ? CUENTAS[quien as Quien] : "";
  await db.exec(`set request.jwt.claim.sub = '${usuario}'; set role ${usuario ? "authenticated" : quien}`);
  try {
    const valores = args.map((a) => (a && typeof a === "object" ? JSON.stringify(a) : a));
    return { r: (await db.query<{ r: T }>(`select ${funcion}(${args.map((_, i) => `$${i + 1}`).join()}) r`, valores)).rows[0]!.r };
  } catch (e) {
    return { error: (e as Error).message };
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub");
  }
}
const cobro = (importe: number, conAviso = false) => ({ clave: crypto.randomUUID(), cuenta_id: cuenta, importe, forma_pago: "efectivo", solicitud_id: conAviso ? solicitud : null, comensal_id: null });
const avisos = async (quien: Quien) => (await como<{ avisos: { tipo: string }[]; yo: { cobra: boolean } }>(quien, "mesero_estado")).r!;
const soloCaja = async () => expect((await como("dueno", "panel_cobro", false)).error).toBeUndefined();

beforeAll(async () => {
  db = await crearBase();
  for (const [rol, u] of Object.entries(CUENTAS)) await db.exec(`insert into auth.users values ('${u}'); insert into personal (usuario_id, nombre, rol) values ('${u}', '${rol}', '${rol}')`);
});
let numero = 500;
/** Una mesa con consumo de $300 y un cliente que ya pidió pagar en efectivo, más un aviso de ayuda. */
beforeEach(async () => {
  await db.exec("update negocio set cobra_mesero = true");
  const m = await uno<{ id: number }>(`insert into mesas (numero) values (${++numero}) returning id`);
  codigo = (await uno<{ codigo: string }>(`select codigo from mesa_codigos where mesa_id = ${m.id}`)).codigo;
  cuenta = (await como<{ cuenta_id: string }>("mesero", "abrir_mesa", m.id)).r!.cuenta_id;
  await db.exec(`insert into pedidos (tipo_entrega, mesa_id, cuenta_id, cliente_nombre, subtotal, aviso_version, clave_cliente) values ('mesa', ${m.id}, '${cuenta}', 'Ana', 300, 'p', gen_random_uuid());
    insert into pedido_partidas (pedido_id, nombre_platillo, precio_unitario, cantidad) select id, 'T-bone', 300, 1 from pedidos where cuenta_id = '${cuenta}'`);
  const llave = crypto.randomUUID();
  expect((await como("service_role", "mesa_unirse", codigo, llave, "Ana Prueba")).error).toBeUndefined();
  expect((await como("service_role", "mesa_pedir_cuenta", codigo, llave, "efectivo", "todo", null, 500)).error).toBeUndefined();
  expect((await como("service_role", "mesa_avisar", codigo, "ayuda", "cubiertos", llave)).error).toBeUndefined();
  solicitud = (await uno<{ id: number }>(`select id from solicitudes where cuenta_id = '${cuenta}' and tipo = 'cobro'`)).id;
});
const pide = async () => (await como<{ caja: { solo_caja: boolean; cuentas: { id: string; piden: object[] }[] } }>("caja", "mostrador_estado")).r!.caja;

it("de inicio cobran meseros y caja, como siempre", async () => {
  expect((await avisos("mesero")).yo.cobra).toBe(true);
  expect((await avisos("mesero")).avisos.map((a) => a.tipo)).toContain("cobro");
  expect((await como("mesero", "registrar_cobro", cobro(100))).error).toBeUndefined();
  expect((await como("caja", "caja_cobrar_cuenta", cobro(100))).error).toBeUndefined();
  expect((await como<{ en_caja: boolean }>("service_role", "mesa_estado", codigo, null)).r!.en_caja).toBe(false);
});

describe("solo caja", () => {
  it("el mesero no cobra ni recibe esos avisos, pero sí los demás", async () => {
    await soloCaja();
    const v = await avisos("mesero");
    expect(v.yo.cobra).toBe(false);
    expect(v.avisos.map((a) => a.tipo)).toContain("ayuda");
    expect(v.avisos.map((a) => a.tipo)).not.toContain("cobro");
    expect((await como("mesero", "registrar_cobro", cobro(300, true))).error).toBe("solo_caja");
    for (const e of ["en_camino", "cancelada"]) expect((await como("mesero", "atender_solicitud", solicitud, e)).error).toBe("solo_caja");
    expect((await uno<{ n: number }>(`select count(*)::int n from cuenta_cobros where cuenta_id = '${cuenta}'`)).n).toBe(0);
  });
  it("caja ve quién quiere pagar, cobra, y el mesero puede cerrar la mesa ya pagada", async () => {
    await soloCaja();
    const c = await pide();
    expect(c.solo_caja).toBe(true);
    expect(c.cuentas.find((x) => x.id === cuenta)!.piden).toHaveLength(1);
    expect((await como<{ en_caja: boolean }>("service_role", "mesa_estado", codigo, null)).r!.en_caja).toBe(true);
    expect((await como("mesero", "cerrar_cuenta", cuenta, false)).error).toBe("saldo_pendiente");
    expect((await como("caja", "caja_cobrar_cuenta", cobro(300, true))).error).toBeUndefined();
    expect((await como("mesero", "cerrar_cuenta", cuenta, false)).error).toBeUndefined();
  });
  it("el encargado y el dueño todavía pueden cobrar", async () => {
    await soloCaja();
    for (const quien of ["encargado", "dueno"] as const) {
      expect((await avisos(quien)).yo.cobra).toBe(true);
      expect((await como(quien, "registrar_cobro", cobro(100))).error).toBeUndefined();
    }
  });
  it("si un mesero ya iba en camino, el aviso regresa a pendiente", async () => {
    expect((await como("mesero", "atender_solicitud", solicitud, "en_camino")).error).toBeUndefined();
    await soloCaja();
    expect(await uno(`select estado, atendida_por from solicitudes where id = ${solicitud}`)).toEqual({ estado: "pendiente", atendida_por: null });
  });
});

it("solo el dueño lo cambia, y su panel avisa si falta una cuenta de caja", async () => {
  for (const quien of ["encargado", "mesero", "caja", "recepcion"] as const) expect((await como(quien, "panel_cobro", false)).error).toBe("sin_permiso");
  for (const quien of ["anon", "service_role"] as const) expect((await como(quien, "panel_cobro", false)).error).toMatch(/permission denied/);
  expect((await como("dueno", "panel_cobro", null)).error).toBe("datos_invalidos");
  for (const f of ["privado.mesero_base", "privado.panel_con_sala", "privado.solo_caja"]) expect((await como("mesero", f)).error).toMatch(/permission denied/);
  expect((await como("anon", "mesa_estado", codigo, null)).error).toMatch(/permission denied/);
  const panel = async () => (await como<{ cobro: object; sala: object }>("dueno", "panel_estado")).r!;
  expect(await panel()).toMatchObject({ cobro: { mesero: true, hay_caja: true }, sala: { dura: 180 } });
  await db.exec("update personal set activo = false where rol = 'caja'");
  expect((await panel()).cobro).toEqual({ mesero: true, hay_caja: false });
  await db.exec("update personal set activo = true where rol = 'caja'");
});
