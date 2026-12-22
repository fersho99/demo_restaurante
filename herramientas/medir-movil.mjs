// Mide la página en un teléfono simulado de gama media con 4G lento. Uso: node herramientas/medir-movil.mjs [url]
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3100/";
const enMesa = new URL(url).pathname.startsWith("/m/");
const navegador = await chromium.launch({ channel: "chrome" });

async function abrir(red) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const pagina = await contexto.newPage();
  const cdp = await contexto.newCDPSession(pagina);
  if (red) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  }
  return { contexto, pagina, cdp };
}

for (let i = 0; i < 2; i++) {
  const { contexto, pagina, cdp } = await abrir(true);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let bytes = 0;
  let alCargar = 0;
  const partes = {};
  const tipos = new Map();
  cdp.on("Network.responseReceived", (e) => tipos.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", (e) => {
    bytes += e.encodedDataLength;
    const t = tipos.get(e.requestId);
    partes[t] = (partes[t] ?? 0) + Math.round(e.encodedDataLength / 1024);
  });
  await pagina.addInitScript(() => {
    window.medida = { lcp: 0, cls: 0, elemento: "" };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { medida.lcp = Math.round(e.startTime); medida.elemento = e.element?.tagName; })).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) medida.cls += e.value; })).observe({ type: "layout-shift", buffered: true });
  });
  await pagina.goto(url);
  alCargar = bytes;
  const carga = await pagina.evaluate(() => Math.round(performance.now()));
  await pagina.waitForTimeout(5000);
  const m = await pagina.evaluate(() => ({ ...medida, fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0].startTime),
    fotos: performance.getEntriesByType("resource").filter((r) => r.name.includes("/_next/image")).map((r) => `${new URL(r.name).searchParams.get("url")} ${new URL(r.name).searchParams.get("w")}px lista en ${Math.round(r.responseEnd)} ms, ${Math.round(r.encodedBodySize / 1024)} KB`) }));
  console.log({ ...m, cls: +m.cls.toFixed(3), carga, kbAlCargar: Math.round(alCargar / 1024), kbTotal: Math.round(bytes / 1024), partes });
  await contexto.close();
}

for (const freno of [1, 4]) {
  const { contexto, pagina, cdp } = await abrir(false);
  await pagina.goto(enMesa ? `${url}#menu` : url);
  // La escena solo existe en la portada; en la mesa se mide el menú.
  if (!enMesa) await pagina.waitForSelector("[data-foto][data-activa]", { state: "attached" });
  await pagina.waitForTimeout(1500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: freno });
  const r = await pagina.evaluate(() => new Promise((listo) => {
    const tiempos = [];
    const inicio = performance.now();
    let previo = inicio;
    requestAnimationFrame(function paso(n) {
      tiempos.push(n - previo);
      previo = n;
      scrollTo({ top: (n - inicio) * 1.1, behavior: "instant" });
      if (n - inicio < 4000) return requestAnimationFrame(paso);
      tiempos.sort((a, b) => a - b);
      listo({ cuadros: tiempos.length, p95: +tiempos[Math.floor(tiempos.length * 0.95)].toFixed(1), masDe33ms: tiempos.filter((x) => x > 33).length });
    });
  }));
  console.log(`scroll con procesador ${freno}x más lento`, r);
  await contexto.close();
}
await navegador.close();
