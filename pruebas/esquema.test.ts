import { existsSync, readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const ENCARGADO = "11111111-1111-4111-8111-111111111111";
const COCINA = "22222222-2222-4222-8222-222222222222";
const AJENO = "33333333-3333-4333-8333-333333333333";

let db: PGlite;
let ids: Record<string, string>;

type Salida = { filas: Record<string, unknown>[]; cambios?: number; error?: string };
async function como(rol: string, usuario: string, sql: string, valores?: unknown[]): Promise<Salida> {
  await db.exec(`set request.jwt.claim.sub = '${usuario}'; set role ${rol}`);
  try {
    const r = await db.query<Record<string, unknown>>(sql, valores);
    return { filas: r.rows, cambios: r.affectedRows };
  } catch (e) {
    return { filas: [], error: (e as Error).message };
  } finally {
    await db.exec("reset role");
  }
}
const anon = (sql: string) => como("anon", "", sql);
const uno = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0]!;

const T_BONE = "t-bone-rebanado";
type Creado = { id: string; token: string; total: number; repetido: boolean };
async function crear(cambios: object = {}) {
  const datos = {
    clave_cliente: crypto.randomUUID(), nombre: "Ana Prueba", tipo_entrega: "mesa", mesa: 5, acepta_aviso: true, pago: "simulado",
    partidas: [{ platillo_id: ids[T_BONE], cantidad: 2 }], total_visto: 778, ...cambios,
  };
  const r = await como("service_role", "", "select crear_pedido($1) r", [JSON.stringify(datos)]);
  return { error: r.error, pedido: r.filas[0]?.r as Creado };
}

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`insert into auth.users values ('${ENCARGADO}'), ('${COCINA}'), ('${AJENO}');
    insert into personal (usuario_id, nombre, rol) values ('${ENCARGADO}', 'E', 'encargado'), ('${COCINA}', 'C', 'cocina')`);
  ids = Object.fromEntries((await db.query<{ slug: string; id: string }>("select slug, id from platillos")).rows.map((p) => [p.slug, p.id]));
});

it("el menú ampliado se puede correr dos veces y cada foto existe", async () => {
  await db.exec("update platillos set precio = 1 where slug = 'pan-de-la-casa'");
  await db.exec(readFileSync("supabase/demo-menu-ampliado.sql", "utf8"));
  expect(await uno("select count(*)::int c, min(precio)::int precio from platillos")).toEqual({ c: 32, precio: 1 });
  await db.exec("update platillos set precio = 59 where slug = 'pan-de-la-casa'");
  for (const { imagen_url } of (await db.query<{ imagen_url: string }>("select imagen_url from platillos")).rows) expect(existsSync(`public${imagen_url}`), imagen_url).toBe(true);
});

describe("visitante", () => {
  it("ve el menú", async () => expect((await anon("select * from menu_publico")).filas).toHaveLength(32));
  it.each([
    "select * from pedidos", "select * from pedido_partidas", "select * from personal", "select * from pedido_eventos",
    "update platillos set precio = 1", "insert into pedidos (folio) values (default)",
    "select crear_pedido('{}')", "select consultar_pedido(gen_random_uuid())",
  ])("no puede: %s", async (sql) => expect((await anon(sql)).error).toMatch(/permission denied/));
});

describe("tablero", () => {
  it("una cuenta que no es del personal no ve ni cambia nada", async () => {
    expect((await como("authenticated", AJENO, "select * from pedidos")).filas).toHaveLength(0);
    expect((await como("authenticated", AJENO, "update platillos set precio = 1")).cambios).toBe(0);
  });
  it("cocina cambia el estado y queda en el historial", async () => {
    expect((await como("authenticated", COCINA, "select * from pedidos where cuenta_id is null")).filas).toHaveLength(4);
    expect((await como("authenticated", COCINA, "update pedidos set estado = 'en_cocina' where folio = 1")).cambios).toBe(1);
    expect((await uno("select cambiado_por from pedido_eventos where pedido_id = (select id from pedidos where folio = 1) order by id desc")).cambiado_por).toBe(COCINA);
  });
  it("cocina no cambia importes ni el menú", async () => {
    expect((await como("authenticated", COCINA, "update pedidos set subtotal = 1")).error).toBeTruthy();
    expect((await como("authenticated", COCINA, "update platillos set disponible = false")).cambios).toBe(0);
  });
  it("encargado edita el negocio, pero no la versión ni los colores", async () => {
    expect((await como("authenticated", ENCARGADO, "update negocio set costo_envio = 35, lugar_titulo = lugar_titulo")).cambios).toBe(1);
    expect((await como("authenticated", ENCARGADO, "update negocio set version = 'premier'")).error).toBeTruthy();
    expect((await como("authenticated", ENCARGADO, "update negocio set color_acento = '#ffffff'")).error).toBeTruthy();
  });
  it("un destacado necesita su lugar en la foto", async () =>
    expect((await como("authenticated", ENCARGADO, "update platillos set destacado = true where slug = 'camotes-asados'")).error).toMatch(/destacado_completo/));
  it("lo oculto solo lo ve el personal", async () => {
    await como("authenticated", ENCARGADO, "update platillos set activo = false where slug = 'agua-de-pina'");
    expect((await anon("select * from platillos where slug = 'agua-de-pina'")).filas).toHaveLength(0);
    expect((await como("authenticated", COCINA, "select * from platillos where slug = 'agua-de-pina'")).filas).toHaveLength(1);
  });
});

