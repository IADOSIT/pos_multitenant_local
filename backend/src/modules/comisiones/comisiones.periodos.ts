import { BadRequestException } from '@nestjs/common';

/**
 * Periodos de pago de comisiones: diario, semanal, quincenal o mensual (configurable por
 * empresa). La llave cabe en los 7 caracteres de `comision_liquidaciones.periodo`, así que
 * no cambia el esquema y los meses ya guardados ("AAAA-MM") siguen igual:
 *   mensual   2026-11
 *   quincenal Q2611-1 (días 1-15) · Q2611-2 (16 a fin de mes)
 *   semanal   S261123 (día en que empieza la semana)
 *   diario    D261129
 * Los límites se calculan en hora de México y se pasan a la hora del proceso, igual que
 * como se guardan las fechas en la base.
 */

export type Frecuencia = 'diario' | 'semanal' | 'quincenal' | 'mensual';
export const FRECUENCIAS: Frecuencia[] = ['diario', 'semanal', 'quincenal', 'mensual'];
const TZ = 'America/Mexico_City';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

interface Fecha { y: number; m: number; d: number }
interface Periodo { tipo: Frecuencia; ini: Fecha; fin: Fecha } // fin exclusivo

const p2 = (v: number) => String(v).padStart(2, '0');
const yy = (y: number) => p2(y % 100);

function sumarDias(f: Fecha, dias: number): Fecha {
  const t = new Date(Date.UTC(f.y, f.m - 1, f.d + dias));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const sigMes = (y: number, m: number): Fecha => (m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 });
const diaSemana = (f: Fecha) => new Date(Date.UTC(f.y, f.m - 1, f.d)).getUTCDay();
const cmp = (a: Fecha, b: Fecha) => (a.y - b.y) || (a.m - b.m) || (a.d - b.d);
const fechaReal = (y: number, m: number, d: number) => {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Hoy en México. */
export function hoyMx(ahora = new Date()): Fecha {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(ahora).split('-').map(Number);
  return { y, m, d };
}

/** Medianoche de México de esa fecha, escrita en hora del proceso ('AAAA-MM-DD HH:MM:SS'). */
function aSql(f: Fecha): string {
  const guess = Date.UTC(f.y, f.m - 1, f.d);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(guess));
  const v = (t: string) => Number(partes.find((x) => x.type === t)?.value);
  const pared = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second'));
  const d = new Date(guess - (pared - guess));
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}

function parsear(llave: any): Periodo {
  const s = String(llave || '');
  let r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})-(0[1-9]|1[0-2])$/))) {
    const y = +r[1], m = +r[2];
    return { tipo: 'mensual', ini: { y, m, d: 1 }, fin: sigMes(y, m) };
  }
  if ((r = s.match(/^Q(\d{2})(0[1-9]|1[0-2])-([12])$/))) {
    const y = 2000 + +r[1], m = +r[2];
    return r[3] === '1'
      ? { tipo: 'quincenal', ini: { y, m, d: 1 }, fin: { y, m, d: 16 } }
      : { tipo: 'quincenal', ini: { y, m, d: 16 }, fin: sigMes(y, m) };
  }
  if ((r = s.match(/^([SD])(\d{2})(\d{2})(\d{2})$/))) {
    const ini = { y: 2000 + +r[2], m: +r[3], d: +r[4] };
    if (fechaReal(ini.y, ini.m, ini.d)) {
      const sem = r[1] === 'S';
      return { tipo: sem ? 'semanal' : 'diario', ini, fin: sumarDias(ini, sem ? 7 : 1) };
    }
  }
  throw new BadRequestException('Periodo no válido');
}

function llaveDe(p: { tipo: Frecuencia; ini: Fecha }): string {
  const { y, m, d } = p.ini;
  if (p.tipo === 'mensual') return `${y}-${p2(m)}`;
  if (p.tipo === 'quincenal') return `Q${yy(y)}${p2(m)}-${d < 16 ? 1 : 2}`;
  return `${p.tipo === 'semanal' ? 'S' : 'D'}${yy(y)}${p2(m)}${p2(d)}`;
}

