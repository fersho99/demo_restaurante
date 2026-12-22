// Levanta la base local y Next juntos: npm run demo
// Solo se abre a esta computadora; con --red, también a los teléfonos de la misma red.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CLAVE_PUBLICA, CLAVE_SECRETA, iniciarSupabaseLocal } from "./supabase-local.mjs";

const pasos = process.argv[2] === "produccion" ? [["build"], ["start"]] : [["dev"]];
const red = process.argv.includes("--red");
const puerto = process.env.PORT ?? "3000";
const puertoBase = Number(process.env.PUERTO_BASE ?? 54399);
await iniciarSupabaseLocal(puertoBase);

// La base local nace nueva en cada arranque: lo que Next guardó de la anterior ya no corresponde.
for (const carpeta of ["../.next/cache/fetch-cache", "../.next/dev/cache/fetch-cache"]) {
  rmSync(new URL(carpeta, import.meta.url), { recursive: true, force: true });
}

const env = {
  ...process.env,
  PORT: puerto,
  SITIO_URL: process.env.SITIO_URL ?? `http://localhost:${puerto}`,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${puertoBase}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CLAVE_PUBLICA,
  SUPABASE_SECRET_KEY: CLAVE_SECRETA,
  REVALIDAR_SECRETO: "secreto-local-solo-para-pruebas",
};
const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));

for (const args of pasos) {
  const hijo = spawn(process.execPath, [next, ...args, ...(args[0] === "build" ? [] : ["-H", red ? "0.0.0.0" : "127.0.0.1"])], { stdio: "inherit", env });
  process.once("SIGTERM", () => hijo.kill());
  const codigo = await new Promise((r) => hijo.once("exit", r));
  if (codigo) process.exit(codigo);
}
process.exit(0);
