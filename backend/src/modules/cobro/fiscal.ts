/**
 * Reglas fiscales del cobro (CFDI 4.0): desglose de IVA, retención de ISR a
 * personas morales cuando el emisor está en RESICO y validación de los datos
 * fiscales del cliente. No dependen del proveedor de timbrado.
 */

export interface Receptor {
  rfc: string;
  razon_social: string;
  regimen: string;
  cp: string;
  uso_cfdi: string;
}

const redondear2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Desglose de un total con IVA al 16 %. Base = round(total / 1.16) e IVA = total - base:
 * así base + IVA cuadra exacto con lo cobrado y el IVA siempre cae dentro del
 * margen que acepta el SAT (base × 0.16 ± redondeo).
 */
export function desglosarIva(total: number): { subtotal: number; iva: number; total: number } {
  const t = redondear2(total);
  const subtotal = redondear2(t / 1.16);
  return { subtotal, iva: redondear2(t - subtotal), total: t };
}

/** Límites que acepta el SAT para el importe de un impuesto (traslado o retención) con 2 decimales. */
export function impuestoDentroDeTolerancia(base: number, importe: number, tasa: number): boolean {
  const inf = Math.floor((base - 0.005) * tasa * 100 + 1e-9) / 100;
  const sup = Math.ceil((base + 0.005 - 1e-12) * tasa * 100 - 1e-9) / 100;
  return importe >= inf - 1e-9 && importe <= sup + 1e-9;
}

/** Límites que acepta el SAT para un traslado con tasa 0.16 y 2 decimales. */
export function ivaDentroDeTolerancia(base: number, iva: number): boolean {
  return impuestoDentroDeTolerancia(base, iva, 0.16);
}

/**
 * RESICO (art. 113-J LISR): la persona moral que le paga a una persona física de
 * este régimen le retiene 1.25 % de ISR sobre el subtotal (sin IVA) y lo entera
 * al SAT. No hay retención de IVA: el servicio es actividad empresarial (software
 * como servicio), no honorarios ni arrendamiento.
 */
export const TASA_RETENCION_ISR = 0.0125;

/** Regímenes con los que puede facturar la plataforma (Configuración general → Facturación). */
export const REGIMENES_EMISOR = ['626', '612', '601'];

/** ¿El CFDI lleva retención de ISR? Emisor en RESICO (626) y receptor persona moral (RFC de 12 caracteres). */
export function aplicaRetencionIsr(regimenEmisor: string, rfcReceptor: string | null | undefined): boolean {
  return regimenEmisor === '626' && (rfcReceptor ?? '').trim().length === 12;
}

/** Lo que paga una persona moral por un precio con IVA: el mismo precio menos el ISR que retiene (1.25 % del subtotal). */
export function netoConRetencion(precioConIva: number): number {
  const { subtotal, total } = desglosarIva(precioConIva);
  return redondear2(total - redondear2(subtotal * TASA_RETENCION_ISR));
}

export interface DesgloseConRetencion {
  subtotal: number;
  iva: number;
  isr: number;
  /** subtotal + IVA − ISR retenido: lo que se cobró. */
  total: number;
}

const FACTOR_NETO = 1 + 0.16 - TASA_RETENCION_ISR;
const VECINOS = [0, -1, 1, -2, 2, -3, 3];
/** 0 si son pesos cerrados, 1 si termina en decena de centavos, 2 si no. */
const decimales = (n: number) => (Math.round(n * 100) % 100 === 0 ? 0 : Math.round(n * 100) % 10 === 0 ? 1 : 2);

/**
 * Desglose de lo que pagó una persona moral (ya sin el ISR que retuvo):
 * subtotal + IVA − ISR = pagado, exacto al centavo, con IVA e ISR dentro de la
 * tolerancia del SAT.
 *
 * 1) Si lo pagado es el precio neto de algún precio con IVA (`netoConRetencion`),
 *    se usa el desglose de ese precio: el CFDI muestra el mismo subtotal que el
 *    plan publicado. Si dos precios dan el mismo neto, gana el de pesos cerrados.
 * 2) Si no (pagó el precio completo o hubo un reembolso parcial), el subtotal
 *    más cercano a pagado / 1.1475 que cuadre.
 */
export function desglosarConRetencion(pagado: number): DesgloseConRetencion {
  const total = redondear2(pagado);
  let mejor: DesgloseConRetencion | null = null;
  const estimado = Math.round(((total * 1.16) / FACTOR_NETO) * 100);
  for (const delta of VECINOS) {
    const precio = (estimado + delta) / 100;
    if (precio <= 0 || netoConRetencion(precio) !== total) continue;
    const { subtotal, iva } = desglosarIva(precio);
    if (!mejor || decimales(subtotal) < decimales(mejor.subtotal)) mejor = { subtotal, iva, isr: redondear2(subtotal * TASA_RETENCION_ISR), total };
  }
  if (mejor) return mejor;
  const centavos = Math.round((total / FACTOR_NETO) * 100);
  for (const delta of VECINOS) {
    const subtotal = (centavos + delta) / 100;
    if (subtotal <= 0) continue;
    const isr = redondear2(subtotal * TASA_RETENCION_ISR);
    const iva = redondear2(total - subtotal + isr);
    if (ivaDentroDeTolerancia(subtotal, iva) && impuestoDentroDeTolerancia(subtotal, isr, TASA_RETENCION_ISR)) return { subtotal, iva, isr, total };
  }
  throw new Error(`No se pudo desglosar ${total} con retención de ISR.`);
}

