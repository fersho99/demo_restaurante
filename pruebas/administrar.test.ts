import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { crearBase } from "../herramientas/base-local.mjs";

const id = (n: number) => `${String(n).repeat(8)}-5555-4555-8555-555555555555`;
const CUENTAS = { dueno: id(1), encargado: id(2), mesero: id(3), caja: id(4), recepcion: id(5), mostrador: id(6), cocina: id(7), ajeno: id(8) };
type Quien = keyof typeof CUENTAS;
type Estado = {
  rangos?: object[]; sala?: object; ahora?: object;
  menu: { categorias: { id: string; nombre: string; activa: boolean }[]; platillos: { id: string; categoria_id: string; nombre: string; precio: number; activo: boolean }[] };
  equipo: { id: string; nombre: string; rol: string; activo: boolean; usuario: string | null; temporal: boolean; yo: boolean; editable: boolean }[];
  pagina: { horarios: { dia: number; abre: string; cierra: string }[]; cerrados: { fecha: string; reservas: number }[]; wifi: { red: string; clave: string | null } | null; promociones: { id: string; titulo: string }[] };
};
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
const panel = async (quien: Quien = "dueno") => (await como<Estado>(quien, "panel_estado")).r!;
const bien = async (...a: Parameters<typeof como>) => expect((await como(...a)).error).toBeUndefined();
const mal = async (codigo: string, ...a: Parameters<typeof como>) => expect((await como(...a)).error, JSON.stringify(a)).toBe(codigo);

beforeAll(async () => {
  db = await crearBase();
  for (const [rol, u] of Object.entries(CUENTAS)) {
    await db.exec(`insert into auth.users values ('${u}')`);
    if (rol !== "ajeno") await db.exec(`insert into personal (usuario_id, nombre, rol) values ('${u}', '${rol}', '${rol}')`);
  }
});

const categoria = async (nombre: string) => (await uno<{ id: string }>(`select id from categorias where nombre = '${nombre}'`)).id;
const platillo = (datos: object = {}) => ({ id: crypto.randomUUID() as string, nombre: "Prueba", descripcion: "", precio: 100, foto: null, activo: true, disponible: true, despues: "", categoria_id: "", ...datos });
const promo = (datos: object = {}) => ({ id: crypto.randomUUID() as string, titulo: "Promo", descripcion: "", platillo_id: null, precio: null, dias: [1, 2], desde: null, hasta: null, foto: null, activa: true, ...datos });
const contacto = { telefono: "6621234567", whatsapp: "6627654321", calle: "Calle Nueva 5", colonia: "", ciudad: "Hermosillo", estado: "Sonora", codigo_postal: "83000" };

describe("quién ve qué", () => {
  it("el gerente administra, pero no ve ventas, gastos ni mesas", async () => {
    const g = await panel("encargado");
    expect(Object.keys(g).sort()).toEqual(["equipo", "hora", "hoy", "menu", "pagina", "yo"]);
    expect(JSON.stringify(g)).not.toMatch(/venta|efectivo|saldo|gastos/);
    expect(Object.keys(await panel())).toEqual(expect.arrayContaining(["rangos", "ahora", "sala", "cobro", "menu", "equipo", "pagina"]));
  });
  it("nadie más entra ni cambia nada, por ninguna función", async () => {
    const c = await categoria("Bebidas");
    const intentos: [string, ...unknown[]][] = [
      ["panel_estado"], ["panel_guardar_categoria", { id: crypto.randomUUID(), nombre: "X", activa: true }], ["panel_guardar_platillo", platillo({ categoria_id: c })],
      ["panel_guardar_promocion", promo()], ["panel_guardar_horario", []], ["panel_cerrar_dia", "2027-01-05", true], ["panel_guardar_contacto", contacto],
      ["panel_guardar_local", { descripcion: "a", titulo: "b", foto: null }], ["panel_guardar_wifi", "Red", "12345678"], ["panel_revisar_alta", "nuevo", "mesero"],
      ["panel_alta", CUENTAS.ajeno, "Ajeno", "ajeno", "dueno"], ["panel_guardar_persona", CUENTAS.mesero, "M", "dueno", true], ["panel_pedir_clave", CUENTAS.dueno],
    ];
    for (const i of intentos) {
      for (const q of ["mesero", "caja", "recepcion", "mostrador", "cocina", "ajeno"] as const) await mal("sin_permiso", q, ...i);
      for (const q of ["anon", "service_role"] as const) expect((await como(q, ...i)).error).toMatch(/permission denied/);
    }
    expect((await uno<{ n: number }>("select count(*)::int n from personal")).n).toBe(7);
  });
});

