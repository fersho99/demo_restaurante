import { expect, type Page } from "@playwright/test";
import { cabeEnPantalla, sql, test } from "./apoyo";

test.setTimeout(30_000);

async function entrar(page: Page, quien: string, clave = "solo-en-local", zona = "panel") {
  await page.goto(`/${zona}`);
  await page.getByLabel("Usuario o correo").fill(quien);
  await page.getByLabel("Contraseña").fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
}
const ver = (page: Page, vista: string) => page.getByRole("group", { name: "Qué ver" }).getByRole("button", { name: vista, exact: true }).click();
const guardar = async (page: Page) => {
  await page.getByRole("dialog").getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};
/** En celular y en computadora, sin nada fuera de la pantalla. */
async function retratar(page: Page, nombre: string, bloque = "main") {
  await cabeEnPantalla(page, bloque);
  const antes = page.viewportSize()!;
  await page.waitForTimeout(350);
  await page.screenshot({ path: `test-results/adm-${nombre}-celular.png`, fullPage: bloque === "main" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: `test-results/adm-${nombre}-escritorio.png`, fullPage: bloque === "main" });
  await page.setViewportSize(antes);
}

test("un platillo nuevo con foto sale en la página, y agotado u oculto también se nota", async ({ page, context }) => {
  await entrar(page, "encargado@local.test");
  await retratar(page, "menu");
  await page.getByRole("button", { name: "Agregar un platillo", exact: true }).click();
  const hoja = page.getByRole("dialog");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(hoja.getByText("Escribe el nombre.")).toBeVisible();
  await expect(hoja.getByText("Escribe el precio.")).toBeVisible();

  await hoja.getByLabel("Elegir foto").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("no soy una foto") });
  await expect(hoja.getByText(/No pudimos abrir esa foto/)).toBeVisible();
  const subida = page.waitForRequest("**/panel/foto");
  await hoja.getByLabel("Elegir foto").setInputFiles("public/demo/tacos-dorados.webp");
  expect((await subida).headers()["content-type"]).toBe("image/webp");
  await expect(hoja.getByRole("button", { name: "Quitar foto" })).toBeVisible();
  await hoja.getByLabel("Nombre").fill("Quesadilla de prueba");
  await expect(hoja.getByText("Escribe el nombre.")).toHaveCount(0);
  await hoja.getByLabel("Precio").fill("$1,098.50");
  await hoja.getByLabel("Categoría", { exact: true }).selectOption("Postres");
  await hoja.getByLabel("Lugar en la categoría").selectOption("Al principio");
  await hoja.getByLabel(/Qué lleva/).fill("Con queso asadero.");
  await retratar(page, "platillo", "dialog[open]");
  await guardar(page);
  await expect(page.getByRole("region", { name: "Postres" }).getByRole("button", { name: /^Editar Quesadilla de prueba, \$1,098\.50/ })).toBeVisible();

  // Sin webhook: el panel vacía la caché de la página.
  const sitio = await context.newPage();
  const suyo = () => sitio.locator("#menu li").filter({ has: sitio.getByRole("heading", { name: "Quesadilla de prueba" }) });
  await sitio.goto("/");
  await expect(suyo()).toContainText("$1,098.50");
  const foto = suyo().locator("img").first();
  await foto.scrollIntoViewIfNeeded();
  await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("button", { name: /^Editar Quesadilla/ }).click();
  await hoja.getByLabel(/^Hay/).uncheck();
  await hoja.getByLabel("Lugar en la categoría").selectOption("Al final");
  await guardar(page);
  await expect(page.getByRole("region", { name: "Postres" }).getByRole("listitem").last()).toContainText("Agotado");
  await sitio.goto("/");
  await expect(suyo()).toContainText("Agotado");

  await page.getByRole("button", { name: /^Editar Quesadilla/ }).click();
  await hoja.getByLabel(/^Se ve en el menú/).uncheck();
  await guardar(page);
  await sitio.goto("/");
  await expect(suyo()).toHaveCount(0);
});

test("una categoría se agrega, no se repite y se busca", async ({ page }) => {
  await entrar(page, "dueno@local.test");
  await ver(page, "Menú");
  await page.getByRole("button", { name: "Agregar una categoría" }).click();
  const hoja = page.getByRole("dialog");
  await hoja.getByLabel("Nombre").fill("BEBIDAS");
  await hoja.getByRole("button", { name: "Guardar" }).click();
  await expect(hoja.getByRole("alert")).toContainText("Ya hay una categoría con ese nombre");
  await hoja.getByLabel("Nombre").fill("Cervezas");
  await cabeEnPantalla(page, "dialog[open]");
  await guardar(page);
  await expect(page.getByRole("region", { name: "Cervezas" })).toContainText("Todavía no tiene platillos");
  await page.getByLabel("Buscar un platillo").fill("pina");
  await expect(page.locator("main li")).toHaveCount(1);
  await page.getByLabel("Buscar un platillo").fill("zzz");
  await expect(page.getByText("Ningún platillo se llama así.")).toBeVisible();
});

