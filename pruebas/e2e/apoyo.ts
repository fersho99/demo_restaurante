import { expect, type Page, test as base } from "@playwright/test";

const azar = (max: number) => Math.floor(Math.random() * max);

/** Teléfono distinto en cada prueba, para no topar con el límite de pedidos. */
export const telefono = () => `662${String(azar(1e7)).padStart(7, "0")}`;

/** Cada prueba llega de otra conexión y falla si el navegador bloquea algo por la política de contenido. */
export const test = base.extend({
  extraHTTPHeaders: async ({}, usar) => usar({ "x-real-ip": `10.${azar(256)}.${azar(256)}.${azar(256)}` }),
  page: async ({ page }, usar) => {
    const problemas: string[] = [];
    page.on("pageerror", (e) => problemas.push(e.message));
    page.on("console", (m) => /Content.Security.Policy/i.test(m.text()) && problemas.push(m.text()));
    await usar(page);
    expect(problemas).toEqual([]);
  },
});

const BASE = "http://127.0.0.1:54400";

export async function sql(consulta: string) {
  const r = await fetch(`${BASE}/pruebas/sql`, { method: "POST", headers: { apikey: "local-secreta" }, body: consulta });
  if (!r.ok) throw new Error(await r.text());
  return (await r.json()) as Record<string, unknown>[];
}

export const agregar = (page: Page, nombre: string) => page.locator("#menu").getByRole("button", { name: `Agregar ${nombre}`, exact: true }).click();

export async function abrirPedido(page: Page) {
  await page.getByRole("button", { name: /^(Mi|Ver mi) pedido/ }).click();
  await expect(page.getByRole("dialog", { name: "Tu pedido" })).toBeVisible();
}

export async function continuar(page: Page) {
  await abrirPedido(page);
  await page.getByRole("link", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Datos del pedido" })).toBeVisible();
}

/** Pasa de los datos al pago simulado. */
export async function irAPagar(page: Page) {
  await page.getByRole("button", { name: "Continuar al pago" }).click();
  await expect(page.getByRole("heading", { name: "Paga tu pedido" })).toBeFocused();
}

/** Nada del bloque se sale de la pantalla, ni en el teléfono más angosto. */
export async function cabeEnPantalla(page: Page, bloque: string) {
  const antes = page.viewportSize()!;
  for (const width of [320, antes.width]) {
    await page.setViewportSize({ ...antes, width });
    const fuera = () => page.locator(bloque).evaluate((b) => [b, ...b.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
    await expect.poll(fuera, { message: `a ${width} px` }).toBe(0);
  }
}

/** Cada prueba usa una mesa nueva, así pueden correr todas a la vez. */
export async function nuevaMesa({ abierta = true } = {}) {
  let id: unknown, numero = 0;
  while (!id) {
    numero = 100 + Math.floor(Math.random() * 9800);
    id = (await sql(`insert into mesas (numero) values (${numero}) on conflict do nothing returning id`))[0]?.id;
  }
  const [{ codigo }] = (await sql(`select codigo from mesa_codigos where mesa_id = ${id}`)) as [{ codigo: string }];
  const abrir = () => sql(`select privado.abrir_mesa(${id})`);
  if (abierta) await abrir();
  const enMesa = `mesa_id = ${id}`;
  return {
    id, numero, ruta: `/m/${codigo}`, abrir,
    voy: () => sql(`select privado.atender_solicitud(id, 'en_camino') from solicitudes where ${enMesa} and estado = 'pendiente'`),
    atender: () => sql(`select privado.atender_solicitud(id, 'atendida') from solicitudes where ${enMesa} and tipo = 'ayuda' and estado = 'en_camino'`),
    cobrar: () => sql(`select privado.registrar_cobro(jsonb_build_object('clave', gen_random_uuid(), 'cuenta_id', cuenta_id, 'solicitud_id', id, 'importe', importe, 'forma_pago', forma_pago)) from solicitudes where ${enMesa} and tipo = 'cobro' and estado in ('pendiente', 'en_camino')`),
    cerrar: () => sql(`select privado.cerrar_cuenta(id, true) from cuentas where ${enMesa} and estado = 'abierta'`),
    pedidos: () => sql(`select id, folio, cliente_nombre, total::int, estado from pedidos where ${enMesa} order by folio`),
  };
}
