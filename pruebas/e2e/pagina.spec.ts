import { expect } from "@playwright/test";
import { cabeEnPantalla, test } from "./apoyo";

test("se acomoda en todos los tamaños", async ({ page }, info) => {
  test.skip(info.project.name !== "escritorio", "recorre los tamaños por su cuenta");
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932], [600, 900], [768, 1024], [844, 390], [900, 700], [1024, 768], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const fallas = await page.evaluate(() => {
      const f: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth) f.push("desborde horizontal");
      const rango = document.createRange();
      rango.selectNodeContents(document.querySelector("h1")!);
      const h1 = rango.getBoundingClientRect();
      if (h1.right > innerWidth - 6) f.push(`título cortado ${Math.round(h1.right - innerWidth)}`);
      if (h1.top < 58) f.push(`título bajo la barra ${Math.round(h1.top)}`);
      document.querySelectorAll("[data-plato]").forEach((e, i) => {
        const r = e.getBoundingClientRect();
        if (r.top < 62 || r.bottom > innerHeight || r.right > innerWidth) f.push(`plato ${i} fuera: ${Math.round(r.top)} ${Math.round(r.bottom)}`);
      });
      document.querySelectorAll("button, nav a").forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width && r.height < 44) f.push(`${e.textContent}: mide ${r.height}`);
      });
      return f;
    });
    expect.soft(fallas, `${width} x ${height}`).toEqual([]);
  }
});

test("al bajar recorre la mesa y se puede agregar desde ahí", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-foto][data-activa]")).toBeAttached();
  await page.evaluate(() => scrollTo(0, (document.querySelector<HTMLElement>("#inicio")!.offsetHeight - innerHeight) * ((0.1 + 1.25) / 6)));
  const plato = page.locator('[data-plato="0"]');
  await expect(plato).toBeVisible();
  await expect(plato).toHaveCSS("opacity", "1");
  await plato.getByRole("button", { name: /Agregar/ }).click();
  await expect(plato.getByText("1", { exact: true })).toBeVisible();
});

test("menú y reservar están arriba en cualquier pantalla, y la portada no se repite al abrir el menú", async ({ page }) => {
  await page.goto("/");
  const barra = page.getByRole("banner");
  await barra.getByRole("link", { name: "Reservar" }).click();
  await expect(page.getByRole("heading", { name: "Reserva tu mesa" })).toBeInViewport();
  await barra.getByRole("link", { name: "Menú" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Menú" })).toBeInViewport();
  const portada = await page.locator("[data-plato] h2").allTextContents();
  for (const nombre of (await page.locator("#del-asador h4").allTextContents()).slice(0, 2)) expect(portada).not.toContain(nombre);
});

test("la promoción de otro día dice cuándo vuelve", async ({ page }) => {
  await page.goto("/");
  const promos = page.locator("#promociones li");
  await expect(promos).toHaveCount(2);
  await expect(promos.first().getByRole("button", { name: /Agregar/ })).toBeVisible();
  await expect(promos.last()).toContainText(/Hoy no aplica\. Vuelve (mañana|el (lunes|viernes))\./);
});

test("con movimiento reducido la portada queda fija", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto("/");
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => [document.querySelector<HTMLElement>("#inicio")!.offsetHeight === innerHeight, !document.querySelector("[data-activa]")])).toEqual([true, true]);
});

test("las pestañas se quedan a la vista y marcan la categoría", async ({ page }) => {
  await page.goto("/");
  const barra = page.getByRole("navigation", { name: "Categorías" });
  for (const nombre of ["Bebidas", "Para acompañar", "Del asador"]) {
    await barra.getByRole("link", { name: nombre }).click();
    await expect(barra.locator("[aria-current]")).toHaveText(nombre);
    await expect(page.getByRole("heading", { level: 3, name: nombre })).toBeInViewport();
    const [b, h] = await Promise.all([barra.boundingBox(), page.getByRole("heading", { level: 3, name: nombre }).boundingBox()]);
    expect(b!.y).toBeGreaterThan(50);
    expect(b!.y).toBeLessThan(90);
    expect(h!.y).toBeGreaterThanOrEqual(b!.y + b!.height);
  }
});

test("la foto de un acompañamiento aparece al pasar el cursor", async ({ page }, info) => {
  test.skip(info.project.name !== "escritorio", "en celular no hay cursor: se ve en miniatura");
  await page.goto("/");
  const fila = page.locator("#para-acompanar li").first();
  const vista = fila.locator("[aria-hidden].absolute");
  await fila.scrollIntoViewIfNeeded();
  await expect(vista).toHaveCSS("opacity", "0");
  await fila.getByRole("heading").hover();
  await expect(vista).toHaveCSS("opacity", "1");
  await expect(page.locator("#para-acompanar li").filter({ hasText: "Cebolla curtida" })).toContainText("Agotado");
});

test("con movimiento reducido o sin JavaScript se lee todo", async ({ browser }) => {
  for (const opciones of [{ reducedMotion: "reduce" }, { javaScriptEnabled: false }] as const) {
    const contexto = await browser.newContext(opciones);
    const page = await contexto.newPage();
    await page.goto("/");
    const platillo = page.locator("#bebidas li").last();
    await platillo.scrollIntoViewIfNeeded();
    await expect(platillo).toHaveCSS("opacity", "1");
    await expect(platillo).toHaveCSS("transform", "none");
    await contexto.close();
  }
});

test("datos para buscadores, demo sin indexar y rutas protegidas", async ({ page, request }) => {
  await page.goto("/");
  const datos = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(datos).toMatchObject({ "@type": "Restaurant", name: "Siete Sahuaros" });
  expect(datos.hasMenu.hasMenuSection).toHaveLength(5);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByText("Demo con contenido ficticio.").first()).toBeAttached();
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  expect((await request.get("/pedido/00000000-0000-4000-8000-000000000000")).status()).toBe(404);
  expect((await request.post("/api/revalidar")).status()).toBe(401);
  expect(await page.content()).not.toContain("local-secreta");
});

test("el logo lleva al inicio desde cualquier lugar", async ({ page }) => {
  const logo = page.getByRole("banner").getByRole("link", { name: "Siete Sahuaros" });
  await page.goto("/#visita");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
  await logo.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page).toHaveURL(/3100\/$/);
  await page.goto("/aviso-de-privacidad");
  await logo.click();
  await expect(page).toHaveURL(/3100\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Siete Sahuaros" })).toBeInViewport();
  await page.getByRole("contentinfo").getByRole("link", { name: "Siete Sahuaros" }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("el pie da contacto y cabe en pantalla", async ({ page }) => {
  await page.goto("/pedido");
  const pie = page.getByRole("contentinfo");
  await expect(pie.getByRole("link", { name: "662 000 0000" })).toHaveAttribute("href", "tel:+526620000000");
  await expect(pie.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /wa\.me/);
  await cabeEnPantalla(page, "footer");
});

test("una dirección que no existe lo dice en español y lleva al inicio", async ({ page }) => {
  const r = await page.goto("/no-existe");
  expect(r?.status()).toBe(404);
  await expect(page).toHaveTitle(/Página no encontrada/);
  await expect(page.getByRole("heading", { name: "Esta página no existe" })).toBeVisible();
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page).toHaveURL(/\/$/);
});
