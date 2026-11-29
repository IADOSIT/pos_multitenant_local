/**
 * Timbrado CFDI 4.0 con CFDI Express (https://cfdi.express · PAC: SW Sapien).
 *   Vista previa: POST /v1/invoices/preview  (gratis: valida y calcula sin timbrar ni gastar folio)
 *   Timbrar:      POST /v1/invoices          (Idempotency-Key; 201, o 202 «stamping» bajo carga)
 *   Consultar:    GET  /v1/invoices/{id}     (files.xmlUrl / files.pdfUrl firmadas por 15 min)
 *   Buscar:       GET  /v1/invoices?merchantId=&serie=&createdFrom=
 *   Emisores:     GET  /v1/merchants?status=active
 * Con llave sk_test_ timbra en su sandbox (sin validez ante el SAT); con sk_live_, en real.
 * El lugar de expedición es el CP del emisor dado de alta en CFDI Express.
 * Docs: https://cfdi.express/docs
 */
import { TASA_RETENCION_ISR, desglosarConRetencion, desglosarIva, type Receptor } from './fiscal';

export const API_CFDI_EXPRESS = 'https://api.cfdi.express';

export class CfdiExpressError extends Error {
  constructor(
    message: string,
    /** HTTP de la respuesta; 0 si no hubo respuesta (red o tiempo agotado). */
    public readonly status: number,
    /** `subcode` o `code` del error (csd_missing, insufficient_credits, sat_rejected…). */
    public readonly codigo: string | null = null,
    /** Id de la factura cuando ya existe del lado de CFDI Express (p. ej. sigue timbrándose). */
    public readonly facturaId: string | null = null,
    /** Código del SAT en un rechazo (`satStatus`: 205, 209…), si vino. */
    public readonly sat: string | null = null,
  ) {
    super(message);
  }
}

/** Motivos de cancelación (c_MotivoCancelacion). */
export type MotivoCancelacion = '01' | '02' | '03' | '04';

export const MOTIVOS_CANCELACION: Record<MotivoCancelacion, string> = {
  '01': 'Comprobante emitido con errores con relación (se sustituye por otro)',
  '02': 'Comprobante emitido con errores sin relación',
  '03': 'No se llevó a cabo la operación',
  '04': 'Operación nominativa relacionada en una factura global',
};

export interface Cancelacion {
  motivo: string | null;
  folioSustitucion: string | null;
  /** `cancelled` cuando el SAT ya la dio por cancelada. */
  status: string;
  acuseUrl: string | null;
  solicitadaEn: string | null;
  resueltaEn: string | null;
}

/**
 * Qué hacer ante un código del SAT al cancelar (Anexo 29, VI.3.1, 2.ª modificación
 * del 6-nov-2026). `reintentar`: es pasajero y vale volver a pedirla más tarde;
 * `plazo`: ya no se puede cancelar (lo que procede es una nota de crédito);
 * `csd`: el certificado del emisor; `otro`: rechazo que hay que revisar.
 */
export function rechazoSat(codigo: string | null): { tipo: 'reintentar' | 'plazo' | 'csd' | 'otro'; explicacion: string } {
  const c = (codigo ?? '').replace(/^1(?=2\d\d$)/, ''); // retenciones: 1205 → 205
  switch (c) {
    case '205':
      return { tipo: 'reintentar', explicacion: 'El SAT aún no registra el CFDI (pasa en los primeros minutos u horas tras timbrarlo). Vuelve a intentarlo más tarde.' };
    case '300':
    case '301':
      return { tipo: 'reintentar', explicacion: 'Falla del servicio de cancelación del SAT. Vuelve a intentarlo en unos minutos.' };
    case '208':
      return { tipo: 'plazo', explicacion: 'Ya pasó el plazo para cancelar (después de la declaración anual del ejercicio). Lo que procede es una nota de crédito (CFDI de egreso) relacionada.' };
    case '209':
      return {
        tipo: 'plazo',
        explicacion:
          'El SAT dice que ya pasó la fecha límite para cancelar esta factura global. Si la factura no es global o se emitió hace poco, puede ser un problema del SAT o del PAC: consúltalo con CFDI Express. La alternativa es una nota de crédito (CFDI de egreso).',
      };
    case '203':
      return { tipo: 'otro', explicacion: 'El SAT no encuentra el CFDI o no corresponde al RFC del emisor.' };
    case '204':
      return { tipo: 'otro', explicacion: 'Este CFDI no se puede cancelar.' };
    case '207':
    case '210':
    case '312':
      return { tipo: 'otro', explicacion: 'El motivo elegido exige una relación con otro CFDI que no es válida. Cancela con motivo 02 o 03, o emite primero la factura sustituta.' };
    case '311':
      return { tipo: 'otro', explicacion: 'El SAT no acepta ese motivo de cancelación.' };
    case '313':
    case '314':
      return { tipo: 'otro', explicacion: 'El motivo 04 solo aplica a facturas globales.' };
    case '302':
    case '304':
    case '305':
    case '309':
    case '310':
      return { tipo: 'csd', explicacion: 'Problema con el CSD del emisor (vencido, revocado o inválido): actualízalo en CFDI Express.' };
    default:
      return { tipo: 'otro', explicacion: codigo ? `El SAT rechazó la cancelación (código ${codigo}).` : 'El SAT rechazó la cancelación.' };
  }
}

