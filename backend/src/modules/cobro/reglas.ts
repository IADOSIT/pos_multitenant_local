import type { StripeSuscripcion } from './stripe';

/**
 * Reglas del cobro que no dependen de la base de datos: estados, fechas en hora
 * de México (con Intl, sin dependencias nuevas), avisos y el texto de la
 * autorización de cargo recurrente.
 */
export const ZONA_COBRO = 'America/Mexico_City';

export type EstadoSuscripcion = 'pendiente' | 'activa' | 'atrasada' | 'cancelada';

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 });

/** 1234.5 → "$1,234.50 MXN" */
export function pesos(n: number): string {
  return `${moneda.format(n)} MXN`;
}

function zonaValida(zona: string): string {
  try {
    new Intl.DateTimeFormat('es-MX', { timeZone: zona });
    return zona;
  } catch {
    return ZONA_COBRO;
  }
}

/** Partes de una fecha en una zona: año, mes, día, hora, minuto, segundo. */
function partes(d: Date, zona: string = ZONA_COBRO) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaValida(zona), hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(d)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}

const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha larga en español, hora de México: "23 de noviembre de 2026". */
export function fechaLarga(d: Date): string {
  return new Intl.DateTimeFormat('es-MX', { timeZone: ZONA_COBRO, day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** Fecha local de expedición para el CFDI: AAAA-MM-DDTHH:mm:ss. */
export function fechaCfdi(d: Date = new Date()): string {
  const p = partes(d);
  return `${p.y}-${dos(p.m)}-${dos(p.d)}T${dos(p.h)}:${dos(p.mi)}:${dos(p.s)}`;
}

/** Fecha AAAA-MM-DD en hora de México (para columnas `date`). */
export function fechaDia(d: Date): string {
  const p = partes(d);
  return `${p.y}-${dos(p.m)}-${dos(p.d)}`;
}

/** Instante (UTC) de una fecha y hora locales de la zona dada. */
function desdeLocal(y: number, m: number, d: number, h: number, mi: number, s: number, zona: string = ZONA_COBRO): number {
  const supuesto = Date.UTC(y, m - 1, d, h, mi, s);
  const p = partes(new Date(supuesto), zona);
  const desfase = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - supuesto;
  return supuesto - desfase;
}

/** Una fecha de CFDI guardada sigue sirviendo si tiene menos de 48 h (el SAT admite 72 h). */
export function fechaCfdiVigente(fecha: string | null, ahora: Date = new Date()): boolean {
  if (!fecha) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(fecha);
  if (!m) return false;
  const t = desdeLocal(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
  return Number.isFinite(t) && ahora.getTime() - t < 48 * 3600_000 && t <= ahora.getTime() + 60_000;
}

const centavos = (n: number) => Math.round(n * 100);

/** Reembolso acumulado de Stripe (centavos) a pesos, sin pasar del monto del pago. */
export function reembolsoEnPesos(amountRefunded: number, monto: number): number {
  return Math.min(Math.max(0, Math.round(amountRefunded)), centavos(monto)) / 100;
}

/** Lo que queda cobrado y, por tanto, se factura. */
export function netoFacturable(monto: number, reembolsado: number): number {
  return Math.max(0, centavos(monto) - centavos(reembolsado)) / 100;
}

/**
 * Qué hacer con el CFDI de un pago tras un reembolso:
 * - `ajustar`: ya hay factura por más de lo que quedó cobrado (cancelarla o nota de crédito).
 * - `no_aplica`: aún sin factura y se reembolsó completo (ya no se emite).
 * - `nada`: sin factura y queda saldo (se emitirá por el neto), o la factura ya cuadra.
 * Un intento en duda no se toca: facturar() lo confirma con CFDI Express y decide.
 */
export function efectoReembolsoEnCfdi(p: { cfdi_estado: string; cfdi_total: number | null; monto: number; reembolsado: number; dudoso: boolean }): 'ajustar' | 'no_aplica' | 'nada' {
  const neto = netoFacturable(p.monto, p.reembolsado);
  if (p.cfdi_estado === 'emitida') return centavos(p.cfdi_total ?? p.monto) > centavos(neto) ? 'ajustar' : 'nada';
  if (p.dudoso) return 'nada';
  if ((p.cfdi_estado === 'pendiente' || p.cfdi_estado === 'sin_datos' || p.cfdi_estado === 'error') && neto === 0) return 'no_aplica';
  return 'nada';
}

/** Estado de la suscripción en el POS a partir del de Stripe. */
export function estadoDesdeStripe(status: StripeSuscripcion['status']): EstadoSuscripcion {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'activa';
    case 'past_due':
    case 'unpaid':
    case 'paused':
      return 'atrasada';
    case 'incomplete':
      return 'pendiente';
    default:
      return 'cancelada';
  }
}

/** Con estos estados la empresa sigue operando (past_due = periodo de gracia mientras Stripe reintenta). */
export function stripeOperativa(status: StripeSuscripcion['status']): boolean {
  return status === 'active' || status === 'trialing' || status === 'past_due';
}

/**
 * Stripe exige que el fin de una prueba esté al menos 48 h en el futuro.
 * Si a la prueba gratis le queda más que eso, el primer cargo se hace al terminarla.
 */
export function finDePruebaParaStripe(enPrueba: boolean, pruebaFin: Date | null, ahora: Date = new Date()): Date | null {
  if (!enPrueba || !pruebaFin) return null;
  return pruebaFin.getTime() - ahora.getTime() > 49 * 3600_000 ? pruebaFin : null;
}

/** Días de calendario antes del fin de la prueba en que se manda el aviso. */
export const DIAS_AVISO_PRUEBA = 3;

/** Días de calendario de `ahora` a `fin` en la zona dada: 0 = hoy, 1 = mañana. */
export function diasDeCalendario(fin: Date, zona: string = ZONA_COBRO, ahora: Date = new Date()): number {
  const a = partes(ahora, zona);
  const b = partes(fin, zona);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

/** "viernes 27 de noviembre a las 21:30" en la zona dada. */
function fechaConHora(d: Date, zona: string = ZONA_COBRO): string {
  const z = zonaValida(zona);
  const dia = new Intl.DateTimeFormat('es-MX', { timeZone: z, weekday: 'long', day: 'numeric', month: 'long' }).format(d).replace(',', '');
  const p = partes(d, z);
  return `${dia} a las ${dos(p.h)}:${dos(p.mi)}`;
}

export interface CorreoAviso {
  asunto: string;
  titulo: string;
  parrafos: string[];
}

/**
 * Aviso «tu prueba está por terminar». `dias` son días de calendario (1 = mañana).
 * Si aún faltan más de 49 h, contratar ya no cobra nada hasta el fin de la prueba.
 */
export function avisoFinPrueba(app: string, empresa: string, dias: number, fin: Date, ahora: Date = new Date()): CorreoAviso {
  const cuando = dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
  const sinCargoAntes = finDePruebaParaStripe(true, fin, ahora) !== null;
  return {
    asunto: `Tu prueba gratis de ${app} termina ${cuando}`,
    titulo: 'Tu prueba gratis está por terminar',
    parrafos: [
      `La prueba gratis de ${empresa} termina el ${fechaConHora(fin)}.`,
      sinCargoAntes
        ? 'Para seguir vendiendo sin interrupción, elige tu plan en Plan y facturación. Si lo contratas antes de esa fecha, no se cobra nada hasta que termine la prueba; después se renueva solo con tu tarjeta hasta que lo canceles.'
        : 'Para seguir vendiendo sin interrupción, elige tu plan en Plan y facturación. El primer cargo se hace al contratar; después se renueva solo con tu tarjeta hasta que lo canceles.',
      'Tus datos se conservan aunque la prueba termine.',
    ],
  };
}

/** Aviso «tu prueba terminó». */
export function avisoPruebaVencida(app: string, empresa: string, fin: Date): CorreoAviso {
  return {
    asunto: `Terminó tu prueba gratis de ${app}`,
    titulo: 'Tu prueba gratis terminó',
    parrafos: [
      `La prueba gratis de ${empresa} terminó el ${fechaConHora(fin)}. Tus datos siguen guardados.`,
      'Para seguir operando, contrata un plan en Plan y facturación. Se activa en cuanto se confirma el pago con tu tarjeta y se renueva solo hasta que lo canceles.',
    ],
  };
}

const AL_CANCELAR =
  'Recibiré un aviso por correo al menos 5 días naturales antes de cada renovación y puedo cancelar en cualquier momento desde Plan y facturación, sin penalización; al cancelar no se harán más cargos y conservo el servicio hasta el fin del periodo pagado.';

export interface DatosConsentimiento {
  /** Nombre comercial con el que se autoriza el cargo (APP_NOMBRE). */
  app: string;
  accion: 'contratar' | 'cambiar_plan' | 'reanudar';
  plan: string;
  periodicidad: 'mensual' | 'anual';
  monto: number;
  /** Fecha del primer cargo (o del siguiente, al cambiar o reanudar). */
  fecha: Date;
  /** El primer cargo es inmediato (no queda prueba gratis). */
  inmediato?: boolean;
  /** `monto` ya viene neto de la retención de ISR (persona moral que le paga a un emisor en RESICO). */
  retencion?: boolean;
  /** Al contratar con emisor en RESICO: lo que pagaría una persona moral (precio menos la retención de ISR). */
  montoPersonaMoral?: number | null;
  /** Cambio a un plan más caro: hoy se cobra la diferencia proporcional del periodo en curso. */
  subida?: boolean;
}

const RETENCION = 'la retención de ISR de 1.25 % que la empresa entera al SAT (art. 113-J LISR)';

/**
 * Texto de la autorización de cargo recurrente (LFPC art. 76 Bis): monto total
 * con IVA, periodicidad, fecha del primer cargo, aviso previo y cancelación.
 * Lo arma SIEMPRE el servidor y se guarda tal cual en cobro_consentimientos.
 */
export function textoConsentimiento(d: DatosConsentimiento): string {
  const cada = d.periodicidad === 'anual' ? 'cada año' : 'cada mes';
  const monto = d.retencion ? `${pesos(d.monto)} (IVA incluido, menos ${RETENCION})` : `${pesos(d.monto)} (IVA incluido)`;
  const fecha = fechaLarga(d.fecha);
  const moral =
    d.montoPersonaMoral != null && !d.retencion
      ? ` Si pido factura a nombre de una persona moral (RFC de 12 caracteres), el cargo será de ${pesos(d.montoPersonaMoral)}: el mismo precio menos ${RETENCION}.`
      : '';
  switch (d.accion) {
    case 'cambiar_plan':
      return `Autorizo a ${d.app} a cambiar mi suscripción al plan ${d.plan}. Los límites del nuevo plan aplican desde hoy${
        d.subida ? '; hoy se cargará a mi tarjeta la diferencia proporcional por los días que faltan del periodo ya pagado (si estoy en prueba gratis, hoy no se cobra nada)' : ''
      } y, a partir de la renovación del ${fecha}, se cargarán ${monto} a mi tarjeta ${cada}, de forma automática, hasta que cancele. ${AL_CANCELAR}`;
    case 'reanudar':
      return `Autorizo a ${d.app} a reanudar la renovación automática de mi plan ${d.plan}: se cargarán ${monto} a mi tarjeta ${cada}, a partir del ${fecha}, de forma automática, hasta que cancele. ${AL_CANCELAR}`;
    default:
      return `Autorizo a ${d.app} a cargar ${monto} a mi tarjeta ${cada} por el plan ${d.plan}, de forma automática, hasta que cancele.${moral} ${
        d.inmediato ? `El primer cargo se hará hoy, ${fecha}.` : `El primer cargo se hará el ${fecha}, al terminar mi prueba gratis; si cancelo antes, no se me cobrará nada.`
      } ${AL_CANCELAR}`;
  }
}