describe("menú", () => {
  it("un platillo nuevo entra donde se pide y reintentar no lo duplica", async () => {
    const c = await categoria("Bebidas");
    const antes = (await panel()).menu.platillos.filter((p) => p.categoria_id === c).map((p) => p.nombre);
    const primero = (await panel()).menu.platillos.find((p) => p.nombre === antes[0])!;
    const d = platillo({ categoria_id: c, nombre: "  Limonada mineral ", precio: 48.505, despues: primero.id });
    for (let i = 0; i < 2; i++) await bien("encargado", "panel_guardar_platillo", d);
    const lista = (await panel()).menu.platillos.filter((p) => p.categoria_id === c);
    expect(lista.map((p) => p.nombre)).toEqual([antes[0], "Limonada mineral", ...antes.slice(1)]);
    expect(lista[1]!.precio).toBe(48.51);
    expect(await uno(`select slug, orden from platillos where id = '${d.id}'`)).toEqual({ slug: "limonada-mineral", orden: 2 });
    await bien("dueno", "panel_guardar_platillo", { ...d, despues: "" });
    expect((await panel()).menu.platillos.filter((p) => p.categoria_id === c)[0]!.nombre).toBe("Limonada mineral");
  });
  it("dos platillos pueden llamarse igual y la dirección del que ya existía no cambia", async () => {
    const c = await categoria("Postres");
    const [a, b] = [platillo({ categoria_id: c, nombre: "Ñoño café" }), platillo({ categoria_id: c, nombre: "Ñoño café" })];
    for (const d of [a, b, { ...a, nombre: "Otro nombre" }]) await bien("dueno", "panel_guardar_platillo", d);
    expect(await uno(`select slug, nombre from platillos where id = '${a.id}'`)).toEqual({ slug: "nono-cafe", nombre: "Otro nombre" });
    expect((await uno(`select slug from platillos where id = '${b.id}'`)).slug).toBe("nono-cafe-2");
  });
  it("cambiar precio o sacar del menú se nota en la página, y lo ya pedido no cambia", async () => {
    const p = await uno<{ id: string; categoria_id: string }>("select id, categoria_id from platillos where slug = 'carne-deshebrada'");
    const pedido = await uno<{ precio_unitario: string }>(`select precio_unitario from pedido_partidas where platillo_id = '${p.id}' limit 1`);
    const d = platillo({ ...p, nombre: "Carne deshebrada", precio: 300 });
    await bien("encargado", "panel_guardar_platillo", d);
    expect((await uno(`select precio::int, disponible from menu_publico where id = '${p.id}'`))).toEqual({ precio: 300, disponible: true });
    expect(await uno(`select precio_unitario from pedido_partidas where platillo_id = '${p.id}' limit 1`)).toEqual(pedido);
    await bien("encargado", "panel_guardar_platillo", { ...d, activo: false });
    expect(await uno(`select 1 from menu_publico where id = '${p.id}'`)).toBeUndefined();
  });
  it("cambiar solo el texto conserva la descripción de la foto; una foto nueva la quita", async () => {
    const p = await uno<{ id: string; categoria_id: string; imagen_url: string }>("select id, categoria_id, imagen_url from platillos where slug = 't-bone-rebanado'");
    const d = platillo({ id: p.id, categoria_id: p.categoria_id, nombre: "T-bone", foto: p.imagen_url });
    await bien("dueno", "panel_guardar_platillo", d);
    expect((await uno(`select imagen_alt from platillos where id = '${p.id}'`)).imagen_alt).toBeTruthy();
    await bien("dueno", "panel_guardar_platillo", { ...d, foto: "https://x.supabase.co/storage/v1/object/public/menu/a.webp" });
    expect((await uno(`select imagen_alt from platillos where id = '${p.id}'`)).imagen_alt).toBeNull();
  });
  it("rechaza lo que se vería mal", async () => {
    const c = await categoria("Bebidas");
    for (const d of [{ nombre: "" }, { nombre: " - " }, { nombre: "a".repeat(81) }, { nombre: "a\nb" }, { precio: 0 }, { precio: -5 }, { precio: 0.001 }, { precio: 100000 }, { precio: null }, { descripcion: "a".repeat(301) }, { foto: "javascript:alert(1)" }, { activo: null }, { id: null }])
      await mal("datos_invalidos", "dueno", "panel_guardar_platillo", platillo({ categoria_id: c, ...d }));
    await mal("categoria_invalida", "dueno", "panel_guardar_platillo", platillo({ categoria_id: crypto.randomUUID() }));
  });
  it("las categorías se agregan, se ordenan y no se repiten", async () => {
    const postres = await categoria("Postres");
    const d = { id: crypto.randomUUID(), nombre: "Cervezas", activa: true, despues: postres };
    await bien("encargado", "panel_guardar_categoria", d);
    const nombres = async () => (await panel()).menu.categorias.map((c) => c.nombre);
    expect(await nombres()).toEqual(["Del asador", "Para empezar", "Para acompañar", "Postres", "Cervezas", "Bebidas"]);
    await bien("encargado", "panel_guardar_categoria", { ...d, despues: "" });
    expect((await nombres())[0]).toBe("Cervezas");
    await mal("categoria_repetida", "dueno", "panel_guardar_categoria", { id: crypto.randomUUID(), nombre: "CERVEZAS", activa: true });
    const bebidas = await categoria("Bebidas");
    await bien("dueno", "panel_guardar_categoria", { id: bebidas, nombre: "Bebidas", activa: false, despues: postres });
    expect(await uno("select 1 from menu_publico where categoria_nombre = 'Bebidas'")).toBeUndefined();
    await bien("dueno", "panel_guardar_categoria", { id: bebidas, nombre: "Bebidas", activa: true, despues: postres });
  });
});