describe("crear_pedido", () => {
  it("reintentar no duplica", async () => {
    const clave_cliente = crypto.randomUUID();
    const [a, b] = [await crear({ clave_cliente }), await crear({ clave_cliente })];
    expect(a.error).toBeUndefined();
    expect(b.pedido).toMatchObject({ id: a.pedido.id, repetido: true });
  });
  it.each<[string, () => object, string]>([
    ["agotado", () => ({ partidas: [{ platillo_id: ids["cebolla-curtida"], cantidad: 1 }], total_visto: 35 }), "platillo_agotado"],
    ["oculto", () => ({ partidas: [{ platillo_id: ids["agua-de-pina"], cantidad: 1 }], total_visto: 49 }), "platillo_no_existe"],
    ["precio manipulado", () => ({ total_visto: 2 }), "precio_cambio"],
    ["sin aviso", () => ({ acepta_aviso: false }), "aviso_no_aceptado"],
    ["mesa inexistente", () => ({ mesa: 99 }), "mesa_invalida"],
    ["cantidad cero", () => ({ partidas: [{ platillo_id: ids[T_BONE], cantidad: 0 }] }), "datos_invalidos"],
    ["cantidad negativa", () => ({ partidas: [{ platillo_id: ids[T_BONE], cantidad: -1 }] }), "datos_invalidos"],
    ["sin partidas", () => ({ partidas: [] }), "datos_invalidos"],
    ["recoger sin teléfono", () => ({ tipo_entrega: "recoger" }), "telefono_segun_entrega"],
    ["domicilio sin dirección", () => ({ tipo_entrega: "domicilio", telefono: "6620000009", total_visto: 813 }), "direccion_segun_entrega"],
    ["sin nombre", () => ({ nombre: null }), "cliente_nombre"],
    ["sin tipo", () => ({ tipo_entrega: null }), "datos_invalidos"],
  ])("rechaza %s y no guarda nada", async (_, cambios, esperado) => {
    const antes = (await uno("select count(*) c from pedidos")).c;
    expect((await crear(cambios())).error).toContain(esperado);
    expect((await uno("select count(*) c from pedidos")).c).toBe(antes);
  });
  it("se consulta con su token", async () => {
    const { pedido } = await crear();
    const r = await como("service_role", "", "select consultar_pedido($1) r", [pedido.token]);
    expect(r.filas[0]!.r).toMatchObject({ total: 778, mesa: 5, estado: "recibido" });
  });
  it("en Básico no entran pedidos", async () => {
    await db.exec("update negocio set version = 'basico'");
    expect((await crear()).error).toBe("version_sin_pedidos");
    await db.exec("update negocio set version = 'avanzado'");
  });
});

