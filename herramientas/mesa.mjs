// Hace de mesero en el demo local sin abrir su pantalla (/mesero). Solo habla con la base de esta computadora.
//   npm run mesa -- direccion 5    abrir 5    voy 5    atender 5    cobrar 5    cerrar 5
const [accion, numero] = process.argv.slice(2);
const mesa = `(select id from public.mesas where numero = ${Number(numero)})`;
const pendientes = (tipo) => `from public.solicitudes where mesa_id = ${mesa} and tipo ${tipo} and estado in ('pendiente', 'en_camino')`;
const ACCIONES = {
  direccion: `select codigo from public.mesa_codigos where mesa_id = ${mesa}`,
  abrir: `select privado.abrir_mesa(${mesa}) as r`,
  voy: `select privado.atender_solicitud(id, 'en_camino') as r ${pendientes("is not null")}`,
  atender: `select privado.atender_solicitud(id, 'atendida') as r ${pendientes("= 'ayuda'")}`,
  cobrar: `select privado.registrar_cobro(jsonb_build_object('clave', gen_random_uuid(), 'cuenta_id', cuenta_id, 'solicitud_id', id, 'importe', importe, 'forma_pago', forma_pago)) as r ${pendientes("= 'cobro'")}`,
  cerrar: `select privado.cerrar_cuenta(id) as r from public.cuentas where mesa_id = ${mesa} and estado = 'abierta'`,
};
if (!Object.hasOwn(ACCIONES, accion ?? "") || !Number.isInteger(Number(numero)) || Number(numero) < 1) {
  console.error(`Uso: npm run mesa -- <${Object.keys(ACCIONES).join(" | ")}> <número de mesa>`);
  process.exit(1);
}
const base = `http://127.0.0.1:${process.env.PUERTO_BASE ?? 54399}/pruebas/sql`;
const r = await fetch(base, { method: "POST", headers: { apikey: "local-secreta" }, body: ACCIONES[accion] }).catch(() => null);
if (!r) {
  console.error("El demo no está corriendo. Ábrelo antes con: npm run demo");
  process.exit(1);
}
const filas = await r.json();
if (!r.ok) console.error(`No se pudo: ${filas.message}`);
else if (accion === "direccion") console.log(filas[0] ? `http://localhost:${process.env.PORT ?? 3000}/m/${filas[0].codigo}` : "Esa mesa no existe.");
else console.log(filas.length ? filas.map((f) => JSON.stringify(f.r)).join("\n") : "No hay nada pendiente en esa mesa.");
process.exit(r.ok ? 0 : 1);