describe("promociones", () => {
  it("una con precio cambia lo que se cobra en sus días y se puede corregir", async () => {
    const p = await uno<{ id: string }>("select id from platillos where slug = 'camotes-asados'");
    const d = promo({ titulo: "Camotes a $60", platillo_id: p.id, precio: 60, dias: [0, 1, 2, 3, 4, 5, 6, 6] });
    await bien("encargado", "panel_guardar_promocion", d);
    expect((await uno(`select precio::int from menu_publico where id = '${p.id}'`)).precio).toBe(60);
    await bien("encargado", "panel_guardar_promocion", { ...d, activa: false });
    expect((await uno(`select precio::int from menu_publico where id = '${p.id}'`)).precio).toBe(85);
    expect((await panel()).pagina.promociones.filter((x) => x.id === d.id)).toHaveLength(1);
  });
  it("rechaza las que no tienen sentido", async () => {
    const p = await uno<{ id: string }>("select id from platillos where slug = 'camotes-asados'");
    for (const d of [{ dias: [] }, { dias: [7] }, { precio: 10 }, { desde: "2027-02-02", hasta: "2027-02-01" }, { titulo: "" }, { platillo_id: p.id, precio: 0 }]) await mal("datos_invalidos", "dueno", "panel_guardar_promocion", promo(d));
    await mal("promocion_no_baja", "dueno", "panel_guardar_promocion", promo({ platillo_id: p.id, precio: 85 }));
    await mal("platillo_no_existe", "dueno", "panel_guardar_promocion", promo({ platillo_id: crypto.randomUUID() }));
  });
});

