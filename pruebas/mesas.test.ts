import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const ENCARGADO = "11111111-1111-4111-8111-111111111111";
const COCINA = "22222222-2222-4222-8222-222222222222";
const AJENO = "33333333-3333-4333-8333-333333333333";
const MESERO = "44444444-4444-4444-8444-444444444444";
const INACTIVO = "55555555-5555-4555-8555-555555555555";

let db: PGlite;
let ids: Record<string, string>;

type Salida<T> = { error?: string; r?: T };
/** Llama una función con el rol y usuario indicados. Los objetos viajan como JSON. */
async function llamar<T>(rol: string, usuario: string, funcion: string, ...args: unknown[]): Promise<Salida<T>> {
  await db.exec(`set request.jwt.claim.sub = '${usuario}'; set role ${rol}`);
  try {
    const valores = args.map((a) => (a && typeof a === "object" ? JSON.stringify(a) : a));
    return { r: (await db.query<{ r: T }>(`select ${funcion}(${args.map((_, i) => `$${i + 1}`).join()}) r`, valores)).rows[0]!.r };
  } catch (e) {
    return { error: (e as Error).message };
  } finally {
    await db.exec("reset role");
  }
}
type Estado = {
  fase: string; yo?: string; comensales?: { id: string; nombre: string }[]; avisos: { tipo: string; motivo: string | null; estado: string }[];
  total: number; anticipo: number; cobrado: number; saldo: number; mio: number;
  pedidos: { folio: number; estado: string; partidas: { nombre: string; compartida: boolean }[] }[]; cobros: { importe: number; paga_con: number | null; estado: string }[];
};
const web = <T = Record<string, unknown>>(funcion: string, ...args: unknown[]) => llamar<T>("service_role", "", funcion, ...args);
const mesero = <T = Record<string, unknown>>(funcion: string, ...args: unknown[]) => llamar<T>("authenticated", MESERO, funcion, ...args);
const estado = async (codigo: string, llave: string | null = null) => (await web<Estado>("mesa_estado", codigo, llave)).r!;
const uno = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0]!;

let numero = 100;
/** Cada prueba usa su propia mesa. */
async function mesa({ abierta = true } = {}) {
  const { id } = await uno(`insert into mesas (numero) values (${++numero}) returning id`);
  const { codigo } = await uno(`select codigo from mesa_codigos where mesa_id = ${id}`);
  const cuenta = abierta ? (await mesero<{ cuenta_id: string }>("abrir_mesa", id)).r!.cuenta_id : "";
  return { id: id as number, codigo: codigo as string, cuenta };
}
async function sentar(codigo: string, nombre: string) {
  const llave = crypto.randomUUID();
  const { error } = await web("mesa_unirse", codigo, llave, nombre);
  expect(error).toBeUndefined();
  return llave;
}
/** Platos como [slug, cantidad, compartida]. Precios: T-bone 389, camotes 85, jugo 55. */
async function pedir(codigo: string, llave: string, platos: [string, number, boolean?][], extra: object = {}) {
  const total = platos.reduce((t, [s, n]) => t + n * ({ "t-bone-rebanado": 389, "camotes-asados": 85, "jugo-de-naranja": 55 })[s]!, 0);
  return web<{ folio: number; repetido: boolean }>("mesa_pedir", codigo, llave, {
    clave_cliente: crypto.randomUUID(), total_visto: total,
    partidas: platos.map(([s, cantidad, compartida = false]) => ({ platillo_id: ids[s], cantidad, compartida })), ...extra,
  });
}
const pedirCuenta = (codigo: string, llave: string, alcance: string, partes: number | null = null, forma = "tarjeta", pagaCon: number | null = null) =>
  web<{ importe: number; repetida: boolean }>("mesa_pedir_cuenta", codigo, llave, forma, alcance, partes, pagaCon);
const cobrar = (cuenta: string, importe: number, extra: object = {}) =>
  mesero<{ saldo: number; repetido: boolean }>("registrar_cobro", { cuenta_id: cuenta, importe, forma_pago: "tarjeta", clave: crypto.randomUUID(), ...extra });

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`insert into auth.users values ('${ENCARGADO}'), ('${COCINA}'), ('${AJENO}'), ('${MESERO}'), ('${INACTIVO}');
    insert into personal (usuario_id, nombre, rol, activo) values ('${ENCARGADO}', 'E', 'encargado', true), ('${COCINA}', 'C', 'cocina', true),
      ('${MESERO}', 'M', 'mesero', true), ('${INACTIVO}', 'I', 'mesero', false)`);
  ids = Object.fromEntries((await db.query<{ slug: string; id: string }>("select slug, id from platillos")).rows.map((p) => [p.slug, p.id]));
});

it("los datos de ejemplo se pueden repetir", async () => {
  await db.exec(readFileSync("supabase/demo-mesas.sql", "utf8"));
  expect(await uno("select (select count(*)::int from cuentas) cuentas, (select count(*)::int from reservaciones where cliente_telefono = '6620000005') reservas")).toEqual({ cuentas: 1, reservas: 1 });
});

