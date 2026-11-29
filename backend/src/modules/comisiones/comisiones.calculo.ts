/**
 * Cálculo de comisiones sin base de datos (lo usan el cálculo del mes, el simulador
 * y el avance de la empleada, así los tres dan siempre el mismo número).
 *
 * Reglas del cálculo, en palabras:
 * 1. Cada movimiento (servicio atendido o pedido entregado) toma UNA regla: la de mayor
 *    prioridad; si empatan, la más específica (persona > producto > categoría > todo).
 * 2. Con porcentaje, la base es el importe; con fijo, son las piezas (servicios o entregas).
 * 3. Escalones: se suma la base del mes de esa persona bajo esa regla; si llega a un
 *    escalón, TODO el mes se paga con el valor de ese escalón (no por tramos).
 * 4. Paquetes de sesiones: "por_sesion" reparte el precio del paquete entre sus sesiones
 *    y paga cada sesión al hacerse; "por_venta" paga todo al vender el paquete.
 */

export interface ReglaCalculo {
  id: number;
  nombre: string;
  beneficiario_tipo: string;
  beneficiario_id: number | null;
  aplica_a: string;
  producto_id: number | null;
  categoria_id: number | null;
  tipo: string;
  valor: number;
  escalones: { desde: number; valor: number }[];
  paquetes: string;
  prioridad: number;
}

export interface MovimientoCalculo {
  origen: 'atencion' | 'entrega';
  origen_id: number;
  beneficiario_tipo: string;
  beneficiario_id: number;
  beneficiario_nombre: string;
  venta_id: number | null;
  tienda_id: number | null;
  folio: string | null;
  fecha: Date | string | null;
  concepto: string;
  producto_id: number | null;
  categoria_id: number | null;
  cantidad: number;
  importe: number;
  // Paquete de sesiones: valor de una sesión y si este movimiento es la venta del paquete.
  paquete_id: number | null;
  valor_sesion: number | null;
  es_venta_paquete: boolean;
}

export interface DetalleCalculo extends MovimientoCalculo {
  base: number;
  regla_id: number | null;
  regla_nombre: string | null;
  tasa: string | null;
  comision: number;
}

export interface ResultadoPersona {
  beneficiario_tipo: string;
  beneficiario_id: number;
  beneficiario_nombre: string;
  movimientos: number;
  base_total: number;
  comision: number;
  detalle: DetalleCalculo[];
  // Por regla: base acumulada, valor aplicado y siguiente escalón (para el avance).
  por_regla: {
    regla_id: number;
    regla_nombre: string;
    tipo: string;
    acumulado: number;
    valor_aplicado: number;
    siguiente: { desde: number; valor: number; falta: number } | null;
    comision: number;
  }[];
}

const r2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

