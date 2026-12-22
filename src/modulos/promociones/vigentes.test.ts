import { expect, it } from "vitest";
import { ordenarVigentes } from "./vigentes";

const p = (id: string, dias: number[], desde: string | null = null, hasta: string | null = null) => ({ id, dias, desde, hasta });
const ids = (dia: number) =>
  ordenarVigentes([p("semana", [1, 2, 3, 4]), p("finde", [5, 6, 0]), p("vencida", [1], null, "2027-01-01"), p("futura", [6], "2027-02-01")], dia, "2027-01-04").map((x) => x.id);

it("pone primero la de hoy y quita las vencidas", () => {
  expect(ids(1)).toEqual(["semana", "finde", "futura"]);
  expect(ids(6)).toEqual(["finde", "semana", "futura"]);
});
