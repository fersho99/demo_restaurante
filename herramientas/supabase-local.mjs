// Responde la pequeña parte de la API REST de Supabase que usa la web.
import { randomUUID } from "node:crypto";
import http from "node:http";
import { cargarVentas, crearBase } from "./base-local.mjs";

export const CLAVE_PUBLICA = "local-publica";
export const CLAVE_SECRETA = "local-secreta";

/** Personal inventado: solo existe en esta base en memoria. En Supabase, cada cuenta se crea en Authentication. */
const CLAVE_LOCAL = "solo-en-local";
const PERSONAL = { mesero: "Luis", mesera: "Sofía", encargado: "Elena", cocina: "Raúl", mostrador: "Nora", recepcion: "Iván", caja: "Marta", dueno: "Teresa" };

const nombre = (v) => {
  if (!/^[a-z_]+$/.test(v)) throw Object.assign(new Error(`nombre no válido: ${v}`), { code: "PGRST100" });
  return `"${v}"`;
};

export async function iniciarSupabaseLocal(puerto = 54399) {
  const db = await crearBase();
  const cuentas = new Map();
  for (const [rol, quien] of Object.entries(PERSONAL)) {
    const id = randomUUID();
    await db.query("insert into auth.users (id) values ($1)", [id]);
    await db.query("insert into public.personal (usuario_id, nombre, rol) values ($1, $2, $3)", [id, quien, rol === "mesera" ? "mesero" : rol]);
    cuentas.set(`${rol}@local.test`, id);
  }
  await cargarVentas(db);
  // Las fotos que se suben aquí no llevan https.
  await db.query("create or replace function privado.es_foto(url text) returns boolean language sql immutable set search_path = '' as $$ select char_length(url) <= 500 and url ~ '^(/demo/|https://|http://127[.]0[.]0[.]1:)[^[:space:]\"<>]+$' $$");
  const claves = new Map([...cuentas.values()].map((id) => [id, CLAVE_LOCAL]));
  const sesiones = new Map();
  const fotos = new Map();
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
    // Las fotos se leen sin llave, igual que en un almacén público.
    const foto = url.pathname.startsWith("/storage/v1/object/public/menu/") && fotos.get(url.pathname.split("/menu/")[1]);
    if (foto) {
      res.writeHead(200, { "content-type": foto.tipo });
      return res.end(foto.bytes);
    }
    const partes = [];
    let peso = 0;
    for await (const parte of req) {
      partes.push(parte);
      if ((peso += parte.length) > 6e6) return responder(413, { message: "Demasiado grande" });
    }
    const bytes = Buffer.concat(partes);
    const cuerpo = bytes.toString("utf8");

    // Solo para pruebas: ejecutar SQL como administrador.
    if (url.pathname === "/pruebas/sql" && req.headers.apikey === CLAVE_SECRETA) {
      return enTurno(() => db.query(cuerpo)).then((r) => responder(200, r.rows), (e) => responder(400, { message: e.message }));
    }

    let rol = { [CLAVE_PUBLICA]: "anon", [CLAVE_SECRETA]: "service_role" }[req.headers.apikey];
    if (!rol) return responder(401, { message: "Invalid API key" });
    const llave = req.headers.authorization?.replace(/^Bearer /, "");

    // Lo mínimo de Supabase Auth: entrar, renovar y salir.
    if (url.pathname === "/auth/v1/token") {
      const d = JSON.parse(cuerpo || "{}");
      const usuario = url.searchParams.get("grant_type") === "password" ? d.password === claves.get(cuentas.get(d.email)) && cuentas.get(d.email) : sesiones.get(d.refresh_token);
      if (!usuario) return responder(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      const [acceso, renovar] = [`a-${randomUUID()}`, `r-${randomUUID()}`];
      sesiones.set(acceso, usuario).set(renovar, usuario);
      return responder(200, { access_token: acceso, refresh_token: renovar, token_type: "bearer", expires_in: 3600, user: { id: usuario, aud: "authenticated" } });
    }
    if (url.pathname === "/auth/v1/logout") {
      sesiones.delete(llave);
      return responder(200, {});
    }
    const usuario = llave?.startsWith("a-") ? sesiones.get(llave) : "";
    if (usuario === undefined && llave?.startsWith("a-")) return responder(401, { code: "PGRST301", message: "JWT expired" });
    if (usuario) rol = "authenticated";

    // Cuentas: la persona cambia su contraseña; el servidor, con la clave secreta, crea y administra las demás.
    if (url.pathname === "/auth/v1/user" && usuario) {
      const { password } = JSON.parse(cuerpo || "{}");
      if (req.method === "PUT") {
        if (password === claves.get(usuario)) return responder(422, { code: 422, error_code: "same_password", msg: "New password should be different from the old password." });
        claves.set(usuario, password);
      }
      return responder(200, { id: usuario, aud: "authenticated" });
    }
    if (url.pathname.startsWith("/auth/v1/admin/users") && rol === "service_role") {
      const d = JSON.parse(cuerpo || "{}");
      let id = url.pathname.split("/")[5];
      if (!id) {
        if (cuentas.has(d.email)) return responder(422, { code: 422, error_code: "email_exists", msg: "A user with this email address has already been registered" });
        id = randomUUID();
        await enTurno(() => db.query("insert into auth.users (id) values ($1)", [id]));
        cuentas.set(d.email, id);
      }
      if (req.method === "DELETE") {
        await enTurno(() => db.query("delete from auth.users where id = $1", [id]));
        for (const [correo, u] of cuentas) if (u === id) cuentas.delete(correo);
      }
      if (d.password) claves.set(id, d.password);
      return responder(200, { id, email: d.email, aud: "authenticated" });
    }
    // Fotos: las mismas reglas de quién puede subirlas y borrarlas.
    if (url.pathname.startsWith("/storage/v1/object/menu")) {
      const nombres = req.method === "DELETE" ? JSON.parse(cuerpo).prefixes : [url.pathname.split("/menu/")[1]];
      return enTurno(async () => {
        await db.exec(`set request.jwt.claim.sub = '${usuario ?? ""}'; set role ${rol}`);
        try {
          if (req.method !== "DELETE") return (await db.query("insert into storage.objects (bucket_id) values ('menu')")).affectedRows;
          return (await db.query("select privado.es_encargado() as r")).rows[0].r;
        } finally {
          await db.exec("reset role; reset request.jwt.claim.sub");
        }
      }).then((permitido) => {
        if (permitido) for (const n of nombres) if (req.method === "DELETE") fotos.delete(n); else fotos.set(n, { bytes, tipo: req.headers["content-type"] });
        responder(200, req.method === "DELETE" ? [] : { Id: randomUUID(), Key: `menu/${nombres[0]}` });
      }, (e) => responder(400, { statusCode: "403", error: "Unauthorized", message: e.message }));
    }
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
        await db.exec(`set request.jwt.claim.sub = '${usuario ?? ""}'; set role ${rol}`);
        try {
          return (await db.query(sql, valores)).rows[0].r;
        } finally {
          await db.exec("reset role; reset request.jwt.claim.sub");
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
