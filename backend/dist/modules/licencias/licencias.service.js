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
exports.LicenciasService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const licencia_entity_1 = require("./licencia.entity");
const crypto = require("crypto");
const uuid_1 = require("uuid");
const LICENSE_SECRET = process.env.LICENSE_SECRET || 'iados-pos-lic-secret-2026-k3y!';
const PLAN_DEFAULTS = {
    basico: { max_tiendas: 1, max_usuarios: 3, features: ['pos', 'caja'], grace_days: 7 },
    pro: { max_tiendas: 3, max_usuarios: 10, features: ['pos', 'caja', 'pedidos', 'reportes', 'dashboard'], grace_days: 15 },
    enterprise: { max_tiendas: 999, max_usuarios: 999, features: ['pos', 'caja', 'pedidos', 'reportes', 'dashboard', 'kiosco', 'multitenant'], grace_days: 30 },
};
function fechaLocal(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
const CACHE_BLOQUEO_MS = 60_000;
let LicenciasService = class LicenciasService {
    constructor(repo) {
        this.repo = repo;
        this.cacheBloqueo = new Map();
    }
    olvidarBloqueo(tenantId) {
        if (tenantId)
            this.cacheBloqueo.delete(Number(tenantId));
        else
            this.cacheBloqueo.clear();
    }
    deriveKey() {
        return crypto.scryptSync(LICENSE_SECRET, 'iados-lic-salt', 32);
    }
    encrypt(data) {
        const key = this.deriveKey();
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        let enc = cipher.update(JSON.stringify(data), 'utf8');
        enc = Buffer.concat([enc, cipher.final()]);
        return Buffer.concat([iv, enc]).toString('hex');
    }
    decrypt(code) {
        try {
            const key = this.deriveKey();
            const buf = Buffer.from(code, 'hex');
            const iv = buf.subarray(0, 16);
            const enc = buf.subarray(16);
            const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
            let dec = decipher.update(enc);
            dec = Buffer.concat([dec, decipher.final()]);
            return JSON.parse(dec.toString('utf8'));
        }
        catch {
            throw new common_1.BadRequestException('Codigo de activacion invalido');
        }
    }
    formatCode(raw) {
        return raw.match(/.{1,5}/g)?.join('-') || raw;
    }
    unformatCode(formatted) {
        return formatted.replace(/[-\s]/g, '');
    }
    generateInstallCode(tenantId) {
        const hmac = crypto.createHmac('sha256', LICENSE_SECRET)
            .update(`${tenantId}-${Date.now()}-${Math.random()}`)
            .digest('hex').substring(0, 8).toUpperCase();
        return `INS-${hmac}`;
    }
    generarCodigoActivacion(data) {
        return this.encrypt(this.armarPayload(data));
    }
    armarPayload(data, desde) {
        const defaults = PLAN_DEFAULTS[data.plan] || PLAN_DEFAULTS.basico;
        const meses = Number(data.meses) || 0;
        const permanente = meses === 0;
        const now = new Date();
        const fin = permanente ? null : new Date(desde && desde > now ? desde : now);
        if (fin)
            fin.setMonth(fin.getMonth() + meses);
        const payload = {
            t: data.tenant_id,
            p: data.plan,
            mt: data.max_tiendas ?? defaults.max_tiendas,
            mu: data.max_usuarios ?? defaults.max_usuarios,
            f: data.features ?? defaults.features,
            fi: fechaLocal(now),
            ff: fin ? fechaLocal(fin) : null,
            g: data.grace_days ?? defaults.grace_days,
            o: data.offline_allowed !== false,
            perm: permanente,
            ml: data.machine_locked || false,
        };
        return payload;
    }
    applyPayload(lic, payload, machineFingerprint) {
        lic.codigo_activacion = this.encrypt(payload);
        lic.plan = payload.p;
        lic.features = payload.f;
        lic.max_tiendas = payload.mt;
        lic.max_usuarios = payload.mu;
        lic.fecha_inicio = payload.fi;
        lic.fecha_fin = payload.ff ?? null;
        lic.grace_days = payload.g;
        lic.offline_allowed = payload.o;
        lic.permanente = payload.perm || false;
        lic.machine_locked = payload.ml || false;
        lic.estado = licencia_entity_1.LicenciaEstado.ACTIVA;
        lic.activated_at = new Date();
        lic.last_heartbeat = new Date();
        if (lic.machine_locked && machineFingerprint) {
            if (lic.machine_fingerprint && lic.machine_fingerprint !== machineFingerprint) {
                throw new common_1.BadRequestException('Esta licencia ya está vinculada a otro equipo. Contacta al administrador.');
            }
            lic.machine_fingerprint = machineFingerprint;
        }
    }
    async activar(tenantId, codigoFormateado, machineFingerprint) {
        if (!tenantId)
            throw new common_1.BadRequestException('Elige primero el cliente al que pertenece la licencia');
        const raw = this.unformatCode(codigoFormateado);
        const payload = this.decrypt(raw);
        let lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
        if (!lic) {
            lic = this.repo.create({
                tenant_id: tenantId,
                codigo_instalacion: this.generateInstallCode(tenantId),
            });
        }
        lic.codigo_activacion = raw;
        this.applyPayload(lic, payload, machineFingerprint);
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(tenantId);
        return guardada;
    }
    async generarToken(licenciaId, activationCode) {
        const lic = await this.repo.findOneOrFail({ where: { id: licenciaId } });
        this.decrypt(this.unformatCode(activationCode));
        const token = (0, uuid_1.v4)().replace(/-/g, '');
        const expires = new Date();
        expires.setHours(expires.getHours() + 48);
        lic.activation_token = token;
        lic.activation_token_code = this.unformatCode(activationCode);
        lic.activation_token_expires = expires;
        lic.activation_token_used = false;
        await this.repo.save(lic);
        return { token };
    }
    async activarConToken(token, machineFingerprint) {
        const lic = await this.repo.findOne({ where: { activation_token: token } });
        if (!lic)
            throw new common_1.BadRequestException('Token de activación inválido');
        if (lic.activation_token_used)
            throw new common_1.BadRequestException('Este enlace ya fue utilizado');
        if (!lic.activation_token_expires || new Date() > lic.activation_token_expires) {
            throw new common_1.BadRequestException('El enlace de activación ha expirado (válido 48 h)');
        }
        const payload = this.decrypt(lic.activation_token_code);
        lic.codigo_activacion = lic.activation_token_code;
        this.applyPayload(lic, payload, machineFingerprint);
        lic.activation_token_used = true;
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(lic.tenant_id);
        return guardada;
    }
    async getOrCreateTrial(tenantId) {
        let lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
        if (lic)
            return this.refreshEstado(lic);
        const now = new Date();
        const fin = new Date(now);
        fin.setDate(fin.getDate() + 30);
        lic = await this.repo.save(this.repo.create({
            tenant_id: tenantId,
            codigo_instalacion: this.generateInstallCode(tenantId),
            plan: licencia_entity_1.LicenciaPlan.PRO,
            features: PLAN_DEFAULTS.pro.features,
            max_tiendas: 2,
            max_usuarios: 5,
            fecha_inicio: now.toISOString().slice(0, 10),
            fecha_fin: fin.toISOString().slice(0, 10),
            grace_days: 7,
            offline_allowed: true,
            estado: licencia_entity_1.LicenciaEstado.TRIAL,
        }));
        return lic;
    }
    async crearParaClienteNuevo(tenantId) {
        const existente = await this.repo.findOne({ where: { tenant_id: tenantId } });
        if (existente)
            return existente;
        const now = new Date();
        const fin = new Date(now);
        fin.setDate(fin.getDate() + 30);
        const lic = await this.repo.save(this.repo.create({
            tenant_id: tenantId,
            codigo_instalacion: this.generateInstallCode(tenantId),
            plan: licencia_entity_1.LicenciaPlan.PRO,
            features: PLAN_DEFAULTS.pro.features,
            max_tiendas: 2,
            max_usuarios: 5,
            fecha_inicio: fechaLocal(now),
            fecha_fin: fechaLocal(fin),
            grace_days: 7,
            offline_allowed: true,
            estado: licencia_entity_1.LicenciaEstado.TRIAL,
            obligatoria: true,
        }));
        this.olvidarBloqueo(tenantId);
        return lic;
    }
    async activarDirecto(id, data) {
        const lic = await this.repo.findOne({ where: { id } });
        if (!lic)
            throw new common_1.NotFoundException('Licencia no encontrada');
        const plan = data.plan && PLAN_DEFAULTS[data.plan] ? data.plan : (lic.plan || 'basico');
        const meses = data.meses === undefined || data.meses === null ? 12 : Math.max(0, Math.floor(Number(data.meses) || 0));
        const v = this.vigencia(lic);
        const vigente = lic.estado === licencia_entity_1.LicenciaEstado.ACTIVA && !lic.permanente && !!v.fin && v.fin > new Date();
        const payload = this.armarPayload({
            tenant_id: lic.tenant_id,
            plan,
            meses,
            max_tiendas: data.max_tiendas,
            max_usuarios: data.max_usuarios,
            grace_days: data.grace_days,
            offline_allowed: data.offline_allowed,
            machine_locked: data.machine_locked ?? lic.machine_locked,
        }, vigente && v.fin ? v.fin : undefined);
        this.applyPayload(lic, payload);
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(lic.tenant_id);
        return guardada;
    }
    async extenderPorSuscripcion(tenantId, d) {
        if (!tenantId || !d?.hasta)
            return null;
        const lic = await this.getOrCreateTrial(tenantId);
        if (lic.permanente || lic.estado === licencia_entity_1.LicenciaEstado.SUSPENDIDA)
            return lic;
        const plan = d.plan && PLAN_DEFAULTS[d.plan] ? d.plan : (lic.plan || 'basico');
        const actual = this.finDelDia(lic.fecha_fin);
        const nuevo = this.finDelDia(fechaLocal(d.hasta));
        const hasta = actual && nuevo && actual > nuevo ? actual : nuevo;
        const mt = d.max_tiendas ?? lic.max_tiendas;
        const mu = d.max_usuarios ?? lic.max_usuarios;
        if (lic.estado === licencia_entity_1.LicenciaEstado.ACTIVA && actual && hasta && actual.getTime() === hasta.getTime()
            && lic.plan === plan && lic.max_tiendas === mt && lic.max_usuarios === mu)
            return lic;
        const payload = this.armarPayload({
            tenant_id: lic.tenant_id,
            plan,
            meses: 1,
            max_tiendas: mt,
            max_usuarios: mu,
            features: plan === lic.plan && Array.isArray(lic.features) ? lic.features : undefined,
            grace_days: lic.grace_days,
            offline_allowed: lic.offline_allowed,
            machine_locked: lic.machine_locked,
        });
        payload.ff = hasta ? fechaLocal(hasta) : payload.ff;
        this.applyPayload(lic, payload);
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(lic.tenant_id);
        return guardada;
    }
    finDelDia(fecha) {
        if (!fecha)
            return null;
        if (fecha instanceof Date)
            return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 23, 59, 59);
        const m = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) {
            const d = new Date(fecha);
            return isNaN(d.getTime()) ? null : d;
        }
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
    }
    vigencia(lic) {
        const hoy = new Date();
        const dia = 1000 * 60 * 60 * 24;
        const fin = lic.permanente ? null : this.finDelDia(lic.fecha_fin);
        if (!fin)
            return { fin: null, diasRestantes: 9999, enGrace: false, diasGraceRestantes: 0, expirada: false };
        const finGracia = new Date(fin);
        finGracia.setDate(finGracia.getDate() + (Number(lic.grace_days) || 0));
        const enGrace = hoy > fin && hoy <= finGracia;
        return {
            fin,
            diasRestantes: Math.ceil((fin.getTime() - hoy.getTime()) / dia),
            enGrace,
            diasGraceRestantes: enGrace ? Math.ceil((finGracia.getTime() - hoy.getTime()) / dia) : 0,
            expirada: hoy > finGracia,
        };
    }
    calcularBloqueo(lic) {
        if (!lic || !lic.obligatoria)
            return null;
        if (lic.estado === licencia_entity_1.LicenciaEstado.SUSPENDIDA)
            return 'LICENSE_SUSPENDED';
        if (lic.permanente)
            return null;
        return this.vigencia(lic).expirada ? 'LICENSE_EXPIRED' : null;
    }
    async motivoDeBloqueo(tenantId) {
        const id = Number(tenantId);
        if (!id)
            return null;
        const ahora = Date.now();
        const guardado = this.cacheBloqueo.get(id);
        if (guardado && guardado.hasta > ahora)
            return guardado.motivo;
        const lic = await this.repo.findOne({ where: { tenant_id: id } });
        const motivo = this.calcularBloqueo(lic);
        this.cacheBloqueo.set(id, { hasta: ahora + CACHE_BLOQUEO_MS, motivo });
        return motivo;
    }
    estadoSinCliente() {
        return {
            id: null, tenant_id: null, codigo_instalacion: null, plan: 'enterprise', features: [],
            max_tiendas: null, max_usuarios: null, fecha_inicio: null, fecha_fin: null, grace_days: 0,
            estado: licencia_entity_1.LicenciaEstado.ACTIVA, dias_restantes: null, en_grace: false, dias_grace_restantes: 0,
            expirada: false, solo_lectura: false, bloqueada: false, suspendida: false, obligatoria: false,
            offline_allowed: true, permanente: true, machine_locked: false, machine_fingerprint_set: false,
        };
    }
    async refreshEstado(lic) {
        if (lic.estado === licencia_entity_1.LicenciaEstado.SUSPENDIDA)
            return lic;
        if (lic.permanente) {
            if (lic.estado !== licencia_entity_1.LicenciaEstado.ACTIVA) {
                lic.estado = licencia_entity_1.LicenciaEstado.ACTIVA;
                await this.repo.save(lic);
            }
            return lic;
        }
        const hoy = new Date();
        const fin = this.finDelDia(lic.fecha_fin);
        if (!fin)
            return lic;
        const graceEnd = new Date(fin);
        graceEnd.setDate(graceEnd.getDate() + (Number(lic.grace_days) || 0));
        let nuevoEstado = lic.estado;
        if (hoy <= fin) {
            nuevoEstado = lic.estado === licencia_entity_1.LicenciaEstado.TRIAL ? licencia_entity_1.LicenciaEstado.TRIAL : licencia_entity_1.LicenciaEstado.ACTIVA;
        }
        else if (hoy <= graceEnd) {
            nuevoEstado = lic.estado;
        }
        else {
            nuevoEstado = licencia_entity_1.LicenciaEstado.EXPIRADA;
        }
        if (nuevoEstado !== lic.estado) {
            lic.estado = nuevoEstado;
            await this.repo.save(lic);
        }
        return lic;
    }
    async getEstado(tenantId) {
        if (!tenantId)
            return this.estadoSinCliente();
        const lic = await this.getOrCreateTrial(tenantId);
        const { diasRestantes, enGrace, diasGraceRestantes, expirada } = this.vigencia(lic);
        const suspendida = lic.estado === licencia_entity_1.LicenciaEstado.SUSPENDIDA;
        const bloqueada = lic.obligatoria
            ? this.calcularBloqueo(lic) !== null
            : !lic.permanente && expirada && !suspendida;
        const soloLectura = bloqueada;
        return {
            id: lic.id,
            tenant_id: lic.tenant_id,
            codigo_instalacion: lic.codigo_instalacion,
            plan: lic.plan,
            features: lic.features || [],
            max_tiendas: lic.max_tiendas,
            max_usuarios: lic.max_usuarios,
            fecha_inicio: lic.fecha_inicio,
            fecha_fin: lic.fecha_fin,
            grace_days: lic.grace_days,
            estado: lic.estado,
            dias_restantes: lic.permanente ? null : diasRestantes,
            en_grace: enGrace,
            dias_grace_restantes: diasGraceRestantes,
            expirada,
            solo_lectura: soloLectura,
            bloqueada,
            suspendida,
            obligatoria: !!lic.obligatoria,
            offline_allowed: lic.offline_allowed,
            permanente: lic.permanente,
            machine_locked: lic.machine_locked,
            machine_fingerprint_set: !!lic.machine_fingerprint,
        };
    }
    async heartbeat(tenantId) {
        if (!tenantId)
            return this.estadoSinCliente();
        const lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
        if (lic) {
            lic.last_heartbeat = new Date();
            await this.repo.save(lic);
        }
        return this.getEstado(tenantId);
    }
    async findAll() {
        const licencias = await this.repo.find({ order: { created_at: 'DESC' } });
        const result = [];
        for (const lic of licencias) {
            await this.refreshEstado(lic);
            result.push(lic);
        }
        return result;
    }
    async findOne(id) {
        return this.repo.findOne({ where: { id } });
    }
    async suspender(id) {
        const lic = await this.repo.findOneOrFail({ where: { id } });
        lic.estado = licencia_entity_1.LicenciaEstado.SUSPENDIDA;
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(lic.tenant_id);
        return guardada;
    }
    async reactivar(id) {
        const lic = await this.repo.findOneOrFail({ where: { id } });
        lic.estado = licencia_entity_1.LicenciaEstado.ACTIVA;
        const guardada = await this.repo.save(lic);
        this.olvidarBloqueo(lic.tenant_id);
        return guardada;
    }
    async update(id, data) {
        const { id: _id, created_at, updated_at, ...clean } = data;
        await this.repo.update(id, clean);
        this.olvidarBloqueo();
        return this.repo.findOne({ where: { id } });
    }
    async remove(id) {
        this.olvidarBloqueo();
        return this.repo.delete(id);
    }
    async hasFeature(tenantId, feature) {
        const estado = await this.getEstado(tenantId);
        if (estado.bloqueada)
            return false;
        return estado.features.includes(feature);
    }
};
exports.LicenciasService = LicenciasService;
exports.LicenciasService = LicenciasService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(licencia_entity_1.Licencia)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], LicenciasService);
//# sourceMappingURL=licencias.service.js.map