import { expect, type Page } from "@playwright/test";
import { cabeEnPantalla, nuevaMesa, sql, telefono, test } from "./apoyo";

// La caja es una sola para todos: su prueba completa corre en un solo tamaño.
const captura = async (page: Page, nombre: string) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `test-results/mostrador-${nombre}-${test.info().project.name}.png`, fullPage: true });
};
async function entrar(page: Page, quien: string, ruta = "/mostrador") {
  await page.goto(ruta);
  await page.getByLabel("Correo").fill(`${quien}@local.test`);
  await page.getByLabel("Contraseña").fill("solo-en-local");
  await page.getByRole("button", { name: "Entrar" }).click();
}
const unico = (base: string) => `${base} ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 5)}`;
const HOY = "(select (now() at time zone zona_horaria)::date from negocio)";
/** Hora de hoy, a tantos minutos de ahora, sin salirse del día. */
const HORA = (min: number) => `(select case when (l + interval '${min} minutes')::date = l::date then (l + interval '${min} minutes')::time else l::time end from (select now() at time zone zona_horaria as l from negocio) x)`;
const reservar = (nombre: string, { estado = "confirmada", min = 0, dias = 0, anticipo = 0 } = {}) => sql(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago)
  values ('${nombre}', '${telefono()}', 2, ${HOY} + ${dias}, ${dias ? "'14:30'" : HORA(min)}, 'Terraza', 'p', gen_random_uuid(), '${estado}', ${anticipo}, ${anticipo ? "'simulado'" : "null"}) returning id, folio`);
const estadoDe = async (nombre: string) => (await sql(`select estado::text from reservaciones where cliente_nombre = '${nombre}'`))[0]?.estado;

test("cada quien ve solo su parte", async ({ page, request }) => {
  expect((await request.get("/mostrador")).headers()).toMatchObject({ "x-robots-tag": "noindex, nofollow" });
  expect((await request.get("/mostrador/estado")).status()).toBe(401);
  await entrar(page, "mesero");
  await expect(page.locator("main").getByRole("alert")).toContainText("no tiene acceso");
  await entrar(page, "recepcion");
  await expect(page.getByRole("heading", { name: /^Hoy, / })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Caja/ })).toHaveCount(0);
  for (const g of await page.context().cookies()) expect(g).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/mostrador" });
  await page.getByRole("button", { name: "Iván" }).click();
  await page.getByRole("button", { name: "Salir de esta cuenta" }).click();
  await entrar(page, "caja");
  await expect(page.getByRole("heading", { name: /por cobrar$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Recepción/ })).toHaveCount(0);
});

test("confirma, deshace y dice que no hay lugar", async ({ page }) => {
  const nombre = unico("Marcela");
  await reservar(nombre, { estado: "pendiente", dias: 1, anticipo: 200 });
  await entrar(page, "mostrador");
  await page.getByRole("button", { name: "Mañana", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Mañana, / })).toBeVisible();
  await captura(page, "manana");
  await page.getByRole("button", { name: `Confirmar a ${nombre}` }).click();
  await expect.poll(() => estadoDe(nombre)).toBe("confirmada");
  expect(decodeURIComponent((await page.getByRole("link", { name: "Avisar por WhatsApp" }).getAttribute("href"))!)).toContain("está confirmada");
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect.poll(() => estadoDe(nombre)).toBe("pendiente");
  await page.getByRole("button", { name: `No hay lugar para ${nombre}` }).click();
  await expect(page.getByText(/Falta devolverle \$200 de anticipo/)).toBeVisible();
  await expect.poll(() => estadoDe(nombre)).toBe("cancelada");
});

test("llega, se sienta y su anticipo ya está en la cuenta", async ({ page }) => {
  const [nombre, mesa] = [unico("Rosa"), await nuevaMesa({ abierta: false })];
  await reservar(nombre, { anticipo: 200 });
  await entrar(page, "mostrador");
  // Ya trae una mesa apartada; recepción la cambia.
  await page.getByRole("button", { name: `${nombre}, 2 personas` }).click();
  await page.getByRole("button", { name: /^(Cambiar la|Dar) mesa$/ }).click();
  await captura(page, "dar-mesa");
  await cabeEnPantalla(page, "dialog[open]");
  await page.getByRole("dialog").getByRole("button", { name: `Mesa ${mesa.numero}`, exact: true }).click();
  await expect(page.locator("li", { hasText: nombre })).toContainText(`mesa ${mesa.numero}`);
  await captura(page, "recepcion");
  await cabeEnPantalla(page, "main");
  await page.getByRole("button", { name: `Ya llegó ${nombre}` }).click();
  await captura(page, "sentar");
  await cabeEnPantalla(page, "dialog[open]");
  await page.getByRole("button", { name: `Sentar en la mesa ${mesa.numero}` }).click();
  await expect(page.getByText(`${nombre} está en la mesa ${mesa.numero}`)).toBeVisible();
  expect(await sql(`select anticipo::int from cuentas where mesa_id = ${mesa.id} and estado = 'abierta'`)).toEqual([{ anticipo: 200 }]);
  expect(await estadoDe(nombre)).toBe("cumplida");
  await mesa.cerrar();
});

test("anota por teléfono y avisa cuando la hora se llena", async ({ page }, info) => {
  const nombre = unico("Octavio");
  const dias = info.project.name === "celular" ? 20 : 21;
  await entrar(page, "recepcion");
  await page.getByRole("button", { name: "Anotar reservación" }).click();
  const hoja = page.getByRole("dialog", { name: "Anotar reservación" });
  await hoja.getByRole("button", { name: "Anotar", exact: true }).click();
  for (const t of ["Escribe el nombre.", "Escribe un teléfono de 10 dígitos.", "¿Cuántos son?", "Elige la hora.", "Elige una zona."]) await expect(hoja.getByText(t)).toBeVisible();
  await hoja.getByLabel("Nombre").fill(nombre);
  await hoja.getByLabel("Teléfono").fill(telefono());
  await hoja.getByLabel("Personas").fill("45");
  await hoja.getByLabel("Fecha").fill(new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10));
  await hoja.getByLabel("Hora").selectOption("14:30");
  await hoja.getByText("Terraza", { exact: true }).click();
  await expect(hoja.getByText(/La mesa libre más grande a esa hora es para 10/)).toBeVisible();
  await captura(page, "anotar");
  await cabeEnPantalla(page, "dialog[open]");
  await hoja.getByRole("button", { name: "Anotar de todos modos" }).click();
  await expect(page.getByText(`Anotada: ${nombre}`)).toBeVisible();
  expect(await sql(`select estado::text, origen, personas, anticipo::int from reservaciones where cliente_nombre = '${nombre}'`)).toEqual([{ estado: "confirmada", origen: "telefono", personas: 45, anticipo: 0 }]);
});

test("si la mesa se alarga, avisa y pasa la reservación a otra", async ({ page }) => {
  const [nombre, mesa] = [unico("Fausto"), await nuevaMesa()];
  const [r] = await reservar(nombre, { min: 20 });
  await sql(`update reservaciones set mesa_id = ${mesa.id} where id = '${r!.id}'`);
  await entrar(page, "recepcion");
  const aviso = page.locator(`[data-alargada="${r!.folio}"]`);
  await expect(aviso).toContainText(`La mesa ${mesa.numero} no se ha desocupado`);
  await captura(page, "alargada");
  await cabeEnPantalla(page, "main");
  await aviso.getByRole("button", { name: new RegExp(`^Pasar a ${nombre} a la mesa`) }).click();
  await expect(aviso).toHaveCount(0);
  await expect(page.getByText(`${nombre} ahora tiene la mesa`)).toBeVisible();
  expect((await sql(`select mesa_id from reservaciones where id = '${r!.id}'`))[0]!.mesa_id).not.toBe(mesa.id);
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(aviso).toBeVisible();
  await mesa.cerrar();
  await expect(aviso).toHaveCount(0);
});

test("lista de espera: agregar y sentar", async ({ page }) => {
  const [nombre, mesa] = [unico("Lupita"), await nuevaMesa({ abierta: false })];
  await entrar(page, "recepcion");
  await page.getByRole("button", { name: "Agregar a la lista" }).click();
  const hoja = page.getByRole("dialog");
  await hoja.getByLabel("Nombre").fill(nombre);
  await hoja.getByLabel("Personas").fill("2");
  await hoja.getByRole("button", { name: "Agregar a la lista" }).click();
  await page.getByRole("button", { name: `Sentar a ${nombre}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: `Mesa ${mesa.numero}`, exact: true }).click();
  await expect(page.locator(`[data-espera="${nombre}"]`)).toHaveCount(0);
  expect(await sql(`select 1 from cuentas where mesa_id = ${mesa.id} and estado = 'abierta'`)).toHaveLength(1);
  await mesa.cerrar();
});

