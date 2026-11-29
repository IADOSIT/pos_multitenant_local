"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CfdiExpressCliente = exports.NO_IDENTIFICACION = exports.CLAVE_PRODUCTO_SAT = exports.centavos = exports.MOTIVOS_CANCELACION = exports.CfdiExpressError = exports.API_CFDI_EXPRESS = void 0;
exports.rechazoSat = rechazoSat;
exports.modosDePrecio = modosDePrecio;
exports.cuerpoFactura = cuerpoFactura;
exports.cuerpoNotaCredito = cuerpoNotaCredito;
exports.importeEnCfdi = importeEnCfdi;
exports.mensajeCfdiExpress = mensajeCfdiExpress;
exports.errorDudoso = errorDudoso;
exports.rechazoPorCsdDelEmisor = rechazoPorCsdDelEmisor;
exports.errorDePlataforma = errorDePlataforma;
exports.facturaDeApi = facturaDeApi;
exports.cancelacionDeApi = cancelacionDeApi;
exports.quedoCancelada = quedoCancelada;
exports.facturaDeFolio = facturaDeFolio;
exports.exigirTimbrada = exigirTimbrada;
exports.emisorDeApi = emisorDeApi;
exports.problemasDelEmisor = problemasDelEmisor;
const fiscal_1 = require("./fiscal");
exports.API_CFDI_EXPRESS = 'https://api.cfdi.express';
class CfdiExpressError extends Error {
    constructor(message, status, codigo = null, facturaId = null, sat = null) {
        super(message);
        this.status = status;
        this.codigo = codigo;
        this.facturaId = facturaId;
        this.sat = sat;
    }
}
exports.CfdiExpressError = CfdiExpressError;
exports.MOTIVOS_CANCELACION = {
    '01': 'Comprobante emitido con errores con relación (se sustituye por otro)',
    '02': 'Comprobante emitido con errores sin relación',
    '03': 'No se llevó a cabo la operación',
    '04': 'Operación nominativa relacionada en una factura global',
};
function rechazoSat(codigo) {
    const c = (codigo ?? '').replace(/^1(?=2\d\d$)/, '');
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
                explicacion: 'El SAT dice que ya pasó la fecha límite para cancelar esta factura global. Si la factura no es global o se emitió hace poco, puede ser un problema del SAT o del PAC: consúltalo con CFDI Express. La alternativa es una nota de crédito (CFDI de egreso).',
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
const redondear2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const centavos = (n) => Math.round(n * 100);
exports.centavos = centavos;
exports.CLAVE_PRODUCTO_SAT = '81112106';
exports.NO_IDENTIFICACION = 'POS-IADOS';
function modosDePrecio(neto, retencionIsr) {
    const d = retencionIsr ? (0, fiscal_1.desglosarConRetencion)(neto) : (0, fiscal_1.desglosarIva)(neto);
    const conIva = redondear2(d.subtotal + d.iva);
    return [
        { precio: conIva, incluyeIva: true, decimales: 6 },
        { precio: d.subtotal, incluyeIva: false, decimales: 2 },
        { precio: conIva, incluyeIva: true, decimales: 2 },
    ];
}
function cuerpoFactura(d, m) {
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
            name: d.receptor.razon_social.trim().replace(/\s+/g, ' ').toUpperCase(),
            zip: d.receptor.cp,
            regimenFiscal: d.receptor.regimen,
        },
        items: [
            {
                productCode: d.claveProducto || exports.CLAVE_PRODUCTO_SAT,
                unitCode: 'E48',
                unit: 'Unidad de servicio',
                noIdentificacion: d.noIdentificacion || exports.NO_IDENTIFICACION,
                description: d.descripcion.replace(/\|/g, '/').slice(0, 1000),
                quantity: 1,
                unitPrice: m.precio,
                ivaRate: 0.16,
                ...(d.retencionIsr ? { isrRetRate: fiscal_1.TASA_RETENCION_ISR } : {}),
            },
        ],
    };
}
function cuerpoNotaCredito(d) {
    const m = modosDePrecio(d.importe, d.retencionIsr)[0];
    return {
        merchantId: d.merchantId,
        relatedInvoiceId: d.facturaId,
        tipoRelacion: d.relacion,
        serie: d.serie,
        formaPago: d.formaPago,
        metodoPago: 'PUE',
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
                productCode: d.claveProducto || exports.CLAVE_PRODUCTO_SAT,
                unitCode: 'E48',
                unit: 'Unidad de servicio',
                noIdentificacion: d.noIdentificacion || exports.NO_IDENTIFICACION,
                description: d.descripcion.replace(/\|/g, '/').slice(0, 1000),
                quantity: 1,
                unitPrice: m.precio,
                ivaRate: 0.16,
                ...(d.retencionIsr ? { isrRetRate: fiscal_1.TASA_RETENCION_ISR } : {}),
            },
        ],
    };
}
function importeEnCfdi(cfdi, atributo, profundidad = 6) {
    if (!cfdi || typeof cfdi !== 'object' || profundidad < 0)
        return null;
    const buscado = atributo.toLowerCase();
    for (const [k, v] of Object.entries(cfdi)) {
        if (k.toLowerCase() === buscado && (typeof v === 'number' || (typeof v === 'string' && v.trim() !== ''))) {
            const n = Number(v);
            if (Number.isFinite(n))
                return n;
        }
    }
    for (const v of Object.values(cfdi)) {
        const n = importeEnCfdi(v, atributo, profundidad - 1);
        if (n !== null)
            return n;
    }
    return null;
}
function mensajeCfdiExpress(json, status) {
    const j = (json && typeof json === 'object' ? json : {});
    const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
    const detalles = Array.isArray(j.errors)
        ? j.errors.map((e) => [texto(e?.path), texto(e?.message)].filter(Boolean).join(': ')).filter(Boolean)
        : [];
    const principal = texto(j.satMessage) || texto(j.detail) || texto(j.title);
    const sat = texto(j.satCode) || texto(j.satStatus);
    const partes = [principal, ...detalles.filter((d) => !principal.includes(d)), sat ? `SAT ${sat}` : ''].filter(Boolean);
    return (partes.join(' · ') || `CFDI Express respondió ${status}`).slice(0, 500);
}
function errorDudoso(e) {
    return e instanceof CfdiExpressError && (e.status === 0 || e.status === 202 || e.status === 409 || e.status === 429 || e.status >= 500);
}
function rechazoPorCsdDelEmisor(e) {
    return e.codigo === 'sat_rejected' && /\bSAT 30[2-68]\b|\bLCO\b/.test(e.message);
}
function errorDePlataforma(e) {
    if (!(e instanceof CfdiExpressError))
        return false;
    return [401, 402, 403].includes(e.status) || ['csd_missing', 'merchant_archived', 'emisor', 'total'].includes(e.codigo ?? '') || rechazoPorCsdDelEmisor(e);
}
const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
function facturaDeApi(x) {
    if (!x || typeof x !== 'object')
        return null;
    const o = x;
    const id = texto(o.id);
    if (!id)
        return null;
    const total = texto(o.total) ? Number(o.total) : NaN;
    return {
        id,
        status: texto(o.status),
        uuid: texto(o.uuid) || null,
        serie: texto(o.serie) || null,
        folio: texto(o.folioText) || null,
        fecha: texto(o.fecha) || null,
        total: Number.isFinite(total) ? total : null,
        files: o.files && typeof o.files === 'object' ? o.files : null,
        cancelacion: cancelacionDeApi(o.cancellation),
    };
}
function cancelacionDeApi(x) {
    if (!x || typeof x !== 'object')
        return null;
    const c = x;
    return {
        motivo: texto(c.motivo) || null,
        folioSustitucion: texto(c.folioSustitucion) || null,
        status: texto(c.status),
        acuseUrl: texto(c.acuseUrl) || null,
        solicitadaEn: texto(c.requestedAt) || null,
        resueltaEn: texto(c.resolvedAt) || null,
    };
}
function quedoCancelada(f) {
    return f.status === 'cancelled' || f.cancelacion?.status === 'cancelled';
}
function facturaDeFolio(lista, serie, folio) {
    const data = lista?.data;
    if (!Array.isArray(data))
        throw new CfdiExpressError('CFDI Express devolvió un listado con forma inesperada.', 502);
    for (const x of data) {
        const f = facturaDeApi(x);
        if (!f || f.folio !== folio || (f.serie && f.serie !== serie))
            continue;
        if (f.status === 'stamped' || f.status === 'stamping')
            return f;
    }
    return null;
}
function exigirTimbrada(f) {
    if (f.status === 'stamped' && f.uuid)
        return f;
    if (f.status === 'stamping' || f.status === 'stamped') {
        throw new CfdiExpressError('La factura sigue timbrándose en CFDI Express; se confirmará en unos minutos.', 202, 'stamping', f.id);
    }
    throw new CfdiExpressError(`CFDI Express no timbró la factura (estado: ${f.status || 'desconocido'}).`, 422, f.status || null);
}
function emisorDeApi(m) {
    const c = m.csd && typeof m.csd === 'object' ? m.csd : null;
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
function problemasDelEmisor(e, modoPrueba, regimenConfigurado, ahora = new Date()) {
    const p = [];
    if (!e.activo)
        p.push('El emisor está archivado en CFDI Express: reactívalo o indica otro.');
    if (e.livemode === modoPrueba) {
        p.push(modoPrueba ? 'El emisor es de modo real pero la llave es de prueba (sk_test_).' : 'El emisor es de modo de prueba pero la llave es real (sk_live_).');
    }
    if (e.regimenFiscal && e.regimenFiscal !== regimenConfigurado) {
        p.push(`El régimen del emisor en CFDI Express es ${e.regimenFiscal} y en el sistema está ${regimenConfigurado}: deben ser el mismo.`);
    }
    if (!e.csd)
        p.push('El emisor no tiene CSD cargado en CFDI Express.');
    else {
        const vence = Date.parse(e.csd.vence);
        if (e.csd.status !== 'active' || (Number.isFinite(vence) && vence <= ahora.getTime()))
            p.push('El CSD del emisor está vencido: carga uno vigente en CFDI Express.');
        if (!e.csd.registradoPac)
            p.push('El CSD aún no está registrado con el PAC; espera unos minutos o vuelve a cargarlo en CFDI Express.');
    }
    return p;
}
class CfdiExpressCliente {
    constructor(llave, base = exports.API_CFDI_EXPRESS, espera = { veces: 6, ms: 2500 }) {
        this.llave = llave;
        this.base = base;
        this.espera = espera;
    }
    get configurado() {
        return /^sk_(test|live)_\S+$/.test(this.llave);
    }
    get modoPrueba() {
        return this.llave.startsWith('sk_test_');
    }
    async peticion(metodo, ruta, opciones = {}) {
        let r;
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
                signal: AbortSignal.timeout(35_000),
            });
        }
        catch (e) {
            throw new CfdiExpressError(`No hubo respuesta de CFDI Express (${e.name === 'TimeoutError' ? 'tiempo agotado' : 'red'}).`, 0);
        }
        const crudo = await r.text();
        let json = null;
        try {
            json = crudo ? JSON.parse(crudo) : null;
        }
        catch {
        }
        if (!r.ok) {
            const j = (json ?? {});
            const codigo = texto(j.subcode) || texto(j.code) || null;
            throw new CfdiExpressError(mensajeCfdiExpress(json, r.status), r.status, codigo, null, texto(j.satStatus) || texto(j.satCode) || null);
        }
        return json;
    }
    async previsualizar(cuerpo) {
        const j = await this.peticion('POST', '/v1/invoices/preview', { cuerpo: JSON.stringify(cuerpo) });
        const total = Number(j?.total);
        if (!Number.isFinite(total))
            throw new CfdiExpressError('La vista previa de CFDI Express no trajo el total.', 502);
        return { subtotal: Number(j?.subtotal), total, isrRetenido: importeEnCfdi(j?.cfdi, 'TotalImpuestosRetenidos') };
    }
    async emitir(cuerpo, idem) {
        let f = facturaDeApi(await this.peticion('POST', '/v1/invoices', { cuerpo, idem }));
        if (!f)
            throw new CfdiExpressError('CFDI Express no devolvió el identificador de la factura.', 502);
        for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
            await new Promise((listo) => setTimeout(listo, this.espera.ms));
            f = await this.obtener(f.id).catch(() => f);
        }
        return exigirTimbrada(f);
    }
    async notaCredito(cuerpo, idem) {
        let f = facturaDeApi(await this.peticion('POST', '/v1/credit_notes', { cuerpo, idem }));
        if (!f)
            throw new CfdiExpressError('CFDI Express no devolvió el identificador de la nota de crédito.', 502);
        for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
            await new Promise((listo) => setTimeout(listo, this.espera.ms));
            f = await this.obtener(f.id).catch(() => f);
        }
        return exigirTimbrada(f);
    }
    async obtener(id, recurso = 'invoices') {
        const f = facturaDeApi(await this.peticion('GET', `/v1/${recurso}/${encodeURIComponent(id)}`));
        if (!f)
            throw new CfdiExpressError('CFDI Express devolvió una factura con forma inesperada.', 502);
        return f;
    }
    async cancelar(id, motivo, idem, folioSustitucion, recurso = 'invoices') {
        const cuerpo = JSON.stringify(folioSustitucion ? { motivo, folioSustitucion } : { motivo });
        const f = facturaDeApi(await this.peticion('POST', `/v1/${recurso}/${encodeURIComponent(id)}/cancel`, { cuerpo, idem }));
        if (!f)
            throw new CfdiExpressError('CFDI Express no devolvió la factura al cancelar.', 502);
        return f;
    }
    async previsualizarNomina(cuerpo) {
        const j = await this.peticion('POST', '/v1/nominas/preview', { cuerpo: JSON.stringify(cuerpo) });
        const total = Number(j?.total);
        if (!Number.isFinite(total))
            throw new CfdiExpressError('La vista previa del recibo no trajo el neto.', 502);
        return {
            totalPercepciones: Number(j?.totalPercepciones ?? 0),
            totalDeducciones: Number(j?.totalDeducciones ?? 0),
            totalOtrosPagos: Number(j?.totalOtrosPagos ?? 0),
            total,
            html: typeof j?.html === 'string' ? j.html : null,
        };
    }
    async emitirNomina(cuerpo, idem) {
        let f = facturaDeApi(await this.peticion('POST', '/v1/nominas', { cuerpo, idem }));
        if (!f)
            throw new CfdiExpressError('CFDI Express no devolvió el identificador del recibo.', 502);
        for (let i = 0; f.status === 'stamping' && i < this.espera.veces; i++) {
            await new Promise((listo) => setTimeout(listo, this.espera.ms));
            f = await this.obtener(f.id, 'nominas').catch(() => f);
        }
        return exigirTimbrada(f);
    }
    async buscarNomina(merchantId, folio) {
        const q = new URLSearchParams({ merchantId, q: folio, limit: '100' });
        const lista = await this.peticion('GET', `/v1/nominas?${q.toString()}`);
        if (!Array.isArray(lista?.data))
            throw new CfdiExpressError('CFDI Express devolvió un listado con forma inesperada.', 502);
        for (const x of lista.data) {
            const f = facturaDeApi(x);
            const visible = texto(x.folio);
            if (f && (visible === folio || f.folio === folio) && (f.status === 'stamped' || f.status === 'stamping'))
                return f;
        }
        return null;
    }
    async crearEmisor(datos, idem) {
        const m = await this.peticion('POST', '/v1/merchants', { cuerpo: JSON.stringify(datos), idem });
        if (!m || !texto(m.id))
            throw new CfdiExpressError('CFDI Express no devolvió el emisor creado.', 502);
        return emisorDeApi(m);
    }
    async cargarCsd(merchantId, csd) {
        const m = await this.peticion('POST', `/v1/merchants/${encodeURIComponent(merchantId)}/csd`, { cuerpo: JSON.stringify(csd) });
        if (m && texto(m.id))
            return emisorDeApi(m);
        return this.emisor(merchantId);
    }
    async buscarPorFolio(merchantId, serie, folio, desde) {
        let despues = '';
        for (let pagina = 0; pagina < 10; pagina++) {
            const q = new URLSearchParams({ merchantId, serie, createdFrom: desde.toISOString(), limit: '100' });
            if (despues)
                q.set('starting_after', despues);
            const lista = await this.peticion('GET', `/v1/invoices?${q.toString()}`);
            const hallada = facturaDeFolio(lista, serie, folio);
            if (hallada)
                return hallada;
            const data = lista?.data ?? [];
            despues = lista?.has_more && data.length ? (facturaDeApi(data[data.length - 1])?.id ?? '') : '';
            if (!despues)
                return null;
        }
        throw new CfdiExpressError('Demasiadas facturas para confirmar por folio.', 502);
    }
    async emisores() {
        const j = await this.peticion('GET', '/v1/merchants?status=active&limit=100');
        if (!Array.isArray(j?.data))
            throw new CfdiExpressError('CFDI Express devolvió la lista de emisores con forma inesperada.', 502);
        return j.data.filter((m) => m && typeof m === 'object' && texto(m.id)).map(emisorDeApi);
    }
    async emisor(id) {
        const m = await this.peticion('GET', `/v1/merchants/${encodeURIComponent(id)}`);
        if (!m || !texto(m.id))
            throw new CfdiExpressError('CFDI Express devolvió el emisor con forma inesperada.', 502);
        return emisorDeApi(m);
    }
    async saldo() {
        const j = await this.peticion('GET', '/v1/balance');
        const centavos = Number(j?.balanceCentavos);
        if (!Number.isFinite(centavos))
            throw new CfdiExpressError('CFDI Express devolvió el saldo con forma inesperada.', 502);
        return {
            livemode: j?.livemode === true,
            saldo: centavos / 100,
            precioTimbre: Number(j?.pricePerTimbreCentavos ?? 100) / 100,
            timbres: Number(j?.timbresRemaining ?? 0),
        };
    }
    async descargar(id, formato, recurso = 'invoices') {
        const f = await this.obtener(id, recurso);
        const url = formato === 'pdf' ? f.files?.pdfUrl : f.files?.xmlUrl;
        if (f.files?.status !== 'ready' || !url)
            throw new CfdiExpressError('Los archivos de la factura aún se están generando.', 409, 'files_pending');
        let r;
        try {
            r = await fetch(new URL(url, this.base), { signal: AbortSignal.timeout(30_000) });
        }
        catch {
            throw new CfdiExpressError('No hubo respuesta al descargar la factura.', 0);
        }
        if (!r.ok)
            throw new CfdiExpressError(`La descarga de la factura respondió ${r.status}.`, r.status);
        return Buffer.from(await r.arrayBuffer());
    }
}
exports.CfdiExpressCliente = CfdiExpressCliente;
//# sourceMappingURL=cfdi-express.js.map