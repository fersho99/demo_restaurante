import { type Browser, expect, type Page } from "@playwright/test";
import { cabeEnPantalla, nuevaMesa, sql, test } from "./apoyo";

const captura = async (page: Page, nombre: string) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `test-results/cocina-${nombre}-${test.info().project.name}.png` });
};
async function entrar(page: Page, quien = "cocina", ruta = "/cocina") {
  await page.goto(ruta);
  await page.getByLabel("Correo").fill(`${quien}@local.test`);
  await page.getByLabel("Contraseña").fill("solo-en-local");
  await page.getByRole("button", { name: "Entrar" }).click();
}
async function otra(browser: Browser, ruta: string) {
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-real-ip": `10.9.${Math.floor(Math.random() * 256)}.7` } });
  const page = await contexto.newPage();
  await page.goto(ruta);
  return page;
}
const comanda = (page: Page, folio: unknown) => page.locator(`[data-pedido="${folio}"]`);
const listo = (page: Page, folio: unknown) => page.locator(`[data-listo="${folio}"]`);

/** Uno para recoger, guardado como lo guarda la web. */
async function paraLlevar(nombre: string) {
  const [{ r }] = (await sql(`select crear_pedido(jsonb_build_object('clave_cliente', gen_random_uuid(), 'nombre', '${nombre}', 'telefono', '662${Math.floor(1e6 + Math.random() * 8e6)}',
    'tipo_entrega', 'recoger', 'acepta_aviso', true, 'pago', 'simulado', 'total_visto', 140,
    'partidas', jsonb_build_array(jsonb_build_object('platillo_id', (select id from platillos where slug = 'camotes-asados'), 'cantidad', 1, 'notas', ''),
      jsonb_build_object('platillo_id', (select id from platillos where slug = 'jugo-de-naranja'), 'cantidad', 1, 'notas', 'Sin hielo')))) r`)) as [{ r: { id: string } }];
  return (await sql(`select id, folio from pedidos where id = '${r.id}'`))[0] as { id: string; folio: number };
}

test("solo entra cocina o el encargado, con una sesión aparte de la del mesero", async ({ page, request }) => {
  expect((await request.get("/cocina")).headers()).toMatchObject({ "x-robots-tag": "noindex, nofollow" });
  expect((await request.get("/cocina/estado")).status()).toBe(401);
  await entrar(page, "mesero");
  await expect(page.locator("main").getByRole("alert")).toContainText("no tiene acceso");
  await cabeEnPantalla(page, "main");
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Cocina", exact: true })).toBeVisible();
  const galletas = await page.context().cookies();
  expect(galletas.map((g) => g.name).sort()).toEqual(["cocina_acceso", "cocina_renovar"]);
  for (const g of galletas) expect(g).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/cocina" });
  await page.context().clearCookies({ name: "cocina_acceso" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Cocina", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entra a la cocina" })).toBeVisible();
});