describe("seguridad", () => {
  const recoger = (telefono: string, extra: object = {}) => crear({ tipo_entrega: "recoger", mesa: null, telefono, ...extra });
  const telefono = (n: number) => `66299${String(n).padStart(5, "0")}`;

  it("frena el cuarto pedido seguido del mismo teléfono, pero no un reintento", async () => {
    const clave_cliente = crypto.randomUUID();
    for (const extra of [{ clave_cliente }, {}, {}]) expect((await recoger(telefono(1), extra)).error).toBeUndefined();
    expect((await recoger(telefono(1))).error).toBe("demasiados_pedidos");
    expect((await recoger(telefono(1), { clave_cliente })).pedido.repetido).toBe(true);
    await db.exec(`update pedidos set creado_en = now() - interval '11 minutes' where cliente_telefono = '${telefono(1)}'`);
    expect((await recoger(telefono(1))).error).toBeUndefined();
  });
  it("frena una avalancha desde la misma conexión aunque cambie de teléfono", async () => {
    for (let i = 0; i < 20; i++) expect((await recoger(telefono(100 + i), { origen: "a" })).error).toBeUndefined();
    expect((await recoger(telefono(200), { origen: "a" })).error).toBe("demasiados_pedidos");
    expect((await recoger(telefono(201), { origen: "b" })).error).toBeUndefined();
  });
  it("frena una avalancha a una mesa", async () => {
    for (let i = 0; i < 10; i++) expect((await crear({ mesa: 8 })).error).toBeUndefined();
    expect((await crear({ mesa: 8 })).error).toBe("demasiados_pedidos");
  });
  it("borra las huellas del día anterior", async () => {
    await db.exec("update privado.envios set creado_en = now() - interval '25 hours'");
    await recoger(telefono(300), { origen: "c" });
    expect((await uno("select count(*)::int c from privado.envios")).c).toBe(1);
  });
  it.each(["anon", "authenticated", "service_role"])("%s no llega a las funciones ni huellas internas", async (rol) => {
    expect((await como(rol, ENCARGADO, "select privado.guardar_pedido('{}')")).error).toMatch(/permission denied/);
    expect((await como(rol, ENCARGADO, "select * from privado.envios")).error).toMatch(/permission denied/);
  });
  it("el nombre no puede llevar renglones y el teléfono debe ser válido", async () => {
    expect((await crear({ nombre: "Ana\nTotal: $1" })).error).toMatch(/nombre_sin_control/);
    expect((await recoger("0000000000")).error).toMatch(/telefono_mexicano/);
  });
  it.each([
    ["foto ajena sin https", "update platillos set imagen_url = 'javascript:alert(1)'", /foto_platillo/],
    ["precio absurdo", "update platillos set precio = 999999", /precio_razonable/],
    ["quitar el aviso con pedidos activos", "update negocio set aviso_privacidad = ''", /aviso_para_pedidos/],
    ["teléfono con letras", "update negocio set telefono = 'llámanos'", /telefono_negocio/],
  ])("el encargado no puede: %s", async (_, sql, error) => expect((await como("authenticated", ENCARGADO, sql)).error).toMatch(error));
});

it.each([
  ["2027-01-04 10:00-07", true], ["2027-01-04 23:00-07", false], ["2027-01-04 05:00+00", false], ["2027-01-05 04:30+00", true],
])("horario de Hermosillo: %s", async (momento, abierto) => expect((await uno(`select esta_abierto('${momento}') x`)).x).toBe(abierto));

it("todos los días hay exactamente una promoción con precio", async () =>
  expect((await db.query("select 1 from menu_publico where precio < precio_regular")).rows).toHaveLength(1));

it("todas las tablas tienen reglas de acceso", async () =>
  expect((await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).rows).toEqual([]));

