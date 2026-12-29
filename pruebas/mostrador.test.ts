import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const roles = ["encargado", "cocina", "mesero", "mostrador", "recepcion", "caja", "dueno"] as const;
type Quien = (typeof roles)[number] | "ajeno";
const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const quienes = Object.fromEntries([...roles, "ajeno"].map((r, i) => [r, id(i + 1)])) as Record<Quien, string>;

type Reserva = { id: string; folio: number; estado: string; personas: number; mesa: number | null; espera: number | null; origen: string; anticipo: number };
type Cuenta = { id: string; mesa: number; mesero: string | null; saldo: number; total: number };
type Estado = {
  yo: { nombre: string; encargado: boolean };
  recepcion: { hoy: string; cupo: number | null; reservas: Reserva[]; lista: { id: string; nombre: string }[]; mesas: { id: number; numero: number; ocupada: boolean; apartada: string | null }[] } | null;
  caja: { cuentas: Cuenta[]; pedidos: { id: string; folio: number; pago: string; total: number; estado: string }[]; turno: { id: string; fondo: number; efectivo: number; tarjeta: number; cobros: { id: string; anulado: boolean }[] } | null; ultimo: { dif_efectivo: number; dif_tarjeta: number } | null } | null;
};
type Rango = { venta: number; antes: number | null; cuentas: number; efectivo: number; tarjeta: number; meseros: { nombre: string | null; venta: number; cuentas: number; segundos: number | null }[]; llevar: { venta: number; cuentas: number }; cocina: { pedidos: number; minutos: number; lentos: number }; cancelados: { n: number }; anulados: { n: number; importe: number }; por_dia: { mesas: number; llevar: number }[]; horas: { venta: number }[] };

let db: PGlite;
let tBone: string;
let numero = 300;
const uno = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0]!;
async function como<T>(quien: Quien, sql: string, valores: unknown[] = []): Promise<{ error?: string; detalle?: string; filas: T[] }> {
  await db.exec(`set request.jwt.claim.sub = '${quienes[quien]}'; set role authenticated`);
  try {
    return { filas: (await db.query<T>(sql, valores)).rows };
  } catch (e) {
    return { error: (e as Error).message, detalle: (e as { detail?: string }).detail, filas: [] };
  } finally {
    await db.exec("reset role");
  }
}
const ver = async (quien: Quien = "mostrador") => (await como<{ r: Estado }>(quien, "select mostrador_estado() r")).filas[0]!.r;
const panel = async () => (await como<{ r: { rangos: Rango[]; ahora: Record<string, unknown> } }>("dueno", "select panel_estado() r")).filas[0]!.r;
const mesa = async () => (await uno(`insert into mesas (numero) values (${++numero}) returning id`)).id as number;
/** Una fecha y hora con lugar de sobra: cada prueba usa la suya. */
const dia = (n: number) => `(now() at time zone 'America/Hermosillo')::date + ${n}`;
const fecha = async (n: number) => (await uno(`select (${dia(n)})::text f`)).f as string;
const anotar = async (datos: object, quien: Quien = "mostrador") =>
  como(quien, "select recepcion_anotar($1)", [JSON.stringify({ clave: crypto.randomUUID(), nombre: "Rosa Prueba", telefono: "6621112233", personas: 4, fecha: await fecha(10), hora: "14:00", zona: "Terraza", ...datos })]);
