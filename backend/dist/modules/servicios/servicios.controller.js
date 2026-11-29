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
exports.ServiciosController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const tenant_decorator_1 = require("../../common/decorators/tenant.decorator");
const servicios_service_1 = require("./servicios.service");
const TODOS = ['superadmin', 'admin', 'manager', 'cajero', 'mesero'];
const CAJA = ['superadmin', 'admin', 'manager', 'cajero'];
const GESTION = ['superadmin', 'admin', 'manager'];
let ServiciosController = class ServiciosController {
    constructor(service) {
        this.service = service;
    }
    estado(scope) {
        return this.service.estado(scope);
    }
    plantillas(empresaId) {
        return this.service.plantillas(Number(empresaId) || undefined);
    }
    aplicarPlantilla(body, scope) {
        return this.service.aplicarPlantilla(body, scope);
    }
    primerosPasos(scope) {
        return this.service.primerosPasos(scope);
    }
    catalogo(scope) {
        return this.service.catalogo(scope);
    }
    getConfig(id, scope) {
        return this.service.getConfigProducto(id, scope);
    }
    setConfig(id, data, scope) {
        return this.service.setConfigProducto(id, data, scope);
    }
    setComponentes(id, data, scope) {
        return this.service.setComponentes(id, data?.componentes, scope);
    }
    empleadas(scope) {
        return this.service.empleadas(scope);
    }
    buscar(q, scope) {
        return this.service.buscarClientes(q, scope);
    }
    crearCliente(data, scope) {
        return this.service.crearCliente(data, scope);
    }
    ficha(id, scope) {
        return this.service.fichaCliente(id, scope);
    }
    actualizarCliente(id, data, scope) {
        return this.service.actualizarCliente(id, data, scope);
    }
    abonar(id, data, scope) {
        return this.service.abonar(id, data, scope);
    }
    ajustar(id, data, scope) {
        return this.service.ajustarSaldo(id, data, scope);
    }
    cancelarPaquete(id, scope) {
        return this.service.cancelarPaquete(id, scope);
    }
    atenciones(desde, hasta, empleadoId, scope) {
        return this.service.reporteAtenciones(scope, desde, hasta, Number(empleadoId) || undefined);
    }
};
exports.ServiciosController = ServiciosController;
__decorate([
    (0, common_1.Get)('estado'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "estado", null);
__decorate([
    (0, common_1.Get)('plantillas'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Query)('empresa_id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "plantillas", null);
__decorate([
    (0, common_1.Post)('plantillas/aplicar'),
    (0, roles_decorator_1.Roles)('superadmin'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "aplicarPlantilla", null);
__decorate([
    (0, common_1.Get)('primeros-pasos'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "primerosPasos", null);
__decorate([
    (0, common_1.Get)('catalogo'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "catalogo", null);
__decorate([
    (0, common_1.Get)('productos/:id'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "getConfig", null);
__decorate([
    (0, common_1.Put)('productos/:id'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "setConfig", null);
__decorate([
    (0, common_1.Put)('productos/:id/componentes'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "setComponentes", null);
__decorate([
    (0, common_1.Get)('empleadas'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "empleadas", null);
__decorate([
    (0, common_1.Get)('clientes'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, common_1.Query)('q')),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "buscar", null);
__decorate([
    (0, common_1.Post)('clientes'),
    (0, roles_decorator_1.Roles)(...CAJA),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "crearCliente", null);
__decorate([
    (0, common_1.Get)('clientes/:id'),
    (0, roles_decorator_1.Roles)(...TODOS),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "ficha", null);
__decorate([
    (0, common_1.Put)('clientes/:id'),
    (0, roles_decorator_1.Roles)(...CAJA),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "actualizarCliente", null);
__decorate([
    (0, common_1.Post)('clientes/:id/abonos'),
    (0, roles_decorator_1.Roles)(...CAJA),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "abonar", null);
__decorate([
    (0, common_1.Post)('clientes/:id/ajustes'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "ajustar", null);
__decorate([
    (0, common_1.Put)('paquetes/:id/cancelar'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "cancelarPaquete", null);
__decorate([
    (0, common_1.Get)('reportes/atenciones'),
    (0, roles_decorator_1.Roles)(...GESTION),
    __param(0, (0, common_1.Query)('desde')),
    __param(1, (0, common_1.Query)('hasta')),
    __param(2, (0, common_1.Query)('empleado_id')),
    __param(3, (0, tenant_decorator_1.TenantScope)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", void 0)
], ServiciosController.prototype, "atenciones", null);
exports.ServiciosController = ServiciosController = __decorate([
    (0, common_1.Controller)('servicios'),
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt'), roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [servicios_service_1.ServiciosService])
], ServiciosController);
//# sourceMappingURL=servicios.controller.js.map