describe("crear_reservacion", () => {
  const reservar = async (cambios: object = {}) => {
    const { fecha } = await uno("select ((now() at time zone 'America/Hermosillo')::date + 5)::text fecha");
    const datos = { clave_cliente: crypto.randomUUID(), nombre: "Ana Prueba", telefono: "6628000001", personas: 4, fecha, hora: "14:00", zona: "Terraza", acepta_aviso: true, pago: "simulado", anticipo_visto: 400, ...cambios };
    const r = await como("service_role", "", "select crear_reservacion($1) r", [JSON.stringify(datos)]);
    return { error: r.error, reserva: r.filas[0]?.r as { folio: number; repetida: boolean } };
  };
  it("guarda una vez aunque se reintente, y frena la cuarta del mismo teléfono", async () => {
    const clave_cliente = crypto.randomUUID();
    const [a, b] = [await reservar({ clave_cliente }), await reservar({ clave_cliente })];
    expect(b.reserva).toEqual({ folio: a.reserva.folio, anticipo: 400, repetida: true });
    for (let i = 0; i < 2; i++) expect((await reservar()).error).toBeUndefined();
    expect((await reservar()).error).toBe("demasiadas_reservas");
  });
  it.each<[string, object, string]>([
    ["una fecha pasada", { fecha: "2020-01-06" }, "fecha_invalida"],
    ["una fecha muy lejana", { fecha: "2099-01-05" }, "fecha_invalida"],
    ["una hora con el restaurante cerrado", { hora: "03:00" }, "cerrado"],
    ["una zona que no existe", { zona: "Azotea" }, "zona_invalida"],
    ["sin aviso", { acepta_aviso: false }, "aviso_no_aceptado"],
    ["sin zona", { zona: null }, "zona_invalida"],
    ["sin personas", { personas: null }, "personas"],
    ["sin pagar el anticipo", { pago: null }, "anticipo_requerido"],
    ["un anticipo de menos", { anticipo_visto: 1 }, "anticipo_requerido"],
    ["un pago inventado", { pago: "pagado" }, "anticipo_requerido"],
    ["un teléfono falso", { telefono: "1234567890" }, "cliente_telefono"],
  ])("rechaza %s", async (_, cambios, esperado) => expect((await reservar({ telefono: "6628000002", ...cambios })).error).toContain(esperado));
  it("solo el personal las ve, y nadie las cambia sin pasar por recepción", async () => {
    expect((await anon("select * from reservaciones")).error).toMatch(/permission denied/);
    expect((await anon("select crear_reservacion('{}')")).error).toMatch(/permission denied/);
    expect((await como("authenticated", AJENO, "select * from reservaciones")).filas).toHaveLength(0);
    expect((await como("authenticated", COCINA, "update reservaciones set estado = 'confirmada' where folio = 1")).error).toMatch(/permission denied/);
    expect((await como("authenticated", ENCARGADO, "update reservaciones set personas = 1")).error).toMatch(/permission denied/);
  });
  it("sin anticipo se reserva sin pagar, y un negocio real no puede simularlo", async () => {
    await expect(db.exec("update negocio set pago_anticipado = false, es_demo = false")).rejects.toThrow(/anticipo_solo_en_demo/);
    await como("authenticated", ENCARGADO, "update negocio set anticipo_por_persona = 0");
    const { reserva } = await reservar({ telefono: "6628000004", pago: null, anticipo_visto: null });
    expect(await uno(`select anticipo::int, pago from reservaciones where folio = ${reserva.folio}`)).toEqual({ anticipo: 0, pago: null });
    await como("authenticated", ENCARGADO, "update negocio set anticipo_por_persona = 100");
  });
  it("se pueden pausar", async () => {
    await como("authenticated", ENCARGADO, "update negocio set acepta_reservaciones = false");
    expect((await reservar({ telefono: "6628000003" })).error).toBe("reservas_pausadas");
    await como("authenticated", ENCARGADO, "update negocio set acepta_reservaciones = true");
  });
});

describe("pago anticipado", () => {
  const recoger = { tipo_entrega: "recoger", mesa: null, telefono: "6627000001" };
  const pago = async (id: string) => (await uno(`select pago from pedidos where id = '${id}'`)).pago;
  it("sin pago no entra un pedido para recoger, y con pago queda marcado", async () => {
    const antes = (await uno("select count(*) c from pedidos")).c;
    for (const falso of [null, "pagado", "rechazado"]) expect((await crear({ ...recoger, pago: falso })).error).toBe("pago_requerido");
    expect((await uno("select count(*) c from pedidos")).c).toBe(antes);
    const { pedido } = await crear(recoger);
    expect(await pago(pedido.id)).toBe("simulado");
    const r = await como("service_role", "", "select consultar_pedido($1) r", [pedido.token]);
    expect(r.filas[0]!.r).toMatchObject({ pago: "simulado" });
  });
  it("en la mesa se paga en el restaurante", async () => expect(await pago((await crear({ pago: null })).pedido.id)).toBe("al_recibir"));
  it("si se desactiva, se paga al recibir", async () => {
    await db.exec("update negocio set pago_anticipado = false");
    expect(await pago((await crear({ ...recoger, pago: null })).pedido.id)).toBe("al_recibir");
    await db.exec("update negocio set pago_anticipado = true");
  });
  it("un negocio real no puede usar pagos simulados, y el personal no marca pagos", async () => {
    await expect(db.exec("update negocio set es_demo = false, anticipo_por_persona = 0")).rejects.toThrow(/pago_solo_en_demo/);
    expect((await como("authenticated", ENCARGADO, "update pedidos set pago = 'pagado'")).error).toMatch(/permission denied/);
    expect((await como("authenticated", ENCARGADO, "update negocio set pago_anticipado = false")).error).toMatch(/permission denied/);
  });
});
