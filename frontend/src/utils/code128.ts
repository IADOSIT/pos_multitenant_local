// Codigo de barras Code 128 (juego B) para el folio del ticket.
// Lo usa el modo Despacho: el lector de la tienda lee el folio y carga el pedido al repartidor.
// Navegador: se dibuja como SVG debajo del ticket. RawBT: la impresora lo dibuja (ESC/POS GS k).

// Anchos barra/espacio de cada simbolo (valor 0..106). 106 = paro.
const PATRONES = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const INICIO_B = 104;
const PARO = 106;

/** Deja solo lo que el juego B puede codificar (ASCII 32..126) y recorta a 40 caracteres. */
export function textoCodificable(texto: string): string {
  return String(texto || '').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 40);
}

/** Anchos de barras y espacios (empieza con barra), con digito verificador y paro. */
export function anchosCode128(texto: string): number[] {
  const t = textoCodificable(texto);
  if (!t) return [];
  const valores = [INICIO_B];
  for (const ch of t) valores.push(ch.charCodeAt(0) - 32);
  let suma = INICIO_B;
  for (let i = 1; i < valores.length; i++) suma += valores[i] * i;
  valores.push(suma % 103, PARO);
  const anchos: number[] = [];
  for (const v of valores) for (const d of PATRONES[v]) anchos.push(Number(d));
  return anchos;
}

/** SVG listo para el ticket del navegador (con margen blanco a los lados para que el lector lo tome). */
export function svgCode128(texto: string, altoMm = 12): string {
  const anchos = anchosCode128(texto);
  if (!anchos.length) return '';
  const margen = 10;
  const total = anchos.reduce((a, b) => a + b, 0) + margen * 2;
  let x = margen;
  let barras = '';
  anchos.forEach((w, i) => {
    if (i % 2 === 0) barras += `<rect x="${x}" y="0" width="${w}" height="40"/>`;
    x += w;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 40" preserveAspectRatio="none" `
    + `style="display:block;width:100%;max-width:${Math.min(total * 0.5, 70)}mm;height:${altoMm}mm;margin:0 auto;" `
    + `shape-rendering="crispEdges" fill="#000">${barras}</svg>`;
}

/** Bytes ESC/POS: centrado, alto 80 puntos, modulo 2, texto legible abajo. */
export function escposCode128(texto: string): number[] {
  const t = textoCodificable(texto);
  if (!t) return [];
  const datos = Array.from(`{B${t}`).map((c) => c.charCodeAt(0));
  return [
    0x1b, 0x61, 0x01,            // centrar
    0x1d, 0x68, 80,              // alto
    0x1d, 0x77, 2,               // ancho de modulo
    0x1d, 0x48, 0x02,            // texto debajo
    0x1d, 0x6b, 73, datos.length, ...datos,
    0x0a,
    0x1b, 0x61, 0x00,            // regresar a la izquierda
  ];
}
