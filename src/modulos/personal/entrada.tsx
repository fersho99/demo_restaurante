"use client";

import { type FormEvent, useState } from "react";
import { Boton } from "@/ui/boton";
import { atributos, Campo, Falla } from "@/ui/hoja";
import { type Resultado, SIN_RED } from "./resultado";
import { prepararSonido } from "./sonido";

type Props<E> = {
  negocio: string; titulo: string; motivo: string;
  entrar: (correo: string, clave: string) => Promise<Resultado<E>>;
  onEntrar: (e: E | null) => void;
};

export function Entrada<E>({ negocio, titulo, motivo, entrar, onEntrar }: Props<E>) {
  const [error, setError] = useState(motivo);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    prepararSonido();
    const f = new FormData(e.currentTarget);
    setOcupado(true);
    setError("");
    const r = await entrar(String(f.get("correo")), String(f.get("clave"))).catch(() => SIN_RED);
    setOcupado(false);
    if (r.ok) return onEntrar(r.estado ?? null);
    setError(r.mensaje);
  }
  return (
    <main className="mx-auto grid min-h-svh max-w-md content-center gap-8 px-5 py-10">
      <div>
        <p className="text-lg">{negocio}</p>
        <h1 className="mt-2 text-[2.75rem] leading-[1.02] font-bold tracking-[-.02em]">{titulo}</h1>
      </div>
      <form onSubmit={enviar} className="grid gap-5">
        <Campo id="correo" etiqueta="Correo">
          <input {...atributos("correo")} name="correo" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Campo>
        <Campo id="clave" etiqueta="Contraseña">
          <input {...atributos("clave")} name="clave" type="password" autoComplete="current-password" required />
        </Campo>
        <Falla>{error}</Falla>
        <Boton type="submit" disabled={ocupado} className="orilla">{ocupado ? "Entrando" : "Entrar"}</Boton>
      </form>
      <p className="text-suave">Si no tienes cuenta u olvidaste la contraseña, pídela al encargado.</p>
    </main>
  );
}