export function frecuenciaValida(v: any): Frecuencia {
  return FRECUENCIAS.includes(v) ? v : 'mensual';
}
export function semanaInicioValida(v: any): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 1; // lunes
}

/** Valida la llave y la devuelve tal cual. */
export function periodoValido(llave: any): string {
  const s = String(llave || '');
  if (llaveDe(parsear(s)) !== s) throw new BadRequestException('Periodo no válido');
  return s;
}

/** Periodo que contiene la fecha dada (hoy por omisión). */
export function periodoDe(frecuencia: Frecuencia, semanaInicio = 1, f: Fecha = hoyMx()): string {
  if (frecuencia === 'mensual') return llaveDe({ tipo: 'mensual', ini: { ...f, d: 1 } });
  if (frecuencia === 'quincenal') return llaveDe({ tipo: 'quincenal', ini: { ...f, d: f.d < 16 ? 1 : 16 } });
  if (frecuencia === 'diario') return llaveDe({ tipo: 'diario', ini: f });
  const atras = (diaSemana(f) - semanaInicio + 7) % 7;
  return llaveDe({ tipo: 'semanal', ini: sumarDias(f, -atras) });
}

/** [inicio, fin) en hora del proceso, para comparar con created_at. */
export function rangoPeriodo(llave: string): [string, string] {
  const p = parsear(llave);
  return [aSql(p.ini), aSql(p.fin)];
}

export function periodoFuturo(llave: string): boolean {
  return cmp(parsear(llave).ini, hoyMx()) > 0;
}

export function periodoVecino(llave: string, paso: 1 | -1): string {
  const p = parsear(llave);
  if (p.tipo === 'mensual') {
    const { y, m } = p.ini;
    return paso === 1 ? llaveDe({ tipo: 'mensual', ini: sigMes(y, m) })
      : llaveDe({ tipo: 'mensual', ini: m === 1 ? { y: y - 1, m: 12, d: 1 } : { y, m: m - 1, d: 1 } });
  }
  if (p.tipo === 'quincenal') {
    if (paso === 1) return llaveDe({ tipo: 'quincenal', ini: p.fin });
    return llaveDe({ tipo: 'quincenal', ini: p.ini.d === 16 ? { ...p.ini, d: 1 } : { ...sumarDias(p.ini, -1), d: 16 } });
  }
  return llaveDe({ tipo: p.tipo, ini: sumarDias(p.ini, paso * (p.tipo === 'semanal' ? 7 : 1)) });
}

/** Nombre para personas: "noviembre de 2026", "semana del 23 al 29 de nov de 2026"… */
export function etiquetaPeriodo(llave: string): string {
  const p = parsear(llave);
  const { y, m, d } = p.ini;
  if (p.tipo === 'mensual') return `${MESES[m - 1]} de ${y}`;
  if (p.tipo === 'quincenal') return `${d === 1 ? '1.ª' : '2.ª'} quincena de ${MESES[m - 1]} de ${y}`;
  if (p.tipo === 'diario') return `${d} de ${MESES[m - 1]} de ${y}`;
  const u = sumarDias(p.fin, -1);
  if (u.m === m) return `semana del ${d} al ${u.d} de ${MES_CORTO[m - 1]} de ${y}`;
  return `semana del ${d} de ${MES_CORTO[m - 1]}${u.y !== y ? ` de ${y}` : ''} al ${u.d} de ${MES_CORTO[u.m - 1]} de ${u.y}`;
}

/** Lo que el frontend necesita para mostrar y moverse entre periodos. */
export function infoPeriodo(llave: string) {
  const siguiente = periodoVecino(llave, 1);
  return {
    periodo: llave,
    tipo: parsear(llave).tipo,
    etiqueta: etiquetaPeriodo(llave),
    anterior: periodoVecino(llave, -1),
    siguiente: periodoFuturo(siguiente) ? null : siguiente,
  };
}
