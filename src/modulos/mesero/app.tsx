"use client";

import { type FormEvent, useCallback, useState } from "react";
import { Boton } from "@/ui/boton";
import { atributos, Campo, Falla } from "@/ui/hoja";
import { entrar } from "./acciones";
import { type EstadoMesero, SIN_RED } from "./datos";
import type { ProductoMesero } from "./hojas";
import { Pantalla } from "./pantalla";
import { prepararSonido } from "./sonido";

type Props = { negocio: string; dentro: boolean; inicial: EstadoMesero | null; productos: ProductoMesero[] };

export function AppMesero({ negocio, dentro, inicial, productos }: Props) {
  const [sesion, setSesion] = useState(dentro ? { estado: inicial } : null);
  const [motivo, setMotivo] = useState("");
  const alSalir = useCallback((texto = "") => {
    setMotivo(texto);
    setSesion(null);
  }, []);
  if (sesion) return <Pantalla inicial={sesion.estado} productos={productos} onSalir={alSalir} />;
  return <Entrada negocio={negocio} motivo={motivo} onEntrar={(estado) => { setMotivo(""); setSesion({ estado }); }} />;
}

function Entrada({ negocio, motivo, onEntrar }: { negocio: string; motivo: string; onEntrar: (e: EstadoMesero | null) => void }) {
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
        <p className="font-titulo text-xl">{negocio}</p>
        <h1 className="titulo-2 mt-2">Entra a tus mesas</h1>
      </div>
      <form onSubmit={enviar} className="grid gap-5">
        <Campo id="correo" etiqueta="Correo">
          <input {...atributos("correo")} name="correo" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Campo>
        <Campo id="clave" etiqueta="Contraseña">
          <input {...atributos("clave")} name="clave" type="password" autoComplete="current-password" required />
        </Campo>
        <Falla>{error}</Falla>
        <Boton type="submit" disabled={ocupado} className="w-full">{ocupado ? "Entrando" : "Entrar"}</Boton>
      </form>
      <p className="text-suave">Si no tienes cuenta u olvidaste la contraseña, pídela al encargado.</p>
    </main>
  );
}
