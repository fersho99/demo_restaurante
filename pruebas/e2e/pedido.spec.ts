import { expect } from "@playwright/test";
import { abrirPedido, agregar, cabeEnPantalla, continuar, irAPagar, sql, telefono, test } from "./apoyo";

test("pedido para recoger, de la carta al tablero", async ({ page }, info) => {
  const nombre = `Ana ${info.project.name}`;
  const tel = telefono();
  await page.goto("/");
  await agregar(page, "T-bone rebanado");
  const carta = page.locator("#menu");
  await expect(carta.getByRole("button", { name: "Agregar otro: T-bone rebanado" })).toBeFocused();
  await carta.getByRole("button", { name: "Agregar otro: T-bone rebanado" }).click();
  await agregar(page, "Camotes asados");
  await page.reload();
  await abrirPedido(page);
  const panel = page.getByRole("dialog");
  await expect(panel.locator("[data-total]")).toContainText("$863");
  const renglon = panel.locator('[data-renglon="Camotes asados"]');
  await renglon.getByText("Nota para la cocina").click();
  await renglon.getByRole("textbox").fill("Bien dorados");
  await panel.getByRole("link", { name: "Continuar" }).click();

  await page.getByRole("button", { name: "Continuar al pago" }).click();
  await expect(page.getByLabel("Nombre")).toBeFocused();
  await expect(page.getByText("Escribe un teléfono de 10 dígitos.")).toBeVisible();
  await expect(page.getByText("Acepta el aviso de privacidad para enviar tu pedido.")).toBeVisible();

  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Teléfono").fill(`(${tel.slice(0, 3)}) ${tel.slice(3, 6)}-${tel.slice(6)}`);
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  await page.getByText("Tarjeta que rechaza").click();
  await page.getByRole("button", { name: "Pagar $863" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "La tarjeta fue rechazada" })).toBeVisible();
  expect(await sql(`select 1 from pedidos where cliente_telefono = '${tel}'`)).toHaveLength(0);
  await page.getByText("Tarjeta que aprueba").click();
  await page.getByRole("button", { name: "Pagar $863" }).click();

  await expect(page).toHaveURL(/\/pedido\/[0-9a-f-]{36}$/);
  await expect(page.getByText("El restaurante ya lo recibió.")).toBeVisible();
  const wa = decodeURIComponent((await page.getByRole("link", { name: "Enviar también por WhatsApp" }).getAttribute("href"))!);
  expect(wa).toContain("2 x T-bone rebanado: $778");
  expect(wa).toContain("Nota: Bien dorados");
  expect(wa).toContain("pago simulado");
  await expect(page.getByRole("button", { name: /^Mi pedido/ })).toContainText("0");

  const [fila] = await sql(`select p.*, (select count(*)::int from pedido_partidas where pedido_id = p.id) partidas from pedidos p where cliente_nombre = '${nombre}'`);
  expect(fila).toMatchObject({ estado: "recibido", tipo_entrega: "recoger", cliente_telefono: tel, pago: "simulado", partidas: 2 });
  await sql(`update pedidos set estado = 'listo' where cliente_nombre = '${nombre}'`);
  await page.reload();
  await expect(page.getByText("Está listo.")).toBeVisible();
});

test("a domicilio suma el envío y pide dirección", async ({ page }) => {
  await page.goto("/");
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByRole("radio", { name: /A domicilio/ }).check();
  await page.getByLabel("Nombre").fill("Beto Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Continuar al pago" }).click();
  await expect(page.getByText("Escribe calle, número y colonia.")).toBeVisible();
  await page.getByLabel("Dirección de entrega").fill("Calle Ficticia 45, Ejemplo");
  await irAPagar(page);
  await page.getByRole("button", { name: "Pagar $90" }).click();
  await expect(page.getByText("A domicilio")).toBeVisible();
});

test("desde el QR de la mesa solo pide nombre", async ({ page }) => {
  await page.goto("/?mesa=5");
  await agregar(page, "Agua de piña");
  await continuar(page);
  await expect(page.getByText("Mesa 5")).toBeVisible();
  await expect(page.getByLabel("Teléfono")).toHaveCount(0);
  await page.getByLabel("Nombre").fill("Caro Prueba");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Enviar pedido/ }).click();
  await expect(page.getByText("Mesa 5")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();
});

test("si se cae la conexión avisa, y al reintentar no se duplica", async ({ page, context }, info) => {
  const nombre = `Dani ${info.project.name}`;
  await page.goto("/");
  await agregar(page, "Agua de piña");
  await continuar(page);
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  // El servidor guarda, pero la respuesta nunca llega al teléfono.
  await page.route("**/pedido", async (ruta) => {
    if (ruta.request().method() !== "POST") return ruta.continue();
    await ruta.fetch();
    await ruta.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: /^Pagar/ }).click();
  await expect(page.getByText(/No hay conexión/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: /^Pagar/ }).click();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();
  expect(await sql(`select 1 from pedidos where cliente_nombre = '${nombre}'`)).toHaveLength(1);
});

test("Escape cierra el pedido y regresa el foco", async ({ page }) => {
  await page.goto("/");
  await abrirPedido(page);
  await expect(page.getByText("Todavía no agregas nada.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: /^Mi pedido/ })).toBeFocused();
});

test("el carrito sugiere acompañamientos y permite volver a los datos", async ({ page }) => {
  await page.goto("/");
  await agregar(page, "T-bone rebanado");
  await abrirPedido(page);
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: "Agregar Ensalada de achicoria" }).click();
  await expect(panel.locator("[data-total]")).toContainText("$534");
  await expect(panel.locator('[data-renglon="Ensalada de achicoria"]')).toBeVisible();
  for (const n of ["Nachos gratinados", "Camotes asados", "Pastel de chocolate", "Agua de piña"]) await expect(panel.getByRole("button", { name: `Agregar ${n}` })).toBeVisible();
  await page.screenshot({ path: `test-results/carrito-${test.info().project.name}.png` });
  // Mientras se cierra conserva su acomodo en columna.
  expect(await page.locator("dialog.panel").evaluate((d: HTMLDialogElement) => { d.close(); const e = getComputedStyle(d); return [e.display, e.flexDirection]; })).toEqual(["flex", "column"]);
  await expect(panel).toBeHidden();
  await continuar(page);
  await page.getByLabel("Nombre").fill("Olga Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await page.screenshot({ path: `test-results/datos-${test.info().project.name}.png`, fullPage: true });
  await irAPagar(page);
  await cabeEnPantalla(page, "main");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/pago-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Cambiar mis datos" }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("Olga Prueba");
});
