"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGIMENES = exports.RFC_GENERICOS = exports.REGIMENES_EMISOR = exports.TASA_RETENCION_ISR = void 0;
exports.desglosarIva = desglosarIva;
exports.impuestoDentroDeTolerancia = impuestoDentroDeTolerancia;
exports.ivaDentroDeTolerancia = ivaDentroDeTolerancia;
exports.aplicaRetencionIsr = aplicaRetencionIsr;
exports.netoConRetencion = netoConRetencion;
exports.desglosarConRetencion = desglosarConRetencion;
exports.motivoDatosFiscales = motivoDatosFiscales;
exports.regimenSocietario = regimenSocietario;
const redondear2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function desglosarIva(total) {
    const t = redondear2(total);
    const subtotal = redondear2(t / 1.16);
    return { subtotal, iva: redondear2(t - subtotal), total: t };
}
function impuestoDentroDeTolerancia(base, importe, tasa) {
    const inf = Math.floor((base - 0.005) * tasa * 100 + 1e-9) / 100;
    const sup = Math.ceil((base + 0.005 - 1e-12) * tasa * 100 - 1e-9) / 100;
    return importe >= inf - 1e-9 && importe <= sup + 1e-9;
}
function ivaDentroDeTolerancia(base, iva) {
    return impuestoDentroDeTolerancia(base, iva, 0.16);
}
exports.TASA_RETENCION_ISR = 0.0125;
exports.REGIMENES_EMISOR = ['626', '612', '601'];
function aplicaRetencionIsr(regimenEmisor, rfcReceptor) {
    return regimenEmisor === '626' && (rfcReceptor ?? '').trim().length === 12;
}
function netoConRetencion(precioConIva) {
    const { subtotal, total } = desglosarIva(precioConIva);
    return redondear2(total - redondear2(subtotal * exports.TASA_RETENCION_ISR));
}
const FACTOR_NETO = 1 + 0.16 - exports.TASA_RETENCION_ISR;
const VECINOS = [0, -1, 1, -2, 2, -3, 3];
const decimales = (n) => (Math.round(n * 100) % 100 === 0 ? 0 : Math.round(n * 100) % 10 === 0 ? 1 : 2);
function desglosarConRetencion(pagado) {
    const total = redondear2(pagado);
    let mejor = null;
    const estimado = Math.round(((total * 1.16) / FACTOR_NETO) * 100);
    for (const delta of VECINOS) {
        const precio = (estimado + delta) / 100;
        if (precio <= 0 || netoConRetencion(precio) !== total)
            continue;
        const { subtotal, iva } = desglosarIva(precio);
        if (!mejor || decimales(subtotal) < decimales(mejor.subtotal))
            mejor = { subtotal, iva, isr: redondear2(subtotal * exports.TASA_RETENCION_ISR), total };
    }
    if (mejor)
        return mejor;
    const centavos = Math.round((total / FACTOR_NETO) * 100);
    for (const delta of VECINOS) {
        const subtotal = (centavos + delta) / 100;
        if (subtotal <= 0)
            continue;
        const isr = redondear2(subtotal * exports.TASA_RETENCION_ISR);
        const iva = redondear2(total - subtotal + isr);
        if (ivaDentroDeTolerancia(subtotal, iva) && impuestoDentroDeTolerancia(subtotal, isr, exports.TASA_RETENCION_ISR))
            return { subtotal, iva, isr, total };
    }
    throw new Error(`No se pudo desglosar ${total} con retención de ISR.`);
}
exports.RFC_GENERICOS = ['XAXX010101000', 'XEXX010101000'];
exports.REGIMENES = [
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
function motivoDatosFiscales(rfc, regimen, razon) {
    if (exports.RFC_GENERICOS.includes(rfc))
        return 'Para facturar necesitamos tu RFC (el genérico no aplica). Si no tienes RFC, conserva el recibo de pago.';
    const r = exports.REGIMENES.find(([c]) => c === regimen);
    if (!r)
        return 'Elige un régimen fiscal de la lista.';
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
const SOCIETARIOS = [
    'S DE RL DE CV', 'SPR DE RL DE CV', 'SC DE RL DE CV', 'SAPI DE CV', 'SAB DE CV', 'SAS DE CV', 'SA DE CV',
    'SPR DE RL', 'SPR DE RI', 'SC DE RL', 'SC DE CV', 'S DE RL', 'S EN NC', 'S EN C', 'SAPI', 'SAB', 'SAS',
    'SA', 'SC', 'AC', 'IAP', 'ABP', 'SCP', 'SCL',
].sort((a, b) => b.length - a.length);
function regimenSocietario(razon) {
    const original = razon.trim().replace(/\s+/g, ' ');
    const juntas = [];
    for (const p of original.toUpperCase().replace(/[.,]/g, ' ').split(' ').filter(Boolean)) {
        const previa = juntas[juntas.length - 1];
        if (p.length === 1 && previa?.suelta)
            previa.t += p;
        else
            juntas.push({ t: p, suelta: p.length === 1 });
    }
    const texto = ' ' + juntas.map((j) => j.t).join(' ');
    const hallado = SOCIETARIOS.find((s) => texto.endsWith(' ' + s));
    if (!hallado || juntas.length <= hallado.split(' ').length)
        return null;
    const letras = hallado.replace(/ /g, '').length;
    let i = original.length;
    let vistas = 0;
    while (i > 0 && vistas < letras) {
        i--;
        if (/[A-Za-zÑñ]/.test(original[i]))
            vistas++;
    }
    return original.slice(i).replace(/^[\s,]+/, '');
}
//# sourceMappingURL=fiscal.js.map