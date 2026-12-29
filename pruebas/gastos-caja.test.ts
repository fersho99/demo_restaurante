import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const id = (n: number) => `${String(n).repeat(8)}-4444-4444-8444-444444444444`;
const CUENTAS = { dueno: id(1), encargado: id(2), mesero: id(3), caja: id(4), recepcion: id(5), mostrador: id(6), cocina: id(7) };
type Quien = keyof typeof CUENTAS;
type Gasto = { id: string; importe: number; motivo: string; quien: string; anulado: boolean; anulo: string | null };
type Turno = { id: string; fondo: number; efectivo: number; gastado: number; gastos: Gasto[] };
let db: PGlite;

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
const gasto = (importe: unknown, motivo: unknown = "Gas", clave = crypto.randomUUID() as string) => ({ clave, importe, motivo });
const turno = async () => (await como<{ caja: { turno: Turno | null } }>("caja", "mostrador_estado")).r!.caja.turno;
const enPanel = async () => (await como<{ rangos: { dias: number; gastos: { importe: number; lista: (Gasto & { fecha: string })[] } }[] }>("dueno", "panel_estado")).r!.rangos;

beforeAll(async () => {
  db = await crearBase();
  for (const [rol, u] of Object.entries(CUENTAS)) await db.exec(`insert into auth.users values ('${u}'); insert into personal (usuario_id, nombre, rol) values ('${u}', '${rol}', '${rol}')`);
});
/** Caja recién abierta con $500. */
beforeEach(async () => {
  await db.exec("delete from caja_gastos; delete from caja_turnos");
  expect((await como("caja", "caja_abrir", 500)).error).toBeUndefined();
});

it("un gasto baja lo que debe haber en el cajón y queda con motivo y nombre", async () => {
  expect((await como("caja", "caja_gasto", gasto(200, "  Gas  "))).error).toBeUndefined();
  const t = (await turno())!;
  expect(t).toMatchObject({ fondo: 500, efectivo: 0, gastado: 200 });
  expect(t.gastos).toHaveLength(1);
  expect(t.gastos[0]).toMatchObject({ importe: 200, motivo: "Gas", quien: "caja", anulado: false, anulo: null });
});

it("reintentar el mismo gasto no lo registra dos veces", async () => {
  const g = gasto(120);
  for (let i = 0; i < 2; i++) expect((await como("caja", "caja_gasto", g)).error).toBeUndefined();
  expect((await turno())!.gastado).toBe(120);
});

describe("lo que no deja", () => {
  it("sacar más efectivo del que debe haber", async () => {
    expect((await como("caja", "caja_gasto", gasto(500.01))).error).toBe("sin_efectivo");
    expect((await como("caja", "caja_gasto", gasto(300))).error).toBeUndefined();
    expect((await como("caja", "caja_gasto", gasto(201))).error).toBe("sin_efectivo");
    expect((await como("caja", "caja_gasto", gasto(200))).error).toBeUndefined();
  });
  it("cantidades o motivos que no sirven", async () => {
    for (const g of [gasto(0), gasto(-50), gasto(null), gasto(0.001), gasto(10, ""), gasto(10, " x "), gasto(10, null), gasto(10, "a".repeat(81)), { ...gasto(10), clave: null }])
      expect((await como("caja", "caja_gasto", g)).error).toBe("datos_invalidos");
    expect((await turno())!.gastos).toEqual([]);
  });
  it("registrar con la caja cerrada", async () => {
    await como("caja", "caja_corte", (await turno())!.id, 500, 0, "");
    expect((await como("caja", "caja_gasto", gasto(10))).error).toBe("caja_cerrada");
  });
  it("a quien no lleva la caja", async () => {
    await como("caja", "caja_gasto", gasto(10));
    const g = (await turno())!.gastos[0]!.id;
    for (const q of ["mesero", "cocina", "recepcion"] as const) {
      expect((await como(q, "caja_gasto", gasto(10))).error).toBe("sin_permiso");
      expect((await como(q, "caja_anular_gasto", g)).error).toBe("sin_permiso");
    }
    for (const q of ["anon", "service_role"] as const) for (const [f, a] of [["caja_gasto", gasto(10)], ["caja_anular_gasto", g]] as const) expect((await como(q, f, a)).error).toMatch(/permission denied/);
    for (const f of ["privado.mostrador_con_cobro", "privado.panel_con_cobro", "privado.mesero_con_cobro"]) expect((await como("caja", f)).error).toMatch(/permission denied/);
    for (const q of ["mostrador", "encargado", "dueno"] as const) expect((await como(q, "caja_gasto", gasto(10))).error).toBeUndefined();
  });
  it("leer o borrar la tabla directamente", async () => {
    await como("caja", "caja_gasto", gasto(10));
    await db.exec(`set request.jwt.claim.sub = '${CUENTAS.dueno}'; set role authenticated`);
    for (const q of ["select * from caja_gastos", "delete from caja_gastos", "update caja_gastos set importe = 1"]) await expect(db.query(q)).rejects.toThrow(/permission denied/);
    await db.exec("reset role; reset request.jwt.claim.sub");
  });
});

