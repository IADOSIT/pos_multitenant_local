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
exports.CobroWebhookController = exports.CobroController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const tenant_decorator_1 = require("../../common/decorators/tenant.decorator");
const cobro_service_1 = require("./cobro.service");
const ipDe = (req) => String(req?.headers?.['x-forwarded-for'] || req?.ip || '').split(',')[0].trim() || null;
const agenteDe = (req) => (req?.headers?.['user-agent'] ? String(req.headers['user-agent']) : null);
const usuarioDe = (req) => {
    const id = Number(req?.user?.id || req?.user?.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
};
const conUsuario = (scope, req) => ({ ...scope, id: usuarioDe(req) });
let CobroController = class CobroController {
    constructor(service) {
        this.service = service;
    }
    estado(scope) {
        return this.service.estado(scope);
    }
    consentimiento(scope, q) {
        return this.service.consentimiento(scope, q);
    }
    suscribir(scope, dto, req) {
        return this.service.suscribir(conUsuario(scope, req), dto, ipDe(req), agenteDe(req));
    }
    confirmar(scope, sesion) {
        return this.service.confirmar(scope, sesion);
    }
    cancelar(scope) {
        return this.service.cancelar(scope);
    }
    reanudar(scope, req) {
        return this.service.reanudar(conUsuario(scope, req), ipDe(req), agenteDe(req));
    }
    cambiarPlan(scope, dto, req) {
        return this.service.cambiarPlan(conUsuario(scope, req), dto, ipDe(req), agenteDe(req));
    }
    portal(scope) {
        return this.service.portal(scope);
    }
    preferencias(scope, dto) {
        return this.service.preferencias(scope, dto);
    }
    datosFiscales(scope, dto) {
        return this.service.guardarDatosFiscales(scope, dto);
    }
    facturar(scope, id) {
        return this.service.solicitarFactura(scope, id);
    }
    async descargar(scope, id, formato, res) {
        const fmt = formato === 'xml' ? 'xml' : 'pdf';
        const { archivo, nombre } = await this.service.descargarCfdi(scope, id, fmt);
        res.setHeader('Content-Type', fmt === 'xml' ? 'application/xml' : 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
        res.send(archivo);
    }
    obtenerConfig() {
        return this.service.obtenerConfig();
    }
    guardarConfig(dto, req) {
        return this.service.guardarConfig(dto, usuarioDe(req));
    }
    probarStripe() {
        return this.service.probarStripe();
    }
    probarFacturacion() {
        return this.service.probarFacturacion();
    }
    probarCorreo(para) {
        return this.service.probarCorreo(para);
    }
    probarWhatsapp(para) {
        return this.service.probarWhatsapp(para);
    }
    plantillas(crear) {
        return this.service.plantillasWhatsapp(!!crear);
    }
    planes() {
        return this.service.adminPlanes();
    }
    crearPlan(dto) {
        return this.service.guardarPlan(dto?.clave, dto, true);
    }
    guardarPlan(clave, dto) {
        return this.service.guardarPlan(clave, dto, false);
    }
    suscripciones() {
        return this.service.adminSuscripciones();
    }
    cancelarSuscripcion(empresaId) {
        return this.service.adminCancelarSuscripcion(empresaId);
    }
    pagos() {
        return this.service.adminPagos();
    }
    reintentar(id) {
        return this.service.adminReintentarFactura(id);
    }
    porAjustar() {
        return this.service.adminFacturasPorAjustar();
    }
    atender(id, dto) {
        return this.service.adminAtenderFactura(id, dto);
    }
    cancelarCfdi(id, motivo) {
        return this.service.adminCancelarFactura(id, motivo);
    }
};
exports.CobroController = CobroController;
__decorate([
    (0, common_1.Get)('estado'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "estado", null);
__decorate([
    (0, common_1.Get)('consentimiento'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "consentimiento", null);
__decorate([
    (0, common_1.Post)('suscribir'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "suscribir", null);
__decorate([
    (0, common_1.Post)('confirmar'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Body)('sesion')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "confirmar", null);
__decorate([
    (0, common_1.Post)('cancelar'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "cancelar", null);
__decorate([
    (0, common_1.Post)('reanudar'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "reanudar", null);
__decorate([
    (0, common_1.Post)('cambiar-plan'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "cambiarPlan", null);
__decorate([
    (0, common_1.Post)('portal'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "portal", null);
__decorate([
    (0, common_1.Put)('preferencias'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "preferencias", null);
__decorate([
    (0, common_1.Put)('datos-fiscales'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "datosFiscales", null);
__decorate([
    (0, common_1.Post)('pagos/:id/facturar'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "facturar", null);
__decorate([
    (0, common_1.Get)('pagos/:id/cfdi/:formato'),
    (0, roles_decorator_1.Roles)('admin', 'superadmin'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Param)('formato')),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, String, Object]),
    __metadata("design:returntype", Promise)
], CobroController.prototype, "descargar", null);
__decorate([
    (0, common_1.Get)('admin/config'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "obtenerConfig", null);
__decorate([
    (0, common_1.Put)('admin/config'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "guardarConfig", null);
__decorate([
    (0, common_1.Post)('admin/probar/stripe'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "probarStripe", null);
__decorate([
    (0, common_1.Post)('admin/probar/facturacion'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "probarFacturacion", null);
__decorate([
    (0, common_1.Post)('admin/probar/correo'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)('para')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "probarCorreo", null);
__decorate([
    (0, common_1.Post)('admin/probar/whatsapp'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)('para')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "probarWhatsapp", null);
__decorate([
    (0, common_1.Post)('admin/whatsapp/plantillas'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)('crear')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Boolean]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "plantillas", null);
__decorate([
    (0, common_1.Get)('admin/planes'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "planes", null);
__decorate([
    (0, common_1.Post)('admin/planes'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "crearPlan", null);
__decorate([
    (0, common_1.Put)('admin/planes/:clave'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Param)('clave')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "guardarPlan", null);
__decorate([
    (0, common_1.Get)('admin/suscripciones'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "suscripciones", null);
__decorate([
    (0, common_1.Post)('admin/suscripciones/:empresaId/cancelar'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Param)('empresaId', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "cancelarSuscripcion", null);
__decorate([
    (0, common_1.Get)('admin/pagos'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "pagos", null);
__decorate([
    (0, common_1.Post)('admin/pagos/:id/reintentar'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "reintentar", null);
__decorate([
    (0, common_1.Get)('admin/facturas-por-ajustar'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "porAjustar", null);
__decorate([
    (0, common_1.Post)('admin/pagos/:id/atender'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "atender", null);
__decorate([
    (0, common_1.Post)('admin/pagos/:id/cancelar-cfdi'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)('motivo')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, String]),
    __metadata("design:returntype", void 0)
], CobroController.prototype, "cancelarCfdi", null);
exports.CobroController = CobroController = __decorate([
    (0, common_1.Controller)('cobro'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [cobro_service_1.CobroService])
], CobroController);
let CobroWebhookController = class CobroWebhookController {
    constructor(service) {
        this.service = service;
    }
    recibir(req, firma) {
        return this.service.webhook(req.rawBody, firma);
    }
};
exports.CobroWebhookController = CobroWebhookController;
__decorate([
    (0, common_1.Post)('stripe'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('stripe-signature')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CobroWebhookController.prototype, "recibir", null);
exports.CobroWebhookController = CobroWebhookController = __decorate([
    (0, common_1.Controller)('cobro/webhook'),
    __metadata("design:paramtypes", [cobro_service_1.CobroService])
], CobroWebhookController);
//# sourceMappingURL=cobro.controller.js.map