export interface FacturaCfdi {
  id: string;
  status: string;
  uuid: string | null;
  serie: string | null;
  /** Folio impreso en el CFDI: el de la secuencia del sistema (`folioText`). */
  folio: string | null;
  fecha: string | null;
  total: number | null;
  files: { status?: string; xmlUrl?: string; pdfUrl?: string } | null;
  /** null si no se ha pedido cancelar. */
  cancelacion: Cancelacion | null;
}

export interface VistaPrevia {
  subtotal: number;
  total: number;
  /** ISR retenido según el CFDI calculado (si se pudo leer). */
  isrRetenido: number | null;
}

/** Cómo se manda el precio del concepto. */
export interface ModoPrecio {
  precio: number;
  incluyeIva: boolean;
  decimales: 2 | 6;
}

export interface DatosFactura {
  merchantId: string;
  receptor: Receptor;
  descripcion: string;
  formaPago: '04' | '28';
  serie: string;
  folio: string;
  /** Fecha local de expedición AAAA-MM-DDTHH:mm:ss (Ciudad de México). */
  fecha: string;
  /** Retener ISR de 1.25 % (emisor en RESICO y receptor persona moral). */
  retencionIsr: boolean;
  /** Clave de producto SAT (por omisión 81112106, software como servicio). */
  claveProducto?: string;
  /** NoIdentificacion del concepto. */
  noIdentificacion?: string;
}

const redondear2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const centavos = (n: number) => Math.round(n * 100);
/** 81112106: Proveedores de servicios de aplicación (software como servicio). */
export const CLAVE_PRODUCTO_SAT = '81112106';
export const NO_IDENTIFICACION = 'POS-IADOS';

/**
 * Formas de mandar el precio, de la preferida a la de respaldo; la vista previa
 * elige la primera cuyo total es exactamente lo cobrado:
 *  1) precio con IVA y 6 decimales por concepto (CFDI Express separa base e IVA y cierra exacto);
 *  2) subtotal sin IVA con 2 decimales (el IVA se calcula sobre él);
 *  3) precio con IVA y 2 decimales.
 * El precio con IVA sale del desglose de lo cobrado (con retención, el que conserva
 * el subtotal del plan publicado).
 */
export function modosDePrecio(neto: number, retencionIsr: boolean): ModoPrecio[] {
  const d = retencionIsr ? desglosarConRetencion(neto) : desglosarIva(neto);
  const conIva = redondear2(d.subtotal + d.iva);
  return [
    { precio: conIva, incluyeIva: true, decimales: 6 },
    { precio: d.subtotal, incluyeIva: false, decimales: 2 },
    { precio: conIva, incluyeIva: true, decimales: 2 },
  ];
}

/**
 * Cuerpo de POST /v1/invoices (y de su vista previa) para el cobro de un plan:
 * un concepto con IVA 16 % trasladado y, si aplica, ISR 1.25 % retenido (CFDI
 * Express lo resta del total). El régimen y el CP del emisor salen del emisor.
 */