test("del celular del cliente a la cocina, al mesero y a la mesa", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const m = await nuevaMesa();
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Cocina", exact: true })).toBeVisible();
  const ana = await otra(browser, m.ruta);
  await ana.getByRole("button", { name: "Entrar a la cuenta" }).first().click();
  const nombre = ana.getByRole("dialog", { name: "¿Cómo te llamas?" });
  await nombre.getByLabel("Nombre").fill("Ana");
  await nombre.getByRole("button", { name: "Entrar a la cuenta" }).click();
  await ana.getByRole("link", { name: "Menú", exact: true }).click();
  await ana.getByRole("button", { name: "Agregar T-bone rebanado", exact: true }).click();
  await ana.getByRole("button", { name: /^Ver mi pedido/ }).click();
  await ana.getByRole("dialog", { name: "Tu pedido" }).getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(ana.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();

  const [{ folio }] = (await m.pedidos()) as [{ folio: number }];
  const c = comanda(page, folio);
  await expect(c).toContainText(`Mesa ${m.numero}`, { timeout: 8000 });
  await expect(c).toContainText("Ana");
  await expect(page).toHaveTitle(/^\(\d+\) Cocina$/);
  await c.getByRole("button", { name: /^Empezar/ }).click();
  await expect(c).toHaveAttribute("data-estado", "en_cocina");
  await expect(ana.getByText("Preparándose").first()).toBeVisible({ timeout: 8000 });

  const luis = await otra(browser, "/mesero");
  // Cuenta las veces que la pantalla del mesero hace sonar el celular.
  await luis.addInitScript(() => {
    const w = window as unknown as { sonidos: number };
    w.sonidos = 0;
    Object.defineProperty(navigator, "vibrate", { value: () => { w.sonidos++; return true; } });
  });
  await entrar(luis, "mesero", "/mesero");
  await expect(luis.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  await luis.waitForTimeout(1000);
  const antes = await luis.evaluate(() => (window as unknown as { sonidos: number }).sonidos);
  await page.waitForTimeout(600);
  await c.getByRole("button", { name: /^Listo/ }).click();
  await expect(c).toHaveCount(0);
  await expect(listo(page, folio)).toContainText("Avisamos");
  await expect(listo(page, folio).getByRole("button", { name: /^Entregado/ })).toHaveCount(0);
  await expect(ana.getByText("Listo para servir").first()).toBeVisible({ timeout: 8000 });
  const aviso = luis.locator('[data-aviso="listo"]').filter({ hasText: new RegExp(`mesa ${m.numero}(?!\\d)`, "i") });
  await expect(aviso).toBeVisible({ timeout: 8000 });
  expect(await luis.evaluate(() => (window as unknown as { sonidos: number }).sonidos)).toBeGreaterThan(antes);
  await aviso.getByRole("button", { name: /^Servido/ }).click();
  await expect(listo(page, folio)).toHaveCount(0, { timeout: 8000 });
});

test("para llevar: tachar, deshacer y entregar; dos tabletas ven lo mismo", async ({ page, browser }) => {
  test.setTimeout(40_000);
  const p = await paraLlevar("Carlos Prueba");
  const estado = async () => (await sql(`select estado from pedidos where id = '${p.id}'`))[0]!.estado;
  await entrar(page);
  const c = comanda(page, p.folio);
  await expect(c).toContainText(`Carlos Prueba, pedido ${p.folio}`);
  await expect(c).toContainText("Sin hielo");
  await expect(c).not.toContainText("$");
  // Dos toques seguidos no lo dan por listo.
  await c.getByRole("button", { name: /^Empezar/ }).dblclick();
  await expect.poll(estado).toBe("en_cocina");
  await page.waitForTimeout(600);
  expect(await estado()).toBe("en_cocina");
  // Tachar los dos sin esperar entre uno y otro.
  await c.getByRole("button", { name: /Camotes asados/ }).click();
  await c.getByRole("button", { name: /Jugo de naranja/ }).click();
  for (const n of [/Camotes asados/, /Jugo de naranja/]) await expect(c.getByRole("button", { name: n })).toHaveAttribute("aria-pressed", "true");
  const segunda = await otra(browser, "/cocina");
  await entrar(segunda, "encargado");
  await expect(comanda(segunda, p.folio).getByRole("button", { name: /Jugo de naranja/ })).toHaveAttribute("aria-pressed", "true");

  await c.getByRole("button", { name: /^Listo/ }).click();
  await expect(listo(page, p.folio)).toBeVisible();
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(c).toHaveAttribute("data-estado", "en_cocina");
  await page.waitForTimeout(600);
  await c.getByRole("button", { name: /^Listo/ }).click();
  await page.waitForTimeout(600);
  await listo(page, p.folio).getByRole("button", { name: /^Entregado/ }).click();
  await expect(listo(page, p.folio)).toHaveCount(0);
  await expect.poll(estado).toBe("entregado");
  await expect(comanda(segunda, p.folio)).toHaveCount(0, { timeout: 8000 });
});

test("un toque equivocado se corrige, y solo el encargado cancela", async ({ page, browser }) => {
  const p = await paraLlevar("Diana Prueba");
  await entrar(page);
  const c = comanda(page, p.folio);
  await c.getByRole("button", { name: /^Empezar/ }).click();
  await c.getByRole("button", { name: /^Ver pedido/ }).click();
  const hoja = page.getByRole("dialog", { name: "Para llevar" });
  await expect(hoja).toContainText("Sin hielo");
  await expect(hoja.getByRole("button", { name: /Cancelar/ })).toHaveCount(0);
  await hoja.getByRole("button", { name: "Regresar a nuevos" }).click();
  await expect(c).toHaveAttribute("data-estado", "recibido");

  const elena = await otra(browser, "/cocina");
  await entrar(elena, "encargado");
  await comanda(elena, p.folio).getByRole("button", { name: /^Ver pedido/ }).click();
  const suya = elena.getByRole("dialog", { name: "Para llevar" });
  await expect(suya).toContainText("$140");
  await suya.getByRole("button", { name: "Cancelar el pedido" }).click();
  await captura(elena, "cancelar");
  await suya.getByRole("button", { name: "Sí, cancelar el pedido" }).click();
  await expect(comanda(elena, p.folio)).toHaveCount(0);
  await expect(c).toHaveCount(0, { timeout: 8000 });
});

test("el sonido dice la verdad y sin conexión avisa", async ({ page, context }) => {
  test.setTimeout(30_000);
  const largo = await paraLlevar("X".repeat(60));
  await sql(`update pedidos set notas = '${"Y".repeat(90)}' where id = '${largo.id}'`);
  await sql(`update pedido_partidas set notas = '${"Z".repeat(90)}' where pedido_id = '${largo.id}'`);
  await entrar(page);
  await expect(comanda(page, largo.folio)).toBeVisible();
  const boton = page.getByRole("button", { name: /onido/ });
  await expect(boton).toHaveText("Sonido activado");
  await boton.click();
  await expect(boton).toHaveText("Activar sonido");
  await boton.click();
  await expect(boton).toHaveText("Sonido activado");
  await cabeEnPantalla(page, "main");
  await context.setOffline(true);
  await expect(page.getByText("No están llegando pedidos nuevos")).toBeVisible({ timeout: 12_000 });
  await context.setOffline(false);
  await expect(page.getByText("No están llegando pedidos nuevos")).toBeHidden({ timeout: 8000 });
});
