const COLOR = {
  acento: { mesa: "bg-acento text-sobre-acento", silla: "bg-acento/50" },
  oscura: { mesa: "bg-oscuro text-white", silla: "bg-oscuro/50" },
  clara: { mesa: "bg-niebla text-oscuro", silla: "bg-oscuro/18" },
};
type Props = { numero: number; asientos: number | null; color: keyof typeof COLOR; etiqueta: string; texto?: string; onAbrir: () => void };

/** Una mesa vista desde arriba, del tamaño que le toca y con sus sillas. */
export function Mesa({ numero, asientos: n, color, etiqueta, texto, onAbrir }: Props) {
  const c = COLOR[color];
  const asientos = n ?? 0;
  const redonda = asientos === 1 || asientos === 2;
  // Una mesa enorme no debe salirse de la pantalla: a partir de 16 se dibuja del mismo largo.
  const deUnLado = Math.min(8, Math.ceil(asientos / 2));
  const deOtro = Math.min(8, Math.floor(asientos / 2));
  const sillas = (cuantas: number) => <span aria-hidden className="flex h-1.75 w-full justify-around">{Array.from({ length: cuantas }, (_, i) => <span key={i} className={`w-5.5 rounded-[2px] ${c.silla}`} />)}</span>;
  return (
    <button type="button" aria-label={etiqueta} onClick={onAbrir} className="grid justify-items-center gap-1 active:opacity-80" style={{ width: redonda ? 78 : Math.max(84, deUnLado * 37 + 6) }}>
      {sillas(deUnLado)}
      <span className={`grid w-full content-center justify-items-center ${redonda ? "h-19.5 rounded-full" : "h-17"} ${c.mesa}`}>
        <span className="text-[1.8125rem] leading-none font-bold">{numero}</span>
        {texto && <span className="mt-0.5 text-[.9375rem] leading-tight font-semibold tabular-nums">{texto}</span>}
      </span>
      {sillas(deOtro)}
    </button>
  );
}
