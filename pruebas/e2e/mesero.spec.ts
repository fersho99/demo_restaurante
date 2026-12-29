import { type Browser, expect, type Page } from "@playwright/test";
import { cabeEnPantalla, nuevaMesa, sql, test } from "./apoyo";

// Cuentas inventadas de herramientas/supabase-local.mjs: solo existen en la base en memoria.
const CLAVE = "solo-en-local";
const hoja = (page: Page, nombre: string | RegExp) => page.getByRole("dialog", { name: nombre });
const captura = async (page: Page, nombre: string, completa = false) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `test-results/mesero-${nombre}-${test.info().project.name}.png`, fullPage: completa });
};
async function entrar(page: Page, quien = "mesero") {
  await page.goto("/mesero");
  await page.getByLabel("Correo").fill(`${quien}@local.test`);
  await page.getByLabel("Contraseña").fill(CLAVE);
  await page.getByRole("button", { name: "Entrar" }).click();
}
/** Las demás pruebas abren mesas en la misma base: cada una mira solo la suya. */
const irAMesa = async (page: Page, numero: number) => {
  const todas = page.getByRole("button", { name: "Todas", exact: true });
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  if (await todas.count()) await todas.click();
  await page.getByRole("button", { name: new RegExp(`^Mesa ${numero},`) }).click();
  await expect(page.getByRole("heading", { name: `Mesa ${numero}`, exact: true })).toBeVisible();
};
const aviso = (page: Page, numero: number) => page.locator("[data-aviso]").filter({ hasText: new RegExp(`mesa ${numero}(?!\\d)`, "i") });
async function cliente(browser: Browser, ruta: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-real-ip": `10.8.${Math.floor(Math.random() * 256)}.7` } });
  const page = await contexto.newPage();
  await page.goto(ruta);
  return page;
}
const pedir = async (page: Page, platillo: string) => {
  await page.getByRole("link", { name: "Menú", exact: true }).click();
  await page.getByRole("button", { name: `Agregar ${platillo}`, exact: true }).click();
  await page.getByRole("button", { name: /^Ver mi pedido/ }).click();
  await hoja(page, "Tu pedido").getByRole("button", { name: "Enviar a cocina" }).click();
  await expect(page.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();
};

test("solo entra el personal de mesas, y la sesión no queda al alcance de la página", async ({ page, request }) => {
  await page.goto("/mesero");
  await captura(page, "entrada");
  await cabeEnPantalla(page, "main");
  await page.getByLabel("Correo").fill("mesero@local.test");
  await page.getByLabel("Contraseña").fill("otra");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("no coinciden");
  await entrar(page, "cocina");
  await expect(page.locator("main").getByRole("alert")).toContainText("no tiene acceso");
  expect((await page.context().cookies()).filter((c) => c.name.startsWith("mesero_"))).toEqual([]);
  expect((await request.get("/mesero/estado")).status()).toBe(401);

  await entrar(page);
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  const galletas = (await page.context().cookies()).filter((c) => c.name.startsWith("mesero_"));
  expect(galletas).toHaveLength(2);
  for (const g of galletas) expect(g).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/mesero" });

  // El permiso vence cada hora: se renueva solo.
  await page.context().clearCookies({ name: "mesero_acceso" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  await expect.poll(async () => (await page.context().cookies()).filter((c) => c.name.startsWith("mesero_")).length).toBe(2);

  await page.getByRole("button", { name: "Luis" }).click();
  await hoja(page, "Luis").getByRole("button", { name: "Salir de mi cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Entra a tus mesas" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Entra a tus mesas" })).toBeVisible();
  const r = await request.get("/mesero");
  expect(r.headers()).toMatchObject({ "x-robots-tag": "noindex, nofollow" });
});

test("de la llegada al cobro: el cliente y el mesero, cada quien en su celular", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const m = await nuevaMesa({ abierta: false });
  await entrar(page);
  const ana = await cliente(browser, m.ruta);
  const llegada = aviso(page, m.numero);
  await expect(llegada).toContainText("Llegaron clientes", { timeout: 8000 });
  await llegada.getByRole("button", { name: /^Abrir mesa/ }).click();
  await expect(llegada).toBeHidden();
  await ana.getByRole("button", { name: "Entrar a la cuenta" }).first().click({ timeout: 8000 });
  await hoja(ana, "¿Cómo te llamas?").getByLabel("Nombre").fill("Ana");
  await hoja(ana, "¿Cómo te llamas?").getByRole("button", { name: "Entrar a la cuenta" }).click();
  await pedir(ana, "T-bone rebanado");

  await ana.getByRole("navigation", { name: "Tu mesa" }).getByText("Solicitar ayuda").click();
  await hoja(ana, "¿En qué te ayudamos?").getByRole("button", { name: /Cubiertos/ }).click();
  await expect(llegada).toContainText("Necesitan cubiertos", { timeout: 8000 });
  await captura(page, "avisos");
  await llegada.getByRole("button", { name: /^Voy/ }).click();
  await expect(llegada).toContainText("Vas en camino");
  await expect(hoja(ana, "¿En qué te ayudamos?").getByRole("button", { name: /Cubiertos/ })).toContainText("en camino", { timeout: 8000 });
  await hoja(ana, "¿En qué te ayudamos?").getByRole("button", { name: "Cerrar" }).click();
  await llegada.getByRole("button", { name: /^Listo/ }).click();

  const [p] = await m.pedidos();
  await sql(`update pedidos set estado = 'listo' where id = '${p!.id}'`);
  await expect(llegada).toContainText("Listo para llevar: T-bone rebanado", { timeout: 8000 });
  await llegada.getByRole("button", { name: /^Servido/ }).click();
  await expect(llegada).toBeHidden();
  expect((await m.pedidos())[0]!.estado).toBe("entregado");

  await irAMesa(page, m.numero);
  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  const h = hoja(page, `Agregar a la mesa ${m.numero}`);
  await h.getByLabel("¿Para quién?").selectOption({ label: "Ana" });
  await h.getByLabel("Buscar platillo").fill("pina");
  await h.getByRole("button", { name: "Agregar Agua de piña" }).click();
  await h.getByLabel("Nota para Agua de piña").fill("Sin hielo");
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "agregar");
  await h.getByRole("button", { name: "Enviar a cocina $49" }).click();
  await expect(h).toBeHidden();
  await expect(page.getByRole("list", { name: "Pedidos" })).toContainText("Sin hielo");
  await expect(ana.getByRole("region", { name: "Total de la mesa" })).toContainText("$438", { timeout: 8000 });

  await ana.getByRole("button", { name: "Quiero pagar" }).click();
  await hoja(ana, "Quiero pagar").getByText("Efectivo", { exact: true }).click();
  await hoja(ana, "Quiero pagar").getByLabel(/Con cuánto pagas/).fill("500");
  await hoja(ana, "Quiero pagar").getByRole("button", { name: "Avisar a mi mesero" }).click();
  const cobro = page.locator("[data-aviso='cobro']");
  await expect(cobro).toContainText("Ana paga $438 en efectivo, con $500. Lleva $62 de cambio.", { timeout: 8000 });
  await cabeEnPantalla(page, "main");
  await captura(page, "mesa", true);
  await cobro.getByRole("button", { name: "Voy" }).click();
  await cobro.getByRole("button", { name: "Cobrar" }).click();
  const c = hoja(page, `Cobrar la mesa ${m.numero}`);
  await expect(c.getByText("Cambio: $62")).toBeVisible();
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "cobrar-aviso");
  await c.getByRole("button", { name: "Ya cobré $438" }).click();
  await expect(page.getByRole("region", { name: "Total de la cuenta" })).toContainText("Todo pagado$0");
  await page.getByRole("button", { name: "Cerrar mesa" }).click();
  const fin = hoja(page, `¿Cerrar la mesa ${m.numero}?`);
  await expect(fin).toContainText("Hay un pedido sin marcar como servido");
  await captura(page, "cerrar");
  await fin.getByRole("button", { name: "Cerrar mesa" }).click();
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Gracias, Ana" })).toBeVisible({ timeout: 9000 });
  await ana.context().close();
});

test("cobra por persona, cambia de mesa y el celular del cliente la sigue", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const [m, libre] = [await nuevaMesa(), await nuevaMesa({ abierta: false })];
  const clientes: Page[] = [];
  for (const [nombre, platillo] of [["Ana", "T-bone rebanado"], ["Beto", "Jugo de naranja"]] as const) {
    const p = await cliente(browser, m.ruta);
    await p.getByRole("button", { name: "Entrar a la cuenta" }).first().click();
    await hoja(p, "¿Cómo te llamas?").getByLabel("Nombre").fill(nombre);
    await hoja(p, "¿Cómo te llamas?").getByRole("button", { name: "Entrar a la cuenta" }).click();
    await pedir(p, platillo);
    clientes.push(p);
  }
  await entrar(page);
  await irAMesa(page, m.numero);
  await page.getByRole("button", { name: "Cobrar $444" }).click();
  const c = hoja(page, `Cobrar la mesa ${m.numero}`);
  await c.getByText("Beto").click();
  await c.getByRole("button", { name: "Ya cobré $55" }).click();
  await expect(c.getByRole("alert")).toContainText("Elige efectivo o tarjeta");
  await c.getByText("Tarjeta", { exact: true }).click();
  await cabeEnPantalla(page, "dialog[open]");
  await captura(page, "cobrar");
  await c.getByRole("button", { name: "Ya cobré $55" }).click();
  await expect(page.getByRole("region", { name: "Total de la cuenta" })).toContainText("Cobrado con tarjeta a Beto−$55");
  await expect(page.getByRole("button", { name: "Anular este cobro" })).toHaveCount(0);

  await page.getByRole("button", { name: "Cambiar de mesa" }).click();
  await captura(page, "cambiar");
  await hoja(page, `Cambiar la mesa ${m.numero}`).getByRole("button", { name: `Pasar a la mesa ${libre.numero}`, exact: true }).click();
  await expect(page.getByRole("heading", { name: `Mesa ${libre.numero}`, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cobrar $389" })).toBeVisible();
  await expect(clientes[0]!.getByRole("link", { name: `Mesa ${libre.numero}`, exact: true })).toBeVisible({ timeout: 8000 });
  await page.goBack();
  await expect(page.getByRole("heading", { name: `Mesa ${m.numero}`, exact: true })).toBeVisible();
  await expect(page.getByText("Está libre.")).toBeVisible();
  for (const p of clientes) await p.context().close();
});

test("el encargado asigna mesas y anula; un aviso sin respuesta le llega a todos", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const m = await nuevaMesa();
  await entrar(page, "encargado");
  await page.getByRole("button", { name: "Elena" }).click();
  await hoja(page, "Elena").getByRole("button", { name: "Asignar mesas" }).click();
  const h = hoja(page, "Asignar mesas");
  await h.getByLabel("¿Quién atiende?").selectOption({ label: "Sofía" });
  const boton = h.getByRole("button", { name: `Mesa ${m.numero}`, exact: true });
  await boton.click();
  await expect(boton).toHaveAttribute("aria-pressed", "true");
  await captura(page, "asignar");
  await h.getByRole("button", { name: "Cerrar" }).click();

  await sql(`insert into solicitudes (mesa_id, cuenta_id, tipo, motivo) select ${m.id}, id, 'ayuda', 'atencion' from cuentas where mesa_id = ${m.id}`);
  const sofia = await cliente(browser, "/mesero");
  await entrar(sofia, "mesera");
  await expect(aviso(sofia, m.numero)).toContainText("Quieren que vayas", { timeout: 8000 });
  await expect(sofia.getByRole("button", { name: "Mis mesas" })).toHaveAttribute("aria-pressed", "true");
  const luis = await cliente(browser, "/mesero");
  await entrar(luis);
  await expect(luis.getByText(/el resto del equipo/)).toBeVisible();
  await expect(aviso(luis, m.numero)).toHaveCount(0);
  await sql(`update solicitudes set creado_en = now() - interval '121 seconds' where mesa_id = ${m.id}`);
  await expect(aviso(luis, m.numero)).toBeVisible({ timeout: 8000 });
  await aviso(luis, m.numero).getByRole("button", { name: /^Voy/ }).click();
  await expect(aviso(sofia, m.numero)).toBeHidden({ timeout: 8000 });

  const [{ id: cuenta }] = (await sql(`select id from cuentas where mesa_id = ${m.id}`)) as [{ id: string }];
  await sql(`select privado.mesero_pedir('${cuenta}', jsonb_build_object('clave_cliente', gen_random_uuid(), 'total_visto', p.precio, 'partidas', jsonb_build_array(jsonb_build_object('platillo_id', p.id, 'cantidad', 1)))) from platillos p where slug = 'jugo-de-naranja'`);
  await sql(`select privado.registrar_cobro(jsonb_build_object('clave', gen_random_uuid(), 'cuenta_id', '${cuenta}', 'importe', 55, 'forma_pago', 'tarjeta'))`);
  await irAMesa(page, m.numero);
  await page.getByRole("button", { name: "Anular este cobro" }).click({ timeout: 8000 });
  await hoja(page, "¿Anular este cobro?").getByRole("button", { name: "Anular cobro" }).click();
  await expect(page.getByRole("button", { name: "Cobrar $55" })).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sin cobrar" }).click();
  await expect(hoja(page, `¿Cerrar la mesa ${m.numero}?`)).toContainText("Faltan $55 por cobrar");
  await hoja(page, `¿Cerrar la mesa ${m.numero}?`).getByRole("button", { name: "Cerrar sin cobrar" }).click();
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  await sofia.context().close();
  await luis.context().close();
});

test("si el cliente cancela mientras le cobran, no se cobra otra cosa", async ({ page }) => {
  test.setTimeout(25_000);
  const m = await nuevaMesa();
  const [{ id: cuenta }] = (await sql(`select id from cuentas where mesa_id = ${m.id}`)) as [{ id: string }];
  await sql(`select privado.mesero_pedir('${cuenta}', jsonb_build_object('clave_cliente', gen_random_uuid(), 'total_visto', p.precio, 'partidas', jsonb_build_array(jsonb_build_object('platillo_id', p.id, 'cantidad', 1)))) from platillos p where slug = 'jugo-de-naranja'`);
  await sql(`insert into solicitudes (mesa_id, cuenta_id, tipo, forma_pago, alcance, importe, estado) values (${m.id}, '${cuenta}', 'cobro', 'tarjeta', 'todo', 55, 'en_camino')`);
  await entrar(page);
  await irAMesa(page, m.numero);
  await page.locator("[data-aviso='cobro']").getByRole("button", { name: "Cobrar" }).click();
  const c = hoja(page, `Cobrar la mesa ${m.numero}`);
  await expect(c.getByRole("button", { name: "Ya cobré $55" })).toBeVisible();
  await sql(`update solicitudes set estado = 'cancelada', atendida_en = now() where mesa_id = ${m.id}`);
  await expect(c.getByRole("status")).toContainText("el cliente lo canceló", { timeout: 8000 });
  await expect(c.getByRole("button", { name: /^Ya cobré/ })).toHaveCount(0);
});

test("se acomoda en todos los tamaños", async ({ page }, info) => {
  test.skip(info.project.name !== "escritorio", "recorre los tamaños por su cuenta");
  test.setTimeout(30_000);
  const m = await nuevaMesa();
  await entrar(page);
  for (const vista of ["lista", "mesa"]) {
    if (vista === "mesa") await irAMesa(page, m.numero);
    else await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1366, 768], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
      const fallas = await page.evaluate(() => {
        const f: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) f.push("desborde horizontal");
        document.querySelectorAll("main button, .fixed button").forEach((e) => {
          const r = e.getBoundingClientRect();
          if (r.height < 43.5 || r.right > innerWidth) f.push(`${e.textContent}: ${r.height}`);
        });
        return f;
      });
      expect.soft(fallas, `${width} x ${height} ${vista}`).toEqual([]);
      if ([320, 1366].includes(width)) await page.screenshot({ path: `test-results/mesero-${width}-${vista}.png` });
    }
  }
});

