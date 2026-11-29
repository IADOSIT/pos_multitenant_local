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
exports.WOOCOMMERCE_ENTITIES = exports.WoocommerceLog = exports.WoocommercePedido = exports.WoocommerceProducto = exports.WoocommerceConfig = void 0;
const typeorm_1 = require("typeorm");
let WoocommerceConfig = class WoocommerceConfig {
};
exports.WoocommerceConfig = WoocommerceConfig;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], WoocommerceConfig.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceConfig.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceConfig.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255 }),
    __metadata("design:type", String)
], WoocommerceConfig.prototype, "url", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "consumer_key_cifrada", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "consumer_secret_cifrada", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 8, nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "key_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "webhook_secret_cifrado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40 }),
    __metadata("design:type", String)
], WoocommerceConfig.prototype, "webhook_token", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "tienda_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], WoocommerceConfig.prototype, "sync_stock", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], WoocommerceConfig.prototype, "sync_precio", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], WoocommerceConfig.prototype, "importar_pedidos", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], WoocommerceConfig.prototype, "activo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'sin_probar' }),
    __metadata("design:type", String)
], WoocommerceConfig.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255, nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "ultimo_error", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "ultima_sync", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceConfig.prototype, "ultimo_pedido_at", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], WoocommerceConfig.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], WoocommerceConfig.prototype, "updated_at", void 0);
exports.WoocommerceConfig = WoocommerceConfig = __decorate([
    (0, typeorm_1.Entity)('woocommerce_config'),
    (0, typeorm_1.Index)(['empresa_id'], { unique: true }),
    (0, typeorm_1.Index)(['webhook_token'], { unique: true })
], WoocommerceConfig);
let WoocommerceProducto = class WoocommerceProducto {
};
exports.WoocommerceProducto = WoocommerceProducto;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "producto_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "woo_product_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], WoocommerceProducto.prototype, "woo_variation_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 100, nullable: true }),
    __metadata("design:type", Object)
], WoocommerceProducto.prototype, "woo_sku", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], WoocommerceProducto.prototype, "woo_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceProducto.prototype, "ultimo_stock", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, nullable: true }),
    __metadata("design:type", Object)
], WoocommerceProducto.prototype, "ultimo_precio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], WoocommerceProducto.prototype, "ultima_sync", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], WoocommerceProducto.prototype, "created_at", void 0);
exports.WoocommerceProducto = WoocommerceProducto = __decorate([
    (0, typeorm_1.Entity)('woocommerce_productos'),
    (0, typeorm_1.Index)(['empresa_id', 'producto_id'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id', 'woo_product_id', 'woo_variation_id'])
], WoocommerceProducto);
let WoocommercePedido = class WoocommercePedido {
};
exports.WoocommercePedido = WoocommercePedido;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], WoocommercePedido.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommercePedido.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommercePedido.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommercePedido.prototype, "woo_order_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 30, nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "woo_numero", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 30, nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "estado_woo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'procesando' }),
    __metadata("design:type", String)
], WoocommercePedido.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "venta_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 50, nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "folio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 12, scale: 2, default: 0 }),
    __metadata("design:type", Number)
], WoocommercePedido.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 150, nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "cliente", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255, nullable: true }),
    __metadata("design:type", Object)
], WoocommercePedido.prototype, "mensaje", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], WoocommercePedido.prototype, "created_at", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], WoocommercePedido.prototype, "updated_at", void 0);
exports.WoocommercePedido = WoocommercePedido = __decorate([
    (0, typeorm_1.Entity)('woocommerce_pedidos'),
    (0, typeorm_1.Index)(['empresa_id', 'woo_order_id'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id', 'created_at'])
], WoocommercePedido);
let WoocommerceLog = class WoocommerceLog {
};
exports.WoocommerceLog = WoocommerceLog;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], WoocommerceLog.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], WoocommerceLog.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10 }),
    __metadata("design:type", String)
], WoocommerceLog.prototype, "direccion", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 30 }),
    __metadata("design:type", String)
], WoocommerceLog.prototype, "tipo", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], WoocommerceLog.prototype, "ok", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500 }),
    __metadata("design:type", String)
], WoocommerceLog.prototype, "resumen", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], WoocommerceLog.prototype, "created_at", void 0);
exports.WoocommerceLog = WoocommerceLog = __decorate([
    (0, typeorm_1.Entity)('woocommerce_log'),
    (0, typeorm_1.Index)(['empresa_id', 'created_at'])
], WoocommerceLog);
exports.WOOCOMMERCE_ENTITIES = [WoocommerceConfig, WoocommerceProducto, WoocommercePedido, WoocommerceLog];
//# sourceMappingURL=woocommerce.entity.js.map