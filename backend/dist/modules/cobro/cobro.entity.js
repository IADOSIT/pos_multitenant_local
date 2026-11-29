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
exports.ENTIDADES_COBRO = exports.CobroFolio = exports.CobroStripeEvento = exports.CobroPago = exports.CobroConsentimiento = exports.CobroEmpresa = exports.CobroSuscripcion = exports.CobroDatosFiscales = exports.CobroPlan = exports.CobroConfig = void 0;
const typeorm_1 = require("typeorm");
const decimal = {
    to: (v) => v,
    from: (v) => (v === null || v === undefined ? null : Number(v)),
};
let CobroConfig = class CobroConfig {
};
exports.CobroConfig = CobroConfig;
__decorate([
    (0, typeorm_1.PrimaryColumn)({ type: 'int' }),
    __metadata("design:type", Number)
], CobroConfig.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroConfig.prototype, "activo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "stripe_llave", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "stripe_llave_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "stripe_webhook", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "stripe_webhook_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "cfdi_llave", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "cfdi_llave_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "cfdi_merchant_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, default: 'POS' }),
    __metadata("design:type", String)
], CobroConfig.prototype, "cfdi_serie", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 3, default: '626' }),
    __metadata("design:type", String)
], CobroConfig.prototype, "regimen_emisor", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroConfig.prototype, "facturacion_activa", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 64, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_sid", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_token", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_token_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_from", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 64, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_servicio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 64, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "twilio_plantilla_cuenta", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroConfig.prototype, "whatsapp_activo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "resend_llave", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "resend_llave_final", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "correo_remitente", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "app_url", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, default: 'POS-iaDoS' }),
    __metadata("design:type", String)
], CobroConfig.prototype, "app_nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], CobroConfig.prototype, "actualizado_por", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], CobroConfig.prototype, "actualizado_en", void 0);
exports.CobroConfig = CobroConfig = __decorate([
    (0, typeorm_1.Entity)('cobro_config')
], CobroConfig);
let CobroPlan = class CobroPlan {
};
exports.CobroPlan = CobroPlan;
__decorate([
    (0, typeorm_1.PrimaryColumn)({ type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], CobroPlan.prototype, "clave", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80 }),
    __metadata("design:type", String)
], CobroPlan.prototype, "nombre", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 300, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "descripcion", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }),
    __metadata("design:type", Number)
], CobroPlan.prototype, "precio_mensual", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }),
    __metadata("design:type", Number)
], CobroPlan.prototype, "precio_anual", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'basico' }),
    __metadata("design:type", String)
], CobroPlan.prototype, "licencia_plan", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 1 }),
    __metadata("design:type", Number)
], CobroPlan.prototype, "max_tiendas", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 3 }),
    __metadata("design:type", Number)
], CobroPlan.prototype, "max_usuarios", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: true }),
    __metadata("design:type", Boolean)
], CobroPlan.prototype, "activo", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], CobroPlan.prototype, "orden", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "stripe_producto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "stripe_precio_mensual", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "stripe_precio_anual", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "stripe_precio_mensual_pm", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPlan.prototype, "stripe_precio_anual_pm", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], CobroPlan.prototype, "actualizado_en", void 0);
exports.CobroPlan = CobroPlan = __decorate([
    (0, typeorm_1.Entity)('cobro_planes')
], CobroPlan);
let CobroDatosFiscales = class CobroDatosFiscales {
};
exports.CobroDatosFiscales = CobroDatosFiscales;
__decorate([
    (0, typeorm_1.PrimaryColumn)({ type: 'int' }),
    __metadata("design:type", Number)
], CobroDatosFiscales.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 13 }),
    __metadata("design:type", String)
], CobroDatosFiscales.prototype, "rfc", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 300 }),
    __metadata("design:type", String)
], CobroDatosFiscales.prototype, "razon_social", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 3 }),
    __metadata("design:type", String)
], CobroDatosFiscales.prototype, "regimen", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 5 }),
    __metadata("design:type", String)
], CobroDatosFiscales.prototype, "cp", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 4, default: 'G03' }),
    __metadata("design:type", String)
], CobroDatosFiscales.prototype, "uso_cfdi", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 200, nullable: true }),
    __metadata("design:type", Object)
], CobroDatosFiscales.prototype, "correo", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], CobroDatosFiscales.prototype, "actualizado_en", void 0);
exports.CobroDatosFiscales = CobroDatosFiscales = __decorate([
    (0, typeorm_1.Entity)('cobro_datos_fiscales')
], CobroDatosFiscales);
let CobroSuscripcion = class CobroSuscripcion {
};
exports.CobroSuscripcion = CobroSuscripcion;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], CobroSuscripcion.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], CobroSuscripcion.prototype, "tenant_id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], CobroSuscripcion.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], CobroSuscripcion.prototype, "plan", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, default: 'mensual' }),
    __metadata("design:type", String)
], CobroSuscripcion.prototype, "periodicidad", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimal }),
    __metadata("design:type", Number)
], CobroSuscripcion.prototype, "monto", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroSuscripcion.prototype, "retencion_isr", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'pendiente' }),
    __metadata("design:type", String)
], CobroSuscripcion.prototype, "estado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "stripe_cliente", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "stripe_suscripcion", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 120, nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "stripe_checkout", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "periodo_fin", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroSuscripcion.prototype, "cancelar_al_fin", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "cancelada_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 60, nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "tarjeta", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "consentimiento_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroSuscripcion.prototype, "aviso_renovacion_para", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], CobroSuscripcion.prototype, "creada_en", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], CobroSuscripcion.prototype, "actualizada_en", void 0);
exports.CobroSuscripcion = CobroSuscripcion = __decorate([
    (0, typeorm_1.Entity)('cobro_suscripciones'),
    (0, typeorm_1.Index)(['empresa_id'], { unique: true }),
    (0, typeorm_1.Index)(['stripe_suscripcion'])
], CobroSuscripcion);
let CobroEmpresa = class CobroEmpresa {
};
exports.CobroEmpresa = CobroEmpresa;
__decorate([
    (0, typeorm_1.PrimaryColumn)({ type: 'int' }),
    __metadata("design:type", Number)
], CobroEmpresa.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroEmpresa.prototype, "whatsapp_avisos", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, nullable: true }),
    __metadata("design:type", Object)
], CobroEmpresa.prototype, "aviso_prueba_para", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, nullable: true }),
    __metadata("design:type", Object)
], CobroEmpresa.prototype, "aviso_vencida_para", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], CobroEmpresa.prototype, "actualizado_en", void 0);
exports.CobroEmpresa = CobroEmpresa = __decorate([
    (0, typeorm_1.Entity)('cobro_empresas')
], CobroEmpresa);
let CobroConsentimiento = class CobroConsentimiento {
};
exports.CobroConsentimiento = CobroConsentimiento;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], CobroConsentimiento.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], CobroConsentimiento.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], CobroConsentimiento.prototype, "usuario_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], CobroConsentimiento.prototype, "accion", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], CobroConsentimiento.prototype, "plan", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10 }),
    __metadata("design:type", String)
], CobroConsentimiento.prototype, "periodicidad", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }),
    __metadata("design:type", Number)
], CobroConsentimiento.prototype, "monto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text' }),
    __metadata("design:type", String)
], CobroConsentimiento.prototype, "texto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 60, nullable: true }),
    __metadata("design:type", Object)
], CobroConsentimiento.prototype, "ip", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 300, nullable: true }),
    __metadata("design:type", Object)
], CobroConsentimiento.prototype, "agente", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], CobroConsentimiento.prototype, "creado_en", void 0);
exports.CobroConsentimiento = CobroConsentimiento = __decorate([
    (0, typeorm_1.Entity)('cobro_consentimientos'),
    (0, typeorm_1.Index)(['empresa_id'])
], CobroConsentimiento);
let CobroPago = class CobroPago {
};
exports.CobroPago = CobroPago;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], CobroPago.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], CobroPago.prototype, "empresa_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80 }),
    __metadata("design:type", String)
], CobroPago.prototype, "stripe_factura", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 1000 }),
    __metadata("design:type", String)
], CobroPago.prototype, "concepto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20 }),
    __metadata("design:type", String)
], CobroPago.prototype, "plan", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10 }),
    __metadata("design:type", String)
], CobroPago.prototype, "periodicidad", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }),
    __metadata("design:type", Number)
], CobroPago.prototype, "monto", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "periodo_inicio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "periodo_fin", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime' }),
    __metadata("design:type", Date)
], CobroPago.prototype, "pagado_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 2, default: '04' }),
    __metadata("design:type", String)
], CobroPago.prototype, "forma_pago", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "recibo_url", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimal }),
    __metadata("design:type", Number)
], CobroPago.prototype, "reembolsado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "reembolsado_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'sin_datos' }),
    __metadata("design:type", String)
], CobroPago.prototype, "cfdi_estado", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_error", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], CobroPago.prototype, "cfdi_intentos", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 40, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_uuid", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_serie", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_folio", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 19, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_fecha", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimal }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_total", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimal }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_retencion_isr", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_dudoso_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 120, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_idem", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_solicitud", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_emitida_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ default: false }),
    __metadata("design:type", Boolean)
], CobroPago.prototype, "cfdi_por_cancelar", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_bloqueo_hasta", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_cancelacion", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], CobroPago.prototype, "cfdi_cancelacion_intento", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_cancelada_en", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", Object)
], CobroPago.prototype, "cfdi_nota", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], CobroPago.prototype, "creado_en", void 0);
exports.CobroPago = CobroPago = __decorate([
    (0, typeorm_1.Entity)('cobro_pagos'),
    (0, typeorm_1.Index)(['stripe_factura'], { unique: true }),
    (0, typeorm_1.Index)(['empresa_id'])
], CobroPago);
let CobroStripeEvento = class CobroStripeEvento {
};
exports.CobroStripeEvento = CobroStripeEvento;
__decorate([
    (0, typeorm_1.PrimaryColumn)({ type: 'varchar', length: 80 }),
    __metadata("design:type", String)
], CobroStripeEvento.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 80 }),
    __metadata("design:type", String)
], CobroStripeEvento.prototype, "tipo", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], CobroStripeEvento.prototype, "recibido_en", void 0);
exports.CobroStripeEvento = CobroStripeEvento = __decorate([
    (0, typeorm_1.Entity)('cobro_stripe_eventos')
], CobroStripeEvento);
let CobroFolio = class CobroFolio {
};
exports.CobroFolio = CobroFolio;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], CobroFolio.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", Number)
], CobroFolio.prototype, "pago_id", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], CobroFolio.prototype, "creado_en", void 0);
exports.CobroFolio = CobroFolio = __decorate([
    (0, typeorm_1.Entity)('cobro_folios')
], CobroFolio);
exports.ENTIDADES_COBRO = [
    CobroConfig,
    CobroPlan,
    CobroDatosFiscales,
    CobroSuscripcion,
    CobroEmpresa,
    CobroConsentimiento,
    CobroPago,
    CobroStripeEvento,
    CobroFolio,
];
//# sourceMappingURL=cobro.entity.js.map