test("suena con un aviso nuevo y dice cuando no hay conexión", async ({ page }) => {
  test.setTimeout(30_000);
  await page.addInitScript(() => {
    const w = window as unknown as { notas: number };
    w.notas = 0;
    const iniciar = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (t) { w.notas++; iniciar.call(this, t); };
  });
  const m = await nuevaMesa();
  await entrar(page);
  await expect(page.getByRole("heading", { name: "Mesas", exact: true })).toBeVisible();
  const notas = () => page.evaluate(() => (window as unknown as { notas: number }).notas);
  const antes = await notas();
  await sql(`insert into solicitudes (mesa_id, cuenta_id, tipo, motivo) select ${m.id}, id, 'ayuda', 'atencion' from cuentas where mesa_id = ${m.id}`);
  await expect(aviso(page, m.numero)).toBeVisible({ timeout: 8000 });
  expect(await notas()).toBeGreaterThan(antes);
  await expect(page).toHaveTitle(/^\(\d+\) Mesas$/);

  await page.route("**/mesero/estado", (r) => r.abort());
  await expect(page.getByText("Sin conexión. No estás recibiendo avisos.")).toBeVisible({ timeout: 12_000 });
  await page.unroute("**/mesero/estado");
  await expect(page.getByText("Sin conexión. No estás recibiendo avisos.")).toBeHidden({ timeout: 8000 });
});