describe("quién puede qué", () => {
  it("cada mesa tiene un código distinto, imposible de adivinar por el número", async () => {
    const { rows } = await db.query<{ codigo: string }>("select codigo from mesa_codigos");
    expect(new Set(rows.map((r) => r.codigo)).size).toBe(rows.length);
    for (const { codigo } of rows) expect(codigo).toMatch(/^[0-9a-f]{20}$/);
  });
  it("mesas sigue siendo pública, sin el código", async () => {
    await db.exec("set role anon");
    const { rows } = await db.query<object>("select * from mesas");
    await db.exec("reset role");
    expect(Object.keys(rows[0]!).sort()).toEqual(["activa", "asientos", "id", "nombre", "numero", "reservable", "zona"]);
  });
  it.each(["mesa_codigos", "wifi_clientes", "cuentas", "comensales", "solicitudes", "cuenta_cobros", "mesero_mesas"])("el público no lee %s y una cuenta ajena no ve nada", async (tabla) => {
    await expect(db.exec(`set role anon; select * from ${tabla}`)).rejects.toThrow(/permission denied/);
    await db.exec(`reset role; set request.jwt.claim.sub = '${AJENO}'; set role authenticated`);
    expect((await db.query(`select * from ${tabla}`)).rows).toHaveLength(0);
    await db.exec("reset role");
  });
  it("solo el encargado ve los códigos", async () => {
    const ver = async (u: string) => {
      await db.exec(`set request.jwt.claim.sub = '${u}'; set role authenticated`);
      const { rows } = await db.query("select * from mesa_codigos");
      await db.exec("reset role");
      return rows.length;
    };
    expect(await ver(ENCARGADO)).toBeGreaterThan(0);
    expect(await ver(MESERO)).toBe(0);
    expect(await ver(COCINA)).toBe(0);
  });
  it("ningún rol del navegador puede escribir directo en cuentas, cobros o solicitudes", async () => {
    for (const sql of ["update cuentas set anticipo = 999", "insert into cuenta_cobros (importe) values (1)", "update solicitudes set importe = 1", "update pedidos set cuenta_id = null", "delete from comensales"]) {
      await db.exec(`set request.jwt.claim.sub = '${ENCARGADO}'; set role authenticated`);
      await expect(db.exec(sql), sql).rejects.toThrow(/permission denied/);
      await db.exec("reset role");
    }
  });
  it("las funciones del cliente son solo del servidor", async () => {
    const { rows } = await db.query<{ f: string; anon: boolean; aut: boolean; srv: boolean }>(`select p.proname f, has_function_privilege('anon', p.oid, 'execute') anon,
      has_function_privilege('authenticated', p.oid, 'execute') aut, has_function_privilege('service_role', p.oid, 'execute') srv
      from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'mesa\\_%'`);
    expect(rows).toHaveLength(8);
    for (const r of rows) expect(r).toMatchObject({ anon: false, aut: false, srv: true });
  });
  it("las internas no se pueden llamar desde ningún rol de la API", async () => {
    const { rows } = await db.query(`select p.proname, r from pg_proc p, unnest('{anon,authenticated,service_role}'::text[]) r
      where pronamespace = 'privado'::regnamespace and proname not in ('es_personal', 'es_encargado', 'es_foto') and has_function_privilege(r, p.oid, 'execute')`);
    expect(rows).toEqual([]);
  });
  it.each([["alguien ajeno", AJENO], ["cocina", COCINA], ["un mesero dado de baja", INACTIVO]])("%s no puede abrir, atender, cobrar ni cerrar", async (_, quien) => {
    const m = await mesa();
    const como = (f: string, ...a: unknown[]) => llamar("authenticated", quien, f, ...a);
    for (const { error } of [
      await como("abrir_mesa", m.id), await como("atender_solicitud", 1, "atendida"), await como("registrar_cobro", {}),
      await como("cerrar_cuenta", m.cuenta), await como("consultar_cuenta", m.cuenta), await como("cambiar_codigo_mesa", m.id),
    ]) expect(error).toMatch(/sin_permiso|solo_encargado/);
    expect((await llamar("anon", "", "abrir_mesa", m.id)).error).toMatch(/permission denied/);
  });
});

