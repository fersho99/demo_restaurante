import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const quienes = { encargado: "11111111-1111-4111-8111-111111111111", cocina: "22222222-2222-4222-8222-222222222222", mesero: "44444444-4444-4444-8444-444444444444", inactivo: "55555555-5555-4555-8555-555555555555", ajeno: "33333333-3333-4333-8333-333333333333" };
type Quien = keyof typeof quienes;
type Pedido = { id: string; folio: number; estado: string; mesa: number | null; nombre: string | null; con_mesero: boolean; minutos: number; atienden: string[]; contacto: object | null; partidas: { id: number; nombre: string; compartida: boolean; hecha: boolean }[] };
type Estado = { yo: object; pedidos: Pedido[]; platillos: { id: string; nombre: string; disponible: boolean }[] };

let db: PGlite;
let tBone: string;
const uno = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0]!;
async function como<T>(quien: Quien, sql: string): Promise<{ error?: string; filas: T[]; cambios?: number }> {
  await db.exec(`set request.jwt.claim.sub = '${quienes[quien]}'; set role authenticated`);
  try {
    const r = await db.query<T>(sql);
    return { filas: r.rows, cambios: r.affectedRows };
  } catch (e) {
    return { error: (e as Error).message, filas: [] };
  } finally {
    await db.exec("reset role");
  }
}
const ver = async (quien: Quien = "cocina") => (await como<{ r: Estado }>(quien, "select cocina_estado() r")).filas[0]!.r;
const avanzar = (id: string, de: string, a: string, quien: Quien = "cocina") => como<{ r: { repetido: boolean } }>(quien, `select cocina_avanzar('${id}', '${de}', '${a}') r`);
const estadoDe = async (id: string) => (await uno(`select estado from pedidos where id = '${id}'`)).estado;

async function paraLlevar() {
  const datos = { clave_cliente: crypto.randomUUID(), nombre: "Ana Prueba", telefono: `662${Math.floor(1e6 + Math.random() * 8e6)}`, tipo_entrega: "recoger", acepta_aviso: true, pago: "simulado", partidas: [{ platillo_id: tBone, cantidad: 2, notas: "Término medio" }], total_visto: 778 };
  await db.exec("set role service_role");
  try {
    return (await db.query<{ r: { id: string } }>("select crear_pedido($1) r", [JSON.stringify(datos)])).rows[0]!.r.id;
  } finally {
    await db.exec("reset role");
  }
}
let numero = 200;
async function deMesa() {
  const { id: mesa } = await uno(`insert into mesas (numero) values (${++numero}) returning id`);
  const cuenta = (await como<{ r: { cuenta_id: string } }>("mesero", `select abrir_mesa(${mesa}) r`)).filas[0]!.r.cuenta_id;
  const datos = JSON.stringify({ clave_cliente: crypto.randomUUID(), comensal_id: null, total_visto: 389, partidas: [{ platillo_id: tBone, cantidad: 1, notas: "" }] });
  const { error } = await como("mesero", `select mesero_pedir('${cuenta}', '${datos}')`);
  expect(error).toBeUndefined();
  return { mesa: mesa as number, numero, cuenta, id: (await uno(`select id from pedidos where cuenta_id = '${cuenta}'`)).id as string };
}

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`insert into auth.users values ${Object.values(quienes).map((u) => `('${u}')`).join()};
    insert into personal (usuario_id, nombre, rol, activo) values ('${quienes.encargado}', 'Elena', 'encargado', true), ('${quienes.cocina}', 'Raúl', 'cocina', true),
      ('${quienes.mesero}', 'Luis', 'mesero', true), ('${quienes.inactivo}', 'I', 'cocina', false)`);
  tBone = (await uno("select id from platillos where slug = 't-bone-rebanado'")).id as string;
});

describe("quién entra", () => {
  it.each(["mesero", "inactivo", "ajeno"] as const)("%s no puede usar ninguna función de cocina", async (q) => {
    const id = await paraLlevar();
    for (const f of ["cocina_estado()", `cocina_avanzar('${id}', 'recibido', 'en_cocina')`, "cocina_tachar(1, true)", `cocina_disponible('${tBone}', false)`]) {
      expect((await como(q, `select ${f}`)).error, f).toBe("sin_permiso");
    }
  });
  it("el público tampoco", async () => {
    for (const rol of ["anon", "service_role"]) {
      await db.exec(`set role ${rol}`);
      await expect(db.exec("select cocina_estado()")).rejects.toThrow(/permission denied/);
      await db.exec("reset role");
    }
  });
  it("cocina no recibe precios, teléfonos ni direcciones; el encargado sí", async () => {
    const id = await paraLlevar();
    const e = await ver();
    expect(e.pedidos.find((p) => p.id === id)!.contacto).toBeNull();
    expect(JSON.stringify(e)).not.toMatch(/precio|importe|telefono|direccion|total|662\d{7}/);
    expect((await ver("encargado")).pedidos.find((p) => p.id === id)!.contacto).toMatchObject({ total: 778, pago: "simulado" });
  });
});