test("el gerente da de alta a un mesero, que elige su contraseña y pierde el acceso al momento", async ({ page, browser }) => {
  await entrar(page, "encargado@local.test");
  await ver(page, "Equipo");
  await retratar(page, "equipo");
  await page.getByRole("button", { name: "Dar de alta a alguien" }).click();
  const hoja = page.getByRole("dialog");
  await expect(hoja.getByRole("radio", { name: /Gerente/ })).toHaveCount(0);
  await hoja.getByLabel("Nombre").fill("Ángel Peña");
  await expect(hoja.getByLabel(/^Usuario/)).toHaveValue("angel");
  await hoja.getByRole("button", { name: "Dar de alta" }).click();
  await expect(hoja.getByText("Elige un puesto.")).toBeVisible();
  await hoja.getByText("Mesero", { exact: true }).click();
  await retratar(page, "alta", "dialog[open]");
  await hoja.getByRole("button", { name: "Dar de alta" }).click();
  await expect(hoja.getByRole("heading", { name: "Ángel Peña ya puede entrar" })).toBeVisible();
  const clave = (await hoja.locator("dd").nth(2).textContent())!;
  expect(clave).toMatch(/^[a-z]{4}-\d{4}-[a-z]{4}$/);
  await retratar(page, "datos", "dialog[open]");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Meseros" })).toContainText("Falta que elija su contraseña");

  const otro = await (await browser.newContext()).newPage();
  await entrar(otro, "Ángel", clave, "mesero");
  await expect(otro.getByRole("heading", { name: "Elige tu contraseña" })).toBeVisible();
  await otro.getByLabel("Contraseña nueva").fill("corta");
  await otro.getByRole("button", { name: "Guardar y entrar" }).click();
  await expect(otro.locator("main").getByRole("alert")).toContainText("al menos 8");
  for (const [n, falla] of [[clave, "distinta a la que te dieron"], ["la mia de siempre", ""]] as const) {
    await otro.getByLabel("Contraseña nueva").fill(n);
    await otro.getByLabel("Escríbela otra vez").fill(n);
    if (falla) await cabeEnPantalla(otro, "main");
    await otro.getByRole("button", { name: "Guardar y entrar" }).click();
    if (falla) await expect(otro.locator("main").getByRole("alert")).toContainText(falla);
  }
  await expect(otro.getByRole("button", { name: /salir/i }).or(otro.getByText("Ángel Peña")).first()).toBeVisible();
  // La temporal ya no sirve.
  const tercero = await (await browser.newContext()).newPage();
  await entrar(tercero, "angel", clave, "mesero");
  await expect(tercero.locator("main").getByRole("alert")).toContainText("no coinciden");

  await page.getByRole("button", { name: "Cambiar a Ángel Peña" }).click();
  await hoja.getByRole("button", { name: "Quitarle el acceso" }).click();
  await expect(page.getByRole("region", { name: "Sin acceso" })).toContainText("Ángel Peña");
  expect((await otro.request.get("/mesero/estado")).status()).toBe(403);
  await expect(page.getByRole("button", { name: /Cambiar a (Teresa|Elena)/ })).toHaveCount(0);
});

