import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { cabeEnPantalla, test } from "./apoyo";

async function entrar(page: Page, quien: string) {
  await page.goto("/panel");
  await page.getByLabel("Correo").fill(`${quien}@local.test`);
  await page.getByLabel("Contraseña").fill("solo-en-local");
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("solo entra el dueño", async ({ page, request }) => {
  expect((await request.get("/panel")).headers()).toMatchObject({ "x-robots-tag": "noindex, nofollow" });
  expect((await request.get("/panel/estado")).status()).toBe(401);
  for (const quien of ["encargado", "caja"]) {
    await entrar(page, quien);
    await expect(page.locator("main").getByRole("alert")).toContainText("solo para el dueño");
  }
});

test("las ventas, quién atendió y el archivo del contador", async ({ page }, info) => {
  await entrar(page, "dueno");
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
