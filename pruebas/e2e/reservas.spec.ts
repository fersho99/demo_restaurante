import { expect, type Page } from "@playwright/test";
import { sql, telefono, test } from "./apoyo";

const dentroDe = (dias: number) => new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);

async function llenar(page: Page, nombre: string, tel: string) {
  const f = page.getByRole("form", { name: "Reservar mesa" });
  await f.getByLabel("Nombre completo").fill(nombre);
  await f.getByLabel("Teléfono (WhatsApp)").fill(tel);
  await f.getByText("8+", { exact: true }).click();
  await f.getByLabel("Fecha").fill(dentroDe(5));
  await f.getByLabel("Hora").selectOption("14:30");
  await f.getByText("Terraza", { exact: true }).click();
  await f.getByRole("checkbox").check();
  return f;
}

test("reserva una mesa y la ofrece por WhatsApp", async ({ page }, info) => {
  const nombre = `Ivo ${info.project.name}`;
  await page.goto("/");
  await page.locator("#inicio").getByRole("link", { name: "Reservar mesa" }).click();
  await expect(page.getByRole("heading", { name: "Reserva tu mesa" })).toBeInViewport();
  const f = page.getByRole("form", { name: "Reservar mesa" });
  await f.getByRole("button", { name: "Reservar mesa" }).click();
  for (const t of ["Escribe tu nombre.", "Escribe un teléfono de 10 dígitos.", "Elige cuántas personas son.", "Elige la fecha.", "Elige la hora.", "Elige una zona.", "Acepta el aviso de privacidad para reservar."])
    await expect(f.getByText(t)).toBeVisible();
  await expect(f.getByLabel("Nombre completo")).toBeFocused();

  const tel = telefono();
  await llenar(page, nombre, tel);
  await expect(f.locator("[id$=-error]")).toHaveCount(0);
  await page.locator("#reservar").screenshot({ path: `test-results/reserva-${info.project.name}.png` });
  await f.getByRole("button", { name: "Reservar mesa" }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu reservación" })).toBeFocused();
  await expect(page.locator("#reservar dl")).toContainText("8 o más personas");
  await page.waitForTimeout(900);
  await page.locator("#reservar").screenshot({ path: `test-results/reserva-hecha-${info.project.name}.png` });
  const wa = decodeURIComponent((await page.getByRole("link", { name: "Confirmar por WhatsApp" }).getAttribute("href"))!);
  expect(wa).toContain(`A nombre de ${nombre}`);
  const [r] = await sql(`select estado, personas, hora::text, zona, cliente_telefono from reservaciones where cliente_nombre = '${nombre}'`);
  expect(r).toEqual({ estado: "pendiente", personas: 8, hora: "14:30:00", zona: "Terraza", cliente_telefono: tel });
});

test("si se cae la conexión conserva lo escrito y no reserva dos veces", async ({ page }, info) => {
  const nombre = `Luz ${info.project.name}`;
  await page.goto("/");
  const f = await llenar(page, nombre, telefono());
  await page.route("**/", async (ruta) => {
    if (ruta.request().method() !== "POST") return ruta.continue();
    await ruta.fetch();
    await ruta.abort();
  }, { times: 1 });
  await f.getByRole("button", { name: "Reservar mesa" }).click();
  await expect(f.getByRole("alert")).toContainText("No hay conexión");
  await expect(f.getByLabel("Nombre completo")).toHaveValue(nombre);
  await f.getByRole("button", { name: "Reservar mesa" }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu reservación" })).toBeVisible();
  expect(await sql(`select 1 from reservaciones where cliente_nombre = '${nombre}'`)).toHaveLength(1);
});
