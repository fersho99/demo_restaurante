import { readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, test } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const DUENO = "00000000-0000-4000-8000-0000000000d1";
let db: PGlite;
let guion: string;
const uno = async (q: string) => (await db.query<Record<string, number>>(q)).rows[0]!;
const total = () => uno("select (select count(*)::int from pedidos) p, (select count(*)::int from cuentas) c, (select count(*)::int from cuenta_cobros) b, (select count(*)::int from reservaciones) r, (select count(*)::int from caja_turnos) t");

beforeAll(async () => {
  guion = await readFile(new URL("../supabase/demo-ventas.sql", import.meta.url), "utf8");
  db = await crearBase();
  await db.exec(`insert into auth.users values ('${DUENO}'); insert into personal (usuario_id, nombre, rol) values ('${DUENO}', 'Teresa', 'dueno')`);
}, 60_000);

describe("ventas de ejemplo", () => {
  test("se puede repetir y quitar sin tocar lo demás", async () => {
    const antes = await total();
    await db.exec(guion);
    const primera = await total();
    expect(primera.p).toBeGreaterThan(1000);
    await db.exec(guion);
    expect(await total()).toEqual(primera);
    await db.exec(guion.slice(0, guion.indexOf("-- PARTE 2")));
    expect(await total()).toEqual(antes);
  }, 60_000);

  test("lo cobrado cuadra con lo vendido y no entra a la caja de verdad", async () => {
    await db.exec(guion);
    expect(await uno(`select count(*)::int n from cuentas k where es_ejemplo and
      (select coalesce(sum(total), 0) from pedidos where cuenta_id = k.id and estado <> 'cancelado') <> (select coalesce(sum(importe), 0) from cuenta_cobros where cuenta_id = k.id)`)).toEqual({ n: 0 });
    await db.exec(`select set_config('request.jwt.claim.sub', '${DUENO}', false); select caja_abrir(500)`);
    const { e } = (await db.query<{ e: { caja: { turno: { efectivo: number; tarjeta: number } } } }>("select mostrador_estado() e")).rows[0]!;
    expect(e.caja.turno).toMatchObject({ efectivo: 0, tarjeta: 0 });
  }, 60_000);

  test("cada reservación de ejemplo tiene mesa donde cabe y ninguna se encima", async () => {
    await db.exec(guion);
    expect(await uno(`select count(*)::int n from reservaciones r left join mesas m on m.id = r.mesa_id where r.estado in ('pendiente', 'confirmada')
      and (m.id is null or m.asientos < r.personas or not m.reservable or not privado.mesa_libre(m.id, r.fecha + r.hora, r.id))`)).toEqual({ n: 0 });
  }, 60_000);

  test("en un negocio que no es demo no crea nada", async () => {
    await db.exec(guion.slice(0, guion.indexOf("-- PARTE 2")));
    await db.exec("update negocio set es_demo = false, pago_anticipado = false, anticipo_por_persona = 0");
    const antes = await total();
    await db.exec(guion);
    expect(await total()).toEqual(antes);
  }, 60_000);
});
