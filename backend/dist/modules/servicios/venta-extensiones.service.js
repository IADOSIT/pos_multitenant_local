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
exports.VentaExtensionesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const banderas_util_1 = require("../../common/utils/banderas.util");
const stock_util_1 = require("../../common/utils/stock.util");
const eventos_stock_util_1 = require("../../common/utils/eventos-stock.util");
const n = (v) => Number(v ?? 0) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
let VentaExtensionesService = class VentaExtensionesService {
    constructor(dataSource) {
        this.dataSource = dataSource;
        this.logger = new common_1.Logger('VentaExtensiones');
    }
    async contexto(scope) {
        if (!scope?.empresa_id)
            return null;
        const cfg = await (0, banderas_util_1.configEspecialEmpresa)(this.dataSource, scope.empresa_id);
        const ctx = {
            servicios: (0, banderas_util_1.banderaActiva)(cfg, 'servicios_enabled'),
            kits: (0, banderas_util_1.banderaActiva)(cfg, 'kits_enabled'),
            sesiones: (0, banderas_util_1.banderaActiva)(cfg, 'sesiones_enabled'),
            saldos: (0, banderas_util_1.banderaActiva)(cfg, 'saldos_clientes_enabled'),
            woocommerce: (0, banderas_util_1.banderaActiva)(cfg, 'woocommerce_enabled'),
            inventario_compartido: cfg.inventario_compartido === true,
        };
        if (!ctx.servicios && !ctx.kits && !ctx.sesiones && !ctx.saldos && !ctx.woocommerce)
            return null;
        return ctx;
    }
    async configsServicio(db, productoIds) {
        const mapa = new Map();
        if (!productoIds.length)
            return mapa;
        const filas = await db.query(`SELECT * FROM producto_servicio_config WHERE producto_id IN (${productoIds.map(() => '?').join(',')})`, productoIds);
        for (const f of filas)
            mapa.set(Number(f.producto_id), f);
        return mapa;
    }
    async componentesDe(db, productoIds, tenant_id) {
        const mapa = new Map();
        if (!productoIds.length)
            return mapa;
        const filas = await db.query(`SELECT producto_id, componente_producto_id, cantidad FROM producto_componentes
        WHERE tenant_id = ? AND producto_id IN (${productoIds.map(() => '?').join(',')})`, [tenant_id, ...productoIds]);
        for (const f of filas) {
            const k = Number(f.producto_id);
            if (!mapa.has(k))
                mapa.set(k, []);
            mapa.get(k).push({ producto_id: Number(f.componente_producto_id), cantidad: n(f.cantidad) });
        }
        return mapa;
    }
    componentesAplicables(ctx, productoId, configs, comps) {
        const lista = comps.get(productoId) || [];
        if (!lista.length)
            return [];
        const esServicio = !!configs.get(productoId)?.es_servicio;
        if (esServicio ? ctx.servicios : ctx.kits)
            return lista;
        return [];
    }
    async saldoCliente(db, cliente_id, empresa_id) {
        const [row] = await db.query('SELECT COALESCE(SUM(monto), 0) AS saldo FROM cliente_saldo_movimientos WHERE cliente_id = ? AND empresa_id = ?', [cliente_id, empresa_id]);
        return r2(n(row?.saldo));
    }
    idsProductos(items) {
        return Array.from(new Set((items || []).map((i) => Number(i?.producto_id)).filter((x) => x > 0)));
    }
    async validarAntes(ctx, data, scope, esOffline) {
        if (esOffline)
            return;
        const items = data?.items || [];
        const ids = this.idsProductos(items);
        const configs = (ctx.servicios || ctx.kits) ? await this.configsServicio(this.dataSource, ids) : new Map();
        const comps = (ctx.servicios || ctx.kits) ? await this.componentesDe(this.dataSource, ids, scope.tenant_id) : new Map();
        const clienteId = Number(data?.cliente_id) || null;
        if (clienteId) {
            const [cli] = await this.dataSource.query('SELECT id FROM clientes_servicio WHERE id = ? AND empresa_id = ?', [clienteId, scope.empresa_id]);
            if (!cli)
                throw new common_1.BadRequestException('El cliente elegido no es de esta empresa');
        }
        if (ctx.servicios) {
            const empleados = Array.from(new Set(items.map((i) => Number(i?.empleado_id)).filter((x) => x > 0)));
            if (empleados.length) {
                const filas = await this.dataSource.query(`SELECT id FROM empleados WHERE empresa_id = ? AND activo = 1 AND id IN (${empleados.map(() => '?').join(',')})`, [scope.empresa_id, ...empleados]);
                if (filas.length !== empleados.length) {
                    throw new common_1.BadRequestException('Una de las personas elegidas ya no está activa en Empleados; elígela de nuevo');
                }
            }
            for (const it of items) {
                const cfg = configs.get(Number(it?.producto_id));
                if (cfg?.es_servicio && cfg?.requiere_empleado && !(Number(it?.empleado_id) > 0)) {
                    throw new common_1.BadRequestException(`Elige quién atendió "${it?.nombre || 'el servicio'}"`);
                }
            }
        }
        if (ctx.sesiones) {
            for (const it of items) {
                const cfg = configs.get(Number(it?.producto_id));
                if (!it?.paquete_id && n(cfg?.sesiones) > 1 && !clienteId) {
                    throw new common_1.BadRequestException(`"${it?.nombre}" es un paquete de sesiones: elige al cliente antes de cobrar`);
                }
                if (it?.paquete_id) {
                    const [p] = await this.dataSource.query('SELECT * FROM cliente_paquetes WHERE id = ? AND empresa_id = ?', [Number(it.paquete_id), scope.empresa_id]);
                    if (!p)
                        throw new common_1.BadRequestException('El paquete de sesiones no existe');
                    if (p.estado !== 'activo')
                        throw new common_1.BadRequestException(`El paquete de ${p.producto_nombre} ya no está activo`);
                    if (p.vence_at && new Date(p.vence_at).getTime() < Date.now()) {
                        throw new common_1.BadRequestException(`El paquete de ${p.producto_nombre} venció`);
                    }
                    if (n(p.sesiones_total) - n(p.sesiones_usadas) < n(it.cantidad || 1)) {
                        throw new common_1.BadRequestException(`Al paquete de ${p.producto_nombre} ya no le quedan sesiones`);
                    }
                    if (clienteId && Number(p.cliente_id) !== clienteId) {
                        throw new common_1.BadRequestException('Ese paquete es de otro cliente');
                    }
                }
            }
        }
        else if (items.some((i) => i?.paquete_id)) {
            throw new common_1.BadRequestException('Los paquetes de sesiones no están activados para esta empresa');
        }
        if (ctx.kits || ctx.servicios) {
            const requerido = new Map();
            for (const it of items) {
                const tiendaId = Number(it?.apartado_tienda_id) || scope.tienda_id;
                for (const c of this.componentesAplicables(ctx, Number(it?.producto_id), configs, comps)) {
                    const k = `${tiendaId}:${c.producto_id}`;
                    requerido.set(k, (requerido.get(k) || 0) + c.cantidad * n(it.cantidad || 1));
                }
            }
            for (const [k, cantidad] of requerido) {
                const [tienda_id, producto_id] = k.split(':').map(Number);
                const s = await (0, stock_util_1.stockDisponible)(this.dataSource, {
                    tenant_id: scope.tenant_id, tienda_id, producto_id,
                    inventario_compartido: ctx.inventario_compartido,
                });
                if (s?.controla_stock && s.stock < cantidad) {
                    throw new common_1.BadRequestException(`No alcanza "${s.nombre}" (componente): hay ${s.stock}, se necesitan ${r2(cantidad)}`);
                }
            }
        }
        const montoSaldo = r2(n(data?.saldo_cliente?.monto));
        if (montoSaldo > 0) {
            if (!ctx.saldos)
                throw new common_1.BadRequestException('El pago con saldo no está activado para esta empresa');
            if (!clienteId)
                throw new common_1.BadRequestException('Elige al cliente para pagar con su saldo');
            const saldo = await this.saldoCliente(this.dataSource, clienteId, scope.empresa_id);
            if (saldo < montoSaldo) {
                throw new common_1.BadRequestException(`El saldo del cliente es $${saldo.toFixed(2)}; no alcanza para $${montoSaldo.toFixed(2)}`);
            }
            if (montoSaldo > r2(n(data?.total)) + 0.009) {
                throw new common_1.BadRequestException('El pago con saldo no puede ser mayor al total');
            }
        }
    }
    async aplicarDespues(ctx, saved, data, scope, folio) {
        const items = data?.items || [];
        const detalles = saved?.detalles || [];
        const ids = this.idsProductos(items);
        let configs = new Map();
        let comps = new Map();
        try {
            configs = await this.configsServicio(this.dataSource, ids);
            comps = await this.componentesDe(this.dataSource, ids, scope.tenant_id);
        }
        catch (e) {
            this.logger.error(`Venta ${folio}: no se pudo leer la configuración de servicios: ${e?.message}`);
        }
        const clienteId = Number(data?.cliente_id) || null;
        const usuario_id = scope.id || scope.sub || null;
        const usuario_nombre = scope.nombre || 'Sistema';
        const tocados = new Set();
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const productoId = Number(it?.producto_id);
            if (!productoId)
                continue;
            const det = detalles[i];
            const cantidad = n(it.cantidad || 1);
            const cfg = configs.get(productoId);
            const empleadoId = Number(it?.empleado_id) || null;
            try {
                await this.dataSource.transaction(async (m) => {
                    let paqueteId = null;
                    if (ctx.sesiones && it?.paquete_id) {
                        const [p] = await m.query('SELECT * FROM cliente_paquetes WHERE id = ? AND empresa_id = ? FOR UPDATE', [Number(it.paquete_id), scope.empresa_id]);
                        if (p) {
                            paqueteId = p.id;
                            const usadas = n(p.sesiones_usadas) + cantidad;
                            if (usadas > n(p.sesiones_total)) {
                                this.logger.warn(`Venta ${folio}: el paquete ${p.id} ya no tenía sesiones (se registró igual)`);
                            }
                            await m.query(`UPDATE cliente_paquetes SET sesiones_usadas = ?, estado = ? WHERE id = ?`, [usadas, usadas >= n(p.sesiones_total) ? 'terminado' : 'activo', p.id]);
                            await m.query(`INSERT INTO cliente_paquete_consumos (paquete_id, venta_id, tienda_id, sesiones, empleado_id, empleado_nombre, usuario_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`, [p.id, saved.id, scope.tienda_id, cantidad, empleadoId, it?.empleado_nombre || null, usuario_id]);
                        }
                    }
                    if (ctx.sesiones && !it?.paquete_id && n(cfg?.sesiones) > 1) {
                        if (!clienteId) {
                            this.logger.warn(`Venta ${folio}: paquete "${it?.nombre}" vendido sin cliente; no se creó el paquete`);
                        }
                        else {
                            const total = n(cfg.sesiones) * cantidad;
                            const usadasHoy = empleadoId ? Math.min(cantidad, total) : 0;
                            const vence = n(cfg.vigencia_dias) > 0 ? new Date(Date.now() + n(cfg.vigencia_dias) * 86400000) : null;
                            const importeTotal = det?.subtotal != null ? n(det.subtotal) : cantidad * n(it?.precio) - n(it?.descuento);
                            const res = await m.query(`INSERT INTO cliente_paquetes
                  (tenant_id, empresa_id, tienda_id, cliente_id, producto_id, producto_nombre,
                   sesiones_total, sesiones_usadas, importe_total, venta_id, vence_at, estado)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, productoId,
                                String(it?.nombre || det?.producto_nombre || '').slice(0, 200),
                                total, usadasHoy, r2(importeTotal), saved.id, vence, usadasHoy >= total ? 'terminado' : 'activo']);
                            paqueteId = res?.insertId || null;
                            if (paqueteId && usadasHoy > 0) {
                                await m.query(`INSERT INTO cliente_paquete_consumos (paquete_id, venta_id, tienda_id, sesiones, empleado_id, empleado_nombre, usuario_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?)`, [paqueteId, saved.id, scope.tienda_id, usadasHoy, empleadoId, it?.empleado_nombre || null, usuario_id]);
                            }
                        }
                    }
                    if (ctx.servicios && empleadoId) {
                        let nombre = String(it?.empleado_nombre || '').trim();
                        if (!nombre) {
                            const [e] = await m.query('SELECT nombre, apellido FROM empleados WHERE id = ?', [empleadoId]);
                            nombre = [e?.nombre, e?.apellido].filter(Boolean).join(' ') || `Empleado ${empleadoId}`;
                        }
                        const importe = det?.subtotal != null ? n(det.subtotal) : cantidad * n(it?.precio) - n(it?.descuento);
                        await m.query(`INSERT INTO venta_detalle_atencion
                (tenant_id, empresa_id, tienda_id, venta_id, venta_detalle_id, producto_id, producto_nombre,
                 cantidad, importe, empleado_id, empleado_nombre, paquete_id, cliente_id, estado)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'activa')`, [scope.tenant_id, scope.empresa_id, scope.tienda_id, saved.id, det?.id ?? null, productoId,
                            String(it?.nombre || det?.producto_nombre || '').slice(0, 200), cantidad, r2(importe),
                            empleadoId, nombre.slice(0, 200), paqueteId, clienteId]);
                    }
                    for (const c of this.componentesAplicables(ctx, productoId, configs, comps)) {
                        await (0, stock_util_1.moverStock)(m, {
                            tenant_id: scope.tenant_id, empresa_id: scope.empresa_id,
                            tienda_id: Number(it?.apartado_tienda_id) || scope.tienda_id,
                            producto_id: c.producto_id, cantidad: -(c.cantidad * cantidad),
                            concepto: `Componente de ${it?.nombre || 'kit'} · Venta ${folio}`,
                            usuario_id, usuario_nombre, inventario_compartido: ctx.inventario_compartido,
                        });
                        tocados.add(c.producto_id);
                    }
                });
            }
            catch (e) {
                this.logger.error(`Venta ${folio}: error aplicando servicios/kits del producto ${productoId}: ${e?.message}`, e?.stack);
            }
            tocados.add(productoId);
        }
        const montoSaldo = r2(n(data?.saldo_cliente?.monto));
        if (ctx.saldos && montoSaldo > 0 && clienteId) {
            try {
                await this.dataSource.transaction(async (m) => {
                    await m.query('SELECT id FROM clientes_servicio WHERE id = ? FOR UPDATE', [clienteId]);
                    const saldo = await this.saldoCliente(m, clienteId, scope.empresa_id);
                    if (saldo < montoSaldo) {
                        this.logger.warn(`Venta ${folio}: saldo ${saldo} menor al pago con saldo ${montoSaldo} (se registró igual)`);
                    }
                    await m.query(`INSERT INTO cliente_saldo_movimientos
              (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
             VALUES (?, ?, ?, ?, 'cargo', ?, 'saldo', ?, ?, ?, ?, ?)`, [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, -montoSaldo, saved.id,
                        saved.caja_id ?? null, usuario_id, String(usuario_nombre).slice(0, 100), `Pago de la venta ${folio}`]);
                });
            }
            catch (e) {
                this.logger.error(`Venta ${folio}: error registrando el pago con saldo: ${e?.message}`, e?.stack);
            }
        }
        if (ctx.woocommerce && tocados.size) {
            (0, eventos_stock_util_1.emitirCambioStock)({ empresa_id: scope.empresa_id, tienda_id: scope.tienda_id, producto_ids: Array.from(tocados) });
        }
    }
    async alCancelar(venta, scope) {
        if (!venta?.id)
            return;
        try {
            await this.dataSource.transaction(async (m) => {
                await m.query(`UPDATE venta_detalle_atencion SET estado = 'cancelada' WHERE venta_id = ?`, [venta.id]);
                const consumos = await m.query(`SELECT * FROM cliente_paquete_consumos WHERE venta_id = ? AND estado = 'activo' FOR UPDATE`, [venta.id]);
                for (const c of consumos) {
                    const [p] = await m.query('SELECT * FROM cliente_paquetes WHERE id = ? FOR UPDATE', [c.paquete_id]);
                    await m.query(`UPDATE cliente_paquete_consumos SET estado = 'cancelado' WHERE id = ?`, [c.id]);
                    if (p && Number(p.venta_id) !== Number(venta.id)) {
                        const usadas = Math.max(0, n(p.sesiones_usadas) - n(c.sesiones || 1));
                        await m.query(`UPDATE cliente_paquetes SET sesiones_usadas = ?, estado = IF(estado = 'cancelado', 'cancelado', 'activo') WHERE id = ?`, [usadas, p.id]);
                    }
                }
                await m.query(`UPDATE cliente_paquetes SET estado = 'cancelado' WHERE venta_id = ?`, [venta.id]);
                const [cargo] = await m.query(`SELECT COALESCE(SUM(monto), 0) AS total, MAX(cliente_id) AS cliente_id
             FROM cliente_saldo_movimientos WHERE venta_id = ? AND tipo IN ('cargo', 'devolucion')`, [venta.id]);
                const pendiente = r2(-n(cargo?.total));
                if (pendiente > 0 && cargo?.cliente_id) {
                    await m.query(`INSERT INTO cliente_saldo_movimientos
              (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
             VALUES (?, ?, ?, ?, 'devolucion', ?, 'saldo', ?, ?, ?, ?, ?)`, [venta.tenant_id, venta.empresa_id, venta.tienda_id, cargo.cliente_id, pendiente, venta.id,
                        venta.caja_id ?? null, scope?.id || scope?.sub || null, String(scope?.nombre || 'Sistema').slice(0, 100),
                        `Venta ${venta.folio} cancelada`]);
                }
            });
        }
        catch (e) {
            this.logger.error(`Cancelación de venta ${venta.id}: error revirtiendo servicios/saldos: ${e?.message}`, e?.stack);
        }
    }
};
exports.VentaExtensionesService = VentaExtensionesService;
exports.VentaExtensionesService = VentaExtensionesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource])
], VentaExtensionesService);
//# sourceMappingURL=venta-extensiones.service.js.map