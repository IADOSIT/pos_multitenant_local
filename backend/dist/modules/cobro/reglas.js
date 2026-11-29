"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DIAS_AVISO_PRUEBA = exports.ZONA_COBRO = void 0;
exports.pesos = pesos;
exports.fechaLarga = fechaLarga;
exports.fechaCfdi = fechaCfdi;
exports.fechaDia = fechaDia;
exports.fechaCfdiVigente = fechaCfdiVigente;
exports.reembolsoEnPesos = reembolsoEnPesos;
exports.netoFacturable = netoFacturable;
exports.efectoReembolsoEnCfdi = efectoReembolsoEnCfdi;
exports.estadoDesdeStripe = estadoDesdeStripe;
exports.stripeOperativa = stripeOperativa;
exports.finDePruebaParaStripe = finDePruebaParaStripe;
exports.diasDeCalendario = diasDeCalendario;
exports.avisoFinPrueba = avisoFinPrueba;
exports.avisoPruebaVencida = avisoPruebaVencida;
exports.textoConsentimiento = textoConsentimiento;
exports.ZONA_COBRO = 'America/Mexico_City';
const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 });
function pesos(n) {
    return `${moneda.format(n)} MXN`;
}
function zonaValida(zona) {
    try {
        new Intl.DateTimeFormat('es-MX', { timeZone: zona });
        return zona;
    }
    catch {
        return exports.ZONA_COBRO;
    }
}
function partes(d, zona = exports.ZONA_COBRO) {
    const f = new Intl.DateTimeFormat('en-CA', {
        timeZone: zonaValida(zona), hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p = {};
    for (const x of f.formatToParts(d))
        p[x.type] = x.value;
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
const dos = (n) => String(n).padStart(2, '0');
function fechaLarga(d) {
    return new Intl.DateTimeFormat('es-MX', { timeZone: exports.ZONA_COBRO, day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}
function fechaCfdi(d = new Date()) {
    const p = partes(d);
    return `${p.y}-${dos(p.m)}-${dos(p.d)}T${dos(p.h)}:${dos(p.mi)}:${dos(p.s)}`;
}
function fechaDia(d) {
    const p = partes(d);
    return `${p.y}-${dos(p.m)}-${dos(p.d)}`;
}
function desdeLocal(y, m, d, h, mi, s, zona = exports.ZONA_COBRO) {
    const supuesto = Date.UTC(y, m - 1, d, h, mi, s);
    const p = partes(new Date(supuesto), zona);
    const desfase = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - supuesto;
    return supuesto - desfase;
}
function fechaCfdiVigente(fecha, ahora = new Date()) {
    if (!fecha)
        return false;
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(fecha);
    if (!m)
        return false;
    const t = desdeLocal(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    return Number.isFinite(t) && ahora.getTime() - t < 48 * 3600_000 && t <= ahora.getTime() + 60_000;
}
const centavos = (n) => Math.round(n * 100);
function reembolsoEnPesos(amountRefunded, monto) {
    return Math.min(Math.max(0, Math.round(amountRefunded)), centavos(monto)) / 100;
}
function netoFacturable(monto, reembolsado) {
    return Math.max(0, centavos(monto) - centavos(reembolsado)) / 100;
}
function efectoReembolsoEnCfdi(p) {
    const neto = netoFacturable(p.monto, p.reembolsado);
    if (p.cfdi_estado === 'emitida')
        return centavos(p.cfdi_total ?? p.monto) > centavos(neto) ? 'ajustar' : 'nada';
    if (p.dudoso)
        return 'nada';
    if ((p.cfdi_estado === 'pendiente' || p.cfdi_estado === 'sin_datos' || p.cfdi_estado === 'error') && neto === 0)
        return 'no_aplica';
    return 'nada';
}
function estadoDesdeStripe(status) {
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
function stripeOperativa(status) {
    return status === 'active' || status === 'trialing' || status === 'past_due';
}
function finDePruebaParaStripe(enPrueba, pruebaFin, ahora = new Date()) {
    if (!enPrueba || !pruebaFin)
        return null;
    return pruebaFin.getTime() - ahora.getTime() > 49 * 3600_000 ? pruebaFin : null;
}
exports.DIAS_AVISO_PRUEBA = 3;
function diasDeCalendario(fin, zona = exports.ZONA_COBRO, ahora = new Date()) {
    const a = partes(ahora, zona);
    const b = partes(fin, zona);
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}
function fechaConHora(d, zona = exports.ZONA_COBRO) {
    const z = zonaValida(zona);
    const dia = new Intl.DateTimeFormat('es-MX', { timeZone: z, weekday: 'long', day: 'numeric', month: 'long' }).format(d).replace(',', '');
    const p = partes(d, z);
    return `${dia} a las ${dos(p.h)}:${dos(p.mi)}`;
}
function avisoFinPrueba(app, empresa, dias, fin, ahora = new Date()) {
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
function avisoPruebaVencida(app, empresa, fin) {
    return {
        asunto: `Terminó tu prueba gratis de ${app}`,
        titulo: 'Tu prueba gratis terminó',
        parrafos: [
            `La prueba gratis de ${empresa} terminó el ${fechaConHora(fin)}. Tus datos siguen guardados.`,
            'Para seguir operando, contrata un plan en Plan y facturación. Se activa en cuanto se confirma el pago con tu tarjeta y se renueva solo hasta que lo canceles.',
        ],
    };
}
const AL_CANCELAR = 'Recibiré un aviso por correo al menos 5 días naturales antes de cada renovación y puedo cancelar en cualquier momento desde Plan y facturación, sin penalización; al cancelar no se harán más cargos y conservo el servicio hasta el fin del periodo pagado.';
const RETENCION = 'la retención de ISR de 1.25 % que la empresa entera al SAT (art. 113-J LISR)';
function textoConsentimiento(d) {
    const cada = d.periodicidad === 'anual' ? 'cada año' : 'cada mes';
    const monto = d.retencion ? `${pesos(d.monto)} (IVA incluido, menos ${RETENCION})` : `${pesos(d.monto)} (IVA incluido)`;
    const fecha = fechaLarga(d.fecha);
    const moral = d.montoPersonaMoral != null && !d.retencion
        ? ` Si pido factura a nombre de una persona moral (RFC de 12 caracteres), el cargo será de ${pesos(d.montoPersonaMoral)}: el mismo precio menos ${RETENCION}.`
        : '';
    switch (d.accion) {
        case 'cambiar_plan':
            return `Autorizo a ${d.app} a cambiar mi suscripción al plan ${d.plan}. Los límites del nuevo plan aplican desde hoy${d.subida ? '; hoy se cargará a mi tarjeta la diferencia proporcional por los días que faltan del periodo ya pagado (si estoy en prueba gratis, hoy no se cobra nada)' : ''} y, a partir de la renovación del ${fecha}, se cargarán ${monto} a mi tarjeta ${cada}, de forma automática, hasta que cancele. ${AL_CANCELAR}`;
        case 'reanudar':
            return `Autorizo a ${d.app} a reanudar la renovación automática de mi plan ${d.plan}: se cargarán ${monto} a mi tarjeta ${cada}, a partir del ${fecha}, de forma automática, hasta que cancele. ${AL_CANCELAR}`;
        default:
            return `Autorizo a ${d.app} a cargar ${monto} a mi tarjeta ${cada} por el plan ${d.plan}, de forma automática, hasta que cancele.${moral} ${d.inmediato ? `El primer cargo se hará hoy, ${fecha}.` : `El primer cargo se hará el ${fecha}, al terminar mi prueba gratis; si cancelo antes, no se me cobrará nada.`} ${AL_CANCELAR}`;
    }
}
//# sourceMappingURL=reglas.js.map