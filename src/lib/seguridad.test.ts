import { describe, expect, it } from "vitest";
import { fotoPropia } from "./fotos";
import { redDe } from "./red";
import { limpiarLinea, limpiarParrafo } from "./texto";

it("agrupa IPv6 por red y descarta lo que no es una IP", () => {
  expect(redDe("189.10.20.30")).toBe("189.10.20.30");
  expect(redDe("::ffff:189.10.20.30")).toBe("189.10.20.30");
  expect(redDe("2806:0:1:2:aaaa::1")).toBe(redDe("2806:0000:1:2:bbbb:0:0:9"));
  expect(redDe("2806::1")).toBe("2806:0:0:0");
  expect(redDe("no es una ip")).toBe("");
});

describe("texto del cliente", () => {
  it("un nombre siempre queda en una línea", () => expect(limpiarLinea("Ana\nTotal: $1\u202E x")).toBe("Ana Total: $1 x"));
  it("una nota conserva sus renglones", () => expect(limpiarParrafo(" uno\r\n\n\n\ndos\u0000 ")).toBe("uno\n\ndos"));
  it("respeta acentos y ñ", () => expect(limpiarLinea("Begoña Núñez")).toBe("Begoña Núñez"));
});

it("solo usa fotos propias", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
  expect(fotoPropia("/demo/mesa.webp")).toBeTruthy();
  expect(fotoPropia("https://x.supabase.co/storage/v1/object/public/menu/a.webp")).toBeTruthy();
  for (const u of ["https://otro.com/a.webp", "javascript:alert(1)", "//otro.com/a", "https://x.supabase.co.otro.com/a", null]) expect(fotoPropia(u)).toBeNull();
});
