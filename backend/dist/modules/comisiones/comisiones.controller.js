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
exports.ComisionesController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const tenant_decorator_1 = require("../../common/decorators/tenant.decorator");
const comisiones_service_1 = require("./comisiones.service");
const TODOS = ['superadmin', 'admin', 'manager', 'cajero', 'mesero'];
const GESTION = ['superadmin', 'admin', 'manager'];
let ComisionesController = class ComisionesController {
    constructor(service) {
        this.service = service;
    }
    obtenerConfig(scope) {
        return this.service.obtenerConfig(scope);
    }
    guardarConfig(body, scope) {
        return this.service.guardarConfig(body, scope);
    }
    listarReglas(scope) {
        return this.service.listarReglas(scope);
    }
    crearRegla(body, scope) {
        return this.service.crearRegla(body, scope);
    }
    actualizarRegla(id, body, scope) {
        return this.service.actualizarRegla(id, body, scope);
    }
    eliminarRegla(id, scope) {
        return this.service.eliminarRegla(id, scope);
    }
    simular(body, scope) {
        return this.service.simular(body, scope);
    }
    avance(tipo, id, scope) {
        return this.service.avance(tipo, id, scope);
    }
    listar(periodo, scope) {
        return this.service.listar(periodo, scope);
    }
    calcular(body, scope) {
        return this.service.calcular(body?.periodo, scope);
    }
    detalle(id, scope) {
        return this.service.detalle(id, scope);
    }
    ajuste(id, body, scope) {
        return this.service.agregarAjuste(id, body, scope);
    }
    cerrar(id, scope) {
        return this.service.cerrar(id, scope);
    }
    reabrir(id, scope) {
        return this.service.reabrir(id, scope);
    }
    pagar(id, body, scope) {
        return this.service.pagar(id, body, scope);
    }
};
exports.ComisionesController = ComisionesController;
__decorate([
    (0, common_1.Get)('config'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "obtenerConfig", null);
__decorate([
    (0, common_1.Put)('config'),
    (0, roles_decorator_1.Roles)('superadmin', 'admin'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "guardarConfig", null);
__decorate([
    (0, common_1.Get)('reglas'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "listarReglas", null);
__decorate([
    (0, common_1.Post)('reglas'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "crearRegla", null);
__decorate([
    (0, common_1.Put)('reglas/:id'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "actualizarRegla", null);
__decorate([
    (0, common_1.Delete)('reglas/:id'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "eliminarRegla", null);
__decorate([
    (0, common_1.Post)('simular'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "simular", null);
__decorate([
    (0, common_1.Get)('avance/:tipo/:id'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, common_1.Param)('tipo')),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "avance", null);
__decorate([
    (0, common_1.Get)('liquidaciones'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Query)('periodo')),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "listar", null);
__decorate([
    (0, common_1.Post)('liquidaciones/calcular'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "calcular", null);
__decorate([
    (0, common_1.Get)('liquidaciones/:id'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "detalle", null);
__decorate([
    (0, common_1.Post)('liquidaciones/:id/ajustes'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "ajuste", null);
__decorate([
    (0, common_1.Put)('liquidaciones/:id/cerrar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "cerrar", null);
__decorate([
    (0, common_1.Put)('liquidaciones/:id/reabrir'),
    (0, roles_decorator_1.Roles)('superadmin', 'admin'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "reabrir", null);
__decorate([
    (0, common_1.Put)('liquidaciones/:id/pagar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ComisionesController.prototype, "pagar", null);
exports.ComisionesController = ComisionesController = __decorate([
    (0, common_1.Controller)('comisiones'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [comisiones_service_1.ComisionesService])
], ComisionesController);
//# sourceMappingURL=comisiones.controller.js.map