// Caracteres de control e invisibles que cambian el orden del texto: sirven para disfrazar un mensaje.
const INVISIBLES = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

export const limpiarParrafo = (t: string) =>
  t.normalize("NFC").replace(/\r\n?/g, "\n").replace(INVISIBLES, " ").replace(/ {2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();

export const limpiarLinea = (t: string) => limpiarParrafo(t).replace(/\s+/g, " ");