test("caja: abre, cobra una mesa y un pedido, y hace el corte", async ({ page }) => {
  test.skip(test.info().project.name !== "escritorio", "La caja es una sola");
  test.setTimeout(25_000);
  const mesa = await nuevaMesa();
  const [{ id }] = (await sql(`insert into pedidos (tipo_entrega, mesa_id, cuenta_id, cliente_nombre, subtotal, aviso_version, clave_cliente, estado) select 'mesa', ${mesa.id}, id, 'Ana', 389, 'p', gen_random_uuid(), 'entregado' from cuentas where mesa_id = ${mesa.id} returning id`)) as [{ id: string }];
  await sql(`insert into pedido_partidas (pedido_id, nombre_platillo, precio_unitario, cantidad) values ('${id}', 'T-bone rebanado', 389, 1)`);
  const [{ id: llevar, folio }] = (await sql(`insert into pedidos (tipo_entrega, cliente_nombre, cliente_telefono, subtotal, aviso_version, clave_cliente, estado) values ('recoger', 'Gilberto', '${telefono()}', 140, 'p', gen_random_uuid(), 'listo') returning id, folio`)) as [{ id: string; folio: number }];
  await sql(`insert into pedido_partidas (pedido_id, nombre_platillo, precio_unitario, cantidad) values ('${llevar}', 'Camotes asados', 140, 1)`);
  await entrar(page, "mostrador");
  await page.getByRole("button", { name: /^Caja/ }).click();
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Abrir caja" }).click();
  await expect(page.getByRole("dialog").getByText("Si está vacío, pon 0")).toBeVisible();
  await page.getByLabel("¿Cuánto efectivo hay en el cajón?").fill("1,000");
  await page.getByRole("dialog").getByRole("button", { name: "Abrir caja" }).click();
  await expect(page.getByRole("heading", { name: "En el cajón debe haber" })).toBeVisible();

  // Un gasto baja lo que debe haber; al anularlo, vuelve. Los dos quedan en la lista.
  const cajon = page.locator("[data-cajon]");
  const enCajon = async () => Number((await cajon.textContent())!.replace(/[^\d.]/g, ""));
  await page.getByRole("button", { name: "Registrar gasto" }).click();
  const gasto = page.getByRole("dialog", { name: "Registrar gasto" });
  await gasto.getByRole("button", { name: "Guardar gasto" }).click();
  for (const t of ["Escribe cuánto salió.", "Escribe en qué se gastó."]) await expect(gasto.getByText(t)).toBeVisible();
  await gasto.getByLabel("¿Cuánto salió del cajón?").fill("99,000");
  await gasto.getByLabel("¿En qué se gastó?").fill("Gas");
  await gasto.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(gasto.getByText(/En el cajón solo debe haber/)).toBeVisible();
  await gasto.getByLabel("¿Cuánto salió del cajón?").fill("200");
  await captura(page, "gasto");
  await cabeEnPantalla(page, "dialog[open]");
  const antes = await enCajon();
  await gasto.getByRole("button", { name: "Guardar gasto" }).click();
  await expect(page.getByText(/^Gasto registrado/)).toBeVisible();
  await expect.poll(enCajon).toBeLessThan(antes);
  await page.getByText(/^Ver cobros y gastos/).click();
  await page.getByRole("button", { name: "Anular el gasto de $200, Gas" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Anular el gasto" }).click();
  await expect(page.getByText(/lo anuló/)).toBeVisible();
  await expect.poll(enCajon).toBeGreaterThanOrEqual(antes);
  expect((await sql("select importe::int, motivo, anulado_en is not null anulado from caja_gastos"))).toEqual([{ importe: 200, motivo: "Gas", anulado: true }]);

  await page.getByRole("button", { name: `Cobrar $389, mesa ${mesa.numero}` }).click();
  await page.getByRole("dialog").getByText("Efectivo", { exact: true }).click();
  await page.getByLabel(/Cuánto te dan/).fill("500");
  await expect(page.getByText("Cambio: $111")).toBeVisible();
  await captura(page, "cobro");
  await page.getByRole("button", { name: "Ya cobré $389" }).click();
  await page.getByRole("button", { name: `Cerrar mesa ${mesa.numero}` }).click();
  await expect(page.locator(`[data-cuenta="${mesa.numero}"]`)).toHaveCount(0);

  await page.getByRole("button", { name: `Cobrar $140, pedido ${folio}` }).click();
  await page.getByRole("dialog").getByText("Tarjeta", { exact: true }).click();
  await page.getByRole("button", { name: "Ya cobré $140" }).click();
  await page.getByRole("button", { name: `Entregado, pedido ${folio}` }).click();
  await expect(page.locator(`[data-pedido="${folio}"]`)).toHaveCount(0);
  await captura(page, "caja");
  await cabeEnPantalla(page, "main");

  // Otras pruebas también cobran mientras tanto: se compara con lo que la caja registró.
  await page.getByRole("button", { name: "Hacer corte" }).click();
  await page.getByLabel("Efectivo en el cajón").fill("0");
  await page.getByLabel("Total en la terminal").fill("0");
  await expect(page.getByRole("dialog").getByText(/^Faltan \$/)).toBeVisible();
  await captura(page, "corte");
  await page.getByRole("button", { name: "Guardar el corte" }).click();
  await expect(page.getByRole("heading", { name: "La caja está cerrada" })).toBeVisible();
  const [t] = await sql("select esperado_efectivo::int e, contado_efectivo::int c from caja_turnos where not es_ejemplo order by cerrado_en desc limit 1");
  expect(t!.e).toBeGreaterThanOrEqual(1389);
  expect(t!.c).toBe(0);
});
