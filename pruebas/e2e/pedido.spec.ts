import { expect } from "@playwright/test";
import { abrirPedido, agregar, continuar, sql, telefono, test } from "./apoyo";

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

  await page.getByRole("button", { name: /Enviar pedido/ }).click();
  await expect(page.getByLabel("Nombre")).toBeFocused();
  await expect(page.getByText("Escribe un teléfono de 10 dígitos.")).toBeVisible();
  await expect(page.getByText("Acepta el aviso de privacidad para enviar tu pedido.")).toBeVisible();

  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Teléfono").fill(`(${tel.slice(0, 3)}) ${tel.slice(3, 6)}-${tel.slice(6)}`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Enviar pedido de $863" }).click();

  await expect(page).toHaveURL(/\/pedido\/[0-9a-f-]{36}$/);
  await expect(page.getByText("El restaurante ya lo recibió.")).toBeVisible();
  const wa = decodeURIComponent((await page.getByRole("link", { name: "Enviar también por WhatsApp" }).getAttribute("href"))!);
  expect(wa).toContain("2 x T-bone rebanado: $778");
  expect(wa).toContain("Nota: Bien dorados");
  await expect(page.getByRole("button", { name: /^Mi pedido/ })).toContainText("0");

  const [fila] = await sql(`select p.*, (select count(*)::int from pedido_partidas where pedido_id = p.id) partidas from pedidos p where cliente_nombre = '${nombre}'`);
  expect(fila).toMatchObject({ estado: "recibido", tipo_entrega: "recoger", cliente_telefono: tel, partidas: 2 });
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
  await page.getByRole("button", { name: "Enviar pedido de $90" }).click();
  await expect(page.getByText("Escribe calle, número y colonia.")).toBeVisible();
  await page.getByLabel("Dirección de entrega").fill("Calle Ficticia 45, Ejemplo");
  await page.getByRole("button", { name: /Enviar pedido/ }).click();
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
  // El servidor guarda, pero la respuesta nunca llega al teléfono.
  await page.route("**/pedido", async (ruta) => {
    if (ruta.request().method() !== "POST") return ruta.continue();
    await ruta.fetch();
    await ruta.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: /Enviar pedido/ }).click();
  await expect(page.getByText(/No hay conexión/)).toBeVisible();
  await expect(page.getByLabel("Nombre")).toHaveValue(nombre);
  await context.setOffline(false);
  await page.getByRole("button", { name: /Enviar pedido/ }).click();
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
