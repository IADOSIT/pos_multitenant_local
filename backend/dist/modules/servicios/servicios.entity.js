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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SERVICIOS_ENTITIES = exports.ClienteSaldoMovimiento = exports.ClientePaqueteConsumo = exports.ClientePaquete = exports.ClienteServicio = exports.VentaDetalleAtencion = exports.ProductoComponente = exports.ProductoServicioConfig = void 0;
const typeorm_1 = require("typeorm");
let ProductoServicioConfig = class ProductoServicioConfig {
};
exports.ProductoServicioConfig = ProductoServicioConfig;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ProductoServicioConfig.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoServicioConfig.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoServicioConfig.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoServicioConfig.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], ProductoServicioConfig.prototype, "es_servicio", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], ProductoServicioConfig.prototype, "requiere_empleado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ProductoServicioConfig.prototype, "sesiones", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ProductoServicioConfig.prototype, "vigencia_dias", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ProductoServicioConfig.prototype, "duracion_min", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], ProductoServicioConfig.prototype, "updated_at", void 0);
exports.ProductoServicioConfig = ProductoServicioConfig = __decorate([
    (0, typeorm_1.Entity)('producto_servicio_config'),
    (0, typeorm_1.Index)(['producto_id'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id'])
], ProductoServicioConfig);
let ProductoComponente = class ProductoComponente {
};
exports.ProductoComponente = ProductoComponente;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "componente_producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 3, default: 1 }),
    __metadata("design:type", Number)
], ProductoComponente.prototype, "cantidad", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ProductoComponente.prototype, "created_at", void 0);
exports.ProductoComponente = ProductoComponente = __decorate([
    (0, typeorm_1.Entity)('producto_componentes'),
    (0, typeorm_1.Index)(['producto_id', 'componente_producto_id'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id'])
], ProductoComponente);
let VentaDetalleAtencion = class VentaDetalleAtencion {
};
exports.VentaDetalleAtencion = VentaDetalleAtencion;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], VentaDetalleAtencion.prototype, "venta_detalle_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200 }),
    __metadata("design:type", String)
], VentaDetalleAtencion.prototype, "producto_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 3, default: 1 }),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "cantidad", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "importe", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], VentaDetalleAtencion.prototype, "empleado_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200 }),
    __metadata("design:type", String)
], VentaDetalleAtencion.prototype, "empleado_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], VentaDetalleAtencion.prototype, "paquete_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], VentaDetalleAtencion.prototype, "cliente_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'activa' }),
    __metadata("design:type", String)
], VentaDetalleAtencion.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], VentaDetalleAtencion.prototype, "created_at", void 0);
exports.VentaDetalleAtencion = VentaDetalleAtencion = __decorate([
    (0, typeorm_1.Entity)('venta_detalle_atencion'),
    (0, typeorm_1.Index)(['empresa_id', 'created_at']),
    (0, typeorm_1.Index)(['empleado_id', 'created_at']),
    (0, typeorm_1.Index)(['venta_id']),
    (0, typeorm_1.Index)(['cliente_id'])
], VentaDetalleAtencion);
let ClienteServicio = class ClienteServicio {
};
exports.ClienteServicio = ClienteServicio;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ClienteServicio.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteServicio.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteServicio.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 150 }),
    __metadata("design:type", String)
], ClienteServicio.prototype, "nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, nullable: true }),
    __metadata("design:type", Object)
], ClienteServicio.prototype, "telefono", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 150, nullable: true }),
    __metadata("design:type", Object)
], ClienteServicio.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", Object)
], ClienteServicio.prototype, "notas", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], ClienteServicio.prototype, "activo", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ClienteServicio.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], ClienteServicio.prototype, "updated_at", void 0);
exports.ClienteServicio = ClienteServicio = __decorate([
    (0, typeorm_1.Entity)('clientes_servicio'),
    (0, typeorm_1.Index)(['empresa_id', 'telefono'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id', 'nombre'])
], ClienteServicio);
let ClientePaquete = class ClientePaquete {
};
exports.ClientePaquete = ClientePaquete;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "cliente_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200 }),
    __metadata("design:type", String)
], ClientePaquete.prototype, "producto_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int' }),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "sesiones_total", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "sesiones_usadas", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "importe_total", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaquete.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], ClientePaquete.prototype, "vence_at", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'activo' }),
    __metadata("design:type", String)
], ClientePaquete.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ClientePaquete.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], ClientePaquete.prototype, "updated_at", void 0);
exports.ClientePaquete = ClientePaquete = __decorate([
    (0, typeorm_1.Entity)('cliente_paquetes'),
    (0, typeorm_1.Index)(['empresa_id', 'cliente_id']),
    (0, typeorm_1.Index)(['venta_id'])
], ClientePaquete);
let ClientePaqueteConsumo = class ClientePaqueteConsumo {
};
exports.ClientePaqueteConsumo = ClientePaqueteConsumo;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ClientePaqueteConsumo.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaqueteConsumo.prototype, "paquete_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaqueteConsumo.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClientePaqueteConsumo.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 1 }),
    __metadata("design:type", Number)
], ClientePaqueteConsumo.prototype, "sesiones", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ClientePaqueteConsumo.prototype, "empleado_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], ClientePaqueteConsumo.prototype, "empleado_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ClientePaqueteConsumo.prototype, "usuario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'activo' }),
    __metadata("design:type", String)
], ClientePaqueteConsumo.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ClientePaqueteConsumo.prototype, "created_at", void 0);
exports.ClientePaqueteConsumo = ClientePaqueteConsumo = __decorate([
    (0, typeorm_1.Entity)('cliente_paquete_consumos'),
    (0, typeorm_1.Index)(['paquete_id']),
    (0, typeorm_1.Index)(['venta_id'])
], ClientePaqueteConsumo);
let ClienteSaldoMovimiento = class ClienteSaldoMovimiento {
};
exports.ClienteSaldoMovimiento = ClienteSaldoMovimiento;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "cliente_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12 }),
    __metadata("design:type", String)
], ClienteSaldoMovimiento.prototype, "tipo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2 }),
    __metadata("design:type", Number)
], ClienteSaldoMovimiento.prototype, "monto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "metodo_pago", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "caja_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "usuario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "usuario_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255, nullable: true }),
    __metadata("design:type", Object)
], ClienteSaldoMovimiento.prototype, "nota", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ClienteSaldoMovimiento.prototype, "created_at", void 0);
exports.ClienteSaldoMovimiento = ClienteSaldoMovimiento = __decorate([
    (0, typeorm_1.Entity)('cliente_saldo_movimientos'),
    (0, typeorm_1.Index)(['empresa_id', 'cliente_id']),
    (0, typeorm_1.Index)(['venta_id']),
    (0, typeorm_1.Index)(['caja_id'])
], ClienteSaldoMovimiento);
exports.SERVICIOS_ENTITIES = [
    ProductoServicioConfig,
    ProductoComponente,
    VentaDetalleAtencion,
    ClienteServicio,
    ClientePaquete,
    ClientePaqueteConsumo,
    ClienteSaldoMovimiento,
];
//# sourceMappingURL=servicios.entity.js.map