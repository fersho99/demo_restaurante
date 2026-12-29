"use client";

import { type FormEvent, useState } from "react";
import { ACCION, Boton } from "@/ui/boton";
import { atributos, Campo, Falla } from "@/ui/hoja";
import { LARGO_CLAVE } from "./credenciales";
import { type Resultado, SIN_RED } from "./resultado";
import { prepararSonido } from "./sonido";

export type Entrar<E> = (correo: string, clave: string, nueva?: string) => Promise<Resultado<E>>;
type Props<E> = { negocio: string; titulo: string; motivo: string; entrar: Entrar<E>; onEntrar: (e: E | null) => void };

export function Entrada<E>({ negocio, titulo, motivo, entrar, onEntrar }: Props<E>) {
  const [error, setError] = useState(motivo);
  const [ocupado, setOcupado] = useState(false);
  /** Con valor, falta que elija su propia contraseña. */
  const [temporal, setTemporal] = useState<{ correo: string; clave: string }>();

  async function intentar(correo: string, clave: string, nueva?: string) {
    setOcupado(true);
    setError("");
    const r = await entrar(correo, clave, nueva).catch(() => SIN_RED);
    setOcupado(false);
    if (r.ok) return onEntrar(r.estado ?? null);
    if (r.codigo === "clave_temporal") return setTemporal({ correo, clave });
    setError(r.mensaje);
  }
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    prepararSonido();
    const f = new FormData(e.currentTarget);
    if (!temporal) return void intentar(String(f.get("correo")), String(f.get("clave")));
    const nueva = String(f.get("nueva"));
    if (nueva.length < LARGO_CLAVE) return setError(`Usa al menos ${LARGO_CLAVE} caracteres.`);
    if (nueva !== f.get("otra")) return setError("Las dos contraseñas no son iguales.");
    void intentar(temporal.correo, temporal.clave, nueva);
  }
  return (
    <main className="mx-auto grid min-h-svh max-w-md content-center gap-8 px-5 py-10">
      <div>
        <p className="text-lg">{negocio}</p>
        <h1 className="mt-2 text-[2.75rem] leading-[1.02] font-bold tracking-[-.02em]">{temporal ? "Elige tu contraseña" : titulo}</h1>
        {temporal && <p className="mt-3 text-lg leading-snug">La que te dieron solo sirve para entrar la primera vez.</p>}
      </div>
      <form key={temporal ? "nueva" : "entrar"} onSubmit={enviar} noValidate={!!temporal} className="grid gap-5">
        {temporal ? (
          <>
            <input type="hidden" name="usuario" autoComplete="username" value={temporal.correo} />
            <Campo id="nueva" etiqueta="Contraseña nueva"><input {...atributos("nueva")} name="nueva" type="password" autoComplete="new-password" maxLength={72} autoFocus /></Campo>
            <Campo id="otra" etiqueta="Escríbela otra vez"><input {...atributos("otra")} name="otra" type="password" autoComplete="new-password" maxLength={72} /></Campo>
          </>
        ) : (
          <>
            <Campo id="correo" etiqueta="Usuario o correo"><input {...atributos("correo")} name="correo" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={200} required /></Campo>
            <Campo id="clave" etiqueta="Contraseña"><input {...atributos("clave")} name="clave" type="password" autoComplete="current-password" maxLength={200} required /></Campo>
          </>
        )}
        <Falla>{error}</Falla>
        <Boton type="submit" disabled={ocupado} className="orilla">{ocupado ? "Entrando" : temporal ? "Guardar y entrar" : "Entrar"}</Boton>
      </form>
      {temporal
        ? <button type="button" onClick={() => { setTemporal(undefined); setError(""); }} className={`${ACCION} justify-self-start`}>Entrar con otra cuenta</button>
        : <p className="text-suave">Si no tienes cuenta u olvidaste la contraseña, pídela al gerente.</p>}
    </main>
  );
}