/** Una reservación de hoy, guardada directo para no depender de la hora a la que corren las pruebas. */
const deHoy = async (hora = "00:00", extra: { anticipo?: number; estado?: string } = {}) =>
  (await uno(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago)
    values ('Julián Prueba', '6625556677', 4, ${dia(0)}, '${hora}', 'Terraza', 'x', gen_random_uuid(), '${extra.estado ?? "confirmada"}', ${extra.anticipo ?? 0}, ${extra.anticipo ? "'simulado'" : "null"}) returning id`)).id as string;
async function pedidoParaLlevar(pago = "al_recibir") {
  return (await uno(`insert into pedidos (tipo_entrega, cliente_nombre, cliente_telefono, subtotal, aviso_version, clave_cliente, pago) values ('recoger', 'Omar Prueba', '6623334455', 250, 'x', gen_random_uuid(), '${pago}') returning id`)).id as string;
}
async function conConsumo(quien: Quien = "mesero") {
  const m = await mesa();
  const cuenta = (await como<{ r: { cuenta_id: string } }>(quien, `select abrir_mesa(${m}) r`)).filas[0]!.r.cuenta_id;
  await como("mesero", "select mesero_pedir($1, $2)", [cuenta, JSON.stringify({ clave_cliente: crypto.randomUUID(), comensal_id: null, total_visto: 389, partidas: [{ platillo_id: tBone, cantidad: 1, notas: "" }] })]);
  return { mesa: m, cuenta };
}
const cobrar = (cuenta: string, importe: number, forma = "efectivo", quien: Quien = "caja") =>
  como(quien, "select caja_cobrar_cuenta($1)", [JSON.stringify({ clave: crypto.randomUUID(), cuenta_id: cuenta, importe, forma_pago: forma, solicitud_id: null, comensal_id: null })]);

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`insert into auth.users values ${Object.values(quienes).map((u) => `('${u}')`).join()};
    insert into personal (usuario_id, nombre, rol) values ${roles.map((r) => `('${quienes[r]}', '${r}', '${r}')`).join()}`);
  tBone = (await uno("select id from platillos where slug = 't-bone-rebanado'")).id as string;
});

describe("quién entra", () => {
  it("cada quien ve solo su parte", async () => {
    for (const q of ["mostrador", "encargado", "dueno"] as const) expect(await ver(q), q).toMatchObject({ recepcion: {}, caja: {} });
    expect(await ver("recepcion")).toMatchObject({ caja: null, yo: { encargado: false } });
    expect(await ver("caja")).toMatchObject({ recepcion: null });
    expect(JSON.stringify(await ver("caja"))).not.toContain("6620000005");
    for (const q of ["mesero", "cocina", "ajeno"] as const) expect((await como(q, "select mostrador_estado()")).error).toBe("sin_permiso");
  });
  it("recepción no toca dinero, caja no toca reservaciones y al panel solo entran dueño y gerente", async () => {
    const n = crypto.randomUUID();
    for (const f of [`caja_cobrar_cuenta('{}')`, `caja_cerrar_cuenta('${n}')`, `caja_cobrar_pedido('${n}', 'efectivo', '${n}', 1)`, `caja_entregar('${n}')`, "caja_abrir(0)", `caja_corte('${n}', 0, 0, '')`])
      for (const q of ["recepcion", "mesero", "cocina", "ajeno"] as const) expect((await como(q, `select ${f}`)).error, `${q} ${f}`).toBe("sin_permiso");
    for (const f of [`recepcion_mover('${n}', 'pendiente', 'confirmada')`, "recepcion_anotar('{}')", `recepcion_dar_mesa('${n}', 1)`, `recepcion_llego('${n}', 1)`, "recepcion_esperar('{}')", `recepcion_sentar('${n}', 1)`])
      for (const q of ["caja", "mesero", "cocina", "ajeno"] as const) expect((await como(q, `select ${f}`)).error, `${q} ${f}`).toBe("sin_permiso");
    for (const q of ["mostrador", "caja", "ajeno"] as const) expect((await como(q, "select panel_estado()")).error).toBe("sin_permiso");
  });
  it("el público no llega a nada, ni el personal directo a las tablas nuevas", async () => {
    for (const f of ["mostrador_estado()", "panel_estado()", "horas_reserva(current_date)"]) {
      await db.exec("set role anon");
      await expect(db.exec(`select ${f}`)).rejects.toThrow(/permission denied/);
      await db.exec("reset role");
    }
    for (const t of ["caja_turnos", "lista_espera"]) expect((await como("dueno", `select * from ${t}`)).error).toMatch(/permission denied/);
  });
  it("el dueño puede lo mismo que el encargado", async () => {
    for (const f of ["mesero_estado()", "cocina_estado()"]) expect((await como("dueno", `select ${f}`)).error).toBeUndefined();
  });
});

describe("cupo, mientras las mesas no tengan asientos", () => {
  beforeAll(() => db.exec("update mesas set asientos = null"));
  const enWeb = async (datos: object) => {
    await db.exec("set role service_role");
    try {
      const d = { clave_cliente: crypto.randomUUID(), nombre: "Ana Prueba", telefono: `662${Math.floor(1e6 + Math.random() * 8e6)}`, personas: 5, fecha: await fecha(20), hora: "13:30", zona: "Terraza", acepta_aviso: true, pago: "simulado", anticipo_visto: 500, ...datos };
      return { r: (await db.query<{ r: { anticipo: number } }>("select crear_reservacion($1) r", [JSON.stringify(d)])).rows[0]!.r };
    } catch (e) {
      return { error: (e as Error).message, detalle: (e as { detail?: string }).detail };
    } finally {
      await db.exec("reset role");
    }
  };
  it("sin cupo no hay límite; con cupo, la hora completa se llena y las vecinas no", async () => {
    await db.exec("update negocio set cupo_por_hora = null");
    expect(await enWeb({ hora: "16:00", personas: 60, anticipo_visto: 6000 })).toMatchObject({ r: { anticipo: 6000 } });
    await db.exec("update negocio set cupo_por_hora = 12");
    expect(await enWeb({ personas: 7, anticipo_visto: 700 })).toMatchObject({ r: { anticipo: 700 } });
    expect(await enWeb({ hora: "13:00", personas: 6, anticipo_visto: 600 })).toMatchObject({ error: "sin_lugar", detalle: "5" });
    expect(await enWeb({ hora: "13:00" })).toMatchObject({ r: {} });
    expect(await enWeb({ hora: "14:00" })).toMatchObject({ r: {} });
    await db.exec("set role service_role");
    const { r } = (await db.query<{ r: object }>(`select horas_reserva('${await fecha(20)}') r`)).rows[0]!;
    await db.exec("reset role");
    expect(r).toMatchObject({ maximo: null, lugares: { "13:00": 0, "13:30": 0, "14:00": 7, "12:30": 12 } });
  });
  it("cancelar libera el lugar, y recepción puede pasarse a propósito", async () => {
    const f = await fecha(21);
    expect((await anotar({ fecha: f, personas: 12 })).error).toBeUndefined();
    expect(await anotar({ fecha: f, personas: 1 })).toMatchObject({ error: "sin_lugar", detalle: "0" });
    expect((await anotar({ fecha: f, personas: 1, forzar: true })).error).toBeUndefined();
    const grande = await uno(`select id from reservaciones where fecha = '${f}' and personas = 12`);
    await como("recepcion", `select recepcion_mover('${grande.id}', 'confirmada', 'cancelada')`);
    expect((await anotar({ fecha: f, personas: 11 })).error).toBeUndefined();
    await db.exec("update negocio set cupo_por_hora = null");
  });
});

describe("recepción", () => {
  it("anota por teléfono ya confirmada, sin anticipo, y reintentar no duplica", async () => {
    const clave = crypto.randomUUID();
    for (let i = 0; i < 2; i++) expect((await anotar({ clave, nota: "Cumpleaños" })).error).toBeUndefined();
    expect(await uno(`select count(*)::int n, min(estado::text) estado, min(origen) origen, min(anticipo)::int anticipo, min(nota) nota from reservaciones where clave_cliente = '${clave}'`))
      .toEqual({ n: 1, estado: "confirmada", origen: "telefono", anticipo: 0, nota: "Cumpleaños" });
  });
  it.each([["un día pasado", { fecha: "2020-01-01" }, "fecha_invalida"], ["la madrugada", { hora: "03:00" }, "cerrado"], ["otra zona", { zona: "Azotea" }, "zona_invalida"], ["un teléfono falso", { telefono: "123" }, "cliente_telefono"]])(
    "no anota %s", async (_, datos, error) => expect((await anotar(datos)).error).toContain(error));
  it("confirma, cancela y deshace; dos personas no la mueven dos veces", async () => {
    const r = await deHoy("00:00", { estado: "pendiente" });
    const mover = (de: string, a: string) => como("recepcion", `select recepcion_mover('${r}', '${de}', '${a}')`);
    expect((await mover("pendiente", "confirmada")).error).toBeUndefined();
    expect((await mover("pendiente", "cancelada")).error).toBe("reservacion_cambio");
    expect((await mover("confirmada", "no_vino")).error).toBeUndefined();
    expect((await mover("no_vino", "confirmada")).error).toBeUndefined();
    expect((await mover("confirmada", "cumplida")).error).toBe("datos_invalidos");
  });
  it("no marca que no vinieron antes de su hora", async () => {
    await anotar({ nombre: "Futura Prueba" });
    const { id } = await uno("select id from reservaciones where cliente_nombre = 'Futura Prueba'");
    expect((await como("recepcion", `select recepcion_mover('${id}', 'confirmada', 'no_vino')`)).error).toBe("aun_no_es_hora");
    expect((await como("recepcion", `select recepcion_llego('${id}', ${await mesa()})`)).error).toBe("otro_dia");
  });
  it("una mesa no se aparta dos veces para la misma hora", async () => {
    const [m, a, b, c] = [await mesa(), await deHoy("01:00"), await deHoy("02:00"), await deHoy("05:00")];
    const dar = (r: string, x: number | null) => como("recepcion", `select recepcion_dar_mesa('${r}', ${x})`);
    expect((await dar(a, m)).error).toBeUndefined();
    expect((await dar(b, m)).error).toBe("mesa_apartada");
    expect((await dar(c, m)).error).toBeUndefined();
    expect((await dar(a, null)).error).toBeUndefined();
    expect((await dar(b, m)).error).toBeUndefined();
    expect((await dar(a, 999999)).error).toBe("mesa_invalida");
  });
  it("al llegar abre la mesa con su anticipo, a nombre de quien la atiende", async () => {
    const [m, r] = [await mesa(), await deHoy("00:00", { anticipo: 400 })];
    await db.exec(`insert into mesero_mesas values ('${quienes.mesero}', ${m})`);
    expect((await como("recepcion", `select recepcion_llego('${r}', null)`)).error).toBeUndefined();
    expect((await ver()).recepcion!.reservas.find((x) => x.id === r)).toMatchObject({ estado: "confirmada", espera: 0 });
    expect((await como("recepcion", `select recepcion_llego('${r}', ${m})`)).error).toBeUndefined();
    expect(await uno(`select anticipo::int, mesero_nombre, estado from cuentas where reservacion_id = '${r}'`)).toEqual({ anticipo: 400, mesero_nombre: "mesero", estado: "abierta" });
    const e = (await ver()).recepcion!;
    expect(e.reservas.find((x) => x.id === r)).toMatchObject({ estado: "cumplida", espera: null });
    expect(e.mesas.find((x) => x.id === m)!.ocupada).toBe(true);
    expect((await como("recepcion", `select recepcion_llego('${await deHoy()}', ${m})`)).error).toBe("mesa_ocupada");
  });
  it("lista de espera: se sienta una vez, o se va", async () => {
    const [a, b, m] = [crypto.randomUUID(), crypto.randomUUID(), await mesa()];
    for (const [clave, nombre] of [[a, "Óscar"], [a, "Óscar"], [b, "Lupita"]]) await como("recepcion", "select recepcion_esperar($1)", [JSON.stringify({ clave, nombre, telefono: "", personas: 4 })]);
    expect((await ver()).recepcion!.lista.map((l) => l.nombre)).toEqual(["Óscar", "Lupita"]);
    expect((await como("recepcion", `select recepcion_sentar('${a}', ${m})`)).error).toBeUndefined();
    expect((await como("recepcion", `select recepcion_sentar('${b}', ${m})`)).error).toBe("mesa_ocupada");
    expect((await como("recepcion", `select recepcion_sentar('${b}', null)`)).error).toBeUndefined();
    expect((await ver()).recepcion!.lista).toEqual([]);
  });
});

describe("caja", () => {
  it("un turno completo: fondo, cobros de mesa y para llevar, uno anulado, y el corte", async () => {
    // Cobrado antes de abrir la caja: entra al turno que sigue.
    const previa = await conConsumo();
    await cobrar(previa.cuenta, 389, "efectivo", "encargado");
    expect((await como("caja", "select caja_abrir(500)")).error).toBeUndefined();
    expect((await como("caja", "select caja_abrir(500)")).error).toBe("caja_abierta");

    const { cuenta } = await conConsumo();
    expect((await cobrar(cuenta, 400)).error).toBe("excede_saldo");
    await cobrar(cuenta, 100);
    await cobrar(cuenta, 289, "tarjeta");
    expect((await como("caja", `select caja_cerrar_cuenta('${cuenta}')`)).error).toBeUndefined();

    const pedido = await pedidoParaLlevar();
    const clave = crypto.randomUUID();
    const pagar = (c = clave, total = 250) => como("caja", `select caja_cobrar_pedido('${pedido}', 'efectivo', '${c}', ${total})`);
    expect((await pagar(clave, 240)).error).toBe("pedido_cambio");
    for (let i = 0; i < 2; i++) expect((await pagar()).error).toBeUndefined();
    expect((await pagar(crypto.randomUUID())).error).toBe("ya_pagado");
    let turno = (await ver("caja")).caja!.turno!;
    expect(turno).toMatchObject({ fondo: 500, efectivo: 739, tarjeta: 289 });

    const { id: cobro } = await uno(`select id from cuenta_cobros where pedido_id = '${pedido}'`);
    expect((await como("caja", `select anular_cobro('${cobro}')`)).error).toBe("solo_encargado");
    expect((await como("encargado", `select anular_cobro('${cobro}')`)).error).toBeUndefined();
    expect((await uno(`select pago from pedidos where id = '${pedido}'`)).pago).toBe("al_recibir");
    turno = (await ver("caja")).caja!.turno!;
    expect(turno).toMatchObject({ efectivo: 489, tarjeta: 289 });
    expect(turno.cobros.find((c) => c.id === cobro)!.anulado).toBe(true);

    expect((await como("caja", `select caja_corte('${turno.id}', 980, 289, 'Faltó cambio')`)).error).toBeUndefined();
    expect((await ver("caja")).caja).toMatchObject({ turno: null, ultimo: { dif_efectivo: -9, dif_tarjeta: 0 } });
    // Lo que se cobre después ya no toca ese corte.
    const otra = await conConsumo();
    await cobrar(otra.cuenta, 389);
    expect((await uno(`select esperado_efectivo::int e from caja_turnos where id = '${turno.id}'`)).e).toBe(989);
    await como("caja", "select caja_abrir(0)");
    expect((await ver("caja")).caja!.turno).toMatchObject({ efectivo: 389, tarjeta: 0 });
  });
  it("lo ya pagado en línea no se cobra otra vez, y se entrega cuando está listo", async () => {
    const p = await pedidoParaLlevar("simulado");
    expect((await como("caja", `select caja_cobrar_pedido('${p}', 'efectivo', gen_random_uuid(), 250)`)).error).toBe("ya_pagado");
    const estado = async () => (await uno(`select estado from pedidos where id = '${p}'`)).estado;
    await como("caja", `select caja_entregar('${p}')`);
    expect(await estado()).toBe("recibido");
    await db.exec(`update pedidos set estado = 'listo' where id = '${p}'`);
    await como("caja", `select caja_entregar('${p}')`);
    expect(await estado()).toBe("entregado");
    expect((await ver("caja")).caja!.pedidos.some((x) => x.id === p)).toBe(false);
  });
  it("un pedido entregado sin cobrar sigue a la vista", async () => {
    const p = await pedidoParaLlevar();
    await db.exec(`update pedidos set estado = 'entregado' where id = '${p}'`);
    expect((await ver("caja")).caja!.pedidos.find((x) => x.id === p)).toMatchObject({ pago: "al_recibir", total: 250 });
  });
});

describe("panel", () => {
  it("suma, reparte por mesero y compara contra la misma hora de la semana pasada", async () => {
    const antes = (await panel()).rangos[0]!;
    // Una abierta por recepción, sin nadie asignado: es del primer mesero que la atiende.
    const { cuenta } = await conConsumo("encargado");
    await db.exec(`update cuentas set mesero_id = null, mesero_nombre = null where id = '${cuenta}'`);
    await como("mesero", "select mesero_pedir($1, $2)", [cuenta, JSON.stringify({ clave_cliente: crypto.randomUUID(), comensal_id: null, total_visto: 389, partidas: [{ platillo_id: tBone, cantidad: 1, notas: "" }] })]);
    expect((await uno(`select mesero_nombre from cuentas where id = '${cuenta}'`)).mesero_nombre).toBe("mesero");
    await pedidoParaLlevar();
    // De hace una semana: uno antes de esta hora y otro después, que no debe contar.
    await db.exec(`insert into pedidos (tipo_entrega, cliente_nombre, cliente_telefono, subtotal, aviso_version, clave_cliente, creado_en)
      select 'recoger', 'Vieja Prueba', '6620001122', x.importe, 'x', gen_random_uuid(), x.cuando
      from (values (100, greatest(now() - interval '7 days 1 second', ((${dia(-7)})::timestamp at time zone 'America/Hermosillo'))), (9000, now() - interval '7 days' + interval '5 minutes')) x (importe, cuando)`);
    const [hoy, semana, mes] = (await panel()).rangos as [Rango, Rango, Rango];
    expect(hoy.venta - antes.venta).toBe(389 * 2 + 250);
    expect(hoy.antes).toBe(100);
    expect(hoy.meseros.reduce((t, m) => t + m.venta, 0) + hoy.llevar.venta).toBeCloseTo(hoy.venta, 2);
    for (const r of [hoy, semana, mes]) {
      expect(r.por_dia.reduce((t, d) => t + d.mesas + d.llevar, 0)).toBeCloseTo(r.venta, 2);
      expect(r.horas.reduce((t, h) => t + h.venta, 0)).toBeCloseTo(r.venta, 2);
    }
    expect([hoy, semana, mes].map((r) => r.por_dia.length)).toEqual([1, 7, 28]);
  });
  it("mide cocina con la primera vez que quedó listo, y cuenta lo cancelado y lo anulado", async () => {
    const antes = (await panel()).rangos[1]!;
    const p = await pedidoParaLlevar();
    await db.exec(`update pedidos set creado_en = now() - interval '30 minutes' where id = '${p}'; update pedidos set estado = 'listo' where id = '${p}'; update pedidos set estado = 'cancelado' where id = '${await pedidoParaLlevar()}'`);
    const ya = (await panel()).rangos[1]!;
    expect(ya.cocina).toMatchObject({ pedidos: antes.cocina.pedidos + 1, lentos: antes.cocina.lentos + 1 });
    expect(ya.cancelados.n).toBe(antes.cancelados.n + 1);
    expect(ya.anulados).toEqual({ n: 1, importe: 250 });
  });
  it("no lleva datos de clientes", async () => expect(JSON.stringify({ ...(await panel()), pagina: null })).not.toMatch(/66\d{8}|Prueba/));
});
