import { type Browser, expect, type Page } from "@playwright/test";
import { cabeEnPantalla, nuevaMesa, sql, test } from "./apoyo";

const hoja = (page: Page, nombre: string) => page.getByRole("dialog", { name: nombre });
const ver = (page: Page, vista: "Mi cuenta" | "Solicitar ayuda") => page.getByRole("navigation", { name: "Tu mesa" }).getByText(vista).click();
const captura = async (page: Page, nombre: string) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `test-results/mesa-${nombre}-${test.info().project.name}.png` });
};
async function entrar(page: Page, nombre: string) {
  await page.getByRole("button", { name: "Entrar a la cuenta" }).first().click();
  await escribirNombre(page, nombre);
}
async function escribirNombre(page: Page, nombre: string) {
  const h = hoja(page, "¿Cómo te llamas?");
  await h.getByLabel("Nombre").fill(nombre);
  await h.getByRole("button", { name: "Entrar a la cuenta" }).click();
  await expect(h).toBeHidden();
}
const irAlMenu = (page: Page) => page.getByRole("link", { name: "Menú", exact: true }).click();
const agregar = (page: Page, platillo: string) => page.getByRole("button", { name: `Agregar ${platillo}`, exact: true }).click();
async function enviar(page: Page) {
  await page.getByRole("button", { name: /^Ver mi pedido/ }).click();
  await hoja(page, "Tu pedido").getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(page.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();
}
async function otroCelular(browser: Browser, ruta: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-real-ip": "10.9.8.7" } });
  const page = await contexto.newPage();
  await page.goto(ruta);
  return page;
}

test("la mesa por abrir avisa al mesero y cambia sola al abrirse", async ({ page }) => {
  const m = await nuevaMesa({ abierta: false });
  await page.goto(m.ruta);
  await expect(page.getByRole("heading", { name: `Mesa ${m.numero}` })).toBeVisible();
  await expect(page.getByText(/Avisamos a tu mesero/)).toBeVisible();
  await captura(page, "por-abrir");
  expect(await sql(`select tipo, estado from solicitudes where mesa_id = ${m.id}`)).toEqual([{ tipo: "abrir", estado: "pendiente" }]);
  await irAlMenu(page);
  await expect(page.getByText(/Podrás pedir desde aquí en cuanto/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Agregar/ })).toHaveCount(0);
  await m.abrir();
  await expect(page.getByRole("button", { name: "Agregar T-bone rebanado" })).toBeVisible({ timeout: 6000 });
  await page.goBack();
  await expect(page.getByText("Tu mesa está lista.")).toBeVisible();
});

test("Wi-Fi y Menú van juntos, y la contraseña se copia", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  const [wifi, menu] = [page.getByRole("button", { name: "Wi-Fi" }), page.getByRole("link", { name: "Menú", exact: true })];
  const [a, b] = [(await wifi.boundingBox())!, (await menu.boundingBox())!];
  expect(a.y).toBe(b.y);
  expect(b.x - (a.x + a.width)).toBeLessThan(20);
  await expect(page.getByRole("banner").getByRole("navigation")).toHaveCount(0);
  await captura(page, "inicio");
  await wifi.click();
  await expect(hoja(page, "Wi-Fi").getByText("Siete Sahuaros Clientes")).toBeVisible();
  await hoja(page, "Wi-Fi").getByRole("button", { name: "Copiar contraseña" }).click();
  await expect(hoja(page, "Wi-Fi").getByRole("button", { name: "Contraseña copiada" })).toBeVisible();
  if (info.project.name === "escritorio") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("mezquite2027");
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "wifi");
});

