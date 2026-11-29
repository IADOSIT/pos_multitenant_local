import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Licencia, LicenciaPlan, LicenciaEstado } from './licencia.entity';
import * as crypto from 'crypto';
import { v4 as uuid } from 'uuid';

const LICENSE_SECRET = process.env.LICENSE_SECRET || 'iados-pos-lic-secret-2026-k3y!';

const PLAN_DEFAULTS: Record<string, { max_tiendas: number; max_usuarios: number; features: string[]; grace_days: number }> = {
  basico: { max_tiendas: 1, max_usuarios: 3, features: ['pos', 'caja'], grace_days: 7 },
  pro: { max_tiendas: 3, max_usuarios: 10, features: ['pos', 'caja', 'pedidos', 'reportes', 'dashboard'], grace_days: 15 },
  enterprise: { max_tiendas: 999, max_usuarios: 999, features: ['pos', 'caja', 'pedidos', 'reportes', 'dashboard', 'kiosco', 'multitenant'], grace_days: 30 },
};

// Fecha YYYY-MM-DD con la hora local del servidor (toISOString la corre a UTC y puede cambiar el día).
function fechaLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export type MotivoBloqueo = 'LICENSE_EXPIRED' | 'LICENSE_SUSPENDED';

// Cuánto se recuerda el resultado del bloqueo por cliente para no consultar la tabla en cada
// operación. Cualquier cambio hecho desde aquí (activar, editar, suspender) lo borra al momento.
const CACHE_BLOQUEO_MS = 60_000;

@Injectable()
export class LicenciasService {
  private cacheBloqueo = new Map<number, { hasta: number; motivo: MotivoBloqueo | null }>();

  constructor(
    @InjectRepository(Licencia) private repo: Repository<Licencia>,
  ) {}

  private olvidarBloqueo(tenantId?: number | null) {
    if (tenantId) this.cacheBloqueo.delete(Number(tenantId));
    else this.cacheBloqueo.clear();
  }

  // ---- Crypto helpers ----
  private deriveKey(): Buffer {
    return crypto.scryptSync(LICENSE_SECRET, 'iados-lic-salt', 32);
  }

  private encrypt(data: object): string {
    const key = this.deriveKey();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let enc = cipher.update(JSON.stringify(data), 'utf8');
    enc = Buffer.concat([enc, cipher.final()]);
    return Buffer.concat([iv, enc]).toString('hex');
  }

  private decrypt(code: string): any {
    try {
      const key = this.deriveKey();
      const buf = Buffer.from(code, 'hex');
      const iv = buf.subarray(0, 16);
      const enc = buf.subarray(16);
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
      let dec = decipher.update(enc);
      dec = Buffer.concat([dec, decipher.final()]);
      return JSON.parse(dec.toString('utf8'));
    } catch {
      throw new BadRequestException('Codigo de activacion invalido');
    }
  }

  formatCode(raw: string): string {
    return raw.match(/.{1,5}/g)?.join('-') || raw;
  }

  unformatCode(formatted: string): string {
    return formatted.replace(/[-\s]/g, '');
  }

  // ---- Installation code ----
  generateInstallCode(tenantId: number): string {
    const hmac = crypto.createHmac('sha256', LICENSE_SECRET)
      .update(`${tenantId}-${Date.now()}-${Math.random()}`)
      .digest('hex').substring(0, 8).toUpperCase();
    return `INS-${hmac}`;
  }

  // ---- Generate activation code (SUPERADMIN) ----
  generarCodigoActivacion(data: {
    tenant_id: number;
    plan: string;
    meses: number;           // 0 = permanente
    max_tiendas?: number;
    max_usuarios?: number;
    features?: string[];
    grace_days?: number;
    offline_allowed?: boolean;
    machine_locked?: boolean;
  }): string {
    return this.encrypt(this.armarPayload(data));
  }

