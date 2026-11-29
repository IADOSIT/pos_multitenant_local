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
exports.WoocommerceWebhookController = exports.WoocommerceController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const tenant_decorator_1 = require("../../common/decorators/tenant.decorator");
const woocommerce_service_1 = require("./woocommerce.service");
const GESTION = ['superadmin', 'admin', 'manager'];
const ADMIN = ['superadmin', 'admin'];
let WoocommerceController = class WoocommerceController {
    constructor(service) {
        this.service = service;
    }
    estado(scope) {
        return this.service.estado(scope);
    }
    guardarConfig(body, scope) {
        return this.service.guardarConfig(body, scope);
    }
    secretoWebhook(scope) {
        return this.service.secretoWebhook(scope);
    }
    probar(scope) {
        return this.service.probar(scope);
    }
    emparejar(scope) {
        return this.service.emparejar(scope);
    }
    parejas(scope) {
        return this.service.parejas(scope);
    }
    buscar(q, scope) {
        return this.service.buscarEnTienda(q, scope);
    }
    emparejarManual(body, scope) {
        return this.service.emparejarManual(body, scope);
    }
    quitarPareja(productoId, scope) {
        return this.service.quitarPareja(productoId, scope);
    }
    sincronizar(body, scope) {
        return this.service.sincronizarAhora(scope, body?.forzar === true);
    }
    traerPedidos(scope) {
        return this.service.traerPedidosAhora(scope);
    }
    reintentar(id, scope) {
        return this.service.reintentar(id, scope);
    }
};
exports.WoocommerceController = WoocommerceController;
__decorate([
    (0, common_1.Get)('estado'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "estado", null);
__decorate([
    (0, common_1.Put)('config'),
    (0, roles_decorator_1.Roles)(...ADMIN),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "guardarConfig", null);
__decorate([
    (0, common_1.Get)('webhook-secreto'),
    (0, roles_decorator_1.Roles)(...ADMIN),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "secretoWebhook", null);
__decorate([
    (0, common_1.Post)('probar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "probar", null);
__decorate([
    (0, common_1.Post)('emparejar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "emparejar", null);
__decorate([
    (0, common_1.Get)('parejas'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "parejas", null);
__decorate([
    (0, common_1.Get)('buscar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Query)('q')),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "buscar", null);
__decorate([
    (0, common_1.Post)('parejas'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "emparejarManual", null);
__decorate([
    (0, common_1.Delete)('parejas/:productoId'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('productoId', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "quitarPareja", null);
__decorate([
    (0, common_1.Post)('sincronizar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "sincronizar", null);
__decorate([
    (0, common_1.Post)('pedidos/traer'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "traerPedidos", null);
__decorate([
    (0, common_1.Post)('pedidos/:id/reintentar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceController.prototype, "reintentar", null);
exports.WoocommerceController = WoocommerceController = __decorate([
    (0, common_1.Controller)('woocommerce'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [woocommerce_service_1.WoocommerceService])
], WoocommerceController);
let WoocommerceWebhookController = class WoocommerceWebhookController {
    constructor(service) {
        this.service = service;
    }
    recibir(token, headers, req, body) {
        return this.service.recibirWebhook(token, headers, req.rawBody, body);
    }
};
exports.WoocommerceWebhookController = WoocommerceWebhookController;
__decorate([
    (0, common_1.Post)(':token'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('token')),
    __param(1, (0, common_1.Headers)()),
    __param(2, (0, common_1.Req)()),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object, Object]),
    __metadata("design:returntype", void 0)
], WoocommerceWebhookController.prototype, "recibir", null);
exports.WoocommerceWebhookController = WoocommerceWebhookController = __decorate([
    (0, common_1.Controller)('woocommerce/webhook'),
    __metadata("design:paramtypes", [woocommerce_service_1.WoocommerceService])
], WoocommerceWebhookController);
//# sourceMappingURL=woocommerce.controller.js.map