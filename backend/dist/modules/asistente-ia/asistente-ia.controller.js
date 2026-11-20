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
exports.AsistenteIaController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const tenant_decorator_1 = require("../../common/decorators/tenant.decorator");
const asistente_ia_service_1 = require("./asistente-ia.service");
let AsistenteIaController = class AsistenteIaController {
    constructor(service) {
        this.service = service;
    }
    estado(scope) {
        return this.service.estado(scope);
    }
    chat(body, scope) {
        return this.service.chat(body, scope);
    }
    obtener(empresaId, tiendaId) {
        return this.service.obtenerConfig(empresaId, tiendaId);
    }
    guardar(body, scope) {
        return this.service.guardarConfig(body, Number(scope?.id || scope?.sub) || 0);
    }
    heredar(empresaId, tiendaId) {
        return this.service.heredar(empresaId, tiendaId);
    }
    probar(body) {
        return this.service.probar(body);
    }
};
exports.AsistenteIaController = AsistenteIaController;
__decorate([
    (0, common_1.Get)('estado'),
    (0, roles_decorator_1.Roles)('superadmin', 'admin', 'manager', 'cajero', 'mesero'),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "estado", null);
__decorate([
    (0, common_1.Post)('chat'),
    (0, roles_decorator_1.Roles)('superadmin', 'admin', 'manager', 'cajero', 'mesero'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "chat", null);
__decorate([
    (0, common_1.Get)('config'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Query)('empresa_id')),
    __param(1, (0, common_1.Query)('tienda_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "obtener", null);
__decorate([
    (0, common_1.Put)('config'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "guardar", null);
__decorate([
    (0, common_1.Delete)('config'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Query)('empresa_id')),
    __param(1, (0, common_1.Query)('tienda_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "heredar", null);
__decorate([
    (0, common_1.Post)('probar'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AsistenteIaController.prototype, "probar", null);
exports.AsistenteIaController = AsistenteIaController = __decorate([
    (0, common_1.Controller)('asistente-ia'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [asistente_ia_service_1.AsistenteIaService])
], AsistenteIaController);
//# sourceMappingURL=asistente-ia.controller.js.map