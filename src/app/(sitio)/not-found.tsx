import { Boton } from "@/ui/boton";

export default function NoEncontrada() {
  return (
    <div className="grid min-h-svh content-center justify-items-start gap-5 px-5 md:px-10">
      <h1 className="titulo-2">No encontramos esta página</h1>
      <Boton href="/#menu">Ver el menú</Boton>
    </div>
  );
}
