import { defineConfig, devices } from "@playwright/test";

const PORT = "3100";
const canal = { channel: "chrome" };

export default defineConfig({
  testDir: "pruebas/e2e",
  timeout: 12_000,
  workers: 4,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "celular", testIgnore: /cambios|administrar/, use: { ...devices["Pixel 7"], ...canal } },
    { name: "escritorio", testIgnore: /cambios|administrar/, use: { ...devices["Desktop Chrome"], ...canal } },
    // Alteran la base que comparten todas, así que van al final.
    { name: "cambios", testMatch: /cambios/, dependencies: ["celular", "escritorio"], fullyParallel: false, use: { ...devices["Pixel 7"], ...canal } },
    { name: "administrar", testMatch: /administrar/, dependencies: ["cambios"], fullyParallel: false, use: { ...devices["Pixel 7"], ...canal } },
  ],
  fullyParallel: true,
  webServer: {
    command: "node herramientas/demo.mjs produccion",
    url: `http://localhost:${PORT}`,
    env: { PORT, PUERTO_BASE: "54400" },
    timeout: 120_000,
    reuseExistingServer: true,
  },
});
