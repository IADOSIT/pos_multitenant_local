"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ComisionesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const banderas_util_1 = require("../../common/utils/banderas.util");
const comisiones_calculo_1 = require("./comisiones.calculo");
const comisiones_periodos_1 = require("./comisiones.periodos");
const n = (v) => Number(v ?? 0) || 0;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const ROLES_GESTION = ['superadmin', 'admin', 'manager'];
const METODOS_PAGO = ['efectivo', 'tarjeta', 'transferencia'];
function configPago(cfg) {
    return {
        frecuencia: (0, comisiones_periodos_1.frecuenciaValida)(cfg?.comisiones_frecuencia),
        semana_inicio: (0, comisiones_periodos_1.semanaInicioValida)(cfg?.comisiones_semana_inicio),
    };
}
function periodoActual(cfg) {
    const c = configPago(cfg);
    return (0, comisiones_periodos_1.periodoDe)(c.frecuencia, c.semana_inicio);
}
let ComisionesService = class ComisionesService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger('Comisiones');
    }
    exigir(scope) {
        return (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'comisiones_enabled');
    }
    async obtenerConfig(scope) {
        const cfg = await this.exigir(scope);
        return { ...configPago(cfg), ...(0, comisiones_periodos_1.infoPeriodo)(periodoActual(cfg)) };
    }
    async guardarConfig(data, scope) {
        if (!['superadmin', 'admin'].includes(scope?.rol))
            throw new common_1.ForbiddenException('Solo el administrador cambia cada cuánto se paga');
        const cfg = await this.exigir(scope);
        if (data?.frecuencia !== undefined && !comisiones_periodos_1.FRECUENCIAS.includes(data.frecuencia)) {
            throw new common_1.BadRequestException('Elige diario, semanal, quincenal o mensual');
        }
        const actual = configPago(cfg);
        const frecuencia = data?.frecuencia ?? actual.frecuencia;
        const semana_inicio = data?.semana_inicio !== undefined ? (0, comisiones_periodos_1.semanaInicioValida)(data.semana_inicio) : actual.semana_inicio;
        await this.db.query(`UPDATE empresas SET config_especial = JSON_SET(COALESCE(config_especial, JSON_OBJECT()),
         '$.comisiones_frecuencia', ?, '$.comisiones_semana_inicio', ?) WHERE id = ?`, [frecuencia, semana_inicio, scope.empresa_id]);
        this.logger.log(`Empresa ${scope.empresa_id}: comisiones ${frecuencia} (semana desde ${semana_inicio}) por ${scope.nombre || 'Sistema'}`);
        return this.obtenerConfig(scope);
    }
    aRegla(f) {
        return {
            id: Number(f.id),
            nombre: f.nombre,
            beneficiario_tipo: f.beneficiario_tipo,
            beneficiario_id: f.beneficiario_id != null ? Number(f.beneficiario_id) : null,
            aplica_a: f.aplica_a,
            producto_id: f.producto_id != null ? Number(f.producto_id) : null,
            categoria_id: f.categoria_id != null ? Number(f.categoria_id) : null,
            tipo: f.tipo,
            valor: n(f.valor),
            escalones: (0, comisiones_calculo_1.parseEscalones)(f.escalones),
            paquetes: f.paquetes || 'por_sesion',
            prioridad: Number(f.prioridad || 0),
        };
    }
    async listarReglas(scope) {
        await this.exigir(scope);
        const filas = await this.db.query(`SELECT r.*, p.nombre AS producto_nombre, c.nombre AS categoria_nombre,
              CASE r.beneficiario_tipo
                WHEN 'empleado' THEN (SELECT CONCAT_WS(' ', e.nombre, e.apellido) FROM empleados e WHERE e.id = r.beneficiario_id)
                ELSE (SELECT x.nombre FROM repartidores x WHERE x.id = r.beneficiario_id)
              END AS beneficiario_nombre
         FROM comision_reglas r
         LEFT JOIN productos p ON p.id = r.producto_id
         LEFT JOIN categorias c ON c.id = r.categoria_id
        WHERE r.empresa_id = ?
        ORDER BY r.activo DESC, r.beneficiario_tipo, r.prioridad DESC, r.id`, [scope.empresa_id]);
        return filas.map((f) => ({
            ...this.aRegla(f),
            activo: !!f.activo,
            producto_nombre: f.producto_nombre || null,
            categoria_nombre: f.categoria_nombre || null,
            beneficiario_nombre: f.beneficiario_nombre || null,
        }));
    }
    async normalizarRegla(data, scope) {
        const nombre = String(data?.nombre || '').trim().slice(0, 120);
        const beneficiario_tipo = data?.beneficiario_tipo === 'repartidor' ? 'repartidor' : 'empleado';
        const beneficiario_id = Number(data?.beneficiario_id) || null;
        let aplica_a = ['todo', 'producto', 'categoria'].includes(data?.aplica_a) ? data.aplica_a : 'todo';
        if (beneficiario_tipo === 'repartidor')
            aplica_a = 'todo';
        const producto_id = aplica_a === 'producto' ? Number(data?.producto_id) || null : null;
        const categoria_id = aplica_a === 'categoria' ? Number(data?.categoria_id) || null : null;
        const tipo = data?.tipo === 'fijo' ? 'fijo' : 'porcentaje';
        const valor = r2(n(data?.valor));
        const paquetes = data?.paquetes === 'por_venta' ? 'por_venta' : 'por_sesion';
        const prioridad = Math.max(-100, Math.min(100, Math.floor(n(data?.prioridad))));
        if (valor < 0)
            throw new common_1.BadRequestException('El valor no puede ser negativo');
        if (tipo === 'porcentaje' && valor > 100)
            throw new common_1.BadRequestException('El porcentaje va de 0 a 100');
        if (aplica_a === 'producto' && !producto_id)
            throw new common_1.BadRequestException('Elige el producto o servicio');
        if (aplica_a === 'categoria' && !categoria_id)
            throw new common_1.BadRequestException('Elige la categoría');
        const crudos = Array.isArray(data?.escalones) ? data.escalones : [];
        if (crudos.length > 10)
            throw new common_1.BadRequestException('Máximo 10 escalones');
        const escalones = (0, comisiones_calculo_1.parseEscalones)(crudos);
        if (escalones.length !== crudos.length)
            throw new common_1.BadRequestException('Cada escalón necesita "desde" mayor a 0 y un valor');
        for (let i = 1; i < escalones.length; i++) {
            if (escalones[i].desde === escalones[i - 1].desde)
                throw new common_1.BadRequestException('Dos escalones no pueden empezar en la misma cifra');
        }
        if (tipo === 'porcentaje' && escalones.some((e) => e.valor > 100)) {
            throw new common_1.BadRequestException('El porcentaje de un escalón va de 0 a 100');
        }
        if (producto_id) {
            const [p] = await this.db.query('SELECT id FROM productos WHERE id = ? AND empresa_id = ?', [producto_id, scope.empresa_id]);
            if (!p)
                throw new common_1.BadRequestException('El producto no es de esta empresa');
        }
        if (categoria_id) {
            const [c] = await this.db.query('SELECT id FROM categorias WHERE id = ? AND empresa_id = ?', [categoria_id, scope.empresa_id]);
            if (!c)
                throw new common_1.BadRequestException('La categoría no es de esta empresa');
        }
        if (beneficiario_id) {
            const tabla = beneficiario_tipo === 'empleado' ? 'empleados' : 'repartidores';
            const [b] = await this.db.query(`SELECT id FROM ${tabla} WHERE id = ? AND empresa_id = ?`, [beneficiario_id, scope.empresa_id]);
            if (!b)
                throw new common_1.BadRequestException('La persona elegida no es de esta empresa');
        }
        return {
            nombre: nombre || (tipo === 'fijo' ? `$${valor} por ${beneficiario_tipo === 'repartidor' ? 'entrega' : 'servicio'}` : `${valor} %`),
            activo: data?.activo !== false,
            beneficiario_tipo, beneficiario_id, aplica_a, producto_id, categoria_id,
            tipo, valor, escalones, paquetes, prioridad,
        };
    }
    async crearRegla(data, scope) {
        await this.exigir(scope);
        const r = await this.normalizarRegla(data, scope);
        await this.db.query(`INSERT INTO comision_reglas
        (tenant_id, empresa_id, nombre, activo, beneficiario_tipo, beneficiario_id, aplica_a, producto_id,
         categoria_id, tipo, valor, escalones, paquetes, prioridad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [scope.tenant_id, scope.empresa_id, r.nombre, r.activo ? 1 : 0, r.beneficiario_tipo, r.beneficiario_id,
            r.aplica_a, r.producto_id, r.categoria_id, r.tipo, r.valor,
            r.escalones.length ? JSON.stringify(r.escalones) : null, r.paquetes, r.prioridad]);
        return this.listarReglas(scope);
    }
    async actualizarRegla(id, data, scope) {
        await this.exigir(scope);
        const [actual] = await this.db.query('SELECT id FROM comision_reglas WHERE id = ? AND empresa_id = ?', [id, scope.empresa_id]);
        if (!actual)
            throw new common_1.NotFoundException('La regla no existe');
        const r = await this.normalizarRegla(data, scope);
        await this.db.query(`UPDATE comision_reglas SET nombre = ?, activo = ?, beneficiario_tipo = ?, beneficiario_id = ?, aplica_a = ?,
         producto_id = ?, categoria_id = ?, tipo = ?, valor = ?, escalones = ?, paquetes = ?, prioridad = ?
       WHERE id = ?`, [r.nombre, r.activo ? 1 : 0, r.beneficiario_tipo, r.beneficiario_id, r.aplica_a, r.producto_id,
            r.categoria_id, r.tipo, r.valor, r.escalones.length ? JSON.stringify(r.escalones) : null,
            r.paquetes, r.prioridad, id]);
        return this.listarReglas(scope);
    }
    async eliminarRegla(id, scope) {
        await this.exigir(scope);
        await this.db.query('DELETE FROM comision_reglas WHERE id = ? AND empresa_id = ?', [id, scope.empresa_id]);
        return this.listarReglas(scope);
    }
    async movimientos(scope, periodo, filtro) {
        const [ini, fin] = (0, comisiones_periodos_1.rangoPeriodo)(periodo);
        const out = [];
        if (!filtro || filtro.tipo === 'empleado') {
            const params = [scope.empresa_id, ini, fin];
            let extra = '';
            if (filtro) {
                extra = ' AND a.empleado_id = ?';
                params.push(filtro.id);
            }
            const filas = await this.db.query(`SELECT a.id, a.empleado_id, a.empleado_nombre, a.venta_id, a.tienda_id, v.folio, a.created_at,
                a.producto_nombre, a.producto_id, p.categoria_id, a.cantidad, a.importe, a.paquete_id,
                cp.importe_total, cp.sesiones_total, cp.venta_id AS paquete_venta_id
           FROM venta_detalle_atencion a
           JOIN ventas v ON v.id = a.venta_id AND v.estado = 'completada'
           LEFT JOIN productos p ON p.id = a.producto_id
           LEFT JOIN cliente_paquetes cp ON cp.id = a.paquete_id
          WHERE a.empresa_id = ? AND a.estado = 'activa' AND a.created_at >= ? AND a.created_at < ?${extra}`, params);
            for (const f of filas) {
                const sesiones = Number(f.sesiones_total || 0);
                out.push({
                    origen: 'atencion',
                    origen_id: Number(f.id),
                    beneficiario_tipo: 'empleado',
                    beneficiario_id: Number(f.empleado_id),
                    beneficiario_nombre: f.empleado_nombre,
                    venta_id: Number(f.venta_id),
                    tienda_id: Number(f.tienda_id),
                    folio: f.folio,
                    fecha: f.created_at,
                    concepto: f.producto_nombre,
                    producto_id: f.producto_id != null ? Number(f.producto_id) : null,
                    categoria_id: f.categoria_id != null ? Number(f.categoria_id) : null,
                    cantidad: n(f.cantidad) || 1,
                    importe: n(f.importe),
                    paquete_id: f.paquete_id ? Number(f.paquete_id) : null,
                    valor_sesion: f.paquete_id && sesiones > 0 ? n(f.importe_total) / sesiones : null,
                    es_venta_paquete: !!f.paquete_id && Number(f.paquete_venta_id) === Number(f.venta_id),
                });
            }
        }
        if (!filtro || filtro.tipo === 'repartidor') {
            try {
                const params = [scope.empresa_id, ini, fin];
                let extra = '';
                if (filtro) {
                    extra = ' AND ra.repartidor_id = ?';
                    params.push(filtro.id);
                }
                const filas = await this.db.query(`SELECT ra.id, ra.repartidor_id, ra.repartidor_nombre, ra.venta_id, ra.tienda_id, ra.folio,
                  ra.created_at, ra.total
             FROM repartidor_asignaciones ra
             JOIN ventas v ON v.id = ra.venta_id AND v.estado <> 'cancelada'
            WHERE ra.empresa_id = ? AND ra.estado IN ('pendiente', 'liquidada')
              AND ra.created_at >= ? AND ra.created_at < ?${extra}`, params);
                for (const f of filas) {
                    out.push({
                        origen: 'entrega',
                        origen_id: Number(f.id),
                        beneficiario_tipo: 'repartidor',
                        beneficiario_id: Number(f.repartidor_id),
                        beneficiario_nombre: f.repartidor_nombre,
                        venta_id: Number(f.venta_id),
                        tienda_id: Number(f.tienda_id),
                        folio: f.folio,
                        fecha: f.created_at,
                        concepto: `Entrega ${f.folio}`,
                        producto_id: null,
                        categoria_id: null,
                        cantidad: 1,
                        importe: n(f.total),
                        paquete_id: null,
                        valor_sesion: null,
                        es_venta_paquete: false,
                    });
                }
            }
            catch (e) {
                this.logger.warn(`No se pudieron leer las entregas de repartidores: ${e?.message}`);
            }
        }
        return out;
    }
    async reglasActivas(scope) {
        const filas = await this.db.query('SELECT * FROM comision_reglas WHERE empresa_id = ? AND activo = 1', [scope.empresa_id]);
        return filas.map((f) => this.aRegla(f));
    }
    async yaLiquidados(scope, periodo) {
        const [ini, fin] = (0, comisiones_periodos_1.rangoPeriodo)(periodo);
        const filas = await this.db.query(`SELECT d.origen, d.origen_id FROM comision_detalle d
         JOIN comision_liquidaciones l ON l.id = d.liquidacion_id
        WHERE l.empresa_id = ? AND l.periodo <> ? AND l.estado IN ('cerrada', 'pagada')
          AND d.fecha >= ? AND d.fecha < ?`, [scope.empresa_id, periodo, ini, fin]);
        return new Set(filas.map((f) => `${f.origen}:${f.origen_id}`));
    }
    async calcular(periodoIn, scope) {
        await this.exigir(scope);
        const periodo = (0, comisiones_periodos_1.periodoValido)(periodoIn);
        if ((0, comisiones_periodos_1.periodoFuturo)(periodo))
            throw new common_1.BadRequestException('Ese periodo todavía no empieza');
        const reglas = await this.reglasActivas(scope);
        const pagados = await this.yaLiquidados(scope, periodo);
        const movs = (await this.movimientos(scope, periodo)).filter((m) => !pagados.has(`${m.origen}:${m.origen_id}`));
        const resultados = (0, comisiones_calculo_1.calcularComisiones)(reglas, movs)
            .filter((p) => p.detalle.some((d) => d.regla_id));
        const usuario = String(scope.nombre || 'Sistema').slice(0, 100);
        const existentes = await this.db.query('SELECT id, beneficiario_tipo, beneficiario_id, estado FROM comision_liquidaciones WHERE empresa_id = ? AND periodo = ?', [scope.empresa_id, periodo]);
        const porClave = new Map(existentes.map((e) => [`${e.beneficiario_tipo}:${e.beneficiario_id}`, e]));
        const vistos = new Set();
        for (const p of resultados) {
            const clave = `${p.beneficiario_tipo}:${p.beneficiario_id}`;
            vistos.add(clave);
            const ex = porClave.get(clave);
            if (ex && ex.estado !== 'borrador')
                continue;
            await this.db.transaction(async (m) => {
                let id = ex?.id;
                if (!id) {
                    const res = await m.query(`INSERT INTO comision_liquidaciones
              (tenant_id, empresa_id, periodo, beneficiario_tipo, beneficiario_id, beneficiario_nombre, estado)
             VALUES (?, ?, ?, ?, ?, ?, 'borrador')`, [scope.tenant_id, scope.empresa_id, periodo, p.beneficiario_tipo, p.beneficiario_id,
                        String(p.beneficiario_nombre || '').slice(0, 200)]);
                    id = res.insertId;
                }
                else {
                    await m.query('SELECT id FROM comision_liquidaciones WHERE id = ? FOR UPDATE', [id]);
                    await m.query('DELETE FROM comision_detalle WHERE liquidacion_id = ?', [id]);
                }
                for (const d of p.detalle) {
                    await m.query(`INSERT INTO comision_detalle
              (liquidacion_id, origen, origen_id, venta_id, tienda_id, folio, fecha, concepto, base, regla_id, regla_nombre, tasa, comision)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, d.origen, d.origen_id, d.venta_id, d.tienda_id, d.folio, d.fecha,
                        String(d.concepto || '').slice(0, 200), d.base, d.regla_id, d.regla_nombre, d.tasa, d.comision]);
                }
                const [aj] = await m.query('SELECT COALESCE(SUM(monto), 0) AS total FROM comision_ajustes WHERE liquidacion_id = ?', [id]);
                const ajustes = r2(n(aj?.total));
                await m.query(`UPDATE comision_liquidaciones SET beneficiario_nombre = ?, movimientos = ?, base_total = ?, comision = ?,
             ajustes = ?, total = ?, calculada_at = NOW() WHERE id = ?`, [String(p.beneficiario_nombre || '').slice(0, 200), p.movimientos, p.base_total, p.comision,
                    ajustes, r2(p.comision + ajustes), id]);
            });
        }
        for (const ex of existentes) {
            const clave = `${ex.beneficiario_tipo}:${ex.beneficiario_id}`;
            if (vistos.has(clave) || ex.estado !== 'borrador')
                continue;
            await this.db.transaction(async (m) => {
                await m.query('DELETE FROM comision_detalle WHERE liquidacion_id = ?', [ex.id]);
                const [aj] = await m.query('SELECT COUNT(*) AS c, COALESCE(SUM(monto), 0) AS total FROM comision_ajustes WHERE liquidacion_id = ?', [ex.id]);
                if (Number(aj?.c || 0) === 0) {
                    await m.query('DELETE FROM comision_liquidaciones WHERE id = ?', [ex.id]);
                }
                else {
                    await m.query(`UPDATE comision_liquidaciones SET movimientos = 0, base_total = 0, comision = 0, ajustes = ?, total = ?,
               calculada_at = NOW() WHERE id = ?`, [r2(n(aj.total)), r2(n(aj.total)), ex.id]);
                }
            });
        }
        this.logger.log(`Comisiones ${periodo} de la empresa ${scope.empresa_id} calculadas por ${usuario}`);
        return this.listar(periodo, scope);
    }
    async listar(periodoIn, scope) {
        const cfg = await this.exigir(scope);
        const periodo = (0, comisiones_periodos_1.periodoValido)(periodoIn || periodoActual(cfg));
        const filas = await this.db.query(`SELECT * FROM comision_liquidaciones WHERE empresa_id = ? AND periodo = ?
        ORDER BY beneficiario_tipo, total DESC`, [scope.empresa_id, periodo]);
        const liquidaciones = filas.map((f) => this.aLiquidacion(f));
        return {
            ...(0, comisiones_periodos_1.infoPeriodo)(periodo),
            ...configPago(cfg),
            liquidaciones,
            totales: {
                comision: r2(liquidaciones.reduce((s, l) => s + l.comision, 0)),
                ajustes: r2(liquidaciones.reduce((s, l) => s + l.ajustes, 0)),
                total: r2(liquidaciones.reduce((s, l) => s + l.total, 0)),
                pagado: r2(liquidaciones.filter((l) => l.estado === 'pagada').reduce((s, l) => s + l.total, 0)),
            },
        };
    }
    aLiquidacion(f) {
        return {
            id: Number(f.id), periodo: f.periodo, periodo_etiqueta: (0, comisiones_periodos_1.etiquetaPeriodo)(f.periodo),
            beneficiario_tipo: f.beneficiario_tipo, beneficiario_id: Number(f.beneficiario_id),
            beneficiario_nombre: f.beneficiario_nombre, movimientos: Number(f.movimientos || 0),
            base_total: r2(n(f.base_total)), comision: r2(n(f.comision)), ajustes: r2(n(f.ajustes)), total: r2(n(f.total)),
            estado: f.estado, calculada_at: f.calculada_at, cerrada_at: f.cerrada_at, cerrada_por: f.cerrada_por,
            pagada_at: f.pagada_at, pagada_por: f.pagada_por, metodo_pago: f.metodo_pago, nota: f.nota,
        };
    }
    async liquidacionDeEmpresa(id, scope) {
        const [l] = await this.db.query('SELECT * FROM comision_liquidaciones WHERE id = ? AND empresa_id = ?', [id, scope.empresa_id]);
        if (!l)
            throw new common_1.NotFoundException('La liquidación no existe');
        return l;
    }
    async detalle(id, scope) {
        await this.exigir(scope);
        const l = await this.liquidacionDeEmpresa(id, scope);
        const detalle = await this.db.query('SELECT * FROM comision_detalle WHERE liquidacion_id = ? ORDER BY fecha, id', [id]);
        const ajustes = await this.db.query('SELECT * FROM comision_ajustes WHERE liquidacion_id = ? ORDER BY created_at, id', [id]);
        return {
            liquidacion: this.aLiquidacion(l),
            detalle: detalle.map((d) => ({
                ...d, id: Number(d.id), base: r2(n(d.base)), comision: r2(n(d.comision)),
                venta_id: d.venta_id ? Number(d.venta_id) : null, regla_id: d.regla_id ? Number(d.regla_id) : null,
            })),
            ajustes: ajustes.map((a) => ({ ...a, id: Number(a.id), monto: r2(n(a.monto)) })),
        };
    }
    async agregarAjuste(id, data, scope) {
        await this.exigir(scope);
        const l = await this.liquidacionDeEmpresa(id, scope);
        if (l.estado !== 'borrador')
            throw new common_1.BadRequestException('Solo se ajusta una liquidación en borrador; reábrela primero');
        const monto = r2(n(data?.monto));
        if (!monto || Math.abs(monto) > 1000000)
            throw new common_1.BadRequestException('Escribe el monto (positivo es bono, negativo descuento)');
        const motivo = String(data?.motivo || '').trim().slice(0, 255);
        if (motivo.length < 3)
            throw new common_1.BadRequestException('Escribe el motivo del ajuste');
        await this.db.transaction(async (m) => {
            await m.query('INSERT INTO comision_ajustes (liquidacion_id, monto, motivo, usuario_id, usuario_nombre) VALUES (?, ?, ?, ?, ?)', [id, monto, motivo, scope.id || scope.sub || null, String(scope.nombre || 'Sistema').slice(0, 100)]);
            await m.query('UPDATE comision_liquidaciones SET ajustes = ajustes + ?, total = total + ? WHERE id = ?', [monto, monto, id]);
        });
        return this.detalle(id, scope);
    }
    async cerrar(id, scope) {
        await this.exigir(scope);
        const l = await this.liquidacionDeEmpresa(id, scope);
        if (l.estado !== 'borrador')
            throw new common_1.BadRequestException('Esta liquidación ya está cerrada');
        const [dup] = await this.db.query(`SELECT COUNT(*) AS c FROM comision_detalle d
         JOIN comision_detalle o ON o.origen = d.origen AND o.origen_id = d.origen_id AND o.liquidacion_id <> d.liquidacion_id
         JOIN comision_liquidaciones lo ON lo.id = o.liquidacion_id AND lo.estado IN ('cerrada', 'pagada')
        WHERE d.liquidacion_id = ?`, [id]);
        if (Number(dup?.c || 0) > 0) {
            throw new common_1.BadRequestException(`${dup.c} movimiento(s) ya están en otra cuenta cerrada o pagada; vuelve a calcular este periodo`);
        }
        await this.db.query(`UPDATE comision_liquidaciones SET estado = 'cerrada', cerrada_at = NOW(), cerrada_por = ? WHERE id = ? AND estado = 'borrador'`, [String(scope.nombre || 'Sistema').slice(0, 100), id]);
        return this.detalle(id, scope);
    }
    async reabrir(id, scope) {
        if (!['superadmin', 'admin'].includes(scope?.rol))
            throw new common_1.ForbiddenException('Solo el administrador puede reabrir una liquidación');
        await this.exigir(scope);
        const l = await this.liquidacionDeEmpresa(id, scope);
        if (l.estado !== 'cerrada')
            throw new common_1.BadRequestException(l.estado === 'pagada' ? 'Una liquidación pagada no se reabre' : 'Ya está en borrador');
        await this.db.query(`UPDATE comision_liquidaciones SET estado = 'borrador', cerrada_at = NULL, cerrada_por = NULL WHERE id = ?`, [id]);
        return this.detalle(id, scope);
    }
    async pagar(id, data, scope) {
        await this.exigir(scope);
        const l = await this.liquidacionDeEmpresa(id, scope);
        if (l.estado !== 'cerrada')
            throw new common_1.BadRequestException('Primero cierra la liquidación');
        const metodo = String(data?.metodo_pago || 'efectivo');
        if (!METODOS_PAGO.includes(metodo))
            throw new common_1.BadRequestException('Forma de pago no válida');
        const nota = String(data?.nota || '').trim().slice(0, 255) || null;
        const desdeCaja = data?.desde_caja === true && metodo === 'efectivo';
        const usuario = String(scope.nombre || 'Sistema').slice(0, 100);
        await this.db.transaction(async (m) => {
            const [bloq] = await m.query('SELECT estado FROM comision_liquidaciones WHERE id = ? FOR UPDATE', [id]);
            if (bloq?.estado !== 'cerrada')
                throw new common_1.BadRequestException('La liquidación cambió; vuelve a abrirla');
            let cajaId = null;
            if (desdeCaja && n(l.total) > 0) {
                const [caja] = await m.query(`SELECT id FROM cajas WHERE tienda_id = ? AND estado = 'abierta' ORDER BY id DESC LIMIT 1 FOR UPDATE`, [scope.tienda_id]);
                if (!caja)
                    throw new common_1.BadRequestException('Abre la caja para pagar desde el cajón');
                cajaId = caja.id;
                await m.query(`INSERT INTO movimientos_caja (caja_id, usuario_id, tipo, monto, concepto, notas) VALUES (?, ?, 'salida', ?, ?, ?)`, [caja.id, scope.id || scope.sub || 0, r2(n(l.total)),
                    `Comisión ${(0, comisiones_periodos_1.etiquetaPeriodo)(l.periodo)} de ${l.beneficiario_nombre}`.slice(0, 200), nota]);
                await m.query('UPDATE cajas SET total_salidas = total_salidas + ? WHERE id = ?', [r2(n(l.total)), caja.id]);
            }
            await m.query(`UPDATE comision_liquidaciones SET estado = 'pagada', pagada_at = NOW(), pagada_por = ?, metodo_pago = ?,
           caja_id = ?, nota = ? WHERE id = ?`, [usuario, metodo, cajaId, nota, id]);
        });
        return this.detalle(id, scope);
    }
    async simular(data, scope) {
        const cfg = await this.exigir(scope);
        const periodo = (0, comisiones_periodos_1.periodoValido)(data?.periodo || periodoActual(cfg));
        const r = await this.normalizarRegla(data?.regla || {}, scope);
        const regla = { id: -1, ...r, nombre: r.nombre };
        const movs = (await this.movimientos(scope, periodo)).filter((m) => m.beneficiario_tipo === regla.beneficiario_tipo);
        const res = (0, comisiones_calculo_1.calcularComisiones)([regla], movs).filter((p) => p.detalle.some((d) => d.regla_id));
        return {
            ...(0, comisiones_periodos_1.infoPeriodo)(periodo),
            personas: res.map((p) => ({
                beneficiario_tipo: p.beneficiario_tipo,
                beneficiario_id: p.beneficiario_id,
                beneficiario_nombre: p.beneficiario_nombre,
                movimientos: p.detalle.filter((d) => d.regla_id).length,
                base: r2(p.detalle.filter((d) => d.regla_id).reduce((s, d) => s + d.base, 0)),
                comision: p.comision,
                tasa_aplicada: p.por_regla[0]?.valor_aplicado ?? regla.valor,
            })),
            total: r2(res.reduce((s, p) => s + p.comision, 0)),
        };
    }
    async avance(tipo, id, scope) {
        const cfg = await this.exigir(scope);
        if (!ROLES_GESTION.includes(scope?.rol) && !(0, banderas_util_1.banderaActiva)(cfg, 'comisiones_avance_visible')) {
            throw new common_1.ForbiddenException('El avance de comisiones no está visible para el personal');
        }
        const beneficiario_tipo = tipo === 'repartidor' ? 'repartidor' : 'empleado';
        const tabla = beneficiario_tipo === 'empleado' ? 'empleados' : 'repartidores';
        const [persona] = await this.db.query(beneficiario_tipo === 'empleado'
            ? `SELECT id, CONCAT_WS(' ', nombre, apellido) AS nombre FROM ${tabla} WHERE id = ? AND empresa_id = ?`
            : `SELECT id, nombre FROM ${tabla} WHERE id = ? AND empresa_id = ?`, [id, scope.empresa_id]);
        if (!persona)
            throw new common_1.NotFoundException('La persona no es de esta empresa');
        const periodo = periodoActual(cfg);
        const reglas = await this.reglasActivas(scope);
        const [res] = (0, comisiones_calculo_1.calcularComisiones)(reglas, await this.movimientos(scope, periodo, { tipo: beneficiario_tipo, id }));
        return {
            periodo,
            etiqueta: (0, comisiones_periodos_1.etiquetaPeriodo)(periodo),
            beneficiario_tipo,
            beneficiario_id: id,
            nombre: persona.nombre,
            movimientos: res?.movimientos || 0,
            base: res?.base_total || 0,
            comision: res?.comision || 0,
            por_regla: res?.por_regla || [],
        };
    }
};
exports.ComisionesService = ComisionesService;
exports.ComisionesService = ComisionesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], ComisionesService);
//# sourceMappingURL=comisiones.service.js.map