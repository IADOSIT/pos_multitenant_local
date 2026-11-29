"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseEscalones = parseEscalones;
exports.reglaPara = reglaPara;
exports.textoTasa = textoTasa;
exports.calcularComisiones = calcularComisiones;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
function parseEscalones(v) {
    let arr = v;
    if (typeof v === 'string') {
        try {
            arr = JSON.parse(v);
        }
        catch {
            arr = [];
        }
    }
    if (!Array.isArray(arr))
        return [];
    return arr
        .map((e) => ({ desde: Number(e?.desde), valor: Number(e?.valor) }))
        .filter((e) => e.desde > 0 && e.valor >= 0 && Number.isFinite(e.desde) && Number.isFinite(e.valor))
        .sort((a, b) => a.desde - b.desde);
}
function especificidad(r) {
    return (r.beneficiario_id ? 10 : 0) + (r.aplica_a === 'producto' ? 2 : r.aplica_a === 'categoria' ? 1 : 0);
}
function aplica(r, m) {
    if (r.beneficiario_tipo !== m.beneficiario_tipo)
        return false;
    if (r.beneficiario_id && Number(r.beneficiario_id) !== Number(m.beneficiario_id))
        return false;
    if (r.aplica_a === 'producto')
        return !!r.producto_id && Number(r.producto_id) === Number(m.producto_id);
    if (r.aplica_a === 'categoria')
        return !!r.categoria_id && Number(r.categoria_id) === Number(m.categoria_id);
    return true;
}
function reglaPara(reglas, m) {
    let mejor = null;
    for (const r of reglas) {
        if (!aplica(r, m))
            continue;
        if (!mejor ||
            r.prioridad > mejor.prioridad ||
            (r.prioridad === mejor.prioridad && especificidad(r) > especificidad(mejor)) ||
            (r.prioridad === mejor.prioridad && especificidad(r) === especificidad(mejor) && r.id < mejor.id)) {
            mejor = r;
        }
    }
    return mejor;
}
function baseDe(r, m) {
    if (m.paquete_id) {
        if (r.paquetes === 'por_venta') {
            return m.es_venta_paquete ? { pesos: m.importe, piezas: m.cantidad } : { pesos: 0, piezas: 0 };
        }
        return { pesos: (m.valor_sesion || 0) * m.cantidad, piezas: m.cantidad };
    }
    return { pesos: m.importe, piezas: m.cantidad };
}
function textoTasa(tipo, valor) {
    return tipo === 'fijo' ? `$${r2(valor)} c/u` : `${r2(valor)} %`;
}
function calcularComisiones(reglas, movimientos) {
    const personas = new Map();
    const asignados = [];
    for (const m of movimientos) {
        const r = reglaPara(reglas, m);
        const b = r ? baseDe(r, m) : { pesos: m.importe, piezas: m.cantidad };
        asignados.push({ m, r, ...b });
    }
    const acumulado = new Map();
    for (const a of asignados) {
        if (!a.r)
            continue;
        const k = `${a.m.beneficiario_tipo}:${a.m.beneficiario_id}:${a.r.id}`;
        acumulado.set(k, (acumulado.get(k) || 0) + (a.r.tipo === 'fijo' ? a.piezas : a.pesos));
    }
    const valorAplicado = (r, acum) => {
        let v = Number(r.valor) || 0;
        for (const e of r.escalones)
            if (acum >= e.desde)
                v = e.valor;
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
        const p = personas.get(kp);
        let comision = 0;
        let tasa = null;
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
    for (const p of personas.values()) {
        const porRegla = new Map();
        for (const d of p.detalle) {
            if (!d.regla_id)
                continue;
            const r = reglas.find((x) => x.id === d.regla_id);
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
            const pr = porRegla.get(r.id);
            pr.comision = r2(pr.comision + d.comision);
        }
        p.por_regla = Array.from(porRegla.values()).sort((a, b) => b.comision - a.comision);
    }
    return Array.from(personas.values()).sort((a, b) => b.comision - a.comision);
}
//# sourceMappingURL=comisiones.calculo.js.map