describe("horario y días cerrados", () => {
  const t = (dia: number, abre: string, cierra: string) => ({ dia, abre, cierra });
  const semana = [0, 1, 2, 3, 4, 5, 6].map((d) => t(d, "08:00", "22:00"));
  it("cambia la semana completa, con dos turnos y de madrugada", async () => {
    const h = [t(1, "08:00", "12:00"), t(1, "13:00", "17:00"), t(5, "18:00", "02:00"), t(6, "18:00", "03:00"), t(0, "10:00", "15:00")];
    await bien("encargado", "panel_guardar_horario", h);
    expect((await panel()).pagina.horarios).toHaveLength(5);
  });
  it("no acepta turnos encimados, ni con la madrugada, ni quedarse sin ningún día", async () => {
    for (const h of [[t(1, "08:00", "14:00"), t(1, "13:00", "20:00")], [t(5, "18:00", "10:00"), t(6, "09:00", "20:00")], [t(6, "18:00", "09:00"), t(0, "08:00", "20:00")], [semana[1], semana[1]]]) await mal("horario_encimado", "dueno", "panel_guardar_horario", h);
    await mal("sin_horario", "dueno", "panel_guardar_horario", []);
    for (const h of [[t(7, "08:00", "10:00")], [t(1, "08:00", "08:00")], { dia: 1 }, [{ dia: 1, abre: "08:00" }]]) await mal("datos_invalidos", "dueno", "panel_guardar_horario", h);
    expect((await panel()).pagina.horarios).toHaveLength(5);
  });
  it("un día cerrado no recibe reservaciones y dice cuántas ya había", async () => {
    await bien("dueno", "panel_guardar_horario", semana);
    const { f } = await uno<{ f: string }>("select (current_date + 20)::text f");
    const reservar = (hora = "14:00") => como("service_role", "crear_reservacion", { clave_cliente: crypto.randomUUID(), nombre: "Ana Prueba", telefono: `662${Math.floor(2e6 + Math.random() * 7e6)}`, personas: 2, fecha: f, hora, zona: "Terraza", acepta_aviso: true, pago: "simulado", anticipo_visto: 200 });
    expect((await reservar()).error).toBeUndefined();
    await bien("encargado", "panel_cerrar_dia", f, true);
    expect((await panel()).pagina.cerrados).toEqual([{ fecha: f, reservas: 1 }]);
    expect((await reservar()).error).toBe("cerrado");
    expect((await como<{ lugares: object }>("service_role", "horas_reserva", f)).r!.lugares).toEqual({});
    await bien("encargado", "panel_cerrar_dia", f, false);
    expect((await reservar("18:00")).error).toBeUndefined();
  });
  it("esta_abierto respeta el día cerrado, pero deja terminar el turno de la noche anterior", async () => {
    await bien("dueno", "panel_guardar_horario", [0, 1, 2, 3, 4, 5, 6].map((d) => t(d, "18:00", "02:00")));
    // Hermosillo está siete horas detrás de UTC.
    const abierto = async (local: string) => (await uno<{ r: boolean }>(`select esta_abierto('${local}-07'::timestamptz) r`)).r;
    await db.exec("insert into dias_cerrados (fecha) values ('2027-03-10')");
    expect([await abierto("2027-03-09 20:00"), await abierto("2027-03-10 01:00"), await abierto("2027-03-10 20:00"), await abierto("2027-03-11 01:00"), await abierto("2027-03-11 20:00")]).toEqual([true, true, false, false, true]);
    await db.exec("delete from dias_cerrados");
    await bien("dueno", "panel_guardar_horario", semana);
  });
  it("no se cierra un día pasado ni uno muy lejano", async () => {
    const { a, b } = await uno<{ a: string; b: string }>("select (current_date - 3)::text a, (current_date + 400)::text b");
    for (const f of [a, b, null]) await mal("fecha_invalida", "dueno", "panel_cerrar_dia", f, true);
  });
});

describe("contacto, local y Wi-Fi", () => {
  it("solo al cambiar la dirección se olvida el punto del mapa", async () => {
    const n = await uno<Record<string, string>>("select telefono, calle, colonia, ciudad, estado, codigo_postal from negocio");
    await bien("encargado", "panel_guardar_contacto", { ...contacto, ...n, telefono: "6621112233" });
    expect((await uno("select telefono, whatsapp, latitud is not null as mapa from negocio"))).toEqual({ telefono: "6621112233", whatsapp: "526627654321", mapa: true });
    await bien("encargado", "panel_guardar_contacto", contacto);
    expect((await uno("select calle, colonia, latitud from negocio"))).toEqual({ calle: "Calle Nueva 5", colonia: null, latitud: null });
    for (const d of [{ telefono: "123" }, { telefono: null }, { whatsapp: "0000000000" }, { calle: "" }, { codigo_postal: "8300" }]) await mal("datos_invalidos", "dueno", "panel_guardar_contacto", { ...contacto, ...d });
  });
  it("los textos y la foto del local", async () => {
    await bien("encargado", "panel_guardar_local", { descripcion: "Asador en el centro.", titulo: "Ven a vernos", foto: "/demo/terraza.webp" });
    expect(await uno("select lugar_titulo, lugar_alt from negocio")).toMatchObject({ lugar_titulo: "Ven a vernos", lugar_alt: expect.stringContaining("Terraza") });
    await mal("datos_invalidos", "dueno", "panel_guardar_local", { descripcion: "", titulo: "x", foto: null });
  });
  it("el Wi-Fi se cambia y se quita", async () => {
    await bien("encargado", "panel_guardar_wifi", "Clientes", "carbon2027");
    expect((await panel()).pagina.wifi).toEqual({ red: "Clientes", clave: "carbon2027" });
    await bien("encargado", "panel_guardar_wifi", "Abierta", "");
    expect((await panel()).pagina.wifi).toEqual({ red: "Abierta", clave: null });
    await mal("datos_invalidos", "dueno", "panel_guardar_wifi", "Clientes", "corta");
    await bien("encargado", "panel_guardar_wifi", "", "");
    expect((await panel()).pagina.wifi).toBeNull();
  });
});

