import { expect } from "@playwright/test";
import { abrirPedido, agregar, continuar, irAPagar, sql, telefono, test } from "./apoyo";

test.describe.configure({ mode: "serial" });

const revalidar = (request: import("@playwright/test").APIRequestContext) =>
  request.post("/api/revalidar", { headers: { authorization: "Bearer secreto-local-solo-para-pruebas" } });

async function restablecer(request: import("@playwright/test").APIRequestContext) {
  await sql("update negocio set version = 'avanzado', pago_anticipado = true, whatsapp = '526620000000'");
  await sql("update platillos set disponible = true, precio = 85 where slug = 'camotes-asados'");
  await sql("update platillos set precio = 55 where slug = 'jugo-de-naranja'");
  await revalidar(request);
}
test.beforeEach(({ request }) => restablecer(request));
test.afterAll(({ request }) => restablecer(request));

/** Espera la consulta que la página hace sola al abrir. Si cayera después del cambio, la página se enteraría antes de tocar Pagar. */
async function abrirAlDia(page: import("@playwright/test").Page) {
  const consulta = page.waitForResponse("**/api/menu");
  await page.goto("/");
  await consulta;
}

test("se agota mientras el cliente arma su pedido", async ({ page, request }) => {
  await abrirAlDia(page);
  await agregar(page, "Camotes asados");
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Eli Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  await sql("update platillos set disponible = false where slug = 'camotes-asados'");
  await page.getByRole("button", { name: /^Pagar/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Se acaba de agotar" })).toBeVisible();
  await abrirPedido(page);
  await page.getByRole("button", { name: "Quitar", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Pagar $55" }).click();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();

  expect((await revalidar(request)).status()).toBe(200);
  await page.goto("/");
  await expect(page.locator("#menu li").filter({ has: page.getByRole("heading", { name: "Camotes asados" }) })).toContainText("Agotado");
});

test("cambia un precio antes de enviar", async ({ page }) => {
  await abrirAlDia(page);
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Fer Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  await sql("update platillos set precio = 60 where slug = 'jugo-de-naranja'");
  await page.getByRole("button", { name: "Pagar $55" }).click();
  await expect(page.getByText(/Cambió un precio/)).toBeVisible();
  await page.getByRole("button", { name: "Pagar $60" }).click();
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
  await expect(page.locator("#promociones, #reservar, [data-foto], main img")).toHaveCount(0);
  expect((await request.get("/pedido")).status()).toBe(404);
  await page.screenshot({ path: "test-results/basico.png" });
});

test("sin pago anticipado se envía directo y se paga al recibir, sin esperar a la caché", async ({ page }) => {
  await sql("update negocio set pago_anticipado = false");
  await page.goto("/");
  await agregar(page, "Jugo de naranja");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Iris Prueba");
  await page.getByLabel("Teléfono").fill(telefono());
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Enviar pedido de $55" }).click();
  await expect(page.getByText(/Pagas al recibir/)).toBeVisible();
});

test("con las reservaciones en pausa no aparecen la sección ni el enlace", async ({ page, request }) => {
  await sql("update negocio set acepta_reservaciones = false");
  await revalidar(request);
  await page.goto("/");
  await expect(page.locator('#reservar, a[href$="#reservar"]')).toHaveCount(0);
  await expect(page.locator("#inicio").getByRole("link", { name: "Cómo llegar" })).toBeVisible();
  await sql("update negocio set acepta_reservaciones = true");
  await revalidar(request);
});

test("al cambiar el WhatsApp, la confirmación usa el nuevo sin esperar", async ({ page }) => {
  const [p] = await sql("select token_seguimiento t from pedidos where estado = 'recibido' limit 1");
  const enlace = page.getByRole("link", { name: "Enviar también por WhatsApp" });
  await page.goto(`/pedido/${p!.t}`);
  await expect(enlace).toHaveAttribute("href", /526620000000/);
  await sql("update negocio set whatsapp = '526620000099'");
  await page.reload();
  await expect(enlace).toHaveAttribute("href", /526620000099/);
});

test("cocina marca algo agotado y la portada lo muestra", async ({ page, browser }) => {
  test.setTimeout(30_000);
  const portada = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  const camotes = portada.locator("#menu li").filter({ has: portada.getByRole("heading", { name: "Camotes asados" }) });
  await portada.goto("/");
  await expect(camotes).not.toContainText("Agotado");
  await page.goto("/cocina");
  await page.getByLabel("Correo").fill("cocina@local.test");
  await page.getByLabel("Contraseña").fill("solo-en-local");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: /^Se acabó algo/ }).click();
  const hoja = page.getByRole("dialog", { name: "¿Qué se acabó?" });
  await hoja.getByLabel("Buscar platillo").fill("camotes");
  await hoja.getByRole("button", { name: "Se acabó, Camotes asados" }).click();
  await expect(hoja.getByRole("region", { name: "Agotados" })).toContainText("Camotes asados");
  await expect.poll(async () => (await sql("select disponible from platillos where slug = 'camotes-asados'"))[0]!.disponible).toBe(false);
  await expect(async () => {
    await portada.goto("/");
    await expect(camotes).toContainText("Agotado", { timeout: 1500 });
  }).toPass({ timeout: 10_000 });
  await hoja.getByRole("button", { name: "Ya hay, Camotes asados" }).click();
  await expect(hoja.getByRole("region", { name: "Agotados" })).toHaveCount(0);
});
