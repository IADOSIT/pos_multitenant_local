"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FRECUENCIAS = void 0;
exports.hoyMx = hoyMx;
exports.frecuenciaValida = frecuenciaValida;
exports.semanaInicioValida = semanaInicioValida;
exports.periodoValido = periodoValido;
exports.periodoDe = periodoDe;
exports.rangoPeriodo = rangoPeriodo;
exports.periodoFuturo = periodoFuturo;
exports.periodoVecino = periodoVecino;
exports.etiquetaPeriodo = etiquetaPeriodo;
exports.infoPeriodo = infoPeriodo;
const common_1 = require("@nestjs/common");
exports.FRECUENCIAS = ['diario', 'semanal', 'quincenal', 'mensual'];
const TZ = 'America/Mexico_City';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const p2 = (v) => String(v).padStart(2, '0');
const yy = (y) => p2(y % 100);
function sumarDias(f, dias) {
    const t = new Date(Date.UTC(f.y, f.m - 1, f.d + dias));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const sigMes = (y, m) => (m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 });
const diaSemana = (f) => new Date(Date.UTC(f.y, f.m - 1, f.d)).getUTCDay();
const cmp = (a, b) => (a.y - b.y) || (a.m - b.m) || (a.d - b.d);
const fechaReal = (y, m, d) => {
    if (m < 1 || m > 12 || d < 1)
        return false;
    return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};
function hoyMx(ahora = new Date()) {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(ahora).split('-').map(Number);
    return { y, m, d };
}
function aSql(f) {
    const guess = Date.UTC(f.y, f.m - 1, f.d);
    const partes = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(guess));
    const v = (t) => Number(partes.find((x) => x.type === t)?.value);
    const pared = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second'));
    const d = new Date(guess - (pared - guess));
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}
function parsear(llave) {
    const s = String(llave || '');
    let r;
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
    throw new common_1.BadRequestException('Periodo no válido');
}
function llaveDe(p) {
    const { y, m, d } = p.ini;
    if (p.tipo === 'mensual')
        return `${y}-${p2(m)}`;
    if (p.tipo === 'quincenal')
        return `Q${yy(y)}${p2(m)}-${d < 16 ? 1 : 2}`;
    return `${p.tipo === 'semanal' ? 'S' : 'D'}${yy(y)}${p2(m)}${p2(d)}`;
}
function frecuenciaValida(v) {
    return exports.FRECUENCIAS.includes(v) ? v : 'mensual';
}
function semanaInicioValida(v) {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 1;
}
function periodoValido(llave) {
    const s = String(llave || '');
    if (llaveDe(parsear(s)) !== s)
        throw new common_1.BadRequestException('Periodo no válido');
    return s;
}
function periodoDe(frecuencia, semanaInicio = 1, f = hoyMx()) {
    if (frecuencia === 'mensual')
        return llaveDe({ tipo: 'mensual', ini: { ...f, d: 1 } });
    if (frecuencia === 'quincenal')
        return llaveDe({ tipo: 'quincenal', ini: { ...f, d: f.d < 16 ? 1 : 16 } });
    if (frecuencia === 'diario')
        return llaveDe({ tipo: 'diario', ini: f });
    const atras = (diaSemana(f) - semanaInicio + 7) % 7;
    return llaveDe({ tipo: 'semanal', ini: sumarDias(f, -atras) });
}
function rangoPeriodo(llave) {
    const p = parsear(llave);
    return [aSql(p.ini), aSql(p.fin)];
}
function periodoFuturo(llave) {
    return cmp(parsear(llave).ini, hoyMx()) > 0;
}
function periodoVecino(llave, paso) {
    const p = parsear(llave);
    if (p.tipo === 'mensual') {
        const { y, m } = p.ini;
        return paso === 1 ? llaveDe({ tipo: 'mensual', ini: sigMes(y, m) })
            : llaveDe({ tipo: 'mensual', ini: m === 1 ? { y: y - 1, m: 12, d: 1 } : { y, m: m - 1, d: 1 } });
    }
    if (p.tipo === 'quincenal') {
        if (paso === 1)
            return llaveDe({ tipo: 'quincenal', ini: p.fin });
        return llaveDe({ tipo: 'quincenal', ini: p.ini.d === 16 ? { ...p.ini, d: 1 } : { ...sumarDias(p.ini, -1), d: 16 } });
    }
    return llaveDe({ tipo: p.tipo, ini: sumarDias(p.ini, paso * (p.tipo === 'semanal' ? 7 : 1)) });
}
function etiquetaPeriodo(llave) {
    const p = parsear(llave);
    const { y, m, d } = p.ini;
    if (p.tipo === 'mensual')
        return `${MESES[m - 1]} de ${y}`;
    if (p.tipo === 'quincenal')
        return `${d === 1 ? '1.ª' : '2.ª'} quincena de ${MESES[m - 1]} de ${y}`;
    if (p.tipo === 'diario')
        return `${d} de ${MESES[m - 1]} de ${y}`;
    const u = sumarDias(p.fin, -1);
    if (u.m === m)
        return `semana del ${d} al ${u.d} de ${MES_CORTO[m - 1]} de ${y}`;
    return `semana del ${d} de ${MES_CORTO[m - 1]}${u.y !== y ? ` de ${y}` : ''} al ${u.d} de ${MES_CORTO[u.m - 1]} de ${u.y}`;
}
function infoPeriodo(llave) {
    const siguiente = periodoVecino(llave, 1);
    return {
        periodo: llave,
        tipo: parsear(llave).tipo,
        etiqueta: etiquetaPeriodo(llave),
        anterior: periodoVecino(llave, -1),
        siguiente: periodoFuturo(siguiente) ? null : siguiente,
    };
}
//# sourceMappingURL=comisiones.periodos.js.map