export function cuerpoFactura(d: DatosFactura, m: ModoPrecio): Record<string, unknown> {
  return {
    merchantId: d.merchantId,
    serie: d.serie,
    folio: d.folio,
    fecha: d.fecha,
    formaPago: d.formaPago,
    metodoPago: 'PUE',
    usoCfdi: d.receptor.uso_cfdi,
    currency: 'MXN',
    pricesIncludeTax: m.incluyeIva,
    lineDecimals: m.decimales,
    receiver: {
      rfc: d.receptor.rfc.trim().toUpperCase(),
      // CFDI 4.0: tal como está en la Constancia de Situación Fiscal (en mayúsculas).
      name: d.receptor.razon_social.trim().replace(/\s+/g, ' ').toUpperCase(),
      zip: d.receptor.cp,
      regimenFiscal: d.receptor.regimen,
    },
    items: [
      {
        // 81112106: Proveedores de servicios de aplicación (software como servicio).
        productCode: d.claveProducto || CLAVE_PRODUCTO_SAT,
        unitCode: 'E48',
        unit: 'Unidad de servicio',
        noIdentificacion: d.noIdentificacion || NO_IDENTIFICACION,
        description: d.descripcion.replace(/\|/g, '/').slice(0, 1000),
        quantity: 1,
        unitPrice: m.precio,
        ivaRate: 0.16,
        ...(d.retencionIsr ? { isrRetRate: TASA_RETENCION_ISR } : {}),
      },
    ],
  };
}

/** Datos de una nota de crédito (CFDI de egreso) de la plataforma. */
export interface DatosNotaCredito {
  merchantId: string;
  /** Id en CFDI Express de la factura de ingreso que se acredita. */
  facturaId: string;
  /** 01 nota de crédito de los documentos relacionados · 03 devolución de mercancía/servicio. */
  relacion: '01' | '03';
  formaPago: string;
  /** Total que se acredita (con IVA y, si la factura retuvo ISR, ya sin la retención): lo que regresa al cliente. */
  importe: number;
  /** Replica la retención de ISR 1.25 % de la factura original (receptor persona moral, emisor en RESICO). */
  retencionIsr: boolean;
  receptor: { rfc: string; razon_social: string; regimen: string; cp: string };
  /** Texto del concepto (motivo y folio de la factura). */
  descripcion: string;
  serie: string;
  claveProducto?: string;
  noIdentificacion?: string;
}

/**
 * Cuerpo de POST /v1/credit_notes. Un concepto con el mismo producto SAT que la
 * factura, IVA 16 % y, si la factura lo llevó, ISR 1.25 % retenido. El precio va
 * con IVA y 6 decimales para que el total cuadre al centavo con `importe`.
 * Sin fecha ni folio: así el cuerpo es determinista y se puede repetir tal cual.
 */
export function cuerpoNotaCredito(d: DatosNotaCredito): Record<string, unknown> {
  const m = modosDePrecio(d.importe, d.retencionIsr)[0]!;
  return {
    merchantId: d.merchantId,
    relatedInvoiceId: d.facturaId,
    tipoRelacion: d.relacion,
    serie: d.serie,
    formaPago: d.formaPago,
    metodoPago: 'PUE',
    // G02: devoluciones, descuentos o bonificaciones.
    usoCfdi: 'G02',
    currency: 'MXN',
    pricesIncludeTax: m.incluyeIva,
    lineDecimals: m.decimales,
    receiver: {
      rfc: d.receptor.rfc.trim().toUpperCase(),
      name: d.receptor.razon_social.trim().replace(/\s+/g, ' ').toUpperCase(),
      zip: d.receptor.cp,
      regimenFiscal: d.receptor.regimen,
    },
    items: [
      {
        productCode: d.claveProducto || CLAVE_PRODUCTO_SAT,
        unitCode: 'E48',
        unit: 'Unidad de servicio',
        noIdentificacion: d.noIdentificacion || NO_IDENTIFICACION,
        description: d.descripcion.replace(/\|/g, '/').slice(0, 1000),
        quantity: 1,
        unitPrice: m.precio,
        ivaRate: 0.16,
        ...(d.retencionIsr ? { isrRetRate: TASA_RETENCION_ISR } : {}),
      },
    ],
  };
}

