import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { cabeEnPantalla, sql, test } from "./apoyo";

async function entrar(page: Page, quien: string) {
  await page.goto("/panel");
  await page.getByLabel("Correo").fill(`${quien}@local.test`);
  await page.getByLabel("Contraseña").fill("solo-en-local");
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("cada quien ve lo suyo", async ({ page, request }) => {
  expect((await request.get("/panel")).headers()).toMatchObject({ "x-robots-tag": "noindex, nofollow" });
  expect((await request.get("/panel/estado")).status()).toBe(401);
  await entrar(page, "caja");
  await expect(page.locator("main").getByRole("alert")).toContainText("solo para el dueño y el gerente");
  await entrar(page, "encargado");
  await expect(page.getByRole("heading", { name: /^\d+ platillos$/ })).toBeVisible();
  await expect(page.getByRole("group", { name: "Qué ver" }).getByRole("button")).toHaveText(["Menú", "Equipo", "Página"]);
  expect(await (await page.request.get("/panel/estado")).text()).not.toMatch(/venta|efectivo|saldo/);
});

test("las ventas, quién atendió y el archivo del contador", async ({ page }, info) => {
  await entrar(page, "dueno");
  // En un celular común, las cinco pestañas caben en un renglón.
  const pestanas = page.getByRole("group", { name: "Qué ver" }).getByRole("button");
  await expect(pestanas).toHaveCount(5);
  const tamano = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(async () => new Set(await pestanas.evaluateAll((b) => b.map((x) => x.getBoundingClientRect().top))).size).toBe(1);
  await page.screenshot({ path: `test-results/adm-dueno-375.png` });
  await page.setViewportSize(tamano);
  await expect(page.getByText("Incluye ventas de ejemplo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Requiere tu atención" })).toBeVisible();
  await cabeEnPantalla(page, "main");
  await page.getByRole("button", { name: "7 días" }).click();
  await expect(page.getByText(/que los 7 días anteriores/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "¿Qué día se vendió más?" })).toBeVisible();
  await expect(page.getByRole("row", { name: /^Luis/ })).toBeVisible();
  await page.getByText("Ver en tabla").first().click();
  await expect(page.getByRole("table").first().locator("tbody tr")).toHaveCount(7);
  await cabeEnPantalla(page, "main");
  await page.screenshot({ path: `test-results/panel-7-${info.project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "4 semanas" }).click();
  await cabeEnPantalla(page, "main");
  const [archivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar para el contador" }).click()]);
  expect(archivo.suggestedFilename()).toMatch(/^ventas-\d{4}-\d\d-\d\d-a-\d{4}-\d\d-\d\d\.csv$/);
  const filas = (await readFile((await archivo.path())!, "utf8")).trim().split("\r\n");
  expect(filas).toHaveLength(30);
  expect(filas[0]).toContain("Venta total");
  const [, mesas, llevar, total] = filas[5]!.split(",").map(Number) as [number, number, number, number];
  expect(total).toBeCloseTo(mesas + llevar, 2);
  expect(filas.at(-1)).toBe("Incluye ventas de ejemplo");
});

test("el dueño agrega una mesa, la corrige y la desactiva", async ({ page }, info) => {
  const numero = String(1000 + Math.floor(Math.random() * 8999));
  await entrar(page, "dueno");
  await page.getByRole("button", { name: "Mesas", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Caben \d+ personas$/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: "3 horas" })).toBeChecked();
  await expect(page.getByText("a las 5 p.m.")).toBeVisible();
  await cabeEnPantalla(page, "main");
  await page.screenshot({ path: `test-results/panel-mesas-${info.project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: "Agregar una mesa" }).click();
  const hoja = page.getByRole("dialog");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(hoja.getByText("¿Cuántos caben?")).toBeVisible();
  await hoja.getByLabel("Número").fill("3");
  await hoja.getByLabel("Asientos").fill("5");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(hoja.getByRole("alert")).toContainText("Ya hay una mesa con ese número");
  await hoja.getByLabel("Número").fill(numero);
  await hoja.getByLabel(/Se puede reservar/).uncheck();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/panel-mesa-nueva-${info.project.name}.png` });
  await cabeEnPantalla(page, "dialog[open]");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: `Editar mesa ${numero}`, exact: true }).click();
  await page.getByRole("dialog").getByLabel("Asientos").fill("6");
  await page.getByRole("dialog").getByRole("button", { name: "Guardar", exact: true }).click();
  await expect.poll(async () => (await sql(`select asientos, reservable, activa from mesas where numero = ${numero}`))[0]).toEqual({ asientos: 6, reservable: false, activa: true });
  await page.getByRole("button", { name: `Editar mesa ${numero}`, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desactivar esta mesa" }).click();
  await expect(page.getByRole("region", { name: "Desactivadas" }).getByRole("button", { name: `Editar mesa ${numero}`, exact: true })).toBeVisible();
});
