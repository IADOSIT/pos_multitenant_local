"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StripeCliente = exports.StripeError = exports.APP_STRIPE = exports.VERSION_API_STRIPE = void 0;
exports.referenciaEmpresa = referenciaEmpresa;
exports.empresaDeReferencia = empresaDeReferencia;
exports.empresaDeMetadata = empresaDeMetadata;
exports.configuracionPortal = configuracionPortal;
exports.aFormulario = aFormulario;
exports.verificarFirmaStripe = verificarFirmaStripe;
exports.facturaDeCargo = facturaDeCargo;
exports.finDePeriodo = finDePeriodo;
exports.partesFactura = partesFactura;
exports.conceptoConExtras = conceptoConExtras;
exports.suscripcionDeFactura = suscripcionDeFactura;
exports.formaPagoSat = formaPagoSat;
const crypto_1 = require("crypto");
exports.VERSION_API_STRIPE = '2024-06-20';
exports.APP_STRIPE = 'pos-iados';
const REF_EMPRESA = /^pos-iados-(\d{1,10})$/;
function referenciaEmpresa(empresaId) {
    return `${exports.APP_STRIPE}-${empresaId}`;
}
function empresaDeReferencia(v) {
    if (typeof v !== 'string')
        return null;
    const m = REF_EMPRESA.exec(v);
    return m ? Number(m[1]) : null;
}
function empresaDeMetadata(md) {
    if (!md || md.app !== exports.APP_STRIPE)
        return null;
    const n = Number(md.empresa_id);
    return Number.isInteger(n) && n > 0 ? n : null;
}
function configuracionPortal(appUrl, appNombre) {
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
        metadata: { app: exports.APP_STRIPE },
    };
}
class StripeError extends Error {
    constructor(message, status, codigo = null) {
        super(message);
        this.status = status;
        this.codigo = codigo;
    }
}
exports.StripeError = StripeError;
function aFormulario(obj, prefijo = '') {
    const pares = [];
    for (const [k, v] of Object.entries(obj)) {
        if (v === undefined || v === null)
            continue;
        const clave = prefijo ? `${prefijo}[${k}]` : k;
        if (Array.isArray(v)) {
            v.forEach((x, i) => {
                if (x !== null && typeof x === 'object')
                    pares.push(...aFormulario(x, `${clave}[${i}]`));
                else if (x !== undefined && x !== null)
                    pares.push([`${clave}[${i}]`, String(x)]);
            });
        }
        else if (typeof v === 'object') {
            pares.push(...aFormulario(v, clave));
        }
        else {
            pares.push([clave, String(v)]);
        }
    }
    return pares;
}
function verificarFirmaStripe(cuerpo, cabecera, secreto, toleranciaSeg = 300, ahoraMs = Date.now()) {
    if (!cabecera || !secreto)
        return false;
    let t = '';
    const firmas = [];
    for (const parte of cabecera.split(',')) {
        const i = parte.indexOf('=');
        if (i < 0)
            continue;
        const k = parte.slice(0, i).trim();
        const v = parte.slice(i + 1).trim();
        if (k === 't')
            t = v;
        else if (k === 'v1')
            firmas.push(v);
    }
    if (!/^\d{1,12}$/.test(t) || !firmas.length)
        return false;
    if (Math.abs(ahoraMs / 1000 - Number(t)) > toleranciaSeg)
        return false;
    const esperada = (0, crypto_1.createHmac)('sha256', secreto).update(`${t}.`).update(cuerpo).digest();
    return firmas.some((f) => {
        if (!/^[0-9a-f]{64}$/i.test(f))
            return false;
        return (0, crypto_1.timingSafeEqual)(Buffer.from(f, 'hex'), esperada);
    });
}
function facturaDeCargo(c) {
    if (typeof c.invoice === 'string')
        return c.invoice || null;
    return c.invoice?.id ?? null;
}
function finDePeriodo(s) {
    const seg = s.current_period_end ?? s.items?.data?.[0]?.current_period_end;
    return seg ? new Date(seg * 1000) : null;
}
function partesFactura(f) {
    const lineas = f.lines?.data ?? [];
    const itemDe = (l) => l.invoice_item ?? l.parent?.invoice_item_details?.invoice_item ?? null;
    const esExtra = (l) => l.type === 'invoiceitem' || l.parent?.type === 'invoice_item_details' || !!itemDe(l);
    const plan = lineas.find((l) => !esExtra(l)) ?? null;
    const extras = lineas
        .filter(esExtra)
        .map((l) => ({ invoiceItem: itemDe(l) ?? '', descripcion: (l.description ?? '').trim(), monto: Math.round(l.amount ?? 0) / 100 }))
        .filter((x) => x.invoiceItem);
    return { plan, extras };
}
function conceptoConExtras(plan, extras, appNombre = '') {
    const prefijo = appNombre ? `${appNombre}:` : '';
    const textos = extras
        .map((x) => (prefijo && x.descripcion.startsWith(prefijo) ? x.descripcion.slice(prefijo.length).trim() : x.descripcion))
        .filter(Boolean);
    return (textos.length ? `${plan} + ${textos.join(' + ')}` : plan).slice(0, 1000);
}
function suscripcionDeFactura(f) {
    return f.subscription ?? f.parent?.subscription_details?.subscription ?? null;
}
function formaPagoSat(f) {
    const funding = typeof f.charge === 'object' && f.charge ? f.charge.payment_method_details?.card?.funding : undefined;
    return funding === 'debit' || funding === 'prepaid' ? '28' : '04';
}
class StripeCliente {
    constructor(llave, base = 'https://api.stripe.com') {
        this.llave = llave;
        this.base = base;
    }
    get configurado() {
        return !!this.llave;
    }
    get modoPrueba() {
        return /^(sk|rk)_test_/.test(this.llave);
    }
    async peticion(metodo, ruta, params = {}, idempotencia) {
        const form = new URLSearchParams(aFormulario(params));
        const url = new URL(ruta, this.base);
        if (metodo === 'GET')
            form.forEach((v, k) => url.searchParams.append(k, v));
        const cabeceras = {
            authorization: `Bearer ${this.llave}`,
            'stripe-version': exports.VERSION_API_STRIPE,
            'user-agent': 'POS-iaDoS/1.0',
        };
        if (metodo !== 'GET')
            cabeceras['content-type'] = 'application/x-www-form-urlencoded';
        if (idempotencia)
            cabeceras['idempotency-key'] = `${exports.APP_STRIPE}:${idempotencia}`;
        let r;
        try {
            r = await fetch(url, { method: metodo, headers: cabeceras, body: metodo === 'GET' ? undefined : form.toString(), signal: AbortSignal.timeout(20_000) });
        }
        catch (e) {
            throw new StripeError(`No hubo respuesta de Stripe (${e.name === 'TimeoutError' ? 'tiempo agotado' : 'red'}).`, 0);
        }
        const texto = await r.text();
        let json = null;
        try {
            json = texto ? JSON.parse(texto) : null;
        }
        catch {
        }
        if (!r.ok) {
            const err = json?.error;
            throw new StripeError(err?.message?.slice(0, 300) ?? `Stripe respondió ${r.status}`, r.status, err?.code ?? null);
        }
        return json;
    }
}
exports.StripeCliente = StripeCliente;
//# sourceMappingURL=stripe.js.map