describe("anular", () => {
  it("regresa el dinero a la cuenta, pero deja el gasto a la vista con quién lo anuló", async () => {
    await como("caja", "caja_gasto", gasto(200));
    const g = (await turno())!.gastos[0]!.id;
    expect((await como("mostrador", "caja_anular_gasto", g)).error).toBeUndefined();
    // Un segundo toque de otra persona no cambia quién lo anuló.
    expect((await como("caja", "caja_anular_gasto", g)).error).toBeUndefined();
    const t = (await turno())!;
    expect(t.gastado).toBe(0);
    expect(t.gastos[0]).toMatchObject({ importe: 200, anulado: true, anulo: "mostrador", quien: "caja" });
    expect((await como("caja", "caja_anular_gasto", crypto.randomUUID())).error).toBe("gasto_invalido");
  });
  it("ya no se puede después del corte", async () => {
    await como("caja", "caja_gasto", gasto(200));
    const t = (await turno())!;
    expect((await como("caja", "caja_corte", t.id, 300, 0, "")).error).toBeUndefined();
    expect((await como("caja", "caja_anular_gasto", t.gastos[0]!.id)).error).toBe("caja_cerrada");
  });
});

it("el corte ya descuenta los gastos, sin contar los anulados", async () => {
  await como("caja", "caja_gasto", gasto(150, "Hielo"));
  await como("caja", "caja_gasto", gasto(100, "Error"));
  const t = (await turno())!;
  await como("caja", "caja_anular_gasto", t.gastos.find((g) => g.motivo === "Error")!.id);
  expect((await como("caja", "caja_corte", t.id, 350, 0, "")).error).toBeUndefined();
  expect(await uno("select esperado_efectivo::float e, contado_efectivo::float c from caja_turnos")).toEqual({ e: 350, c: 350 });
  expect((await como<{ caja: { ultimo: { dif_efectivo: number } } }>("caja", "mostrador_estado")).r!.caja.ultimo.dif_efectivo).toBe(0);
});

it("el dueño los ve por periodo, aunque la caja ya esté cerrada", async () => {
  await como("caja", "caja_gasto", gasto(200));
  await como("caja", "caja_gasto", gasto(80, "Hielo"));
  await como("caja", "caja_gasto", gasto(50, "Error"));
  const t = (await turno())!;
  await como("caja", "caja_anular_gasto", t.gastos.find((g) => g.motivo === "Error")!.id);
  await db.exec("update caja_gastos set creado_en = now() - interval '3 days' where motivo = 'Hielo'");
  await como("caja", "caja_corte", t.id, 220, 0, "");
  const [hoy, semana, mes] = await enPanel();
  expect([hoy!.dias, semana!.dias, mes!.dias]).toEqual([1, 7, 28]);
  expect(hoy!.gastos.importe).toBe(200);
  expect(hoy!.gastos.lista.map((g) => g.motivo).toSorted()).toEqual(["Error", "Gas"]);
  expect(hoy!.gastos.lista.find((g) => g.motivo === "Error")).toMatchObject({ anulado: true, anulo: "caja" });
  expect(semana!.gastos.importe).toBe(280);
  expect(mes!.gastos.lista).toHaveLength(3);
});

it("el mesero recibe los asientos y la zona de cada mesa", async () => {
  await db.exec("insert into mesas (numero, asientos, zona) values (901, 6, 'Terraza'), (902, null, null)");
  const { mesas } = (await como<{ mesas: { numero: number; asientos: number | null; zona: string | null }[] }>("mesero", "mesero_estado")).r!;
  expect(mesas.find((m) => m.numero === 901)).toMatchObject({ asientos: 6, zona: "Terraza" });
  expect(mesas.find((m) => m.numero === 902)).toMatchObject({ asientos: null, zona: null });
});
