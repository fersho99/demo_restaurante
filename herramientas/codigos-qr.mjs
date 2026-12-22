// Tarjetas con el QR de cada mesa, listas para imprimir en hoja carta (4 por hoja).
//   npm run qr -- <archivo.csv> <https://dirección-del-sitio>   con los códigos exportados de Supabase
//   npm run qr -- --local                                       con la base del demo que esté corriendo
// El CSV sale de la última consulta de supabase/operar-mesas.sql. No usa claves ni manda los códigos a ningún lado.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import QRCode from "qrcode";

const [origen, direccion] = process.argv.slice(2);
const local = origen === "--local";
const sitio = (direccion ?? (local ? `http://localhost:${process.env.PORT ?? 3000}` : "")).replace(/\/+$/, "");
if (!origen || !/^https?:\/\/[^/\s]+$/.test(sitio)) {
  console.error("Uso: npm run qr -- <archivo.csv> <https://dirección-del-sitio>, o npm run qr -- --local");
  process.exit(1);
}
if (!local && !sitio.startsWith("https://")) console.warn("Aviso: la dirección no es https. No imprimas estas tarjetas para el restaurante.");

function leerCsv(texto) {
  const filas = [[""]];
  let entre = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entre && c === '"' && texto[i + 1] === '"') { filas.at(-1)[filas.at(-1).length - 1] += '"'; i++; }
    else if (c === '"') entre = !entre;
    else if (!entre && c === ",") filas.at(-1).push("");
    else if (!entre && c === "\n") filas.push([""]);
    else if (c !== "\r" || entre) filas.at(-1)[filas.at(-1).length - 1] += c;
  }
  const [titulos, ...resto] = filas.filter((f) => f.some(Boolean));
  return resto.map((f) => Object.fromEntries(titulos.map((t, i) => [t.trim(), f[i]])));
}

const CONSULTA = "select n.nombre negocio, m.numero, m.nombre, c.codigo from negocio n, mesas m join mesa_codigos c on c.mesa_id = m.id where m.activa order by m.numero";
const mesas = local
  ? await fetch(`http://127.0.0.1:${process.env.PUERTO_BASE ?? 54399}/pruebas/sql`, { method: "POST", headers: { apikey: "local-secreta" }, body: CONSULTA }).then((r) => r.json())
  : leerCsv((await readFile(origen, "utf8")).replace(/^\uFEFF/, ""));
if (!mesas.length || mesas.some((m) => !/^[0-9a-f]{20}$/.test(m.codigo ?? "") || !m.numero || !m.negocio)) {
  console.error("El archivo debe traer las columnas negocio, numero, nombre y codigo.");
  process.exit(1);
}

const html = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const fuente = (await readFile(new URL("../src/app/fuentes/young-serif-latin-400-normal.woff2", import.meta.url))).toString("base64");
const texto = (await readFile(new URL("../src/app/fuentes/hanken-grotesk-latin-wght-normal.woff2", import.meta.url))).toString("base64");
const tarjetas = await Promise.all(mesas.map(async (m) => {
  // Corrección media: se lee aunque la tarjeta se manche un poco.
  const qr = await QRCode.toString(`${sitio}/m/${m.codigo}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1c1917" } });
  return `<article><p class="negocio">${html(m.negocio)}</p><h1>Mesa ${html(m.numero)}</h1><div class="qr">${qr}</div><p>Escanea con tu cámara para pedir, ver tu cuenta o llamar a tu mesero.</p></article>`;
}));
const pagina = `<!doctype html><html lang="es-MX"><meta charset="utf-8"><title>QR de mesas</title><style>
@font-face { font-family: Titulo; src: url(data:font/woff2;base64,${fuente}); }
@font-face { font-family: Texto; font-weight: 100 900; src: url(data:font/woff2;base64,${texto}); }
@page { size: letter; margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { display: grid; grid-template-columns: 1fr 1fr; width: 8.5in; color: #1c1917; font-family: Texto, sans-serif; }
article { height: 5.5in; padding: .42in .4in .36in; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; break-inside: avoid; outline: .5pt dashed #c9c2bc; }
.negocio { font: 15pt Titulo; } h1 { font: 46pt/1 Titulo; } .qr { width: 2.35in; } svg { display: block; width: 100%; } p { font-size: 11.5pt; line-height: 1.35; max-width: 2.9in; text-wrap: balance; }
</style>${tarjetas.join("")}</html>`;

const carpeta = new URL("../codigos-qr/", import.meta.url);
await mkdir(carpeta, { recursive: true });
const navegador = await chromium.launch({ channel: "chrome" });
const hoja = await navegador.newPage();
await hoja.setContent(pagina);
await hoja.evaluate(() => document.fonts.ready);
await hoja.pdf({ path: fileURLToPath(new URL("mesas.pdf", carpeta)), preferCSSPageSize: true, printBackground: true }).catch(async (e) => { await navegador.close(); throw e; });
await navegador.close();
await writeFile(new URL("direcciones.txt", carpeta), mesas.map((m) => `Mesa ${m.numero}\t${sitio}/m/${m.codigo}`).join("\n") + "\n");
console.log(`Listo: codigos-qr/mesas.pdf (${mesas.length} mesas) y codigos-qr/direcciones.txt, para grabar los NFC. Esa carpeta no se sube al repositorio.`);
