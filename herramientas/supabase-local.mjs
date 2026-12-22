// Responde la pequeña parte de la API REST de Supabase que usa la web.
import http from "node:http";
import { crearBase } from "./base-local.mjs";

export const CLAVE_PUBLICA = "local-publica";
export const CLAVE_SECRETA = "local-secreta";

const nombre = (v) => {
  if (!/^[a-z_]+$/.test(v)) throw Object.assign(new Error(`nombre no válido: ${v}`), { code: "PGRST100" });
  return `"${v}"`;
};

export async function iniciarSupabaseLocal(puerto = 54399) {
  const db = await crearBase();
  let fila = Promise.resolve();
  const enTurno = (tarea) => (fila = fila.then(tarea, tarea));

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const responder = (estado, cuerpo) => {
      res.writeHead(estado, { "content-type": "application/json" });
      res.end(JSON.stringify(cuerpo));
    };
    // Una página abierta en el navegador no debe poder hablar con esta base.
    if (req.headers.host !== `127.0.0.1:${puerto}` || req.headers.origin) return responder(403, { message: "Solo local" });
    let cuerpo = "";
    for await (const parte of req) {
      cuerpo += parte;
      if (cuerpo.length > 1e6) return responder(413, { message: "Demasiado grande" });
    }

    // Solo para pruebas: ejecutar SQL como administrador.
    if (url.pathname === "/pruebas/sql" && req.headers.apikey === CLAVE_SECRETA) {
      return enTurno(() => db.query(cuerpo)).then((r) => responder(200, r.rows), (e) => responder(400, { message: e.message }));
    }

    const rol = { [CLAVE_PUBLICA]: "anon", [CLAVE_SECRETA]: "service_role" }[req.headers.apikey];
    if (!rol) return responder(401, { message: "Invalid API key" });
    const ruta = url.pathname.replace(/^\/rest\/v1\//, "");

    try {
      const datos = await enTurno(async () => {
        let sql, valores;
        if (ruta.startsWith("rpc/")) {
          const args = Object.entries(JSON.parse(cuerpo || "{}"));
          valores = args.map(([, v]) => (v && typeof v === "object" ? JSON.stringify(v) : v));
          sql = `select to_jsonb(public.${nombre(ruta.slice(4))}(${args.map(([k], i) => `${nombre(k)} => $${i + 1}`).join(", ")})) as r`;
        } else {
          valores = [];
          const filtros = [];
          for (const [k, v] of url.searchParams) {
            if (["select", "order", "limit", "columns"].includes(k)) continue;
            if (!v.startsWith("eq.")) throw new Error(`filtro no soportado: ${k}=${v}`);
            valores.push(v.slice(3));
            filtros.push(`${nombre(k)}::text = $${valores.length}`);
          }
          const columnas = (url.searchParams.get("select") ?? "*").split(",").map((c) => (c === "*" ? c : nombre(c.trim())));
          const orden = url.searchParams.get("order")?.split(",").map((o) => {
            const [c, d] = o.split(".");
            return `${nombre(c)} ${d === "desc" ? "desc" : "asc"}`;
          });
          sql = `select coalesce(jsonb_agg(to_jsonb(t)), '[]') as r from (select ${columnas} from public.${nombre(ruta)}
            ${filtros.length ? `where ${filtros.join(" and ")}` : ""} ${orden ? `order by ${orden}` : ""}) t`;
        }
        await db.exec(`set role ${rol}`);
        try {
          return (await db.query(sql, valores)).rows[0].r;
        } finally {
          await db.exec("reset role");
        }
      });
      if (req.headers.accept?.includes("pgrst.object")) {
        if (datos.length !== 1) return responder(406, { code: "PGRST116", message: "no es una sola fila" });
        return responder(200, datos[0]);
      }
      responder(200, datos);
    } catch (e) {
      responder(400, { code: e.code ?? "XX000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
    }
  });
  await new Promise((listo, error) => servidor.once("error", error).listen(puerto, "127.0.0.1", listo));
  return servidor;
}
