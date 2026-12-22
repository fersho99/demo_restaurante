import { expect } from "@playwright/test";
import { abrirPedido, agregar, continuar, sql, telefono, test } from "./apoyo";

test.describe.configure({ mode: "serial" });

const revalidar = (request: import("@playwright/test").APIRequestContext) =>
  request.post("/api/revalidar", { headers: { authorization: "Bearer secreto-local-solo-para-pruebas" } });

async function restablecer(request: import("@playwright/test").APIRequestContext) {
  await sql("update negocio set version = 'avanzado'");
  await sql("update platillos set disponible = true, precio = 85 where slug = 'camotes-asados'");
  await sql("update platillos set precio = 55 where slug = 'jugo-de-naranja'");
  await revalidar(request);
}
test.beforeEach(({ request }) => restablecer(request));
test.afterAll(({ request }) => restablecer(request));

test("se agota mientras el cliente arma su pedido", async ({ page, request }) => {
  await page.goto("/");
  await agregar(page, "Camotes asados");
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Eli Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await sql("update platillos set disponible = false where slug = 'camotes-asados'");
  await page.getByRole("button", { name: /Enviar pedido/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Se acaba de agotar" })).toBeVisible();
  await abrirPedido(page);
  await page.getByRole("button", { name: "Quitar", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Enviar pedido de $55" }).click();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();

  expect((await revalidar(request)).status()).toBe(200);
  await page.goto("/");
  await expect(page.locator("#menu li").filter({ has: page.getByRole("heading", { name: "Camotes asados" }) })).toContainText("Agotado");
});

test("cambia un precio antes de enviar", async ({ page }) => {
  await page.goto("/");
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Fer Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await sql("update platillos set precio = 60 where slug = 'jugo-de-naranja'");
  await page.getByRole("button", { name: "Enviar pedido de $55" }).click();
  await expect(page.getByText(/Cambió un precio/)).toBeVisible();
  await page.getByRole("button", { name: "Enviar pedido de $60" }).click();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();
});

test("la promoción de hoy va primero y la de otro día no se puede agregar", async ({ page, request }) => {
  const dias = await sql("select id, dias from promociones");
  await sql("update promociones set dias = '{}'::smallint[] || extract(dow from now() at time zone 'America/Hermosillo')::smallint where titulo like 'Taco%'");
  await sql("update promociones set dias = '{}'::smallint[] || ((extract(dow from now() at time zone 'America/Hermosillo')::int + 1) % 7)::smallint where titulo like 'Costilla%'");
  await revalidar(request);
  await page.goto("/");
  const promos = page.locator("#promociones");
  await expect(promos.getByRole("heading", { level: 3 }).first()).toHaveText(/^Taco/);
  await expect(promos.getByRole("button", { name: /^Agregar/ })).toHaveCount(1);
  await promos.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/promo-taco.png" });
  for (const d of dias) await sql(`update promociones set dias = '{${(d.dias as number[]).join()}}' where id = '${d.id}'`);
  await revalidar(request);
});

test("versión Básica: menú y WhatsApp, sin fotos ni pedidos", async ({ page, request }) => {
  await sql("update negocio set version = 'basico'");
  await revalidar(request);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Pedir T-bone rebanado por WhatsApp" })).toHaveAttribute("href", /wa\.me/);
  await expect(page.getByRole("button", { name: /Mi pedido/ })).toHaveCount(0);
  await expect(page.locator("#promociones, #especialidad, main img")).toHaveCount(0);
  expect((await request.get("/pedido")).status()).toBe(404);
  await page.screenshot({ path: "test-results/basico.png" });
});
