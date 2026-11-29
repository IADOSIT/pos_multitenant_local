import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Cliente mínimo de la API REST de Stripe (sin SDK): formularios anidados,
 * llave Bearer y versión de API fija para que las respuestas tengan siempre
 * la misma forma. Los webhooks pueden llegar con la versión de la cuenta, por
 * eso los lectores de abajo aceptan las dos formas (antes y después de 2025).
 */
export const VERSION_API_STRIPE = '2024-06-20';

/**
 * Marca de lo que es del POS dentro de la cuenta de Stripe, que puede ser
 * compartida con otros sistemas: llaves de idempotencia, `metadata.app` de
 * clientes, suscripciones y del portal, y la referencia del checkout.
 */
export const APP_STRIPE = 'pos-iados';

const REF_EMPRESA = /^pos-iados-(\d{1,10})$/;

/** Referencia del checkout: `pos-iados-<empresa_id>` (no choca con ids de otro sistema). */
export function referenciaEmpresa(empresaId: number): string {
  return `${APP_STRIPE}-${empresaId}`;
}

/** Empresa de una referencia de checkout; null si no es nuestra. */
export function empresaDeReferencia(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = REF_EMPRESA.exec(v);
  return m ? Number(m[1]) : null;
}

/** Empresa de la metadata de un objeto de Stripe; solo si trae nuestra marca `app`. */
export function empresaDeMetadata(md: Record<string, string> | null | undefined): number | null {
  if (!md || md.app !== APP_STRIPE) return null;
  const n = Number(md.empresa_id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Portal de clientes propio: solo cambiar la tarjeta y ver recibos. El plan se
 * cambia y se cancela desde el POS (con su constancia); no se toca la
 * configuración por omisión de la cuenta, que puede usar otro sistema.
 */
export function configuracionPortal(appUrl: string, appNombre: string): Record<string, Valor> {
  return {
    business_profile: {
      headline: `${appNombre}: tu tarjeta y tus recibos`.slice(0, 60),
    },
    default_return_url: `${appUrl}/plan`,
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      customer_update: { enabled: false },
      subscription_cancel: { enabled: false },
      subscription_update: { enabled: false },
    },
    metadata: { app: APP_STRIPE },
  };
}

export class StripeError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly codigo: string | null = null,
  ) {
    super(message);
  }
}

export type Valor = string | number | boolean | null | undefined | Valor[] | { [k: string]: Valor };