describe("equipo", () => {
  const alta = async (quien: Quien, usuario: string, rol: string) => {
    const nuevo = crypto.randomUUID();
    await db.exec(`insert into auth.users values ('${nuevo}')`);
    return { nuevo, ...(await como(quien, "panel_alta", nuevo, " Pepe  ", usuario, rol)) };
  };
  it("el gerente da de alta al personal, pero no a otro gerente ni a un dueño", async () => {
    for (const rol of ["mesero", "cocina", "recepcion", "caja", "mostrador"]) expect((await alta("encargado", `g-${rol}`, rol)).error).toBeUndefined();
    for (const rol of ["encargado", "dueno", "otro", null]) {
      await mal("puesto_no_permitido", "encargado", "panel_revisar_alta", "alguien", rol);
      expect((await alta("encargado", "alguien", rol as string)).error).toBe("puesto_no_permitido");
    }
    expect((await alta("dueno", "gerente.dos", "encargado")).error).toBeUndefined();
    expect((await alta("dueno", "otro-dueno", "dueno")).error).toBe("puesto_no_permitido");
  });
  it("el usuario no se repite y tiene que servir para entrar", async () => {
    expect((await alta("dueno", "pepe.r", "mesero")).error).toBeUndefined();
    expect((await alta("dueno", "pepe.r", "mesero")).error).toBe("usuario_repetido");
    for (const u of ["ab", "Pepe", "pepe..r", ".pepe", "pepe@x", "pe pe", "a".repeat(31), null]) await mal("datos_invalidos", "dueno", "panel_revisar_alta", u, "mesero");
  });
  it("entra con una contraseña temporal hasta que elige la suya", async () => {
    const { nuevo } = await alta("encargado", "temporal", "mesero");
    CUENTAS.ajeno = nuevo;
    expect((await como<boolean>("ajeno", "clave_por_cambiar")).r).toBe(true);
    await bien("ajeno", "clave_cambiada");
    expect((await como<boolean>("ajeno", "clave_por_cambiar")).r).toBe(false);
    await bien("encargado", "panel_pedir_clave", nuevo);
    expect((await como<boolean>("ajeno", "clave_por_cambiar")).r).toBe(true);
  });
  it("el gerente no puede tocar al dueño, a otro gerente ni a sí mismo", async () => {
    const otro = (await uno<{ usuario_id: string }>("select usuario_id from personal where usuario = 'gerente.dos'")).usuario_id;
    for (const u of [CUENTAS.dueno, otro, CUENTAS.encargado]) {
      await mal("puesto_no_permitido", "encargado", "panel_pedir_clave", u);
      for (const [rol, activo] of [["mesero", true], ["encargado", false]] as const) await mal("puesto_no_permitido", "encargado", "panel_guardar_persona", u, "X", rol, activo);
    }
    await mal("puesto_no_permitido", "encargado", "panel_guardar_persona", CUENTAS.mesero, "M", "encargado", true);
    for (const f of ["encargado", "dueno"] as const) await mal("puesto_no_permitido", f, "panel_guardar_persona", CUENTAS.dueno, "D", "mesero", false);
    expect((await panel("encargado")).equipo.filter((p) => p.editable).map((p) => p.rol)).not.toEqual(expect.arrayContaining(["dueno"]));
    expect((await panel("encargado")).equipo.filter((p) => p.editable && ["dueno", "encargado"].includes(p.rol))).toEqual([]);
  });
  it("quitar el acceso surte efecto al momento, suelta sus mesas y se puede devolver", async () => {
    await db.exec(`insert into mesero_mesas select '${CUENTAS.mesero}', id from mesas limit 2`);
    await bien("mesero", "mesero_estado");
    await bien("encargado", "panel_guardar_persona", CUENTAS.mesero, "Luis", "mesero", false);
    await mal("sin_permiso", "mesero", "mesero_estado");
    expect((await uno<{ n: number }>(`select count(*)::int n from mesero_mesas where usuario_id = '${CUENTAS.mesero}'`)).n).toBe(0);
    await mal("persona_invalida", "encargado", "panel_pedir_clave", CUENTAS.mesero);
    await bien("encargado", "panel_guardar_persona", CUENTAS.mesero, "Luis", "mesero", true);
    await bien("mesero", "mesero_estado");
  });
  it("nadie escribe directo en la tabla del personal", async () => {
    for (const q of ["encargado", "dueno", "mesero"] as const) {
      await db.exec(`set request.jwt.claim.sub = '${CUENTAS[q]}'; set role authenticated`);
      for (const sql of ["update personal set rol = 'dueno'", "delete from personal", "update personal set clave_temporal = false"]) await expect(db.query(sql)).rejects.toThrow(/permission denied/);
      await db.exec("reset role; reset request.jwt.claim.sub");
    }
  });
});