test("dos celulares piden en la misma cuenta y ven lo mismo", async ({ page, browser }) => {
  test.setTimeout(30_000);
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  await irAlMenu(page);
  await agregar(page, "T-bone rebanado");
  await captura(page, "nombre");
  await escribirNombre(page, "Ana");
  await agregar(page, "Nachos gratinados");
  await page.getByRole("button", { name: "Agregar otro: T-bone rebanado" }).click();
  await captura(page, "menu");
  await page.reload();
  await expect(page.getByRole("button", { name: "Ver mi pedido (3)" })).toBeVisible();

  const beto = await otroCelular(browser, m.ruta);
  await expect(beto.getByText("Ana ya está en la cuenta de esta mesa.")).toBeVisible();
  await entrar(beto, "Beto");
  await expect(beto.getByText("Estás en la cuenta con Ana.")).toBeVisible();

  await page.getByRole("button", { name: /^Ver mi pedido/ }).click();
  const pedido = hoja(page, "Tu pedido");
  await expect(pedido.locator("[data-renglon='Nachos gratinados']").getByText("Para compartir")).toBeVisible({ timeout: 8000 });
  await pedido.locator("[data-renglon='Nachos gratinados']").getByRole("checkbox").check();
  await pedido.locator("[data-renglon='T-bone rebanado']").getByText("Nota para la cocina").click();
  await pedido.getByLabel("Nota para T-bone rebanado").fill("Término medio");
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "pedido");
  await pedido.getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(page.getByText("Tu pedido ya está en la cocina.")).toBeVisible();

  await irAlMenu(beto);
  await agregar(beto, "Jugo de naranja");
  await enviar(beto);
  await expect(beto.getByRole("region", { name: "Ana" })).toContainText("Término medio");
  await expect(page.getByRole("region", { name: "Beto" })).toContainText("Jugo de naranja", { timeout: 8000 });
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText("$982");
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText("$852.50");

  const [primero] = await m.pedidos();
  await sql(`update pedidos set estado = 'en_cocina' where id = '${primero!.id}'`);
  await expect(beto.getByRole("region", { name: "Ana" })).toContainText("Preparándose", { timeout: 8000 });

  // Se puede pedir más veces: todo se suma.
  await page.getByRole("link", { name: "Pedir algo más" }).click();
  await agregar(page, "Agua de piña");
  await enviar(page);
  expect((await m.pedidos()).map((p) => [p.cliente_nombre, p.total])).toEqual([["Ana", 927], ["Beto", 55], ["Ana", 49]]);
  await cabeEnPantalla(page, "main");
  await captura(page, "cuenta");
  await page.screenshot({ path: `test-results/mesa-cuenta-completa-${test.info().project.name}.png`, fullPage: true });
  await beto.context().close();
});

