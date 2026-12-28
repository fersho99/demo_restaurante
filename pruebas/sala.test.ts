import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const id = (n: number) => `${String(n).repeat(8)}-2222-4222-8222-222222222222`;
const DUENO = id(1), RECEPCION = id(2), ENCARGADO = id(3);
let db: PGlite;
type Mesa = { id: number; numero: number; asientos: number | null; zona: string; reservable: boolean; activa: boolean };

const uno = async <T = Record<string, unknown>>(q: string) => (await db.query<T>(q)).rows[0]!;
async function como(rol: string, usuario: string, q: string, valores: unknown[] = []) {
  await db.exec(`set request.jwt.claim.sub = '${usuario}'; set role ${rol}`);
  try {
    return { r: (await db.query<{ r: unknown }>(q, valores)).rows[0]?.r };
  } catch (e) {
    return { error: (e as Error).message, detalle: (e as { detail?: string }).detail };
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub");
  }
}
const dueno = (q: string, v?: unknown[]) => como("authenticated", DUENO, q, v);
const guardar = (datos: Partial<Mesa> & { nombre?: string }, quien = DUENO) =>
  como("authenticated", quien, "select panel_guardar_mesa($1) r", [JSON.stringify({ id: null, nombre: "", zona: "Terraza", reservable: true, activa: true, asientos: 4, ...datos })]);
const sala = async () => ((await dueno("select panel_estado() r")).r as { sala: { mesas: Mesa[]; sin_mesa: number; dura: number } }).sala;
/** Dentro de n días, siempre en lunes o después: a mediodía y en la noche está abierto. */
const fecha = async (n: number) => (await uno<{ f: string }>(`select (d + (case when extract(dow from d) = 0 then 1 else 0 end))::text f from (select (now() at time zone 'America/Hermosillo')::date + ${n} d) x`)).f;
async function reservar(personas: number, hora: string, dia: string, zona = "Terraza"): Promise<{ id?: string; mesa?: number | null; error?: string; detalle?: string }> {
  const clave = crypto.randomUUID();
  const datos = { clave_cliente: clave, nombre: "Ana Prueba", telefono: `662${Math.floor(1e6 + Math.random() * 8e6)}`, personas, fecha: dia, hora, zona, acepta_aviso: true, pago: "simulado", anticipo_visto: personas * 100 };
  const { error, detalle } = await como("service_role", "", "select crear_reservacion($1) r", [JSON.stringify(datos)]);
  if (error) return { error, detalle };
  return uno<{ id: string; mesa: number | null }>(`select r.id, m.numero as mesa from reservaciones r left join mesas m on m.id = r.mesa_id where clave_cliente = '${clave}'`);
}
const mesaDe = async (r: { id?: string }) => (await uno<{ n: number | null }>(`select m.numero n from reservaciones r left join mesas m on m.id = r.mesa_id where r.id = '${r.id}'`)).n;
const mover = (r: { id?: string }, de: string, a: string) => como("authenticated", RECEPCION, `select recepcion_mover('${r.id}', '${de}', '${a}')`);
const lugares = async (dia: string) => (await como("service_role", "", `select horas_reserva('${dia}') r`)).r as { maximo: number; lugares: Record<string, number> };

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`insert into auth.users values ('${DUENO}'), ('${RECEPCION}'), ('${ENCARGADO}');
    insert into personal (usuario_id, nombre, rol) values ('${DUENO}', 'Teresa', 'dueno'), ('${RECEPCION}', 'Iván', 'recepcion'), ('${ENCARGADO}', 'Elena', 'encargado')`);
});
/** Tres mesas para reservar: 2 y 4 asientos en terraza, 8 en salón. La de 12 es para quien llega sin reservación. */
beforeEach(async () => {
  await db.exec(`truncate reservaciones cascade; delete from privado.envios; truncate mesas restart identity cascade; update negocio set reserva_minutos = 180;
    insert into mesas (numero, asientos, zona, reservable) values (1, 2, 'Terraza', true), (2, 4, 'Terraza', true), (3, 8, 'Salón interior', true), (4, 12, 'Terraza', false)`);
});