/** Busca un importe por nombre de atributo (sin importar mayúsculas) dentro del CFDI de la vista previa. */
export function importeEnCfdi(cfdi: unknown, atributo: string, profundidad = 6): number | null {
  if (!cfdi || typeof cfdi !== 'object' || profundidad < 0) return null;
  const buscado = atributo.toLowerCase();
  for (const [k, v] of Object.entries(cfdi as Record<string, unknown>)) {
    if (k.toLowerCase() === buscado && (typeof v === 'number' || (typeof v === 'string' && v.trim() !== ''))) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  for (const v of Object.values(cfdi as Record<string, unknown>)) {
    const n = importeEnCfdi(v, atributo, profundidad - 1);
    if (n !== null) return n;
  }
  return null;
}

/** "fecha must be… · items[0].unitPrice: … · SAT CFDI40147" a partir de un problem+json. */
export function mensajeCfdiExpress(json: unknown, status: number): string {
  const j = (json && typeof json === 'object' ? json : {}) as { title?: unknown; detail?: unknown; satCode?: unknown; satStatus?: unknown; satMessage?: unknown; errors?: unknown };
  const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
  const detalles = Array.isArray(j.errors)
    ? (j.errors as { path?: unknown; message?: unknown }[]).map((e) => [texto(e?.path), texto(e?.message)].filter(Boolean).join(': ')).filter(Boolean)
    : [];
  // En una cancelación rechazada, el mensaje en español del SAT dice más que el `detail` en inglés.
  const principal = texto(j.satMessage) || texto(j.detail) || texto(j.title);
  const sat = texto(j.satCode) || texto(j.satStatus);
  const partes = [principal, ...detalles.filter((d) => !principal.includes(d)), sat ? `SAT ${sat}` : ''].filter(Boolean);
  return (partes.join(' · ') || `CFDI Express respondió ${status}`).slice(0, 500);
}

/**
 * ¿Pudo haberse timbrado aunque no tengamos la respuesta definitiva? Sin
 * respuesta, error de su lado (5xx), 202 que sigue «stamping», 409 (otra
 * petición con la misma llave en curso) o 429: sí, no se sabe. Se reintenta con
 * la misma llave y el mismo cuerpo. Un 4xx distinto es un rechazo claro.
 */
export function errorDudoso(e: unknown): boolean {
  return e instanceof CfdiExpressError && (e.status === 0 || e.status === 202 || e.status === 409 || e.status === 429 || e.status >= 500);
}

/**
 * Rechazo del SAT por el certificado del emisor: 302 a 306 y 308 (sello, CSD
 * revocado o caduco, fuera de vigencia, no es CSD, no lo expidió el SAT). El
 * 305 «no encontrado en lista LCO» es el de un CSD recién emitido que el SAT
 * aún no publica (hasta 72 h).
 */
export function rechazoPorCsdDelEmisor(e: CfdiExpressError): boolean {
  return e.codigo === 'sat_rejected' && /\bSAT 30[2-68]\b|\bLCO\b/.test(e.message);
}

/**
 * Errores de la plataforma, no del cliente: llave inválida, sin saldo, límite
 * mensual, emisor sin CSD o archivado, CSD que el SAT rechaza, o un total que no
 * cuadra con lo cobrado. No cuentan como intento y se avisa a los superadmins.
 */
export function errorDePlataforma(e: unknown): boolean {
  if (!(e instanceof CfdiExpressError)) return false;
  return [401, 402, 403].includes(e.status) || ['csd_missing', 'merchant_archived', 'emisor', 'total'].includes(e.codigo ?? '') || rechazoPorCsdDelEmisor(e);
}

const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Normaliza una factura de la API, o null si no trae id. */
export function facturaDeApi(x: unknown): FacturaCfdi | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const id = texto(o.id);
  if (!id) return null;
  const total = texto(o.total) ? Number(o.total) : NaN;
  return {
    id,
    status: texto(o.status),
    uuid: texto(o.uuid) || null,
    serie: texto(o.serie) || null,
    folio: texto(o.folioText) || null,
    fecha: texto(o.fecha) || null,
    total: Number.isFinite(total) ? total : null,
    files: o.files && typeof o.files === 'object' ? (o.files as FacturaCfdi['files']) : null,
    cancelacion: cancelacionDeApi(o.cancellation),
  };
}

/** `cancellation` del recurso, o null. */
export function cancelacionDeApi(x: unknown): Cancelacion | null {
  if (!x || typeof x !== 'object') return null;
  const c = x as Record<string, unknown>;
  return {
    motivo: texto(c.motivo) || null,
    folioSustitucion: texto(c.folioSustitucion) || null,
    status: texto(c.status),
    acuseUrl: texto(c.acuseUrl) || null,
    solicitadaEn: texto(c.requestedAt) || null,
    resueltaEn: texto(c.resolvedAt) || null,
  };
}

