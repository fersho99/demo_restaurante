import { networkInterfaces } from "node:os";
import { connect } from "node:net";
import { expect } from "@playwright/test";
import { agregar, continuar, irAPagar, sql, telefono, test } from "./apoyo";

test("cabeceras de seguridad en todas las rutas", async ({ request }) => {
  for (const ruta of ["/", "/pedido", "/api/menu", "/no-existe"]) {
    const h = (await request.get(ruta)).headers();
    expect(h["content-security-policy"], ruta).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"], ruta).not.toContain("unsafe-eval");
    expect(h, ruta).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "cross-origin-opener-policy": "same-origin" });
    expect(h["strict-transport-security"], ruta).toBeTruthy();
    expect(h["x-powered-by"], ruta).toBeUndefined();
  }
});

test("el pedido de un cliente no se guarda en caché ni filtra su dirección", async ({ request }) => {
  const [p] = await sql("select token_seguimiento t from pedidos limit 1");
  const r = await request.get(`/pedido/${p!.t}`);
  expect(r.status()).toBe(200);
  expect(r.headers()).toMatchObject({ "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" });
  expect(r.headers()["cache-control"]).toContain("no-store");
});

test("un nombre malicioso queda como texto y en una línea", async ({ page }) => {
  await page.goto("/");
  await agregar(page, "Agua de piña");
  await continuar(page);
  const tel = telefono();
  await page.getByLabel("Nombre").fill('<img src=x onerror="document.title=1">');
  await page.getByLabel("Teléfono").fill(tel);
  await page.getByLabel(/Notas/).fill("<script>document.title=1</script>\n\n\n\nFin");
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  await page.getByRole("button", { name: /^Pagar/ }).click();
  await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();
  await expect(page).toHaveTitle(/Tu pedido/);
  expect((await sql(`select notas from pedidos where cliente_telefono = '${tel}'`))[0]!.notas).toBe("<script>document.title=1</script>\n\nFin");
});

test("al cuarto pedido seguido avisa y conserva lo escrito", async ({ page }) => {
  test.slow(); // Son cuatro pedidos completos.
  const tel = telefono();
  for (let i = 0; i < 4; i++) {
    await page.goto("/");
    await agregar(page, "Agua de piña");
    await continuar(page);
    await page.getByLabel("Nombre").fill("Gil Prueba");
    await page.getByLabel("Teléfono").fill(tel);
    await page.getByRole("checkbox").check();
    await irAPagar(page);
    await page.getByRole("button", { name: /^Pagar/ }).click();
    if (i < 3) await expect(page.getByRole("heading", { name: /^Pedido \d+/ })).toBeVisible();
  }
  await expect(page.getByText(/Ya recibimos varios pedidos/)).toBeVisible();
  await expect(page.getByLabel("Teléfono")).toHaveValue(tel);
});

test("otro sitio no puede enviar un pedido", async ({ page, request }) => {
  const tel = telefono();
  await page.goto("/");
  await agregar(page, "Agua de piña");
  await continuar(page);
  await page.getByLabel("Nombre").fill("Hugo Prueba");
  await page.getByLabel("Teléfono").fill(tel);
  await page.getByRole("checkbox").check();
  await irAPagar(page);
  // Se captura el envío real, sin dejarlo pasar, y se repite como si viniera de otro sitio.
  let envio: { id: string; data: string } | undefined;
  await page.route("**/pedido", async (ruta) => {
    const r = ruta.request();
    if (r.method() !== "POST") return ruta.continue();
    envio = { id: (await r.allHeaders())["next-action"]!, data: r.postData()! };
    await ruta.abort();
  });
  await page.getByRole("button", { name: /^Pagar/ }).click();
  await expect(page.getByText(/No hay conexión/)).toBeVisible();
  const desde = (origin: string) =>
    request.post("/pedido", { headers: { origin, "next-action": envio!.id, "content-type": "text/plain;charset=UTF-8" }, data: envio!.data });
  const guardados = async () => (await sql(`select 1 from pedidos where cliente_telefono = '${tel}'`)).length;
  expect((await desde("https://otro.example")).ok()).toBe(false);
  expect(await guardados()).toBe(0);
  expect((await desde("http://localhost:3100")).ok()).toBe(true);
  expect(await guardados()).toBe(1);
});

test("el servidor de imágenes solo entrega fotos propias", async ({ request }) => {
  for (const url of ["https://otro.example/a.png", "http://127.0.0.1:54400/", "/api/menu"]) {
    expect((await request.get(`/_next/image?url=${encodeURIComponent(url)}&w=640&q=55`)).status(), url).toBe(400);
  }
  expect((await request.get("/.env")).status()).toBe(404);
});

test("el demo no se abre a la red y la base rechaza al navegador", async () => {
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i && !i.internal && i.family === "IPv4").map((i) => i!.address);
  for (const host of ips) {
    for (const port of [3100, 54400]) {
      const abre = await new Promise<boolean>((listo) => {
        const s = connect({ host, port, timeout: 1000 }, () => { s.destroy(); listo(true); });
        s.on("error", () => listo(false)).on("timeout", () => { s.destroy(); listo(false); });
      });
      expect(abre, `${host}:${port}`).toBe(false);
    }
  }
  const r = await fetch("http://127.0.0.1:54400/pruebas/sql", { method: "POST", headers: { apikey: "local-secreta", origin: "https://otro.example" }, body: "select 1" });
  expect(r.status).toBe(403);
});