describe("apartar mesa al reservar", () => {
  it("da la más chica donde quepan y ofrece solo lo que queda", async () => {
    const d = await fecha(10);
    expect(await reservar(2, "19:00", d)).toMatchObject({ mesa: 1 });
    expect(await reservar(3, "19:30", d)).toMatchObject({ mesa: 2 });
    expect(await lugares(d)).toMatchObject({ maximo: 8, lugares: { "14:00": 8, "20:00": 8 } });
    expect(await reservar(9, "19:00", d)).toEqual({ error: "sin_lugar", detalle: "8" });
    expect(await reservar(2, "20:00", d)).toMatchObject({ mesa: 3 });
    expect(await reservar(1, "20:30", d)).toEqual({ error: "sin_lugar", detalle: "0" });
    expect((await lugares(d)).lugares).toMatchObject({ "16:00": 8, "16:30": 8, "17:00": 8, "21:30": 0 });
  });
  it("vuelve a ofrecer la mesa cuando pasa el tiempo apartado, y el dueño puede cambiarlo", async () => {
    const d = await fecha(11);
    expect(await reservar(8, "13:00", d)).toMatchObject({ mesa: 3 });
    expect((await lugares(d)).lugares).toMatchObject({ "15:30": 4, "16:00": 8 });
    expect((await dueno("select panel_apartar(240)")).error).toBeUndefined();
    expect((await lugares(d)).lugares).toMatchObject({ "16:30": 4, "17:00": 8 });
    await dueno("select panel_apartar(0)");
    expect((await lugares(d)).lugares).toMatchObject({ "17:30": 4, "18:00": 8, "21:00": 8 });
    expect((await dueno("select panel_apartar(90)")).error).toBe("datos_invalidos");
  });
  it("prefiere su zona si ahí no sobran muchos asientos", async () => {
    const d = await fecha(12);
    await db.exec("insert into mesas (numero, asientos, zona) values (5, 4, 'Salón interior')");
    expect(await reservar(3, "14:00", d, "Salón interior")).toMatchObject({ mesa: 5 });
    expect(await reservar(3, "14:00", d, "Salón interior")).toMatchObject({ mesa: 2 });
  });
  it("cancelar libera la mesa para quien no tenía, y deshacer no quita la de nadie", async () => {
    const d = await fecha(13);
    const a = await reservar(8, "14:00", d);
    await como("authenticated", RECEPCION, "select recepcion_anotar($1)", [JSON.stringify({ clave: crypto.randomUUID(), nombre: "Beto Prueba", telefono: "6621112233", personas: 7, fecha: d, hora: "14:00", zona: "Terraza", forzar: true })]);
    const b = await uno<{ id: string }>("select id from reservaciones where cliente_nombre = 'Beto Prueba'");
    expect(await mesaDe(b)).toBeNull();
    expect((await sala()).sin_mesa).toBe(1);
    expect((await mover(a, "pendiente", "cancelada")).error).toBeUndefined();
    expect(await mesaDe(b)).toBe(3);
    expect((await mover(a, "cancelada", "pendiente")).error).toBeUndefined();
    expect([await mesaDe(a), await mesaDe(b)]).toEqual([null, 3]);
  });
  it("una cuenta abierta ocupa la mesa hoy, aunque lleve más de lo previsto", async () => {
    await db.exec("select privado.abrir_mesa((select id from mesas where numero = 3))");
    const libre = async (minutos: number) => (await uno<{ l: boolean }>(`select privado.mesa_libre((select id from mesas where numero = 3), (now() at time zone 'America/Hermosillo')::timestamp + interval '${minutos} minutes') l`)).l;
    expect([await libre(170), await libre(190)]).toEqual([false, true]);
    await db.exec("update cuentas set abierta_en = now() - interval '6 hours' where estado = 'abierta'");
    expect([await libre(20), await libre(40)]).toEqual([false, true]);
  });
  it("sin asientos en ninguna mesa, todo sigue como antes", async () => {
    await db.exec("update mesas set asientos = null; update negocio set cupo_por_hora = null");
    const d = await fecha(14);
    expect(await reservar(20, "14:00", d)).toMatchObject({ mesa: null });
    expect(await lugares(d)).toEqual({ maximo: null, lugares: {} });
  });
});

