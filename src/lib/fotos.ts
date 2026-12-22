/** Solo fotos de nuestro almacenamiento. Una dirección ajena se ignora en vez de romper la página. */
export function fotoPropia(url: string | null) {
  const almacen = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/menu/`;
  return url && (url.startsWith("/demo/") || url.startsWith(almacen)) ? url : null;
}
