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
exports.MonitorGateway = exports.ROOM_MONITOR = void 0;
exports.roomsDelNamespace = roomsDelNamespace;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const jwt_1 = require("@nestjs/jwt");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const monitor_service_1 = require("./monitor.service");
const user_agent_util_1 = require("./user-agent.util");
exports.ROOM_MONITOR = 'monitor';
const ROOM_RESUMEN_TODO = 'resumen:todo';
const PREFIJO_RESUMEN_EMPRESA = 'resumen:empresa:';
const RESUMEN_MS = 1500;
const NOMBRES_TTL = 10 * 60 * 1000;
function roomsDelNamespace(nsp) {
    return nsp?.adapter?.rooms;
}
let MonitorGateway = class MonitorGateway {
    constructor(monitor, jwt, ds) {
        this.monitor = monitor;
        this.jwt = jwt;
        this.ds = ds;
        this.timerResumen = null;
        this.nombresEmpresa = new Map();
        this.nombresTienda = new Map();
        this.nombresDesde = 0;
    }
    handleConnection(client) {
        const token = client.handshake.auth?.token;
        let payload;
        try {
            payload = this.jwt.verify(token);
        }
        catch {
            client.disconnect(true);
            return;
        }
        const identidad = {
            usuario_id: payload.sub,
            nombre: payload.nombre || payload.email || 'Sin nombre',
            rol: payload.rol,
            tenant_id: payload.tenant_id,
            empresa_id: payload.empresa_id,
            tienda_id: payload.tienda_id ?? null,
        };
        const dispositivo = (0, user_agent_util_1.parseUserAgent)(client.handshake.headers['user-agent']);
        const rutaInicial = client.handshake.auth?.ruta || '/';
        const sesion = this.monitor.alta(client.id, identidad, dispositivo, rutaInicial);
        this.emitirSiHayMonitores('presencia:alta', sesion);
        this.programarResumen();
    }
    handleDisconnect(client) {
        const sesion = this.monitor.baja(client.id);
        if (sesion) {
            this.emitirSiHayMonitores('presencia:baja', { socket_id: client.id });
            this.programarResumen();
        }
    }
    handlePantalla(client, data) {
        if (!data?.ruta)
            return;
        const delta = this.monitor.cambiarPantalla(client.id, data.ruta);
        if (delta) {
            this.emitirSiHayMonitores('presencia:pantalla', delta);
            this.programarResumen();
        }
    }
    async handleResumenJoin(client) {
        const room = this.roomResumen(client.id);
        if (!room)
            return;
        client.join(room);
        client.emit('presencia:resumen', await this.resumen(room));
    }
    roomResumen(socketId) {
        const sesion = this.monitor.getSesion(socketId);
        if (!sesion)
            return null;
        if (sesion.rol === 'superadmin')
            return ROOM_RESUMEN_TODO;
        if ((sesion.rol === 'admin' || sesion.rol === 'manager') && sesion.empresa_id) {
            return PREFIJO_RESUMEN_EMPRESA + sesion.empresa_id;
        }
        return null;
    }
    programarResumen() {
        if (this.timerResumen)
            return;
        this.timerResumen = setTimeout(() => {
            this.timerResumen = null;
            this.difundirResumen().catch(() => { });
        }, RESUMEN_MS);
    }
    async difundirResumen() {
        const rooms = roomsDelNamespace(this.server);
        if (!rooms)
            return;
        for (const [room, miembros] of rooms) {
            if (!room.startsWith('resumen:') || !miembros?.size)
                continue;
            this.server.to(room).emit('presencia:resumen', await this.resumen(room));
        }
    }
    async resumen(room) {
        const empresaId = room.startsWith(PREFIJO_RESUMEN_EMPRESA)
            ? Number(room.slice(PREFIJO_RESUMEN_EMPRESA.length)) : null;
        const usuarios = this.monitor.resumenUsuarios(empresaId);
        await this.cargarNombres(usuarios.map(u => u.empresa_id), usuarios.map(u => u.tienda_id));
        const empresas = {};
        const tiendas = {};
        for (const u of usuarios) {
            if (u.empresa_id && this.nombresEmpresa.has(u.empresa_id))
                empresas[u.empresa_id] = this.nombresEmpresa.get(u.empresa_id);
            if (u.tienda_id && this.nombresTienda.has(u.tienda_id))
                tiendas[u.tienda_id] = this.nombresTienda.get(u.tienda_id);
        }
        return { total_usuarios: usuarios.length, usuarios, empresas, tiendas };
    }
    async cargarNombres(empresaIds, tiendaIds) {
        if (Date.now() - this.nombresDesde > NOMBRES_TTL) {
            this.nombresEmpresa.clear();
            this.nombresTienda.clear();
            this.nombresDesde = Date.now();
        }
        const faltanE = [...new Set(empresaIds.filter((id) => !!id && !this.nombresEmpresa.has(id)))];
        const faltanT = [...new Set(tiendaIds.filter((id) => !!id && !this.nombresTienda.has(id)))];
        try {
            if (faltanE.length) {
                const filas = await this.ds.query(`SELECT id, nombre FROM empresas WHERE id IN (${faltanE.map(() => '?').join(',')})`, faltanE);
                for (const f of filas)
                    this.nombresEmpresa.set(Number(f.id), f.nombre);
            }
            if (faltanT.length) {
                const filas = await this.ds.query(`SELECT id, nombre FROM tiendas WHERE id IN (${faltanT.map(() => '?').join(',')})`, faltanT);
                for (const f of filas)
                    this.nombresTienda.set(Number(f.id), f.nombre);
            }
        }
        catch { }
    }
    handleMonitorJoin(client) {
        const sesion = this.monitor.getSesion(client.id);
        if (sesion?.rol !== 'superadmin')
            return;
        client.join(exports.ROOM_MONITOR);
        client.emit('presencia:snapshot', this.monitor.snapshot());
    }
    handleMonitorLeave(client) {
        client.leave(exports.ROOM_MONITOR);
    }
    emitirSiHayMonitores(evento, carga) {
        const room = roomsDelNamespace(this.server)?.get(exports.ROOM_MONITOR);
        if (!room || room.size === 0)
            return;
        this.server.to(exports.ROOM_MONITOR).emit(evento, carga);
    }
};
exports.MonitorGateway = MonitorGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Namespace)
], MonitorGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('pantalla'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], MonitorGateway.prototype, "handlePantalla", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('resumen-join'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket]),
    __metadata("design:returntype", Promise)
], MonitorGateway.prototype, "handleResumenJoin", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('monitor-join'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], MonitorGateway.prototype, "handleMonitorJoin", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('monitor-leave'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], MonitorGateway.prototype, "handleMonitorLeave", null);
exports.MonitorGateway = MonitorGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({ cors: { origin: '*' }, namespace: '/presencia' }),
    __param(2, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [monitor_service_1.MonitorService,
        jwt_1.JwtService,
        typeorm_2.DataSource])
], MonitorGateway);
//# sourceMappingURL=monitor.gateway.js.map