  /** Arma el contenido de la licencia. `desde` permite renovar sumando a la vigencia actual. */
  private armarPayload(data: {
    tenant_id: number;
    plan: string;
    meses: number;
    max_tiendas?: number;
    max_usuarios?: number;
    features?: string[];
    grace_days?: number;
    offline_allowed?: boolean;
    machine_locked?: boolean;
  }, desde?: Date): any {
    const defaults = PLAN_DEFAULTS[data.plan] || PLAN_DEFAULTS.basico;
    const meses = Number(data.meses) || 0;
    const permanente = meses === 0;
    const now = new Date();
    const fin = permanente ? null : new Date(desde && desde > now ? desde : now);
    if (fin) fin.setMonth(fin.getMonth() + meses);

    const payload: any = {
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

  // ---- Apply decoded payload to a license record ----
  private applyPayload(lic: Licencia, payload: any, machineFingerprint?: string) {
    lic.codigo_activacion = this.encrypt(payload); // re-encrypt if needed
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
    lic.estado = LicenciaEstado.ACTIVA;
    lic.activated_at = new Date();
    lic.last_heartbeat = new Date();

    if (lic.machine_locked && machineFingerprint) {
      if (lic.machine_fingerprint && lic.machine_fingerprint !== machineFingerprint) {
        throw new BadRequestException('Esta licencia ya está vinculada a otro equipo. Contacta al administrador.');
      }
      lic.machine_fingerprint = machineFingerprint;
    }
  }

  // ---- Activate license (CLIENT) ----
  async activar(tenantId: number, codigoFormateado: string, machineFingerprint?: string) {
    if (!tenantId) throw new BadRequestException('Elige primero el cliente al que pertenece la licencia');
    const raw = this.unformatCode(codigoFormateado);
    const payload = this.decrypt(raw);
    // Note: payload.t (tenant_id en el código) no se valida contra tenantId local.
    // El código EXE offline siempre tiene tenant_id=1 en local, pero el superadmin
    // lo genera desde el VPS donde tenant_id puede ser distinto.
    // La seguridad está en el cifrado AES-256 con LICENSE_SECRET.

    let lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
    if (!lic) {
      lic = this.repo.create({
        tenant_id: tenantId,
        codigo_instalacion: this.generateInstallCode(tenantId),
      });
    }

    // Store the raw code then apply payload
    lic.codigo_activacion = raw;
    this.applyPayload(lic, payload, machineFingerprint);
    const guardada = await this.repo.save(lic);
    this.olvidarBloqueo(tenantId);
    return guardada;
  }

  // ---- Generate one-time activation token (SUPERADMIN) ----
  async generarToken(licenciaId: number, activationCode: string): Promise<{ token: string }> {
    const lic = await this.repo.findOneOrFail({ where: { id: licenciaId } });
    // Validate the code is valid (can be decrypted)
    this.decrypt(this.unformatCode(activationCode));

    const token = uuid().replace(/-/g, '');
    const expires = new Date();
    expires.setHours(expires.getHours() + 48);

    lic.activation_token = token;
    lic.activation_token_code = this.unformatCode(activationCode);
    lic.activation_token_expires = expires;
    lic.activation_token_used = false;
    await this.repo.save(lic);
    return { token };
  }

  // ---- Activate via one-time token (CLIENT / public) ----
  async activarConToken(token: string, machineFingerprint?: string) {
    const lic = await this.repo.findOne({ where: { activation_token: token } });
    if (!lic) throw new BadRequestException('Token de activación inválido');
    if (lic.activation_token_used) throw new BadRequestException('Este enlace ya fue utilizado');
    if (!lic.activation_token_expires || new Date() > lic.activation_token_expires) {
      throw new BadRequestException('El enlace de activación ha expirado (válido 48 h)');
    }

    const payload = this.decrypt(lic.activation_token_code);
    lic.codigo_activacion = lic.activation_token_code;
    this.applyPayload(lic, payload, machineFingerprint);
    lic.activation_token_used = true;
    const guardada = await this.repo.save(lic);
    this.olvidarBloqueo(lic.tenant_id);
    return guardada;
  }

  // ---- Get or create trial license ----
  async getOrCreateTrial(tenantId: number): Promise<Licencia> {
    let lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
    if (lic) return this.refreshEstado(lic);

    const now = new Date();
    const fin = new Date(now);
    fin.setDate(fin.getDate() + 30);

    lic = await this.repo.save(this.repo.create({
      tenant_id: tenantId,
      codigo_instalacion: this.generateInstallCode(tenantId),
      plan: LicenciaPlan.PRO,
      features: PLAN_DEFAULTS.pro.features,
      max_tiendas: 2,
      max_usuarios: 5,
      fecha_inicio: now.toISOString().slice(0, 10),
      fecha_fin: fin.toISOString().slice(0, 10),
      grace_days: 7,
      offline_allowed: true,
      estado: LicenciaEstado.TRIAL,
    }));
    return lic;
  }

  // ---- Cliente nuevo: licencia de prueba que SÍ se exige al vencer ----
  // Si el cliente ya tenía una fila no se toca (nunca cambia a un cliente que ya existía).
  async crearParaClienteNuevo(tenantId: number): Promise<Licencia> {
    const existente = await this.repo.findOne({ where: { tenant_id: tenantId } });
    if (existente) return existente;
    const now = new Date();
    const fin = new Date(now);
    fin.setDate(fin.getDate() + 30);
    const lic = await this.repo.save(this.repo.create({
      tenant_id: tenantId,
      codigo_instalacion: this.generateInstallCode(tenantId),
      plan: LicenciaPlan.PRO,
      features: PLAN_DEFAULTS.pro.features,
      max_tiendas: 2,
      max_usuarios: 5,
      fecha_inicio: fechaLocal(now),
      fecha_fin: fechaLocal(fin),
      grace_days: 7,
      offline_allowed: true,
      estado: LicenciaEstado.TRIAL,
      obligatoria: true,
    }));
    this.olvidarBloqueo(tenantId);
    return lic;
  }

  // ---- SUPERADMIN: activar o renovar en un clic, sin códigos ----
  // Si la licencia sigue vigente, los meses se suman a partir de su fecha de fin.
  async activarDirecto(id: number, data: {
    plan?: string;
    meses?: number;
    max_tiendas?: number;
    max_usuarios?: number;
    grace_days?: number;
    offline_allowed?: boolean;
    machine_locked?: boolean;
  }) {
    const lic = await this.repo.findOne({ where: { id } });
    if (!lic) throw new NotFoundException('Licencia no encontrada');
    const plan = data.plan && PLAN_DEFAULTS[data.plan] ? data.plan : (lic.plan || 'basico');
    const meses = data.meses === undefined || data.meses === null ? 12 : Math.max(0, Math.floor(Number(data.meses) || 0));
    const v = this.vigencia(lic);
    const vigente = lic.estado === LicenciaEstado.ACTIVA && !lic.permanente && !!v.fin && v.fin > new Date();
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

  // ---- Cobro en línea: una suscripción pagada extiende la licencia del cliente ----
  // Nunca acorta la vigencia, ni toca una licencia permanente o suspendida por el superadmin.
  async extenderPorSuscripcion(tenantId: number, d: { hasta: Date; plan?: string; max_tiendas?: number; max_usuarios?: number }) {
    if (!tenantId || !d?.hasta) return null;
    const lic = await this.getOrCreateTrial(tenantId);
    if (lic.permanente || lic.estado === LicenciaEstado.SUSPENDIDA) return lic;
    const plan = d.plan && PLAN_DEFAULTS[d.plan] ? d.plan : (lic.plan || 'basico');
    const actual = this.finDelDia(lic.fecha_fin);
    const nuevo = this.finDelDia(fechaLocal(d.hasta));
    const hasta = actual && nuevo && actual > nuevo ? actual : nuevo;
    const mt = d.max_tiendas ?? lic.max_tiendas;
    const mu = d.max_usuarios ?? lic.max_usuarios;
    if (lic.estado === LicenciaEstado.ACTIVA && actual && hasta && actual.getTime() === hasta.getTime()
      && lic.plan === plan && lic.max_tiendas === mt && lic.max_usuarios === mu) return lic;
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

  // ---- Fechas: la licencia vale TODO el último día (no desde la medianoche UTC) ----
  private finDelDia(fecha: any): Date | null {
    if (!fecha) return null;
    if (fecha instanceof Date) return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 23, 59, 59);
    const m = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) { const d = new Date(fecha); return isNaN(d.getTime()) ? null : d; }
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
  }

  private vigencia(lic: Licencia) {
    const hoy = new Date();
    const dia = 1000 * 60 * 60 * 24;
    const fin = lic.permanente ? null : this.finDelDia(lic.fecha_fin);
    if (!fin) return { fin: null as Date | null, diasRestantes: 9999, enGrace: false, diasGraceRestantes: 0, expirada: false };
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

  /** null = puede operar. Solo las licencias obligatorias llegan a bloquear. */
  private calcularBloqueo(lic: Licencia | null): MotivoBloqueo | null {
    if (!lic || !lic.obligatoria) return null;
    if (lic.estado === LicenciaEstado.SUSPENDIDA) return 'LICENSE_SUSPENDED';
    if (lic.permanente) return null;
    return this.vigencia(lic).expirada ? 'LICENSE_EXPIRED' : null;
  }

  /** Lo consulta el interceptor en cada escritura. Solo lee: nunca crea filas. */
  async motivoDeBloqueo(tenantId: number): Promise<MotivoBloqueo | null> {
    const id = Number(tenantId);
    if (!id) return null;
    const ahora = Date.now();
    const guardado = this.cacheBloqueo.get(id);
    if (guardado && guardado.hasta > ahora) return guardado.motivo;
    const lic = await this.repo.findOne({ where: { tenant_id: id } });
    const motivo = this.calcularBloqueo(lic);
    this.cacheBloqueo.set(id, { hasta: ahora + CACHE_BLOQUEO_MS, motivo });
    return motivo;
  }

  /** Estado para quien no pertenece a ningún cliente (superadmin): nunca bloquea. */
  estadoSinCliente() {
    return {
      id: null, tenant_id: null, codigo_instalacion: null, plan: 'enterprise', features: [] as string[],
      max_tiendas: null, max_usuarios: null, fecha_inicio: null, fecha_fin: null, grace_days: 0,
      estado: LicenciaEstado.ACTIVA, dias_restantes: null, en_grace: false, dias_grace_restantes: 0,
      expirada: false, solo_lectura: false, bloqueada: false, suspendida: false, obligatoria: false,
      offline_allowed: true, permanente: true, machine_locked: false, machine_fingerprint_set: false,
    };
  }

  // ---- Refresh state based on dates ----
  private async refreshEstado(lic: Licencia): Promise<Licencia> {
    if (lic.estado === LicenciaEstado.SUSPENDIDA) return lic;
    if (lic.permanente) {
      if (lic.estado !== LicenciaEstado.ACTIVA) { lic.estado = LicenciaEstado.ACTIVA; await this.repo.save(lic); }
      return lic;
    }
    const hoy = new Date();
    const fin = this.finDelDia(lic.fecha_fin);
    if (!fin) return lic;
    const graceEnd = new Date(fin);
    graceEnd.setDate(graceEnd.getDate() + (Number(lic.grace_days) || 0));

    let nuevoEstado = lic.estado;
    if (hoy <= fin) {
      nuevoEstado = lic.estado === LicenciaEstado.TRIAL ? LicenciaEstado.TRIAL : LicenciaEstado.ACTIVA;
    } else if (hoy <= graceEnd) {
      nuevoEstado = lic.estado; // keep current, grace period active
    } else {
      nuevoEstado = LicenciaEstado.EXPIRADA;
    }

    if (nuevoEstado !== lic.estado) {
      lic.estado = nuevoEstado;
      await this.repo.save(lic);
    }
    return lic;
  }

  // ---- License status (public, for frontend) ----
  async getEstado(tenantId: number) {
    if (!tenantId) return this.estadoSinCliente();
    const lic = await this.getOrCreateTrial(tenantId);
    const { diasRestantes, enGrace, diasGraceRestantes, expirada } = this.vigencia(lic);
    const suspendida = lic.estado === LicenciaEstado.SUSPENDIDA;

    // Licencia exigida: bloquea igual que el servidor (vencida o suspendida).
    // Cliente anterior: se conserva tal cual el cálculo de siempre.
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

  // ---- Heartbeat (online check) ----
  async heartbeat(tenantId: number) {
    if (!tenantId) return this.estadoSinCliente();
    const lic = await this.repo.findOne({ where: { tenant_id: tenantId } });
    if (lic) {
      lic.last_heartbeat = new Date();
      await this.repo.save(lic);
    }
    return this.getEstado(tenantId);
  }

  // ---- SUPERADMIN: list all licenses ----
  async findAll() {
    const licencias = await this.repo.find({ order: { created_at: 'DESC' } });
    const result: Licencia[] = [];
    for (const lic of licencias) {
      await this.refreshEstado(lic);
      result.push(lic);
    }
    return result;
  }

  // ---- SUPERADMIN: get one ----
  async findOne(id: number) {
    return this.repo.findOne({ where: { id } });
  }

  // ---- SUPERADMIN: suspend ----
  async suspender(id: number) {
    const lic = await this.repo.findOneOrFail({ where: { id } });
    lic.estado = LicenciaEstado.SUSPENDIDA;
    const guardada = await this.repo.save(lic);
    this.olvidarBloqueo(lic.tenant_id);
    return guardada;
  }

  // ---- SUPERADMIN: reactivate ----
  async reactivar(id: number) {
    const lic = await this.repo.findOneOrFail({ where: { id } });
    lic.estado = LicenciaEstado.ACTIVA;
    const guardada = await this.repo.save(lic);
    this.olvidarBloqueo(lic.tenant_id);
    return guardada;
  }

  // ---- SUPERADMIN: update license directly ----
  async update(id: number, data: Partial<Licencia>) {
    const { id: _id, created_at, updated_at, ...clean } = data as any;
    await this.repo.update(id, clean);
    this.olvidarBloqueo();
    return this.repo.findOne({ where: { id } });
  }

  // ---- SUPERADMIN: delete ----
  async remove(id: number) {
    this.olvidarBloqueo();
    return this.repo.delete(id);
  }

  // ---- Check feature access ----
  async hasFeature(tenantId: number, feature: string): Promise<boolean> {
    const estado = await this.getEstado(tenantId);
    if (estado.bloqueada) return false;
    return estado.features.includes(feature);
  }
}