export function parseEscalones(v: any): { desde: number; valor: number }[] {
  let arr: any = v;
  if (typeof v === 'string') {
    try { arr = JSON.parse(v); } catch { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .map((e: any) => ({ desde: Number(e?.desde), valor: Number(e?.valor) }))
    .filter((e) => e.desde > 0 && e.valor >= 0 && Number.isFinite(e.desde) && Number.isFinite(e.valor))
    .sort((a, b) => a.desde - b.desde);
}

function especificidad(r: ReglaCalculo): number {
  return (r.beneficiario_id ? 10 : 0) + (r.aplica_a === 'producto' ? 2 : r.aplica_a === 'categoria' ? 1 : 0);
}

function aplica(r: ReglaCalculo, m: MovimientoCalculo): boolean {
  if (r.beneficiario_tipo !== m.beneficiario_tipo) return false;
  if (r.beneficiario_id && Number(r.beneficiario_id) !== Number(m.beneficiario_id)) return false;
  if (r.aplica_a === 'producto') return !!r.producto_id && Number(r.producto_id) === Number(m.producto_id);
  if (r.aplica_a === 'categoria') return !!r.categoria_id && Number(r.categoria_id) === Number(m.categoria_id);
  return true;
}

/** Regla que gana para un movimiento (o null si ninguna aplica). */
export function reglaPara(reglas: ReglaCalculo[], m: MovimientoCalculo): ReglaCalculo | null {
  let mejor: ReglaCalculo | null = null;
  for (const r of reglas) {
    if (!aplica(r, m)) continue;
    if (
      !mejor ||
      r.prioridad > mejor.prioridad ||
      (r.prioridad === mejor.prioridad && especificidad(r) > especificidad(mejor)) ||
      (r.prioridad === mejor.prioridad && especificidad(r) === especificidad(mejor) && r.id < mejor.id)
    ) {
      mejor = r;
    }
  }
  return mejor;
}

/** Base del movimiento bajo una regla: pesos (porcentaje) o piezas (fijo). */
function baseDe(r: ReglaCalculo, m: MovimientoCalculo): { pesos: number; piezas: number } {
  if (m.paquete_id) {
    if (r.paquetes === 'por_venta') {
      return m.es_venta_paquete ? { pesos: m.importe, piezas: m.cantidad } : { pesos: 0, piezas: 0 };
    }
    return { pesos: (m.valor_sesion || 0) * m.cantidad, piezas: m.cantidad };
  }
  return { pesos: m.importe, piezas: m.cantidad };
}

export function textoTasa(tipo: string, valor: number): string {
  return tipo === 'fijo' ? `$${r2(valor)} c/u` : `${r2(valor)} %`;
}

export function calcularComisiones(reglas: ReglaCalculo[], movimientos: MovimientoCalculo[]): ResultadoPersona[] {
  const personas = new Map<string, ResultadoPersona>();
  // Primero: a cada movimiento su regla y su base.
  const asignados: { m: MovimientoCalculo; r: ReglaCalculo | null; pesos: number; piezas: number }[] = [];
  for (const m of movimientos) {
    const r = reglaPara(reglas, m);
    const b = r ? baseDe(r, m) : { pesos: m.importe, piezas: m.cantidad };
    asignados.push({ m, r, ...b });
  }

  // Acumulado del mes por persona y regla (para escalones).
  const acumulado = new Map<string, number>();
  for (const a of asignados) {
    if (!a.r) continue;
    const k = `${a.m.beneficiario_tipo}:${a.m.beneficiario_id}:${a.r.id}`;
    acumulado.set(k, (acumulado.get(k) || 0) + (a.r.tipo === 'fijo' ? a.piezas : a.pesos));
  }
  const valorAplicado = (r: ReglaCalculo, acum: number) => {
    let v = Number(r.valor) || 0;
    for (const e of r.escalones) if (acum >= e.desde) v = e.valor;
    return v;
  };

  for (const a of asignados) {
    const { m, r } = a;
    const kp = `${m.beneficiario_tipo}:${m.beneficiario_id}`;
    if (!personas.has(kp)) {
      personas.set(kp, {
        beneficiario_tipo: m.beneficiario_tipo,
        beneficiario_id: m.beneficiario_id,
        beneficiario_nombre: m.beneficiario_nombre,
        movimientos: 0, base_total: 0, comision: 0, detalle: [], por_regla: [],
      });
    }
    const p = personas.get(kp)!;
    let comision = 0;
    let tasa: string | null = null;
    if (r) {
      const acum = acumulado.get(`${kp}:${r.id}`) || 0;
      const v = valorAplicado(r, acum);
      comision = r.tipo === 'fijo' ? r2(v * a.piezas) : r2((a.pesos * v) / 100);
      tasa = textoTasa(r.tipo, v);
    }
    p.movimientos += 1;
    p.base_total = r2(p.base_total + a.pesos);
    p.comision = r2(p.comision + comision);
    p.detalle.push({
      ...m, base: r2(a.pesos), regla_id: r?.id ?? null, regla_nombre: r?.nombre ?? null, tasa, comision,
    });
  }

  // Resumen por regla (avance y siguiente escalón).
  for (const p of personas.values()) {
    const porRegla = new Map<number, ResultadoPersona['por_regla'][number]>();
    for (const d of p.detalle) {
      if (!d.regla_id) continue;
      const r = reglas.find((x) => x.id === d.regla_id)!;
      if (!porRegla.has(r.id)) {
        const acum = acumulado.get(`${p.beneficiario_tipo}:${p.beneficiario_id}:${r.id}`) || 0;
        const sig = r.escalones.find((e) => e.desde > acum) || null;
        porRegla.set(r.id, {
          regla_id: r.id, regla_nombre: r.nombre, tipo: r.tipo,
          acumulado: r2(acum), valor_aplicado: valorAplicado(r, acum),
          siguiente: sig ? { desde: sig.desde, valor: sig.valor, falta: r2(sig.desde - acum) } : null,
          comision: 0,
        });
      }
      const pr = porRegla.get(r.id)!;
      pr.comision = r2(pr.comision + d.comision);
    }
    p.por_regla = Array.from(porRegla.values()).sort((a, b) => b.comision - a.comision);
  }

  return Array.from(personas.values()).sort((a, b) => b.comision - a.comision);
}