export const RFC_GENERICOS = ['XAXX010101000', 'XEXX010101000'];

/** Regímenes que puede elegir el cliente: [clave, nombre, aplica a 'F' física / 'M' moral]. */
export const REGIMENES: [string, string, string][] = [
  ['601', 'General de Ley Personas Morales', 'M'],
  ['603', 'Personas Morales con Fines no Lucrativos', 'M'],
  ['606', 'Arrendamiento', 'F'],
  ['612', 'Personas Físicas con Actividades Empresariales y Profesionales', 'F'],
  ['620', 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', 'M'],
  ['621', 'Incorporación Fiscal', 'F'],
  ['622', 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', 'M'],
  ['623', 'Opcional para Grupos de Sociedades', 'M'],
  ['624', 'Coordinados', 'M'],
  ['625', 'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', 'F'],
  ['626', 'Régimen Simplificado de Confianza', 'FM'],
];

/** Motivo por el que un RFC/régimen no sirve para facturar, o null si está bien. */
export function motivoDatosFiscales(rfc: string, regimen: string, razon?: string): string | null {
  if (RFC_GENERICOS.includes(rfc)) return 'Para facturar necesitamos tu RFC (el genérico no aplica). Si no tienes RFC, conserva el recibo de pago.';
  const r = REGIMENES.find(([c]) => c === regimen);
  if (!r) return 'Elige un régimen fiscal de la lista.';
  const tipo = rfc.length === 12 ? 'M' : 'F';
  if (!r[2].includes(tipo)) {
    return tipo === 'M' ? 'Ese régimen es para personas físicas y el RFC es de persona moral.' : 'Ese régimen es para personas morales y el RFC es de persona física.';
  }
  if (tipo === 'M' && razon) {
    const sufijo = regimenSocietario(razon);
    if (sufijo) {
      return `Quita «${sufijo}» de la razón social: en CFDI 4.0 va sin el régimen societario, tal como aparece en tu Constancia de Situación Fiscal.`;
    }
  }
  return null;
}

/**
 * Terminaciones de régimen de capital (sin puntos ni espacios entre letras).
 * Las más largas primero para reportar la terminación completa.
 */
const SOCIETARIOS = [
  'S DE RL DE CV', 'SPR DE RL DE CV', 'SC DE RL DE CV', 'SAPI DE CV', 'SAB DE CV', 'SAS DE CV', 'SA DE CV',
  'SPR DE RL', 'SPR DE RI', 'SC DE RL', 'SC DE CV', 'S DE RL', 'S EN NC', 'S EN C', 'SAPI', 'SAB', 'SAS',
  'SA', 'SC', 'AC', 'IAP', 'ABP', 'SCP', 'SCL',
].sort((a, b) => b.length - a.length);

/**
 * Si la razón social termina en un régimen societario («S.A. de C.V.», «S. de R.L.»…)
 * devuelve esa terminación como la escribió la persona; si no, null.
 */
export function regimenSocietario(razon: string): string | null {
  const original = razon.trim().replace(/\s+/g, ' ');
  // Palabras sin puntos ni comas; las letras sueltas seguidas se juntan («S A» → «SA», «C V» → «CV»).
  const juntas: { t: string; suelta: boolean }[] = [];
  for (const p of original.toUpperCase().replace(/[.,]/g, ' ').split(' ').filter(Boolean)) {
    const previa = juntas[juntas.length - 1];
    if (p.length === 1 && previa?.suelta) previa.t += p;
    else juntas.push({ t: p, suelta: p.length === 1 });
  }
  const texto = ' ' + juntas.map((j) => j.t).join(' ');
  const hallado = SOCIETARIOS.find((s) => texto.endsWith(' ' + s));
  // Debe quedar un nombre antes de la terminación.
  if (!hallado || juntas.length <= hallado.split(' ').length) return null;
  // Recupera la terminación tal cual se escribió: mismas letras contadas desde el final.
  const letras = hallado.replace(/ /g, '').length;
  let i = original.length;
  let vistas = 0;
  while (i > 0 && vistas < letras) {
    i--;
    if (/[A-Za-zÑñ]/.test(original[i]!)) vistas++;
  }
  return original.slice(i).replace(/^[\s,]+/, '');
}
