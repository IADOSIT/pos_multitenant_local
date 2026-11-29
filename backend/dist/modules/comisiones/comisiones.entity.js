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
exports.COMISIONES_ENTITIES = exports.ComisionAjuste = exports.ComisionDetalle = exports.ComisionLiquidacion = exports.ComisionRegla = void 0;
const typeorm_1 = require("typeorm");
let ComisionRegla = class ComisionRegla {
};
exports.ComisionRegla = ComisionRegla;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ComisionRegla.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionRegla.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionRegla.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 120 }),
    __metadata("design:type", String)
], ComisionRegla.prototype, "nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], ComisionRegla.prototype, "activo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'empleado' }),
    __metadata("design:type", String)
], ComisionRegla.prototype, "beneficiario_tipo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionRegla.prototype, "beneficiario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'todo' }),
    __metadata("design:type", String)
], ComisionRegla.prototype, "aplica_a", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionRegla.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionRegla.prototype, "categoria_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'porcentaje' }),
    __metadata("design:type", String)
], ComisionRegla.prototype, "tipo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionRegla.prototype, "valor", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], ComisionRegla.prototype, "escalones", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'por_sesion' }),
    __metadata("design:type", String)
], ComisionRegla.prototype, "paquetes", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], ComisionRegla.prototype, "prioridad", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ComisionRegla.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], ComisionRegla.prototype, "updated_at", void 0);
exports.ComisionRegla = ComisionRegla = __decorate([
    (0, typeorm_1.Entity)('comision_reglas'),
    (0, typeorm_1.Index)(['empresa_id', 'activo'])
], ComisionRegla);
let ComisionLiquidacion = class ComisionLiquidacion {
};
exports.ComisionLiquidacion = ComisionLiquidacion;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 7 }),
    __metadata("design:type", String)
], ComisionLiquidacion.prototype, "periodo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12 }),
    __metadata("design:type", String)
], ComisionLiquidacion.prototype, "beneficiario_tipo", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "beneficiario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200 }),
    __metadata("design:type", String)
], ComisionLiquidacion.prototype, "beneficiario_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "movimientos", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "base_total", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "comision", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "ajustes", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionLiquidacion.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, default: 'borrador' }),
    __metadata("design:type", String)
], ComisionLiquidacion.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "calculada_at", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "cerrada_at", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "cerrada_por", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "pagada_at", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "pagada_por", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "metodo_pago", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "caja_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255, nullable: true }),
    __metadata("design:type", Object)
], ComisionLiquidacion.prototype, "nota", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ComisionLiquidacion.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], ComisionLiquidacion.prototype, "updated_at", void 0);
exports.ComisionLiquidacion = ComisionLiquidacion = __decorate([
    (0, typeorm_1.Entity)('comision_liquidaciones'),
    (0, typeorm_1.Index)(['empresa_id', 'periodo', 'beneficiario_tipo', 'beneficiario_id'], { unique: true })
], ComisionLiquidacion);
let ComisionDetalle = class ComisionDetalle {
};
exports.ComisionDetalle = ComisionDetalle;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ComisionDetalle.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionDetalle.prototype, "liquidacion_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12 }),
    __metadata("design:type", String)
], ComisionDetalle.prototype, "origen", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionDetalle.prototype, "origen_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 50, nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "folio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "fecha", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200 }),
    __metadata("design:type", String)
], ComisionDetalle.prototype, "concepto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionDetalle.prototype, "base", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "regla_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 120, nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "regla_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 30, nullable: true }),
    __metadata("design:type", Object)
], ComisionDetalle.prototype, "tasa", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], ComisionDetalle.prototype, "comision", void 0);
exports.ComisionDetalle = ComisionDetalle = __decorate([
    (0, typeorm_1.Entity)('comision_detalle'),
    (0, typeorm_1.Index)(['liquidacion_id']),
    (0, typeorm_1.Index)(['origen', 'origen_id'])
], ComisionDetalle);
let ComisionAjuste = class ComisionAjuste {
};
exports.ComisionAjuste = ComisionAjuste;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], ComisionAjuste.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], ComisionAjuste.prototype, "liquidacion_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2 }),
    __metadata("design:type", Number)
], ComisionAjuste.prototype, "monto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255 }),
    __metadata("design:type", String)
], ComisionAjuste.prototype, "motivo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], ComisionAjuste.prototype, "usuario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], ComisionAjuste.prototype, "usuario_nombre", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], ComisionAjuste.prototype, "created_at", void 0);
exports.ComisionAjuste = ComisionAjuste = __decorate([
    (0, typeorm_1.Entity)('comision_ajustes'),
    (0, typeorm_1.Index)(['liquidacion_id'])
], ComisionAjuste);
exports.COMISIONES_ENTITIES = [ComisionRegla, ComisionLiquidacion, ComisionDetalle, ComisionAjuste];
//# sourceMappingURL=comisiones.entity.js.map