/** ¿El SAT ya la dio por cancelada? (201 recibida o 202 ya estaba cancelada). */
export function quedoCancelada(f: FacturaCfdi): boolean {
  return f.status === 'cancelled' || f.cancelacion?.status === 'cancelled';
}

/**
 * Del listado de facturas, la timbrada (o timbrándose) con la serie y el folio de
 * un pago. El folio sale de la secuencia propia del sistema (uno por pago), así
 * que serie + folio bastan aunque el cliente haya cambiado de RFC entre
 * intentos. Las fallidas o canceladas no cuentan. Lanza si el listado no tiene
 * la forma esperada: ante la duda no se vuelve a timbrar.
 */
export function facturaDeFolio(lista: unknown, serie: string, folio: string): FacturaCfdi | null {
  const data = (lista as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new CfdiExpressError('CFDI Express devolvió un listado con forma inesperada.', 502);
  for (const x of data) {
    const f = facturaDeApi(x);
    if (!f || f.folio !== folio || (f.serie && f.serie !== serie)) continue;
    if (f.status === 'stamped' || f.status === 'stamping') return f;
  }
  return null;
}

/** Una factura que no quedó timbrada se vuelve error (en duda si sigue «stamping»). */
export function exigirTimbrada(f: FacturaCfdi): FacturaCfdi {
  if (f.status === 'stamped' && f.uuid) return f;
  if (f.status === 'stamping' || f.status === 'stamped') {
    throw new CfdiExpressError('La factura sigue timbrándose en CFDI Express; se confirmará en unos minutos.', 202, 'stamping', f.id);
  }
  throw new CfdiExpressError(`CFDI Express no timbró la factura (estado: ${f.status || 'desconocido'}).`, 422, f.status || null);
}

export interface Emisor {
  id: string;
  rfc: string;
  legalName: string;
  livemode: boolean;
  /** false si está archivado en CFDI Express. */
  activo: boolean;
  regimenFiscal: string;
  zip: string;
  csd: { serie: string; status: string; registradoPac: boolean; vence: string } | null;
}

export interface Saldo {
  livemode: boolean;
  /** Pesos. */
  saldo: number;
  /** Pesos por timbre. */
  precioTimbre: number;
  timbres: number;
}

/** Emisor de la API normalizado. */
export function emisorDeApi(m: Record<string, unknown>): Emisor {
  const c = m.csd && typeof m.csd === 'object' ? (m.csd as Record<string, unknown>) : null;
  return {
    id: texto(m.id),
    rfc: texto(m.rfc),
    legalName: texto(m.legalName),
    livemode: m.livemode === true,
    activo: texto(m.status) !== 'archived',
    regimenFiscal: texto(m.regimenFiscal),
    zip: texto(m.zip),
    csd: c ? { serie: texto(c.serialNumber), status: texto(c.status), registradoPac: c.registeredWithPac === true, vence: texto(c.validTo) } : null,
  };
}

/** Lo que impide timbrar con este emisor y esta llave (vacío: todo en orden). */
export function problemasDelEmisor(e: Emisor, modoPrueba: boolean, regimenConfigurado: string, ahora = new Date()): string[] {
  const p: string[] = [];
  if (!e.activo) p.push('El emisor está archivado en CFDI Express: reactívalo o indica otro.');
  if (e.livemode === modoPrueba) {
    p.push(modoPrueba ? 'El emisor es de modo real pero la llave es de prueba (sk_test_).' : 'El emisor es de modo de prueba pero la llave es real (sk_live_).');
  }
  if (e.regimenFiscal && e.regimenFiscal !== regimenConfigurado) {
    p.push(`El régimen del emisor en CFDI Express es ${e.regimenFiscal} y en el sistema está ${regimenConfigurado}: deben ser el mismo.`);
  }
  if (!e.csd) p.push('El emisor no tiene CSD cargado en CFDI Express.');
  else {
    const vence = Date.parse(e.csd.vence);
    if (e.csd.status !== 'active' || (Number.isFinite(vence) && vence <= ahora.getTime())) p.push('El CSD del emisor está vencido: carga uno vigente en CFDI Express.');
    if (!e.csd.registradoPac) p.push('El CSD aún no está registrado con el PAC; espera unos minutos o vuelve a cargarlo en CFDI Express.');
  }
  return p;
}

/** Facturas de ingreso o recibos de nómina: misma forma de recurso en la API. */
export type RecursoCfdi = 'invoices' | 'nominas';

export interface VistaPreviaNomina {
  totalPercepciones: number;
  totalDeducciones: number;
  totalOtrosPagos: number;
  total: number;
  html: string | null;
}

export class CfdiExpressCliente {
  constructor(
    private readonly llave: string,
    private readonly base: string = API_CFDI_EXPRESS,
    /** Consultas mientras una factura sigue «stamping» tras el 202. */
    private readonly espera = { veces: 6, ms: 2500 },
  ) {}

  get configurado(): boolean {
    return /^sk_(test|live)_\S+$/.test(this.llave);
  }

  /** Llave sk_test_: sandbox de CFDI Express, los CFDI no son válidos ante el SAT. */
  get modoPrueba(): boolean {
    return this.llave.startsWith('sk_test_');
  }

  private async peticion<T>(metodo: 'GET' | 'POST', ruta: string, opciones: { cuerpo?: string; idem?: string } = {}): Promise<T> {
    let r: Response;
    try {
      r = await fetch(new URL(ruta, this.base), {
        method: metodo,
        headers: {
          authorization: `Bearer ${this.llave}`,
          accept: 'application/json',
          ...(opciones.cuerpo ? { 'content-type': 'application/json' } : {}),
          ...(opciones.idem ? { 'idempotency-key': opciones.idem } : {}),
        },
        body: opciones.cuerpo,
        // El timbrado espera al SAT hasta 20 s antes de contestar 202.
        signal: AbortSignal.timeout(35_000),
      });
    } catch (e) {
      throw new CfdiExpressError(`No hubo respuesta de CFDI Express (${(e as Error).name === 'TimeoutError' ? 'tiempo agotado' : 'red'}).`, 0);
    }
    const crudo = await r.text();
    let json: unknown = null;
    try {
      json = crudo ? JSON.parse(crudo) : null;
    } catch {
      /* no JSON */
    }
    if (!r.ok) {
      const j = (json ?? {}) as { code?: unknown; subcode?: unknown; satStatus?: unknown; satCode?: unknown };
      const codigo = texto(j.subcode) || texto(j.code) || null;
      throw new CfdiExpressError(mensajeCfdiExpress(json, r.status), r.status, codigo, null, texto(j.satStatus) || texto(j.satCode) || null);
    }
    return json as T;
  }

  async previsualizar(cuerpo: Record<string, unknown>): Promise<VistaPrevia> {
    const j = await this.peticion<Record<string, unknown> | null>('POST', '/v1/invoices/preview', { cuerpo: JSON.stringify(cuerpo) });
    const total = Number(j?.total);
    if (!Number.isFinite(total)) throw new CfdiExpressError('La vista previa de CFDI Express no trajo el total.', 502);
    return { subtotal: Number(j?.subtotal), total, isrRetenido: importeEnCfdi(j?.cfdi, 'TotalImpuestosRetenidos') };
  }

  /**
   * Timbra. El cuerpo va ya serializado: un reintento en duda manda exactamente
   * el mismo texto con la misma llave, y CFDI Express devuelve la factura original
   * en lugar de timbrar otra. Si contesta 202, consulta unos segundos.
   */
  async emitir(cuerpo: string, idem: string): Promise<FacturaCfdi> {
    let f = facturaDeApi(await this.peticion<unknown>('POST', '/v1/invoices', { cuerpo, idem }));
    if (!f) throw new CfdiExpressError('CFDI Express no devolvió el identificador de la factura.', 502);
    for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
      await new Promise((listo) => setTimeout(listo, this.espera.ms));
      f = await this.obtener(f.id).catch(() => f!);
    }
    return exigirTimbrada(f);
  }

  /**
   * Timbra una nota de crédito (CFDI de egreso) relacionada con una factura de
   * ingreso. Igual que `emitir`: cuerpo ya serializado y llave fija para que un
   * reintento en duda devuelva la misma nota. Con 202 se consulta en /v1/invoices.
   * Si excede lo disponible de la factura, CFDI Express contesta `over_credit`.
   */
  async notaCredito(cuerpo: string, idem: string): Promise<FacturaCfdi> {
    let f = facturaDeApi(await this.peticion<unknown>('POST', '/v1/credit_notes', { cuerpo, idem }));
    if (!f) throw new CfdiExpressError('CFDI Express no devolvió el identificador de la nota de crédito.', 502);
    for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
      await new Promise((listo) => setTimeout(listo, this.espera.ms));
      f = await this.obtener(f.id).catch(() => f!);
    }
    return exigirTimbrada(f);
  }

  async obtener(id: string, recurso: RecursoCfdi = 'invoices'): Promise<FacturaCfdi> {
    const f = facturaDeApi(await this.peticion<unknown>('GET', `/v1/${recurso}/${encodeURIComponent(id)}`));
    if (!f) throw new CfdiExpressError('CFDI Express devolvió una factura con forma inesperada.', 502);
    return f;
  }

  /**
   * Pide al SAT cancelar una factura timbrada. Cuesta un timbre (se reembolsa si
   * el SAT la rechaza). El rechazo llega como 422 `sat_rejected` con el código del
   * SAT en `CfdiExpressError.sat`. La llave debe ser nueva en cada intento: tras
   * un rechazo, repetirla no garantiza que se vuelva a pedir al SAT.
   */
  async cancelar(id: string, motivo: MotivoCancelacion, idem: string, folioSustitucion?: string, recurso: RecursoCfdi = 'invoices'): Promise<FacturaCfdi> {
    const cuerpo = JSON.stringify(folioSustitucion ? { motivo, folioSustitucion } : { motivo });
    const f = facturaDeApi(await this.peticion<unknown>('POST', `/v1/${recurso}/${encodeURIComponent(id)}/cancel`, { cuerpo, idem }));
    if (!f) throw new CfdiExpressError('CFDI Express no devolvió la factura al cancelar.', 502);
    return f;
  }

  /** Valida y calcula un recibo de nómina sin timbrar (no cuesta). */
  async previsualizarNomina(cuerpo: Record<string, unknown>): Promise<VistaPreviaNomina> {
    const j = await this.peticion<Record<string, unknown> | null>('POST', '/v1/nominas/preview', { cuerpo: JSON.stringify(cuerpo) });
    const total = Number(j?.total);
    if (!Number.isFinite(total)) throw new CfdiExpressError('La vista previa del recibo no trajo el neto.', 502);
    return {
      totalPercepciones: Number(j?.totalPercepciones ?? 0),
      totalDeducciones: Number(j?.totalDeducciones ?? 0),
      totalOtrosPagos: Number(j?.totalOtrosPagos ?? 0),
      total,
      html: typeof j?.html === 'string' ? j.html : null,
    };
  }

  /** Timbra un recibo de nómina; mismas reglas de idempotencia que `emitir`. */
  async emitirNomina(cuerpo: string, idem: string): Promise<FacturaCfdi> {
    let f = facturaDeApi(await this.peticion<unknown>('POST', '/v1/nominas', { cuerpo, idem }));
    if (!f) throw new CfdiExpressError('CFDI Express no devolvió el identificador del recibo.', 502);
    for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
      await new Promise((listo) => setTimeout(listo, this.espera.ms));
      f = await this.obtener(f.id, 'nominas').catch(() => f!);
    }
    return exigirTimbrada(f);
  }

  /** Recibo de nómina timbrado (o timbrándose) con ese folio visible, o null. */
  async buscarNomina(merchantId: string, folio: string): Promise<FacturaCfdi | null> {
    const q = new URLSearchParams({ merchantId, q: folio, limit: '100' });
    const lista = await this.peticion<{ data?: unknown } | null>('GET', `/v1/nominas?${q.toString()}`);
    if (!Array.isArray(lista?.data)) throw new CfdiExpressError('CFDI Express devolvió un listado con forma inesperada.', 502);
    for (const x of lista.data) {
      const f = facturaDeApi(x);
      const visible = texto((x as Record<string, unknown>).folio);
      if (f && (visible === folio || f.folio === folio) && (f.status === 'stamped' || f.status === 'stamping')) return f;
    }
    return null;
  }

  /** Da de alta un emisor en la cuenta de esta llave. */
  async crearEmisor(datos: { rfc: string; legalName: string; regimenFiscal: string; zip: string; serie?: string }, idem: string): Promise<Emisor> {
    const m = await this.peticion<Record<string, unknown> | null>('POST', '/v1/merchants', { cuerpo: JSON.stringify(datos), idem });
    if (!m || !texto(m.id)) throw new CfdiExpressError('CFDI Express no devolvió el emisor creado.', 502);
    return emisorDeApi(m);
  }

  /** Carga el CSD (.cer y .key en base64 y su contraseña). el sistema no lo guarda. */
  async cargarCsd(merchantId: string, csd: { cer: string; key: string; password: string }): Promise<Emisor> {
    const m = await this.peticion<Record<string, unknown> | null>('POST', `/v1/merchants/${encodeURIComponent(merchantId)}/csd`, { cuerpo: JSON.stringify(csd) });
    if (m && texto(m.id)) return emisorDeApi(m);
    return this.emisor(merchantId);
  }

  /** Factura timbrada (o timbrándose) con esa serie y folio creada desde `desde`, o null. */
  async buscarPorFolio(merchantId: string, serie: string, folio: string, desde: Date): Promise<FacturaCfdi | null> {
    let despues = '';
    for (let pagina = 0; pagina < 10; pagina++) {
      const q = new URLSearchParams({ merchantId, serie, createdFrom: desde.toISOString(), limit: '100' });
      if (despues) q.set('starting_after', despues);
      const lista = await this.peticion<{ data?: unknown[]; has_more?: boolean } | null>('GET', `/v1/invoices?${q.toString()}`);
      const hallada = facturaDeFolio(lista, serie, folio);
      if (hallada) return hallada;
      const data = lista?.data ?? [];
      despues = lista?.has_more && data.length ? (facturaDeApi(data[data.length - 1])?.id ?? '') : '';
      if (!despues) return null;
    }
    throw new CfdiExpressError('Demasiadas facturas para confirmar por folio.', 502);
  }

  async emisores(): Promise<Emisor[]> {
    const j = await this.peticion<{ data?: unknown } | null>('GET', '/v1/merchants?status=active&limit=100');
    if (!Array.isArray(j?.data)) throw new CfdiExpressError('CFDI Express devolvió la lista de emisores con forma inesperada.', 502);
    return (j.data as Record<string, unknown>[]).filter((m) => m && typeof m === 'object' && texto(m.id)).map(emisorDeApi);
  }

  async emisor(id: string): Promise<Emisor> {
    const m = await this.peticion<Record<string, unknown> | null>('GET', `/v1/merchants/${encodeURIComponent(id)}`);
    if (!m || !texto(m.id)) throw new CfdiExpressError('CFDI Express devolvió el emisor con forma inesperada.', 502);
    return emisorDeApi(m);
  }

  /** Saldo prepagado de la cuenta (en el modo de la llave). */
  async saldo(): Promise<Saldo> {
    const j = await this.peticion<Record<string, unknown> | null>('GET', '/v1/balance');
    const centavos = Number(j?.balanceCentavos);
    if (!Number.isFinite(centavos)) throw new CfdiExpressError('CFDI Express devolvió el saldo con forma inesperada.', 502);
    return {
      livemode: j?.livemode === true,
      saldo: centavos / 100,
      precioTimbre: Number(j?.pricePerTimbreCentavos ?? 100) / 100,
      timbres: Number(j?.timbresRemaining ?? 0),
    };
  }

  /** XML o PDF de una factura timbrada (por la URL firmada que da la consulta). */
  async descargar(id: string, formato: 'pdf' | 'xml', recurso: RecursoCfdi = 'invoices'): Promise<Buffer> {
    const f = await this.obtener(id, recurso);
    const url = formato === 'pdf' ? f.files?.pdfUrl : f.files?.xmlUrl;
    if (f.files?.status !== 'ready' || !url) throw new CfdiExpressError('Los archivos de la factura aún se están generando.', 409, 'files_pending');
    let r: Response;
    try {
      r = await fetch(new URL(url, this.base), { signal: AbortSignal.timeout(30_000) });
    } catch {
      throw new CfdiExpressError('No hubo respuesta al descargar la factura.', 0);
    }
    if (!r.ok) throw new CfdiExpressError(`La descarga de la factura respondió ${r.status}.`, r.status);
    return Buffer.from(await r.arrayBuffer());
  }
}