describe("el dueño administra las mesas", () => {
  it("agrega, edita y desactiva; el código se crea solo y se conserva", async () => {
    expect((await guardar({ numero: 9, asientos: 6, nombre: "Junto a la fuente" })).error).toBeUndefined();
    const nueva = (await sala()).mesas.find((m) => m.numero === 9)!;
    expect(nueva).toMatchObject({ asientos: 6, zona: "Terraza", nombre: "Junto a la fuente", activa: true });
    const codigo = () => uno(`select codigo from mesa_codigos where mesa_id = ${nueva.id}`);
    const antes = await codigo();
    expect((await guardar({ ...nueva, nombre: "", numero: 10, activa: false })).error).toBeUndefined();
    expect((await sala()).mesas.find((m) => m.id === nueva.id)).toMatchObject({ numero: 10, activa: false, nombre: null });
    expect(await codigo()).toEqual(antes);
  });
  it.each([["número repetido", { numero: 1 }, "numero_repetido"], ["otra zona", { numero: 20, zona: "Azotea" }, "zona_invalida"], ["sin asientos", { numero: 20, asientos: null }, "datos_invalidos"], ["mesa que no existe", { numero: 20, id: 999 }, "mesa_invalida"], ["demasiados asientos", { numero: 20, asientos: 61 }, "check"]])(
    "no guarda: %s", async (_, datos, error) => expect((await guardar(datos)).error).toContain(error));
  it("con cuenta abierta no se desactiva", async () => {
    await db.exec("select privado.abrir_mesa((select id from mesas where numero = 2))");
    const m = (await sala()).mesas.find((x) => x.numero === 2)!;
    expect((await guardar({ ...m, nombre: "", activa: false })).error).toBe("mesa_ocupada");
  });
  it("si una mesa se achica o se quita, sus reservaciones pasan a otra", async () => {
    const d = await fecha(15);
    const r = await reservar(4, "14:00", d);
    const m = (await sala()).mesas.find((x) => x.numero === 2)!;
    await guardar({ ...m, nombre: "", asientos: 3 });
    expect(await mesaDe(r)).toBe(3);
    const grande = (await sala()).mesas.find((x) => x.numero === 3)!;
    await guardar({ ...grande, nombre: "", activa: false });
    expect(await mesaDe(r)).toBeNull();
    expect((await sala()).sin_mesa).toBe(1);
    await guardar({ numero: 7, asientos: 5 });
    expect(await mesaDe(r)).toBe(7);
  });
  it("nadie más puede", async () => {
    for (const quien of [RECEPCION, ENCARGADO]) {
      expect((await guardar({ numero: 30 }, quien)).error).toBe("sin_permiso");
      expect((await como("authenticated", quien, "select panel_apartar(120)")).error).toBe("sin_permiso");
    }
    for (const f of ["panel_guardar_mesa('{}')", "panel_apartar(120)", "horas_reserva(current_date)", "mostrador_estado()", "panel_estado()"])
      expect((await como("anon", "", `select ${f}`)).error, f).toMatch(/permission denied/);
    for (const f of ["privado.panel_base()", "privado.mostrador_base()", "horas_reserva(current_date)"]) expect((await dueno(`select ${f}`)).error, f).toMatch(/permission denied/);
  });
});

it("recepción cambia de mesa y no puede encimar dos reservaciones", async () => {
  const d = await fecha(16);
  const [a, b] = [await reservar(2, "14:00", d), await reservar(2, "16:00", d)];
  const dar = (r: { id?: string }, numero: number) => como("authenticated", RECEPCION, `select recepcion_dar_mesa('${r.id}', (select id from mesas where numero = ${numero}))`);
  expect([await mesaDe(a), await mesaDe(b)]).toEqual([1, 2]);
  expect((await dar(b, 1)).error).toBe("mesa_apartada");
  expect((await dar(b, 4)).error).toBeUndefined();
  const { recepcion } = (await como("authenticated", RECEPCION, "select mostrador_estado() r")).r as { recepcion: { por_mesas: boolean; dura: number; mesas: object[] } };
  expect(recepcion).toMatchObject({ por_mesas: true, dura: 180 });
  expect(recepcion.mesas[3]).toMatchObject({ numero: 4, asientos: 12, reservable: false, hasta: null, ocupada: false });
});
