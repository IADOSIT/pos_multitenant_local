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
exports.LicenciaInterceptor = void 0;
const common_1 = require("@nestjs/common");
const licencias_service_1 = require("../../modules/licencias/licencias.service");
const RUTAS_LIBRES = [
    '/api/auth', '/api/licencias', '/api/ventas/sync', '/api/health', '/api/deploy', '/api/mantenimiento',
    '/api/notificaciones', '/api/uploads', '/api/menu-digital/view', '/api/menu-digital/receive',
    '/api/public/logistica', '/api/public/biometrico', '/api/internal/', '/api/bridge', '/api/cobro',
];
const METODOS_DE_LECTURA = ['GET', 'HEAD', 'OPTIONS'];
let LicenciaInterceptor = class LicenciaInterceptor {
    constructor(licencias) {
        this.licencias = licencias;
        this.logger = new common_1.Logger('Licencia');
    }
    async intercept(context, next) {
        if (context.getType() !== 'http')
            return next.handle();
        const req = context.switchToHttp().getRequest();
        const metodo = String(req?.method || 'GET').toUpperCase();
        if (METODOS_DE_LECTURA.includes(metodo))
            return next.handle();
        const ruta = String(req.path || req.url || '');
        if (RUTAS_LIBRES.some((p) => ruta.startsWith(p)))
            return next.handle();
        const user = req.user;
        if (!user || user.rol === 'superadmin')
            return next.handle();
        const tenantId = Number(user.tenant_id);
        if (!tenantId)
            return next.handle();
        let motivo = null;
        try {
            motivo = await this.licencias.motivoDeBloqueo(tenantId);
        }
        catch (e) {
            this.logger.warn(`No se pudo revisar la licencia del cliente ${tenantId}: ${e?.message || e}`);
            return next.handle();
        }
        if (!motivo)
            return next.handle();
        req.licenciaBloqueada = motivo;
        throw new common_1.ForbiddenException({
            statusCode: 403,
            code: motivo,
            message: motivo === 'LICENSE_SUSPENDED'
                ? 'La licencia está suspendida. Solo se puede consultar información; contacta a tu proveedor.'
                : 'La licencia venció. Solo se puede consultar información; renueva la licencia para seguir operando.',
        });
    }
};
exports.LicenciaInterceptor = LicenciaInterceptor;
exports.LicenciaInterceptor = LicenciaInterceptor = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [licencias_service_1.LicenciasService])
], LicenciaInterceptor);
//# sourceMappingURL=licencia.interceptor.js.map