describe("abrir la mesa", () => {
  it("el cliente avisa una sola vez y la mesa cambia al abrirse", async () => {
    const m = await mesa({ abierta: false });
    expect((await estado(m.codigo)).fase).toBe("por_abrir");
    expect((await web("mesa_avisar", m.codigo, "abrir")).r).toEqual({ repetida: false });
    expect((await web("mesa_avisar", m.codigo, "abrir")).r).toEqual({ repetida: true });
    expect((await estado(m.codigo)).avisos).toEqual([{ tipo: "abrir", motivo: null, estado: "pendiente" }]);
    const { r } = await mesero<{ cuenta_id: string }>("abrir_mesa", m.id);
    expect((await mesero("abrir_mesa", m.id)).r).toMatchObject({ cuenta_id: r!.cuenta_id, repetida: true });
    expect(await estado(m.codigo)).toMatchObject({ fase: "abierta", comensales: [], avisos: [] });
    expect((await uno(`select abierta_por from cuentas where id = '${r!.cuenta_id}'`)).abierta_por).toBe(MESERO);
  });
  it("sin abrir no se puede entrar ni pedir", async () => {
    const m = await mesa({ abierta: false });
    expect((await web("mesa_unirse", m.codigo, crypto.randomUUID(), "Ana")).error).toBe("cuenta_cerrada");
    expect((await pedir(m.codigo, crypto.randomUUID(), [["camotes-asados", 1]])).error).toBe("cuenta_cerrada");
  });
  it("un código inventado, de una mesa inactiva o cambiado no sirve", async () => {
    const m = await mesa();
    expect((await web("mesa_estado", "5", null)).error).toBe("mesa_invalida");
    expect((await web("mesa_wifi", "0".repeat(20))).error).toBe("mesa_invalida");
    const nuevo = (await llamar<string>("authenticated", ENCARGADO, "cambiar_codigo_mesa", m.id)).r!;
    expect((await web("mesa_estado", m.codigo, null)).error).toBe("mesa_invalida");
    expect((await estado(nuevo)).fase).toBe("abierta");
    await db.exec(`update mesas set activa = false where id = ${m.id}`);
    expect((await web("mesa_estado", nuevo, null)).error).toBe("mesa_invalida");
  });
  it("el Wi-Fi se entrega con el código", async () =>
    expect((await web("mesa_wifi", (await mesa({ abierta: false })).codigo)).r).toEqual({ red: "Siete Sahuaros Clientes", clave: "mezquite2027" }));
  it("en Básico no funciona", async () => {
    const m = await mesa();
    await db.exec("update negocio set version = 'basico'");
    expect((await web("mesa_estado", m.codigo, null)).error).toBe("version_sin_mesas");
    await db.exec("update negocio set version = 'avanzado'");
  });
});

describe("la cuenta compartida", () => {
  it("dos celulares ven lo mismo; quien no se ha unido solo ve los nombres", async () => {
    const m = await mesa();
    const [ana, beto] = [await sentar(m.codigo, "Ana"), await sentar(m.codigo, "Beto")];
    await pedir(m.codigo, ana, [["t-bone-rebanado", 1]]);
    const [a, b] = [await estado(m.codigo, ana), await estado(m.codigo, beto)];
    expect(a.pedidos).toEqual(b.pedidos);
    expect(a.yo).not.toBe(b.yo);
    const extrano = await estado(m.codigo);
    expect(extrano.comensales!.map((c) => c.nombre)).toEqual(["Ana", "Beto"]);
    expect(extrano).not.toHaveProperty("pedidos");
    expect(extrano).not.toHaveProperty("total");
  });
  it("reintentar la entrada o un pedido no duplica", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    expect((await web("mesa_unirse", m.codigo, llave, "Ana")).r).toMatchObject({ repetido: true });
    const clave_cliente = crypto.randomUUID();
    const [a, b] = [await pedir(m.codigo, llave, [["camotes-asados", 1]], { clave_cliente }), await pedir(m.codigo, llave, [["camotes-asados", 1]], { clave_cliente })];
    expect(b.r).toEqual({ folio: a.r!.folio, repetido: true });
    expect(await estado(m.codigo, llave)).toMatchObject({ total: 85, comensales: [{ nombre: "Ana" }] });
    const otro = await sentar(m.codigo, "Beto");
    expect((await pedir(m.codigo, otro, [["camotes-asados", 1]], { clave_cliente })).error).toBe("datos_invalidos");
  });
  it("la llave de una mesa no sirve en otra", async () => {
    const [m, n] = [await mesa(), await mesa()];
    const ana = await sentar(m.codigo, "Ana");
    await sentar(n.codigo, "Zoe");
    expect(await estado(n.codigo, ana)).not.toHaveProperty("yo");
    expect((await pedir(n.codigo, ana, [["camotes-asados", 1]])).error).toBe("no_unido");
    expect((await pedirCuenta(n.codigo, ana, "todo")).error).toBe("no_unido");
    expect((await web("mesa_cancelar_cobro", n.codigo, ana)).error).toBe("no_unido");
    expect((await web("mesa_unirse", n.codigo, ana, "Ana")).error).toBe("datos_invalidos");
  });
  it("llega al tablero como un pedido normal, con su cuenta", async () => {
    const m = await mesa();
    const { r } = await pedir(m.codigo, await sentar(m.codigo, "Ana"), [["camotes-asados", 2, true]]);
    expect(await uno(`select estado, tipo_entrega, cliente_nombre, cuenta_id, pago, total::int from pedidos where folio = ${r!.folio}`)).toEqual(
      { estado: "recibido", tipo_entrega: "mesa", cliente_nombre: "Ana", cuenta_id: m.cuenta, pago: "al_recibir", total: 170 });
  });
  it("los precios, los agotados y la pausa los decide la base", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    expect((await pedir(m.codigo, llave, [["camotes-asados", 1]], { total_visto: 1 })).error).toBe("precio_cambio");
    expect((await pedir(m.codigo, llave, [["camotes-asados", 1]], { partidas: [{ platillo_id: ids["cebolla-curtida"], cantidad: 1 }] })).error).toBe("platillo_agotado");
    await db.exec("update negocio set acepta_pedidos = false");
    expect((await pedir(m.codigo, llave, [["camotes-asados", 1]])).error).toBe("pedidos_pausados");
    await db.exec("update negocio set acepta_pedidos = true");
  });
  it("con la cuenta abierta se puede pedir aunque ya haya cerrado la puerta", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    await db.exec("begin; update negocio set exigir_horario = true; delete from horarios");
    expect((await pedir(m.codigo, llave, [["camotes-asados", 1]])).error).toBeUndefined();
    await db.exec("rollback");
  });
  it("lo compartido se reparte y las partes suman exacto", async () => {
    const m = await mesa();
    const llaves = [];
    for (const n of ["Ana", "Beto", "Caro"]) llaves.push(await sentar(m.codigo, n));
    await pedir(m.codigo, llaves[0]!, [["t-bone-rebanado", 1], ["camotes-asados", 1, true]]);
    await pedir(m.codigo, llaves[1]!, [["jugo-de-naranja", 1]]);
    await db.exec(`update cuentas set anticipo = 100 where id = '${m.cuenta}'`);
    const vistas = await Promise.all(llaves.map((l) => estado(m.codigo, l)));
    const e = vistas[0]!;
    expect(e).toMatchObject({ total: 529, anticipo: 100, saldo: 429 });
    const suma = (n: number[]) => Math.round(n.reduce((a, b) => a + b, 0) * 100) / 100;
    const { comensales } = (await mesero<{ comensales: { consumo: number }[] }>("consultar_cuenta", m.cuenta)).r!;
    expect(suma(comensales.map((c) => c.consumo))).toBe(529);
    expect(suma(vistas.map((v) => v.mio))).toBe(429);
    expect(comensales[2]!.consumo).toBeCloseTo(28.33, 1);
    for (const v of vistas) expect(v.mio).toBeGreaterThan(0);
  });
  it("un pedido cancelado deja de cobrarse", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    await pedir(m.codigo, llave, [["t-bone-rebanado", 1]]);
    const { r } = await pedir(m.codigo, llave, [["camotes-asados", 1]]);
    await pedirCuenta(m.codigo, llave, "todo");
    await db.exec(`update pedidos set estado = 'cancelado' where folio = ${r!.folio}`);
    expect(await estado(m.codigo, llave)).toMatchObject({ total: 389, mio: 389, cobros: [{ importe: 389 }] });
  });
});

