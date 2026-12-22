/** Acepta 662 123 4567, (662) 123-4567 o +52 662 123 4567. */
export const limpiarTelefono = (t: string) => t.replace(/\D/g, "").replace(/^521?(?=\d{10}$)/, "");