test("si se cae la conexión, reintentar no duplica ni la persona ni el pedido", async ({ page }) => {
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  // El servidor guarda, pero la respuesta nunca llega al celular.
  const perderRespuesta = () => page.route(`**${m.ruta}`, async (ruta) => {
    if (ruta.request().method() !== "POST") return ruta.continue();
    await ruta.fetch();
    await ruta.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: "Entrar a la cuenta" }).click();
  const h = hoja(page, "¿Cómo te llamas?");
  await h.getByLabel("Nombre").fill("Dani");
  await perderRespuesta();
  await h.getByRole("button", { name: "Entrar a la cuenta" }).click();
  await expect(h.getByRole("alert")).toContainText("No hay conexión");
  await h.getByRole("button", { name: "Entrar a la cuenta" }).click();
  await expect(h).toBeHidden();
  expect(await sql(`select nombre from comensales c join cuentas k on k.id = c.cuenta_id where k.mesa_id = ${m.id}`)).toEqual([{ nombre: "Dani" }]);

  await irAlMenu(page);
  await agregar(page, "Agua de piña");
  await page.getByRole("button", { name: /^Ver mi pedido/ }).click();
  await perderRespuesta();
  await hoja(page, "Tu pedido").getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(hoja(page, "Tu pedido").getByRole("alert")).toContainText("No hay conexión");
  await hoja(page, "Tu pedido").getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(page.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();
  expect(await m.pedidos()).toHaveLength(1);
});

test("un código inventado o la llave de otra mesa no abren nada", async ({ page, request }) => {
  const [m, otra] = [await nuevaMesa(), await nuevaMesa()];
  await page.goto(m.ruta);
  await entrar(page, "Ana");
  const galleta = (await page.context().cookies()).find((c) => c.name === "mesa_llave")!;
  expect(galleta).toMatchObject({ httpOnly: true, sameSite: "Lax", path: m.ruta });
  const leer = async (ruta: string) => (await request.get(`${ruta}/estado`, { headers: { cookie: `mesa_llave=${galleta.value}` } })).json();
  expect(await leer(m.ruta)).toHaveProperty("total");
  const ajena = await leer(otra.ruta);
  expect(ajena).toMatchObject({ fase: "abierta", comensales: [] });
  expect(ajena).not.toHaveProperty("total");
  expect((await request.get(`/m/${"0".repeat(20)}/estado`)).status()).toBe(404);
  for (const falso of ["0".repeat(20), String(m.numero)]) {
    await page.goto(`/m/${falso}`);
    await expect(page.getByRole("heading", { name: "No reconocemos esta mesa" })).toBeVisible();
  }
});

test("los códigos no aparecen en ninguna página pública", async ({ request }) => {
  const m = await nuevaMesa();
  for (const ruta of ["/", "/pedido", "/api/menu", "/robots.txt", "/sitemap.xml"]) {
    expect(await (await request.get(ruta)).text(), ruta).not.toMatch(new RegExp(`${m.ruta.slice(3)}|mezquite2027`));
  }
  const r = await request.get(m.ruta);
  expect(r.headers()).toMatchObject({ "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" });
  expect(r.headers()["cache-control"]).toContain("no-store");
});

test("la reservación descuenta el anticipo; ajena o repetida se rechaza", async ({ page, browser }) => {
  test.setTimeout(20_000);
  const m = await nuevaMesa();
  const [{ folio }] = (await sql(`insert into reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, anticipo, pago)
    values ('Rita Reserva', '6627771234', 4, (now() at time zone 'America/Hermosillo')::date, '20:00', 'Terraza', 'x', gen_random_uuid(), 400, 'simulado') returning folio`)) as [{ folio: number }];
  await page.goto(m.ruta);
  await page.getByRole("button", { name: "Tengo una reservación" }).click();
  await escribirNombre(page, "Rita");
  const h = hoja(page, "Usar mi reservación");
  await h.getByRole("button", { name: "Usar reservación" }).click();
  await expect(h.getByLabel("Número de reservación")).toBeFocused();
  await expect(h.getByText("Escribe los últimos 4 dígitos.")).toBeVisible();
  await h.getByLabel("Número de reservación").fill(String(folio));
  await h.getByLabel(/Últimos 4/).fill("9999");
  await h.getByRole("button", { name: "Usar reservación" }).click();
  await expect(h.getByRole("alert")).toContainText("No encontramos esa reservación para hoy");
  await captura(page, "reservacion");
  await cabeEnPantalla(page, "dialog[open]");
  await h.getByLabel(/Últimos 4/).fill("1234");
  await h.getByRole("button", { name: "Usar reservación" }).click();
  await expect(page.getByText("Tu reservación quedó en esta cuenta")).toBeVisible();
  await page.getByRole("link", { name: "Ver el menú" }).click();
  await agregar(page, "Costilla con hueso largo");
  await enviar(page);
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText(`Anticipo de la reservación ${folio}−$400`);

  const otra = await nuevaMesa();
  const zoe = await otroCelular(browser, otra.ruta);
  await zoe.getByRole("button", { name: "Tengo una reservación" }).click();
  await escribirNombre(zoe, "Zoe");
  await hoja(zoe, "Usar mi reservación").getByLabel("Número de reservación").fill(String(folio));
  await hoja(zoe, "Usar mi reservación").getByLabel(/Últimos 4/).fill("1234");
  await hoja(zoe, "Usar mi reservación").getByRole("button", { name: "Usar reservación" }).click();
  await expect(hoja(zoe, "Usar mi reservación").getByRole("alert")).toContainText("ya se usó");
  await zoe.context().close();
});

test("pide ayuda y ve cuándo viene el mesero", async ({ page }) => {
  test.setTimeout(20_000);
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  await ver(page, "Solicitar ayuda");
  const h = hoja(page, "¿En qué te ayudamos?");
  await h.getByRole("button", { name: /Cubiertos/ }).click();
  await expect(h.getByRole("button", { name: /Cubiertos/ })).toContainText("Avisamos a tu mesero");
  await expect(h.getByRole("button", { name: /Cubiertos/ })).toBeDisabled();
  await captura(page, "ayuda");
  await cabeEnPantalla(page, "dialog[open]");
  await m.voy();
  await expect(h.getByRole("button", { name: /Cubiertos/ })).toContainText("ya va en camino", { timeout: 6000 });
  await h.getByRole("button", { name: "Cerrar" }).click();
  await irAlMenu(page);
  await expect(page.getByRole("button", { name: /Solicitar ayuda/ })).toContainText("Ya va en camino");
  await m.atender();
  await expect(page.getByRole("button", { name: /Solicitar ayuda/ })).toHaveText("Solicitar ayuda", { timeout: 6000 });
});

test("pide la cuenta, el mesero cobra y cierra, y ya no se puede pedir", async ({ page, browser }) => {
  test.setTimeout(35_000);
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  await entrar(page, "Ana");
  await irAlMenu(page);
  await agregar(page, "T-bone rebanado");
  await enviar(page);
  const beto = await otroCelular(browser, m.ruta);
  await entrar(beto, "Beto");
  await irAlMenu(beto);
  await agregar(beto, "Jugo de naranja");
  await enviar(beto);

  await expect(page.getByRole("region", { name: "Beto" })).toBeVisible({ timeout: 8000 });
  await page.getByRole("button", { name: "Quiero pagar" }).click();
  const h = hoja(page, "Quiero pagar");
  await expect(h.getByText("Aquí no se cobra nada.")).toBeVisible();
  await expect(h.getByLabel(/tarjeta de|número de tarjeta/i)).toHaveCount(0);
  await h.getByText("Partes iguales").click();
  await expect(h.getByText("$222").first()).toBeVisible();
  await h.getByRole("button", { name: "Avisar a mi mesero" }).click();
  await expect(h.getByText("Elige efectivo o tarjeta.")).toBeVisible();
  await h.getByText("Solo lo mío").click();
  await h.getByText("Efectivo", { exact: true }).click();
  await h.getByLabel(/Con cuánto pagas/).fill("100");
  await h.getByRole("button", { name: "Avisar a mi mesero" }).click();
  await expect(h.getByRole("alert")).toContainText("no alcanza");
  await h.getByLabel(/Con cuánto pagas/).fill("$500");
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "pagar");
  await h.getByRole("button", { name: "Avisar a mi mesero" }).click();
  await expect(page.getByRole("region", { name: "Tu pago" })).toContainText("Vas a pagar $389 en efectivo, con $500. Te llevan $111 de cambio.");

  await expect(beto.getByText("Ana va a pagar $389 en efectivo.")).toBeVisible({ timeout: 8000 });
  await beto.getByRole("button", { name: "Quiero pagar" }).click();
  await expect(hoja(beto, "Quiero pagar").getByText("Todo lo que falta")).toBeVisible();
  await hoja(beto, "Quiero pagar").getByText("Tarjeta", { exact: true }).click();
  // En una pantalla corta, la confirmación queda a la vista sin tener que subir.
  await beto.setViewportSize({ width: 390, height: 460 });
  await hoja(beto, "Quiero pagar").getByRole("button", { name: "Avisar a mi mesero" }).click();
  await expect(beto.getByRole("region", { name: "Tu pago" })).toContainText("Avisamos a tu mesero");
  await expect(beto.getByRole("region", { name: "Tu pago" })).toBeInViewport({ ratio: 0.9 });
  await m.voy();
  await expect(beto.getByText("Tu mesero va en camino con la terminal")).toBeVisible({ timeout: 6000 });
  await expect(page.getByText("Tu mesero va en camino", { exact: true })).toBeVisible({ timeout: 6000 });
  await page.evaluate(() => scrollTo(0, 0));
  await captura(page, "en-camino");

  await m.cobrar();
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText("Falta por pagar$0", { timeout: 6000 });
  await m.cerrar();
  await expect(page.getByRole("heading", { name: "Gracias, Ana" })).toBeVisible({ timeout: 9000 });
  await captura(page, "cerrada");
  await expect(page.getByRole("button", { name: /Agregar|Pedir|Enviar/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Gracias, Ana" })).toBeVisible();
  await page.getByRole("button", { name: "Empezar otra cuenta" }).click();
  await expect(page.getByRole("heading", { name: `Mesa ${m.numero}` })).toBeVisible();
  await beto.context().close();
});

test("si cierran la cuenta mientras elige, el envío se rechaza", async ({ page }) => {
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  await entrar(page, "Ana");
  await irAlMenu(page);
  await agregar(page, "T-bone rebanado");
  await page.getByRole("button", { name: /^Ver mi pedido/ }).click();
  // La página todavía no se entera del cierre.
  await page.route(`**${m.ruta}/estado`, (r) => r.abort());
  await m.cerrar();
  await hoja(page, "Tu pedido").getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(hoja(page, "Tu pedido").getByRole("alert")).toContainText("ya se cerró");
  expect(await m.pedidos()).toHaveLength(0);
});

test("se acomoda en todos los tamaños", async ({ page }, info) => {
  test.skip(info.project.name !== "escritorio", "recorre los tamaños por su cuenta");
  test.setTimeout(45_000);
  const m = await nuevaMesa();
  await page.goto(m.ruta);
  await entrar(page, "Maximiliano");
  await irAlMenu(page);
  await agregar(page, "Costilla con hueso largo");
  await enviar(page);
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [844, 390], [768, 1024], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    for (const vista of ["#inicio", "#menu", "#cuenta"]) {
      await page.evaluate((v) => location.assign(v), vista);
      await page.waitForTimeout(120);
      const fallas = await page.evaluate(() => {
        const f: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) f.push("desborde horizontal");
        const barra = document.querySelector("nav[aria-label='Tu mesa']")!.getBoundingClientRect();
        document.querySelectorAll("main button, main a, nav a, nav button").forEach((e) => {
          // El nombre del platillo se toca en todo el renglón.
          const r = (e.matches("h3 button") ? e.closest("li")! : e).getBoundingClientRect();
          if (r.width && r.height < 43.5) f.push(`${e.textContent}: mide ${r.height}`);
        });
        const h1 = document.querySelector("h1")!;
        const rango = document.createRange();
        rango.selectNodeContents(h1);
        if (rango.getBoundingClientRect().right > innerWidth - 6) f.push("título cortado");
        if (h1.offsetHeight > 1.6 * parseFloat(getComputedStyle(h1).fontSize)) f.push("título en dos líneas");
        // Con la página hasta abajo, nada queda tapado por la barra.
        scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
        const ultimo = [...document.querySelectorAll("main button, main a, main p")].filter((e) => e.getBoundingClientRect().height).at(-1)!.getBoundingClientRect();
        if (ultimo.bottom > barra.top + 1) f.push(`tapado por la barra ${Math.round(ultimo.bottom - barra.top)}`);
        scrollTo({ top: 0, behavior: "instant" });
        return f;
      });
      expect.soft(fallas, `${width} x ${height} ${vista}`).toEqual([]);
      if ([320, 390, 1366].includes(width)) await page.screenshot({ path: `test-results/mesa-${width}-${vista.slice(1)}.png` });
    }
  }
});

test("tocar un platillo abre su foto y su descripción completa", async ({ page }) => {
  const m = await nuevaMesa();
  await page.goto(`${m.ruta}#menu`);
  await page.getByRole("button", { name: "T-bone rebanado", exact: true }).click();
  const h = hoja(page, "T-bone rebanado");
  const [{ descripcion }] = (await sql("select descripcion from platillos where slug = 't-bone-rebanado'")) as [{ descripcion: string }];
  await expect(h.getByText(descripcion)).toBeVisible();
  await expect(h.getByRole("img")).toBeVisible();
  await expect.poll(() => h.getByRole("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeTruthy();
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "platillo");
  await h.getByRole("button", { name: "Agregar a mi pedido" }).click();
  await escribirNombre(page, "Ana");
  await expect(page.getByRole("button", { name: "Ver mi pedido (1)" })).toBeVisible();
  await page.getByRole("button", { name: "T-bone rebanado", exact: true }).click();
  await h.getByRole("button", { name: "Agregar otro: T-bone rebanado" }).click();
  await h.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByRole("button", { name: "Ver mi pedido (2)" })).toBeVisible();
});

test("con una sola persona no pregunta qué va a pagar, y después de pagar puede pedir más", async ({ page }) => {
  test.setTimeout(25_000);
  const m = await nuevaMesa();
  await page.goto(`${m.ruta}#cuenta`);
  await expect(page.getByRole("link", { name: `Mesa ${m.numero}`, exact: true })).toBeVisible();
  await captura(page, "cuenta-sin-entrar");
  await entrar(page, "Ana");
  await page.getByRole("link", { name: "Ver el menú" }).click();
  await agregar(page, "T-bone rebanado");
  await enviar(page);
  await page.getByRole("button", { name: "Quiero pagar" }).click();
  const h = hoja(page, "Quiero pagar");
  await expect(h.getByText("Toda la cuenta")).toBeVisible();
  await expect(h.getByText(/Solo lo mío|Partes iguales/)).toHaveCount(0);
  await h.getByText("Tarjeta", { exact: true }).click();
  await captura(page, "pagar-solo");
  await h.getByRole("button", { name: "Avisar a mi mesero" }).click();
  await expect(page.getByRole("region", { name: "Tu pago" })).toContainText("$389");
  await m.cobrar();
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText("Falta por pagar$0", { timeout: 6000 });
  await page.getByRole("link", { name: "Pedir algo más" }).click();
  await agregar(page, "Agua de piña");
  await enviar(page);
  await expect(page.getByRole("region", { name: "Total de la mesa" })).toContainText("Falta por pagar$49");
  await captura(page, "despues-de-pagar");
});