test("solo el dueño nombra gerentes y da contraseñas nuevas", async ({ page, browser }) => {
  await entrar(page, "dueno@local.test");
  await ver(page, "Equipo");
  await page.getByRole("button", { name: "Dar de alta a alguien" }).click();
  const hoja = page.getByRole("dialog");
  await hoja.getByLabel("Nombre").fill("Berta");
  await hoja.getByLabel(/^Usuario/).fill("angel");
  await hoja.getByText("Gerente", { exact: true }).click();
  await hoja.getByRole("button", { name: "Dar de alta" }).click();
  await expect(hoja.getByRole("alert")).toContainText("Ese usuario ya existe");
  await hoja.getByLabel(/^Usuario/).fill("berta");
  await hoja.getByRole("button", { name: "Dar de alta" }).click();
  await expect(hoja.getByRole("heading", { name: "Berta ya puede entrar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cambiar a Berta" }).click();
  await hoja.getByRole("button", { name: "Darle otra contraseña" }).click();
  await expect(hoja.locator("dd")).toHaveCount(3);
  const clave = (await hoja.locator("dd").nth(2).textContent())!;
  const otro = await (await browser.newContext()).newPage();
  await entrar(otro, "berta", clave);
  await expect(otro.getByRole("heading", { name: "Elige tu contraseña" })).toBeVisible();
});

test("cerrar un día quita la fecha de las reservaciones y avisa en la página", async ({ page, context }) => {
  const [{ dia }] = (await sql("select (current_date + 9)::text as dia")) as [{ dia: string }];
  await sql(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente) values ('Ana Prueba', '6621119999', 2, '${dia}', '14:00', 'Terraza', 'p', gen_random_uuid())`);
  await entrar(page, "encargado@local.test");
  await ver(page, "Página");
  await page.getByLabel("Fecha").fill(dia);
  await page.getByRole("button", { name: "Cerrar ese día" }).click();
  await expect(page.getByRole("region", { name: "Días cerrados" })).toContainText("Ya había 1 reservación");
  await retratar(page, "pagina");
  const sitio = await context.newPage();
  await sitio.goto("/");
  await expect(sitio.locator("#visita")).toContainText("No abrimos el");
  await cabeEnPantalla(sitio, "#visita");
  await sitio.locator("#reserva-fecha").fill(dia);
  await expect(sitio.locator("#reserva-hora")).toContainText("Ese día no abrimos");
  await page.getByRole("button", { name: /^Sí abrir el/ }).click();
  await expect(page.getByRole("button", { name: /^Sí abrir el/ })).toHaveCount(0);
  await sitio.goto("/");
  await expect(sitio.locator("#visita")).not.toContainText("No abrimos el");
});

test("horario, contacto, textos, Wi-Fi y promociones", async ({ page, context }) => {
  await entrar(page, "dueno@local.test");
  await ver(page, "Página");
  const hoja = page.getByRole("dialog");
  await page.getByRole("button", { name: "Cambiar horario" }).click();
  await hoja.getByRole("checkbox", { name: "Domingo" }).uncheck();
  await hoja.getByLabel("Lunes, cierra").fill("14:00");
  await hoja.getByRole("button", { name: "Agregar otro turno el lunes" }).click();
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(hoja.getByRole("alert")).toContainText("Falta una hora");
  await hoja.getByLabel("Lunes, abre, segundo turno").fill("13:00");
  await hoja.getByLabel("Lunes, cierra, segundo turno").fill("23:00");
  await hoja.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(hoja.getByRole("alert")).toContainText("se enciman");
  await hoja.getByLabel("Lunes, abre, segundo turno").fill("17:00");
  await retratar(page, "horario", "dialog[open]");
  await guardar(page);
  await expect(page.getByRole("region", { name: "Horario", exact: true })).toContainText("8 a.m. a 2 p.m. y 5 p.m. a 11 p.m.");
  await expect(page.getByRole("region", { name: "Horario", exact: true })).toContainText("Cerrado");

  await page.getByRole("button", { name: "Cambiar teléfono y dirección" }).click();
  await hoja.getByLabel("Teléfono para llamadas").fill("123");
  await hoja.getByRole("button", { name: "Guardar" }).click();
  await expect(hoja.getByText("Escribe los 10 números.")).toBeVisible();
  await hoja.getByLabel("Teléfono para llamadas").fill("(662) 111-2233");
  await hoja.getByLabel("Calle y número").fill("Bulevar de Prueba 77");
  await retratar(page, "contacto", "dialog[open]");
  await guardar(page);

  await page.getByRole("button", { name: "Cambiar textos y foto del lugar" }).click();
  await hoja.getByLabel("Tu restaurante en una frase").fill("Asador de prueba en Hermosillo.");
  await retratar(page, "local", "dialog[open]");
  await guardar(page);

  await page.getByRole("button", { name: "Cambiar Wi-Fi" }).click();
  await hoja.getByLabel("Contraseña").fill("corta");
  await hoja.getByRole("button", { name: "Guardar" }).click();
  await expect(hoja.getByText(/De 8 a 63/)).toBeVisible();
  await hoja.getByLabel("Contraseña").fill("carbon2027");
  await guardar(page);

  await page.getByRole("button", { name: "Agregar una promoción" }).click();
  await hoja.getByLabel("Título").fill("Jugo a $40");
  await hoja.getByLabel("Platillo").selectOption("Jugo de naranja");
  await hoja.getByLabel(/^Precio de promoción/).fill("90");
  await hoja.getByRole("button", { name: "Guardar" }).click();
  await expect(hoja.getByRole("alert")).toContainText("menor que el normal");
  await hoja.getByLabel(/^Precio de promoción/).fill("40");
  await retratar(page, "promocion", "dialog[open]");
  await guardar(page);

  const sitio = await context.newPage();
  await sitio.goto("/");
  await expect(sitio.locator("#visita")).toContainText("Bulevar de Prueba 77");
  await expect(sitio.locator("footer")).toContainText("662 111 2233");
  await expect(sitio.locator("footer")).toContainText("Asador de prueba en Hermosillo.");
  await expect(sitio.getByText("Jugo a $40").first()).toBeVisible();
  await expect(sitio.locator("#menu li").filter({ has: sitio.getByRole("heading", { name: "Jugo de naranja" }) })).toContainText("$40");
});

test("sin sesión no se sube nada, y lo que no es foto se rechaza", async ({ page, request }) => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  expect((await request.post("/panel/foto", { data: jpg })).status()).toBe(401);
  await entrar(page, "encargado@local.test");
  await expect(page.getByRole("group", { name: "Qué ver" })).toBeVisible();
  expect((await page.request.post("/panel/foto", { data: Buffer.from("<svg onload=alert(1)>") })).status()).toBe(415);
  expect((await page.request.post("/panel/foto", { data: Buffer.alloc(3_100_000, 0xff) })).status()).toBe(413);
  expect((await page.request.post("/panel/foto", { data: jpg, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(403);
});