/** {a:{b:[{c:1}]}} → ['a[b][0][c]', '1'] (formato que espera Stripe). */
export function aFormulario(obj: Record<string, Valor>, prefijo = ''): [string, string][] {
  const pares: [string, string][] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const clave = prefijo ? `${prefijo}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((x, i) => {
        if (x !== null && typeof x === 'object') pares.push(...aFormulario(x as Record<string, Valor>, `${clave}[${i}]`));
        else if (x !== undefined && x !== null) pares.push([`${clave}[${i}]`, String(x)]);
      });
    } else if (typeof v === 'object') {
      pares.push(...aFormulario(v, clave));
    } else {
      pares.push([clave, String(v)]);
    }
  }
  return pares;
}

/**
 * Verifica la cabecera `Stripe-Signature: t=<unix>,v1=<hex>[,v1=…]`.
 * Firma = HMAC-SHA256(secreto whsec_ completo, `${t}.${cuerpo}`).
 */
export function verificarFirmaStripe(cuerpo: Buffer | string, cabecera: string | undefined, secreto: string, toleranciaSeg = 300, ahoraMs = Date.now()): boolean {
  if (!cabecera || !secreto) return false;
  let t = '';
  const firmas: string[] = [];
  for (const parte of cabecera.split(',')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const k = parte.slice(0, i).trim();
    const v = parte.slice(i + 1).trim();
    if (k === 't') t = v;
    else if (k === 'v1') firmas.push(v);
  }
  if (!/^\d{1,12}$/.test(t) || !firmas.length) return false;
  if (Math.abs(ahoraMs / 1000 - Number(t)) > toleranciaSeg) return false;
  const esperada = createHmac('sha256', secreto).update(`${t}.`).update(cuerpo).digest();
  return firmas.some((f) => {
    if (!/^[0-9a-f]{64}$/i.test(f)) return false;
    return timingSafeEqual(Buffer.from(f, 'hex'), esperada);
  });
}

export interface StripeSuscripcion {
  id: string;
  status: 'incomplete' | 'incomplete_expired' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid' | 'paused';
  customer: string;
  cancel_at_period_end: boolean;
  canceled_at: number | null;
  current_period_end?: number;
  metadata: Record<string, string>;
  latest_invoice: string | null;
  items: { data: { id: string; current_period_end?: number; price: { id: string; unit_amount: number | null; recurring: { interval: string } | null } }[] };
}

export interface StripeFactura {
  id: string;
  customer: string;
  status: string;
  amount_paid: number;
  currency: string;
  hosted_invoice_url: string | null;
  subscription?: string | null;
  parent?: { subscription_details?: { subscription?: string | null; metadata?: Record<string, string> } | null } | null;
  subscription_details?: { metadata?: Record<string, string> } | null;
  status_transitions?: { paid_at: number | null };
  lines: { data: LineaFactura[] };
  charge?: string | { payment_method_details?: { card?: { funding?: string } } } | null;
}

/** Cargo (charge). `invoice` solo viene en versiones de API hasta 2025-02: las peticiones fijan 2024-06-20, los webhooks pueden no traerlo. */
export interface StripeCargo {
  id: string;
  amount: number;
  /** Acumulado en centavos (no lo del último reembolso). */
  amount_refunded: number;
  refunded?: boolean;
  invoice?: string | { id: string } | null;
}

/** Id de la factura de un cargo, si el objeto lo trae. */
export function facturaDeCargo(c: Pick<StripeCargo, 'invoice'>): string | null {
  if (typeof c.invoice === 'string') return c.invoice || null;
  return c.invoice?.id ?? null;
}

export interface StripeCheckout {
  id: string;
  url: string | null;
  status: 'open' | 'complete' | 'expired' | null;
  client_reference_id: string | null;
  customer: string | null;
  subscription: string | null;
}

/** Fin del periodo vigente (forma anterior: en la suscripción; nueva: en cada concepto). */
export function finDePeriodo(s: StripeSuscripcion): Date | null {
  const seg = s.current_period_end ?? s.items?.data?.[0]?.current_period_end;
  return seg ? new Date(seg * 1000) : null;
}

/** Renglón de una factura de Stripe (forma 2024-06-20 y la nueva con `parent`). */
export interface LineaFactura {
  id?: string;
  period: { start: number; end: number };
  price?: { id: string } | null;
  pricing?: { price_details?: { price?: string } };
  description?: string | null;
  amount?: number;
  type?: 'subscription' | 'invoiceitem' | string;
  invoice_item?: string | null;
  parent?: { type?: string; invoice_item_details?: { invoice_item?: string | null } | null } | null;
}

/** Cargo extra de una factura (p. ej. uno que agregó el superadmin directo en Stripe). */
export interface CargoExtra {
  invoiceItem: string;
  descripcion: string;
  /** En pesos. */
  monto: number;
}

/**
 * Separa la factura en el renglón del plan (para el periodo) y los cargos extra
 * (invoice items). Antes se tomaba el primer renglón, que puede ser un cargo extra.
 */
export function partesFactura(f: Pick<StripeFactura, 'lines'>): { plan: LineaFactura | null; extras: CargoExtra[] } {
  const lineas = f.lines?.data ?? [];
  const itemDe = (l: LineaFactura) => l.invoice_item ?? l.parent?.invoice_item_details?.invoice_item ?? null;
  const esExtra = (l: LineaFactura) => l.type === 'invoiceitem' || l.parent?.type === 'invoice_item_details' || !!itemDe(l);
  const plan = lineas.find((l) => !esExtra(l)) ?? null;
  const extras = lineas
    .filter(esExtra)
    .map((l) => ({ invoiceItem: itemDe(l) ?? '', descripcion: (l.description ?? '').trim(), monto: Math.round(l.amount ?? 0) / 100 }))
    .filter((x) => x.invoiceItem);
  return { plan, extras };
}

/** El concepto del pago (y de la descripción del CFDI): el plan más los cargos extra. */
export function conceptoConExtras(plan: string, extras: CargoExtra[], appNombre = ''): string {
  const prefijo = appNombre ? `${appNombre}:` : '';
  const textos = extras
    .map((x) => (prefijo && x.descripcion.startsWith(prefijo) ? x.descripcion.slice(prefijo.length).trim() : x.descripcion))
    .filter(Boolean);
  return (textos.length ? `${plan} + ${textos.join(' + ')}` : plan).slice(0, 1000);
}

/** Suscripción a la que pertenece una factura (forma anterior y nueva). */
export function suscripcionDeFactura(f: StripeFactura): string | null {
  return f.subscription ?? f.parent?.subscription_details?.subscription ?? null;
}

/** Forma de pago SAT según el tipo de tarjeta: 28 débito (y prepago), 04 crédito. */
export function formaPagoSat(f: StripeFactura): '04' | '28' {
  const funding = typeof f.charge === 'object' && f.charge ? f.charge.payment_method_details?.card?.funding : undefined;
  return funding === 'debit' || funding === 'prepaid' ? '28' : '04';
}

export class StripeCliente {
  constructor(
    private readonly llave: string,
    private readonly base: string = 'https://api.stripe.com',
  ) {}

  get configurado(): boolean {
    return !!this.llave;
  }

  /** Llave sk_test_/rk_test_: Stripe no mueve dinero real. */
  get modoPrueba(): boolean {
    return /^(sk|rk)_test_/.test(this.llave);
  }

  async peticion<T>(metodo: 'GET' | 'POST' | 'DELETE', ruta: string, params: Record<string, Valor> = {}, idempotencia?: string): Promise<T> {
    const form = new URLSearchParams(aFormulario(params));
    const url = new URL(ruta, this.base);
    if (metodo === 'GET') form.forEach((v, k) => url.searchParams.append(k, v));
    const cabeceras: Record<string, string> = {
      authorization: `Bearer ${this.llave}`,
      'stripe-version': VERSION_API_STRIPE,
      'user-agent': 'POS-iaDoS/1.0',
    };
    if (metodo !== 'GET') cabeceras['content-type'] = 'application/x-www-form-urlencoded';
    // Las llaves de idempotencia son por cuenta de Stripe: el prefijo evita chocar con otro sistema en la misma cuenta.
    if (idempotencia) cabeceras['idempotency-key'] = `${APP_STRIPE}:${idempotencia}`;
    let r: Response;
    try {
      r = await fetch(url, { method: metodo, headers: cabeceras, body: metodo === 'GET' ? undefined : form.toString(), signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      throw new StripeError(`No hubo respuesta de Stripe (${(e as Error).name === 'TimeoutError' ? 'tiempo agotado' : 'red'}).`, 0);
    }
    const texto = await r.text();
    let json: unknown = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      /* respuesta no JSON */
    }
    if (!r.ok) {
      const err = (json as { error?: { message?: string; code?: string } } | null)?.error;
      throw new StripeError(err?.message?.slice(0, 300) ?? `Stripe respondió ${r.status}`, r.status, err?.code ?? null);
    }
    return json as T;
  }
}
