import { expect, type Page } from "@playwright/test";
import { cabeEnPantalla, sql, telefono, test } from "./apoyo";

const dentroDe = (dias: number) => new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);

/** Un día por prueba: las horas tienen cupo. */
async function llenar(page: Page, nombre: string, tel: string, dias: number) {
  const f = page.getByRole("form", { name: "Reservar mesa" });
  await f.getByLabel("Nombre completo").fill(nombre);
  await f.getByLabel("Teléfono (WhatsApp)").fill(tel);
  await f.getByLabel("Personas").selectOption("7");
  await f.getByLabel("Fecha").fill(dentroDe(dias));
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
  await f.getByRole("button", { name: "Continuar al anticipo" }).click();
  for (const t of ["Escribe tu nombre.", "Escribe un teléfono de 10 dígitos.", "Elige cuántas personas son.", "Elige la fecha.", "Elige la hora.", "Elige una zona.", "Acepta el aviso de privacidad para reservar."])
    await expect(f.getByText(t)).toBeVisible();
  await expect(f.getByLabel("Nombre completo")).toBeFocused();

  const tel = telefono();
  await llenar(page, nombre, tel, info.project.name === "celular" ? 5 : 6);
  await expect(f.locator("[id$=-error]")).toHaveCount(0);
  await page.locator("#reservar").screenshot({ path: `test-results/reserva-${info.project.name}.png` });
  await f.getByRole("button", { name: "Continuar al anticipo" }).click();
  await expect(page.getByRole("heading", { name: "Paga tu anticipo" })).toBeFocused();
  await expect(f.getByText(/se descuenta de lo que pidan/)).toBeVisible();
  await cabeEnPantalla(page, "#reservar");
  await page.waitForTimeout(300);
  await page.locator("#reservar").screenshot({ path: `test-results/anticipo-${info.project.name}.png` });
  await f.getByText("Tarjeta que rechaza").click();
  await f.getByRole("button", { name: "Pagar $700" }).click();
  await expect(f.getByRole("alert")).toContainText("La tarjeta fue rechazada");
  expect(await sql(`select 1 from reservaciones where cliente_nombre = '${nombre}'`)).toHaveLength(0);
  await f.getByRole("button", { name: "Cambiar mis datos" }).click();
  await expect(f.getByLabel("Nombre completo")).toHaveValue(nombre);
  await f.getByRole("button", { name: "Continuar al anticipo" }).click();
  await f.getByText("Tarjeta que aprueba").click();
  await f.getByRole("button", { name: "Pagar $700" }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu reservación" })).toBeFocused();
  await expect(page.locator("#reservar dl")).toContainText("7 personas");
  await expect(page.locator("#reservar").getByText(/se descuenta de lo que pidan/)).toHaveCount(2);
  await page.waitForTimeout(900);
  await page.locator("#reservar").screenshot({ path: `test-results/reserva-hecha-${info.project.name}.png` });
  const wa = decodeURIComponent((await page.getByRole("link", { name: "Confirmar por WhatsApp" }).getAttribute("href"))!);
  expect(wa).toContain(`A nombre de ${nombre}`);
  const [r] = await sql(`select estado, personas, anticipo::int, pago, hora::text, zona, cliente_telefono from reservaciones where cliente_nombre = '${nombre}'`);
  expect(r).toEqual({ estado: "pendiente", personas: 7, anticipo: 700, pago: "simulado", hora: "14:30:00", zona: "Terraza", cliente_telefono: tel });
});

test("si se cae la conexión conserva lo escrito y no reserva dos veces", async ({ page }, info) => {
  const nombre = `Luz ${info.project.name}`;
  await page.goto("/");
  const f = await llenar(page, nombre, telefono(), info.project.name === "celular" ? 7 : 8);
  await f.getByRole("button", { name: "Continuar al anticipo" }).click();
  const pagar = f.getByRole("button", { name: "Pagar $700" });
  await expect(pagar).toBeVisible();
  await page.route("**/", async (ruta) => {
    if (ruta.request().method() !== "POST") return ruta.continue();
    await ruta.fetch();
    await ruta.abort();
  }, { times: 1 });
  await pagar.click();
  await expect(f.getByRole("alert")).toContainText("No hay conexión");
  await pagar.click();
  await expect(page.getByRole("heading", { name: "Recibimos tu reservación" })).toBeVisible();
  expect(await sql(`select 1 from reservaciones where cliente_nombre = '${nombre}'`)).toHaveLength(1);
});

test("solo ofrece las horas con mesa donde cabe el grupo", async ({ page, request }, info) => {
  const dia = dentroDe(info.project.name === "celular" ? 40 : 41);
  // Se apartan todas las mesas de 6 asientos o más, a las 2 p.m.
  await sql(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado)
    select 'Grupo', '${telefono()}', asientos, '${dia}', '14:00', 'Terraza', 'p', gen_random_uuid(), 'confirmada' from mesas where activa and reservable and asientos >= 6 order by asientos desc`);
  expect((await request.get("/api/reservas?fecha=ayer")).status()).toBe(400);
  await page.goto("/");
  const f = page.getByRole("form", { name: "Reservar mesa" });
  await f.getByLabel("Personas").selectOption("5");
  await f.getByLabel("Fecha").fill(dia);
  const hora = (h: string) => f.getByLabel("Hora").locator(`option[value="${h}"]`);
  await expect(hora("14:30")).toHaveText(/solo hasta 4$/);
  await expect(hora("14:30")).toBeDisabled();
  await expect(hora("10:30")).toBeEnabled();
  await expect(f.getByText("¿Son más de 10?")).toBeVisible();
  await f.getByLabel("Personas").selectOption("4");
  await expect(hora("14:30")).toBeEnabled();
});