describe("pedidos", () => {
  it("van del más antiguo al más nuevo", async () => {
    const [a, b] = [await paraLlevar(), await paraLlevar()];
    await db.exec(`update pedidos set creado_en = now() - interval '20 minutes' where id = '${b}'`);
    const { pedidos } = await ver();
    expect(pedidos.findIndex((p) => p.id === b)).toBeLessThan(pedidos.findIndex((p) => p.id === a));
    expect(pedidos.find((p) => p.id === b)!.minutos).toBe(20);
  });
  it("para llevar: empezar, listo, entregado, y cada paso se puede deshacer", async () => {
    const id = await paraLlevar();
    for (const [de, a] of [["recibido", "en_cocina"], ["en_cocina", "recibido"], ["recibido", "en_cocina"], ["en_cocina", "listo"], ["listo", "en_cocina"], ["en_cocina", "listo"], ["listo", "entregado"], ["entregado", "listo"], ["listo", "entregado"]] as const) {
      expect((await avanzar(id, de, a)).error, `${de} a ${a}`).toBeUndefined();
      expect(await estadoDe(id)).toBe(a);
    }
    expect((await ver()).pedidos.some((p) => p.id === id)).toBe(false);
    expect((await uno(`select cambiado_por from pedido_eventos where pedido_id = '${id}' order by id desc limit 1`)).cambiado_por).toBe(quienes.cocina);
  });
  it("dos tabletas a la vez no lo mueven dos veces", async () => {
    const id = await paraLlevar();
    await avanzar(id, "recibido", "en_cocina");
    expect((await avanzar(id, "recibido", "en_cocina")).filas[0]!.r.repetido).toBe(true);
    await avanzar(id, "en_cocina", "listo");
    expect((await avanzar(id, "recibido", "en_cocina")).error).toBe("pedido_cambio");
    expect((await avanzar(id, "listo", "recibido")).error).toBe("datos_invalidos");
    expect(await estadoDe(id)).toBe("listo");
  });
  it("lo de una mesa lo entrega el mesero, no cocina", async () => {
    const m = await deMesa();
    await db.exec(`insert into mesero_mesas (usuario_id, mesa_id) values ('${quienes.mesero}', ${m.mesa})`);
    expect((await ver()).pedidos.find((p) => p.id === m.id)).toMatchObject({ mesa: m.numero, nombre: null, con_mesero: true, atienden: ["Luis"], partidas: [{ compartida: true, hecha: false }] });
    await avanzar(m.id, "recibido", "en_cocina");
    await avanzar(m.id, "en_cocina", "listo");
    expect((await avanzar(m.id, "listo", "entregado")).error).toBe("lo_lleva_mesero");
    expect((await como("mesero", `select entregar_pedido('${m.id}')`)).error).toBeUndefined();
    expect((await ver()).pedidos.some((p) => p.id === m.id)).toBe(false);
  });
  it("solo el encargado cancela, por cualquier camino, y baja la cuenta", async () => {
    const m = await deMesa();
    for (const q of ["cocina", "mesero"] as const) {
      expect((await como(q, `update pedidos set estado = 'cancelado' where id = '${m.id}'`)).error).toMatch(/row-level security/);
    }
    expect((await avanzar(m.id, "recibido", "cancelado")).error).toBe("solo_encargado");
    expect((await avanzar(m.id, "recibido", "cancelado", "encargado")).error).toBeUndefined();
    expect(Number((await uno(`select saldo from privado.totales('${m.cuenta}')`)).saldo)).toBe(0);
    expect((await como("cocina", `update pedidos set estado = 'recibido' where id = '${m.id}'`)).cambios).toBe(0);
    expect((await avanzar(m.id, "cancelado", "recibido", "encargado")).error).toBe("datos_invalidos");
  });
  it("no cancela algo de una cuenta que ya se cerró", async () => {
    const m = await deMesa();
    expect((await como("encargado", `select cerrar_cuenta('${m.cuenta}', true)`)).error).toBeUndefined();
    expect((await avanzar(m.id, "recibido", "cancelado", "encargado")).error).toBe("cuenta_cerrada");
  });
  it("lo de otro turno no aparece", async () => {
    const id = await paraLlevar();
    await db.exec(`update pedidos set creado_en = now() - interval '19 hours' where id = '${id}'`);
    expect((await ver()).pedidos.some((p) => p.id === id)).toBe(false);
  });
});

it("tachar solo cuenta mientras se prepara", async () => {
  const id = await paraLlevar();
  const partida = async () => (await ver()).pedidos.find((p) => p.id === id)!.partidas[0]!;
  const n = (await partida()).id;
  await como("cocina", `select cocina_tachar(${n}, true)`);
  expect((await partida()).hecha).toBe(false);
  await avanzar(id, "recibido", "en_cocina");
  await como("cocina", `select cocina_tachar(${n}, true)`);
  expect((await partida()).hecha).toBe(true);
  expect(await estadoDe(id)).toBe("en_cocina");
});

it("cocina marca agotado y ya no se puede pedir, pero no toca nada más del menú", async () => {
  expect((await como("cocina", `select cocina_disponible('${tBone}', false)`)).error).toBeUndefined();
  expect((await ver()).platillos.find((p) => p.id === tBone)!.disponible).toBe(false);
  await expect(paraLlevar()).rejects.toThrow("platillo_agotado");
  await como("cocina", `select cocina_disponible('${tBone}', true)`);
  await paraLlevar();
  expect((await como("cocina", `update platillos set precio = 1 where id = '${tBone}'`)).cambios).toBe(0);
  expect((await como("cocina", `select cocina_disponible(gen_random_uuid(), true)`)).error).toBe("platillo_no_existe");
});