describe("reservación", () => {
  let n = 0;
  async function reserva(dias = 0, extra = "") {
    const tel = `66277${String(++n).padStart(5, "0")}`;
    const r = await uno(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago)
      values ('Reserva Prueba', '${tel}', 4, (now() at time zone 'America/Hermosillo')::date + ${dias}, '20:00', 'Terraza', 'x', gen_random_uuid(), '${extra || "confirmada"}', 400, 'simulado') returning folio`);
    return { folio: r.folio as number, ultimos: tel.slice(-4) };
  }
  const usar = async (codigo: string, llave: string, folio: number, tel: string) => (await web<{ error?: string; anticipo?: number; repetida?: boolean }>("mesa_usar_reservacion", codigo, llave, folio, tel)).r!;

  it("descuenta el anticipo una sola vez y no se puede repetir en otra mesa", async () => {
    const [m, otra] = [await mesa(), await mesa()];
    const [ana, zoe] = [await sentar(m.codigo, "Ana"), await sentar(otra.codigo, "Zoe")];
    await pedir(m.codigo, ana, [["t-bone-rebanado", 2]]);
    const r = await reserva();
    expect(await usar(m.codigo, ana, r.folio, r.ultimos)).toEqual({ anticipo: 400, repetida: false });
    expect(await usar(m.codigo, ana, r.folio, r.ultimos)).toEqual({ anticipo: 400, repetida: true });
    expect(await estado(m.codigo, ana)).toMatchObject({ total: 778, anticipo: 400, saldo: 378, reservacion: { folio: r.folio } });
    expect(await usar(otra.codigo, zoe, r.folio, r.ultimos)).toEqual({ error: "reservacion_usada" });
    await db.exec(`update reservaciones set estado = 'confirmada' where folio = ${r.folio}`);
    expect(await usar(otra.codigo, zoe, r.folio, r.ultimos)).toEqual({ error: "reservacion_usada" });
    const segunda = await reserva();
    expect(await usar(m.codigo, ana, segunda.folio, segunda.ultimos)).toEqual({ error: "cuenta_con_reservacion" });
  });
  it("rechaza la de otro día, la cancelada y el teléfono equivocado, y al quinto intento se detiene", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    const [manana, ayer, cancelada, buena] = [await reserva(1), await reserva(-1), await reserva(0, "cancelada"), await reserva()];
    expect(await usar(m.codigo, llave, cancelada.folio, cancelada.ultimos)).toEqual({ error: "reservacion_cancelada" });
    for (const [folio, tel] of [[manana.folio, manana.ultimos], [ayer.folio, ayer.ultimos], [buena.folio, "9999"], [buena.folio, ""], [999999, "0000"]] as const)
      expect(await usar(m.codigo, llave, folio, tel)).toEqual({ error: "reservacion_no_encontrada" });
    expect(await usar(m.codigo, llave, buena.folio, buena.ultimos)).toEqual({ error: "demasiados_intentos" });
  });
  it("si el anticipo es mayor que el consumo, no queda saldo negativo", async () => {
    const m = await mesa();
    const llave = await sentar(m.codigo, "Ana");
    await pedir(m.codigo, llave, [["camotes-asados", 1]]);
    const r = await reserva();
    await usar(m.codigo, llave, r.folio, r.ultimos);
    expect(await estado(m.codigo, llave)).toMatchObject({ total: 85, anticipo: 85, saldo: 0, mio: 0 });
    expect((await pedirCuenta(m.codigo, llave, "todo")).error).toBe("nada_por_pagar");
    expect((await mesero("cerrar_cuenta", m.cuenta)).error).toBeUndefined();
  });
});

describe("ayuda", () => {
  it("una solicitud por motivo, que el mesero atiende", async () => {
    const m = await mesa();
    expect((await web("mesa_avisar", m.codigo, "ayuda", "cubiertos")).r).toEqual({ repetida: false });
    expect((await web("mesa_avisar", m.codigo, "ayuda", "cubiertos")).r).toEqual({ repetida: true });
    expect((await web("mesa_avisar", m.codigo, "ayuda", "problema")).r).toEqual({ repetida: false });
    const { id } = await uno(`select id from solicitudes where mesa_id = ${m.id} and motivo = 'cubiertos'`);
    await mesero("atender_solicitud", id, "en_camino");
    expect((await estado(m.codigo)).avisos).toContainEqual({ tipo: "ayuda", motivo: "cubiertos", estado: "en_camino" });
    await mesero("atender_solicitud", id, "atendida");
    expect((await mesero("atender_solicitud", id, "en_camino")).r).toMatchObject({ estado: "atendida", repetida: true });
    expect((await estado(m.codigo)).avisos).toHaveLength(1);
    expect((await web("mesa_avisar", m.codigo, "ayuda", "cubiertos")).r).toEqual({ repetida: false });
  });
  it("frena a quien insiste sin parar y rechaza motivos inventados", async () => {
    const m = await mesa();
    for (let i = 0; i < 10; i++) {
      expect((await web("mesa_avisar", m.codigo, "ayuda", "atencion")).r).toEqual({ repetida: false });
      await db.exec(`update solicitudes set estado = 'atendida' where mesa_id = ${m.id}`);
    }
    expect((await web("mesa_avisar", m.codigo, "ayuda", "atencion")).error).toBe("demasiadas_solicitudes");
    expect((await web("mesa_avisar", m.codigo, "ayuda", "otro")).error).toMatch(/motivo|demasiadas/);
    expect((await web("mesa_avisar", m.codigo, "cobro", null)).error).toBe("datos_invalidos");
  });
});

describe("pagar y cerrar", () => {
  async function pareja() {
    const m = await mesa();
    const [ana, beto] = [await sentar(m.codigo, "Ana"), await sentar(m.codigo, "Beto")];
    await pedir(m.codigo, ana, [["t-bone-rebanado", 1]]);
    await pedir(m.codigo, beto, [["jugo-de-naranja", 1]]);
    return { ...m, ana, beto };
  }
  const solicitud = async (m: { id: number }) => (await uno(`select id, importe::float from solicitudes where mesa_id = ${m.id} and tipo = 'cobro' and estado in ('pendiente', 'en_camino') order by id`)) as { id: number; importe: number };

  it("cada quien paga lo suyo; la cuenta se cierra solo en cero", async () => {
    const m = await pareja();
    expect((await pedirCuenta(m.codigo, m.ana, "mio", null, "efectivo", 100)).error).toBe("paga_con_insuficiente");
    expect((await pedirCuenta(m.codigo, m.ana, "mio", null, "efectivo", 500)).r).toEqual({ importe: 389, repetida: false });
    expect((await pedirCuenta(m.codigo, m.ana, "todo")).r).toEqual({ importe: 389, repetida: true });
    expect((await pedirCuenta(m.codigo, m.beto, "todo")).r).toEqual({ importe: 55, repetida: false });
    const s = await solicitud(m);
    const clave = crypto.randomUUID();
    expect((await cobrar(m.cuenta, 389, { solicitud_id: s.id, clave, forma_pago: "efectivo" })).r).toMatchObject({ saldo: 55, repetido: false });
    expect((await cobrar(m.cuenta, 389, { solicitud_id: s.id, clave, forma_pago: "efectivo" })).r).toMatchObject({ saldo: 55, repetido: true });
    expect((await cobrar(m.cuenta, 1, { solicitud_id: s.id })).error).toBe("solicitud_cerrada");
    expect(await estado(m.codigo, m.ana)).toMatchObject({ cobrado: 389, saldo: 55, mio: 0 });
    expect((await mesero("cerrar_cuenta", m.cuenta)).error).toBe("saldo_pendiente");
    expect((await cobrar(m.cuenta, 56)).error).toBe("excede_saldo");
    expect((await cobrar(m.cuenta, 55, { solicitud_id: (await solicitud(m)).id })).r).toMatchObject({ saldo: 0 });
    expect((await mesero("cerrar_cuenta", m.cuenta)).r).toEqual({ repetida: false });
    expect((await mesero("cerrar_cuenta", m.cuenta)).r).toEqual({ repetida: true });
    expect(await estado(m.codigo, m.ana)).toMatchObject({ fase: "cerrada", nombre: "Ana", total: 444 });
  });
  it("dos personas no pueden pedir pagar lo mismo", async () => {
    const m = await pareja();
    await pedirCuenta(m.codigo, m.ana, "todo");
    expect((await pedirCuenta(m.codigo, m.beto, "mio")).error).toBe("cobro_ya_pedido");
    expect((await web("mesa_cancelar_cobro", m.codigo, m.ana)).error).toBeUndefined();
    expect((await pedirCuenta(m.codigo, m.beto, "mio")).r).toMatchObject({ importe: 55 });
    await mesero("atender_solicitud", (await solicitud(m)).id, "en_camino");
    expect((await web("mesa_cancelar_cobro", m.codigo, m.beto)).error).toBe("mesero_en_camino");
  });
  it("en partes iguales, la última ajusta los centavos", async () => {
    const m = await pareja();
    const caro = await sentar(m.codigo, "Caro");
    await pedir(m.codigo, caro, [["camotes-asados", 1]]);
    // 529 entre 3
    expect((await pedirCuenta(m.codigo, m.ana, "iguales", 3)).r!.importe).toBe(176.34);
    expect((await pedirCuenta(m.codigo, m.beto, "iguales", 3)).r!.importe).toBe(176.34);
    expect((await pedirCuenta(m.codigo, caro, "iguales", 3)).r!.importe).toBe(176.32);
    for (const p of [null, 1, 31]) expect((await pedirCuenta(m.codigo, m.ana, "iguales", p)).error).toBe("datos_invalidos");
  });
  it("si piden algo más, el importe pendiente se actualiza, también después de un cobro", async () => {
    const m = await pareja();
    await pedirCuenta(m.codigo, m.ana, "todo", null, "efectivo", 500);
    await pedir(m.codigo, m.beto, [["camotes-asados", 1]]);
    expect((await estado(m.codigo, m.ana)).cobros).toMatchObject([{ importe: 529, paga_con: null }]);
    await cobrar(m.cuenta, 100);
    expect((await estado(m.codigo, m.ana)).cobros).toMatchObject([{ importe: 429 }]);
    expect((await pedir(m.codigo, m.beto, [["camotes-asados", 1]])).error).toBeUndefined();
    expect(await estado(m.codigo, m.ana)).toMatchObject({ saldo: 514, cobros: [{ importe: 514 }] });
  });
  it("una cuenta cerrada no acepta nada, y la siguiente empieza limpia", async () => {
    const m = await pareja();
    expect((await mesero("cerrar_cuenta", m.cuenta, true)).error).toBe("solo_encargado");
    expect((await llamar("authenticated", ENCARGADO, "cerrar_cuenta", m.cuenta, true)).error).toBeUndefined();
    expect((await uno(`select saldo_al_cerrar::int s from cuentas where id = '${m.cuenta}'`)).s).toBe(444);
    expect((await pedir(m.codigo, m.ana, [["camotes-asados", 1]])).error).toBe("cuenta_cerrada");
    expect((await pedirCuenta(m.codigo, m.ana, "todo")).error).toBe("cuenta_cerrada");
    expect((await cobrar(m.cuenta, 10)).error).toBe("cuenta_cerrada");
    await mesero("abrir_mesa", m.id);
    expect((await pedir(m.codigo, m.ana, [["camotes-asados", 1]])).error).toBe("no_unido");
    expect(await estado(m.codigo)).toMatchObject({ fase: "abierta", comensales: [] });
  });
  it("cobrar y abrir se resuelven haciéndolo, no marcándolos", async () => {
    const m = await pareja();
    await pedirCuenta(m.codigo, m.ana, "todo");
    expect((await mesero("atender_solicitud", (await solicitud(m)).id, "atendida")).error).toBe("solicitud_sin_resolver");
  });
  it("el mesero ve lo que toca a cada quien", async () => {
    const m = await pareja();
    expect((await mesero("consultar_cuenta", m.cuenta)).r).toMatchObject({ total: 444, saldo: 444, comensales: [{ nombre: "Ana", neto: 389 }, { nombre: "Beto", neto: 55 }] });
  });
});

describe("la pantalla del mesero", () => {
  const jefe = <T = Record<string, unknown>>(funcion: string, ...args: unknown[]) => llamar<T>("authenticated", ENCARGADO, funcion, ...args);
  type Vista = {
    yo: { nombre: string; encargado: boolean }; equipo: { id: string; mesas: number[] }[];
    mesas: { id: number; mia: boolean; asignada: boolean; cuenta: null | { id: string; saldo: number; comensales: { id: string; nombre: string; debe: number }[]; pedidos: { id: string; estado: string; comensal: string | null }[]; cobros: { id: string; importe: number }[] } }[];
    avisos: { id: number; mesa_id: number; tipo: string; estado: string; quien: string | null; atiende: string | null; atiendo_yo: boolean; importe: number | null }[];
  };
  const vista = async () => (await mesero<Vista>("mesero_estado")).r!;
  const laMesa = async (id: number) => (await vista()).mesas.find((m) => m.id === id)!;
  async function conAna() {
    const m = await mesa();
    const ana = await sentar(m.codigo, "Ana");
    await pedir(m.codigo, ana, [["t-bone-rebanado", 1]]);
    return { ...m, ana };
  }
  const agregar = (cuenta: string, extra: object = {}) => mesero<{ folio: number; repetido: boolean }>("mesero_pedir", cuenta, {
    clave_cliente: crypto.randomUUID(), total_visto: 55, partidas: [{ platillo_id: ids["jugo-de-naranja"], cantidad: 1 }], ...extra });

  it.each([["alguien ajeno", AJENO], ["cocina", COCINA], ["un mesero dado de baja", INACTIVO]])("%s no la ve ni la usa", async (_, quien) => {
    const m = await conAna();
    const como = (f: string, ...a: unknown[]) => llamar("authenticated", quien, f, ...a);
    for (const { error } of [
      await como("mesero_estado"), await como("mesero_pedir", m.cuenta, {}), await como("cambiar_mesa", m.cuenta, 1),
      await como("entregar_pedido", crypto.randomUUID()), await como("anular_cobro", crypto.randomUUID()), await como("asignar_mesa", MESERO, m.id, true),
    ]) expect(error).toMatch(/sin_permiso|solo_encargado/);
    for (const rol of ["anon", "service_role"]) expect((await llamar(rol, "", "mesero_estado")).error).toMatch(/permission denied/);
  });
  it("muestra mesas, cuentas y avisos, y quién va en camino", async () => {
    const m = await conAna();
    await web("mesa_avisar", m.codigo, "ayuda", "cubiertos", m.ana);
    await pedirCuenta(m.codigo, m.ana, "todo");
    expect(await laMesa(m.id)).toMatchObject({ mia: false, asignada: false, cuenta: { saldo: 389, comensales: [{ nombre: "Ana", debe: 389 }], pedidos: [{ estado: "recibido" }] } });
    const mios = async () => (await vista()).avisos.filter((a) => a.mesa_id === m.id);
    expect(await mios()).toMatchObject([{ tipo: "ayuda", quien: "Ana", atiende: null }, { tipo: "cobro", importe: 389 }]);
    await mesero("atender_solicitud", (await mios())[0]!.id, "en_camino");
    expect((await mios())[0]).toMatchObject({ estado: "en_camino", atiende: "M", atiendo_yo: true });
    expect((await vista()).equipo).toEqual([]);
  });
  it("solo el encargado asigna mesas y anula cobros", async () => {
    const m = await conAna();
    expect((await mesero("asignar_mesa", MESERO, m.id, true)).error).toBe("solo_encargado");
    expect((await jefe("asignar_mesa", COCINA, m.id, true)).error).toBe("datos_invalidos");
    await jefe("asignar_mesa", MESERO, m.id, true);
    expect((await jefe("asignar_mesa", MESERO, m.id, true)).error).toBeUndefined();
    expect(await laMesa(m.id)).toMatchObject({ mia: true, asignada: true });
    expect((await jefe<Vista>("mesero_estado")).r!.equipo.find((p) => p.id === MESERO)!.mesas).toEqual([m.id]);
    await jefe("asignar_mesa", MESERO, m.id, false);
    expect(await laMesa(m.id)).toMatchObject({ mia: false });

    await cobrar(m.cuenta, 389);
    const cobro = (await laMesa(m.id)).cuenta!.cobros[0]!;
    expect((await mesero("anular_cobro", cobro.id)).error).toBe("solo_encargado");
    expect((await jefe("anular_cobro", cobro.id)).r).toEqual({ repetido: false });
    expect((await jefe("anular_cobro", cobro.id)).r).toEqual({ repetido: true });
    expect((await laMesa(m.id)).cuenta).toMatchObject({ saldo: 389, cobros: [], comensales: [{ debe: 389 }] });
    expect((await uno(`select count(*)::int n from cuenta_cobros where cuenta_id = '${m.cuenta}'`)).n).toBe(1);
  });
  it("agrega platillos para alguien o para toda la mesa, sin duplicar al reintentar", async () => {
    const m = await conAna();
    const ana = (await laMesa(m.id)).cuenta!.comensales[0]!.id;
    const clave = crypto.randomUUID();
    const primero = (await agregar(m.cuenta, { comensal_id: ana, clave_cliente: clave })).r!;
    expect((await agregar(m.cuenta, { comensal_id: ana, clave_cliente: clave })).r).toEqual({ folio: primero.folio, repetido: true });
    await agregar(m.cuenta);
    expect((await laMesa(m.id)).cuenta).toMatchObject({ saldo: 499, comensales: [{ debe: 499 }], pedidos: [{}, { comensal: ana }, { comensal: null }] });
    const otra = await conAna();
    expect((await agregar(otra.cuenta, { comensal_id: ana })).error).toBe("datos_invalidos");
    expect((await agregar(otra.cuenta, { clave_cliente: clave })).error).toBe("datos_invalidos");
    expect((await agregar(m.cuenta, { total_visto: 1 })).error).toBe("precio_cambio");
  });
  it("marca lo servido, pero no revive un pedido cancelado", async () => {
    const m = await conAna();
    const { id } = (await laMesa(m.id)).cuenta!.pedidos[0]!;
    await mesero("entregar_pedido", id);
    expect((await estado(m.codigo, m.ana)).pedidos[0]!.estado).toBe("entregado");
    await db.exec(`update pedidos set estado = 'cancelado' where id = '${id}'`);
    expect((await mesero("entregar_pedido", id)).r).toEqual({ repetido: true });
  });
  it("al cambiar de mesa, los celulares siguen en su cuenta y el código viejo no abre nada a nadie más", async () => {
    const [m, nueva, ocupada] = [await conAna(), await mesa({ abierta: false }), await mesa()];
    await web("mesa_avisar", m.codigo, "ayuda", "cubiertos", m.ana);
    await web("mesa_avisar", nueva.codigo, "ayuda", "cubiertos");
    expect((await mesero("cambiar_mesa", m.cuenta, ocupada.id)).error).toBe("mesa_ocupada");
    expect((await mesero("cambiar_mesa", m.cuenta, nueva.id)).r).toEqual({ repetida: false });
    const { numero: n } = await uno(`select numero from mesas where id = ${nueva.id}`);
    expect(await estado(m.codigo, m.ana)).toMatchObject({ fase: "abierta", mesa: n, saldo: 389, avisos: [{ motivo: "cubiertos" }] });
    expect((await pedir(m.codigo, m.ana, [["camotes-asados", 1]])).error).toBeUndefined();
    expect((await uno(`select count(*)::int c from pedidos where cuenta_id = '${m.cuenta}' and mesa_id = ${nueva.id}`)).c).toBe(2);
    expect(await estado(m.codigo)).toMatchObject({ fase: "por_abrir" });
    expect((await estado(m.codigo, crypto.randomUUID())).fase).toBe("por_abrir");
    // La mesa vieja se puede volver a usar sin mezclarse.
    await mesero("abrir_mesa", m.id);
    const beto = await sentar(m.codigo, "Beto");
    expect(await estado(m.codigo, beto)).toMatchObject({ total: 0, comensales: [{ nombre: "Beto" }] });
    expect(await estado(m.codigo, m.ana)).toMatchObject({ total: 474 });
    await cobrar(m.cuenta, 474);
    await mesero("cerrar_cuenta", m.cuenta);
    expect((await estado(m.codigo, m.ana)).fase).toBe("cerrada");
  });
  it("si ya pagaron todo y piden otra cosa, cada quien debe solo lo nuevo", async () => {
    const m = await conAna();
    const beto = await sentar(m.codigo, "Beto");
    await pedir(m.codigo, beto, [["jugo-de-naranja", 1]]);
    await pedirCuenta(m.codigo, m.ana, "todo");
    await cobrar(m.cuenta, 444, { solicitud_id: (await uno(`select id from solicitudes where cuenta_id = '${m.cuenta}'`)).id });
    await pedir(m.codigo, beto, [["camotes-asados", 1]]);
    await pedir(m.codigo, m.ana, [["jugo-de-naranja", 1]]);
    expect(await estado(m.codigo, beto)).toMatchObject({ total: 584, cobrado: 444, saldo: 140, mio: 85, repartir: 140 });
    expect(await estado(m.codigo, m.ana)).toMatchObject({ mio: 55 });
    expect((await pedirCuenta(m.codigo, beto, "iguales", 2)).r!.importe).toBe(70);
  });
  it("cobrar a una persona descuenta lo suyo, no lo de los demás", async () => {
    const m = await conAna();
    const beto = await sentar(m.codigo, "Beto");
    await pedir(m.codigo, beto, [["jugo-de-naranja", 1]]);
    const ana = (await laMesa(m.id)).cuenta!.comensales[0]!.id;
    await cobrar(m.cuenta, 389, { comensal_id: ana });
    expect((await laMesa(m.id)).cuenta!.comensales).toMatchObject([{ debe: 0 }, { debe: 55 }]);
    expect((await cobrar(m.cuenta, 5, { comensal_id: crypto.randomUUID() })).error).toBe("datos_invalidos");
  });
});
