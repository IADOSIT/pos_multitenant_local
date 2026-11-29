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
exports.CobroService = exports.EVENTOS_STRIPE = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const schedule_1 = require("@nestjs/schedule");
const typeorm_2 = require("typeorm");
const crypto_1 = require("crypto");
const licencias_service_1 = require("../licencias/licencias.service");
const banderas_util_1 = require("../../common/utils/banderas.util");
const avisos_1 = require("./avisos");
const cfdi_express_1 = require("./cfdi-express");
const fiscal_1 = require("./fiscal");
const reglas_1 = require("./reglas");
const stripe_1 = require("./stripe");
const BANDERA = 'cobro_enabled';
const RUTA_PLAN = '/plan';
const ESPERA_CONFIRMACION_MIN = 10;
const NOTA_AVISO = 'Cobro procesado por Stripe. Precios en pesos mexicanos con IVA incluido.';
const MENSAJE_FACTURA_DEMORADA = 'Tu factura está en proceso: la emitiremos en cuanto resolvamos un detalle de nuestro lado. No necesitas hacer nada.';
exports.EVENTOS_STRIPE = [
    'checkout.session.completed',
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted',
    'customer.subscription.paused',
    'customer.subscription.resumed',
    'invoice.paid',
    'invoice.payment_failed',
    'charge.refunded',
];
const PLANES_INICIALES = [
    { clave: 'basico', nombre: 'Básico', descripcion: '1 tienda y hasta 3 usuarios.', mensual: 375.84, anual: 3758.4, licencia: 'basico', tiendas: 1, usuarios: 3, orden: 1 },
    { clave: 'negocio', nombre: 'Negocio', descripcion: 'Hasta 3 tiendas y 10 usuarios.', mensual: 752.84, anual: 7528.4, licencia: 'pro', tiendas: 3, usuarios: 10, orden: 2 },
    { clave: 'empresa', nombre: 'Empresa', descripcion: 'Tiendas y usuarios sin límite práctico.', mensual: 1506.84, anual: 15068.4, licencia: 'enterprise', tiendas: 999, usuarios: 999, orden: 3 },
];
const COLUMNAS_PAGO = `id, concepto, plan, periodicidad, monto, periodo_inicio, periodo_fin, pagado_en, forma_pago, recibo_url,
  cfdi_estado, cfdi_uuid, cfdi_serie, cfdi_folio, cfdi_error, cfdi_emitida_en, (cfdi_dudoso_en IS NOT NULL) AS cfdi_confirmando,
  reembolsado, reembolsado_en, cfdi_por_cancelar AS cfdi_por_ajustar, cfdi_retencion_isr`;
const num = (v) => (v === null || v === undefined ? 0 : Number(v));
const numONull = (v) => (v === null || v === undefined ? null : Number(v));
const bool = (v) => v === true || v === 1 || v === '1';
const fecha = (v) => (v ? new Date(v) : null);
function err(codigo, mensaje, status = common_1.HttpStatus.BAD_REQUEST) {
    return new common_1.HttpException({ statusCode: status, codigo, message: mensaje }, status);
}
function destinoDePrueba(correo) {
    return /@(example\.(com|org|net)|.*\.(test|local|invalid))$/i.test(correo);
}
const correoValido = (c) => typeof c === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
function finDeDiaCdmx(dia) {
    if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia))
        return null;
    return new Date(`${dia}T23:59:59-06:00`);
}
let CobroService = class CobroService {
    constructor(ds, licencias) {
        this.ds = ds;
        this.licencias = licencias;
        this.logger = new common_1.Logger('Cobro');
        this.memo = null;
        this.memoEn = 0;
    }
    async onModuleInit() {
        try {
            await this.ds.query(`INSERT IGNORE INTO cobro_config (id, activo, cfdi_serie, regimen_emisor, facturacion_activa, whatsapp_activo, app_nombre) VALUES (1, 0, 'POS', '626', 0, 0, 'POS-iaDoS')`);
            const [n] = await this.ds.query('SELECT COUNT(*) AS n FROM cobro_planes');
            if (!num(n?.n)) {
                for (const p of PLANES_INICIALES) {
                    await this.ds.query(`INSERT IGNORE INTO cobro_planes (clave, nombre, descripcion, precio_mensual, precio_anual, licencia_plan, max_tiendas, max_usuarios, activo, orden)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`, [p.clave, p.nombre, p.descripcion, p.mensual, p.anual, p.licencia, p.tiendas, p.usuarios, p.orden]);
                }
            }
            const v = await this.vigente();
            const s = this.servicio(v);
            this.logger.log(s.cobro ? `Cobro en línea activo${s.modoPrueba ? ' (modo de prueba)' : ''}.` : `Cobro en línea apagado: ${s.motivo}`);
        }
        catch (e) {
            this.logger.warn(`No se pudo preparar el cobro: ${e.message}`);
        }
    }
    llave() {
        const base = process.env.COBRO_SECRET || process.env.JWT_SECRET || 'CAMBIAR_EN_PRODUCCION_iados_jwt_secret_key_2024';
        return (0, crypto_1.createHash)('sha256').update(`cobro::${base}`).digest();
    }
    cifrar(texto) {
        const iv = (0, crypto_1.randomBytes)(12);
        const c = (0, crypto_1.createCipheriv)('aes-256-gcm', this.llave(), iv);
        const enc = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
        return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
    }
    descifrar(valor) {
        if (!valor)
            return '';
        try {
            const [v, iv, tag, enc] = valor.split(':');
            if (v !== 'v1')
                return '';
            const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.llave(), Buffer.from(iv, 'base64'));
            d.setAuthTag(Buffer.from(tag, 'base64'));
            return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
        }
        catch {
            return '';
        }
    }
    async vigente() {
        if (this.memo && Date.now() - this.memoEn < 30_000)
            return this.memo;
        const [cfg] = await this.ds.query('SELECT * FROM cobro_config WHERE id = 1');
        const c = cfg || {};
        const version = c.actualizado_en ? new Date(c.actualizado_en).getTime() : 0;
        if (this.memo && this.memo.version === version) {
            this.memoEn = Date.now();
            this.memo.cfg = c;
            return this.memo;
        }
        const app = String(c.app_nombre || 'POS-iaDoS');
        const url = String(c.app_url || process.env.APP_URL || 'https://pos.iados.online').replace(/\/+$/, '');
        this.memo = {
            version,
            cfg: c,
            stripe: new stripe_1.StripeCliente(this.descifrar(c.stripe_llave)),
            webhook: this.descifrar(c.stripe_webhook),
            cfdi: new cfdi_express_1.CfdiExpressCliente(this.descifrar(c.cfdi_llave)),
            avisos: new avisos_1.Avisos({
                appNombre: app,
                appUrl: url,
                resendKey: this.descifrar(c.resend_llave) || null,
                remitente: c.correo_remitente || null,
                twilioSid: c.twilio_sid || null,
                twilioToken: this.descifrar(c.twilio_token) || null,
                twilioFrom: c.twilio_from || null,
                twilioServicio: c.twilio_servicio || null,
                plantillaCuenta: c.twilio_plantilla_cuenta || null,
            }),
            app,
            url,
        };
        this.memoEn = Date.now();
        return this.memo;
    }
    olvidar() {
        this.memo = null;
        this.memoEn = 0;
    }
    servicio(v) {
        const activo = bool(v.cfg.activo);
        let motivo = null;
        if (!activo)
            motivo = 'El cobro en línea está apagado (Superadmin › Cobro y facturación).';
        else if (!v.stripe.configurado || !v.webhook)
            motivo = 'Falta la llave secreta y el secreto del webhook de Stripe.';
        else if (!v.stripe.modoPrueba && !v.avisos.correoActivo)
            motivo = 'Con llave real de Stripe se necesita correo (Resend) para los avisos de renovación.';
        const facturacion = activo && v.cfdi.configurado && bool(v.cfg.facturacion_activa);
        return {
            activo,
            cobro: motivo === null,
            modoPrueba: v.stripe.configurado ? v.stripe.modoPrueba : false,
            facturacion,
            facturacionPrueba: facturacion && v.cfdi.modoPrueba,
            correo: v.avisos.correoActivo,
            whatsapp: bool(v.cfg.whatsapp_activo) && v.avisos.whatsappActivo,
            motivo,
        };
    }
    retieneIsr(v, rfc) {
        return (0, fiscal_1.aplicaRetencionIsr)(String(v.cfg.regimen_emisor || '626'), rfc);
    }
    precioPersonaMoral(v, precio) {
        return String(v.cfg.regimen_emisor || '626') === '626' ? (0, fiscal_1.netoConRetencion)(precio) : null;
    }
    async uno(db, sql, params = []) {
        const r = await db.query(sql, params);
        return (Array.isArray(r) ? r[0] : null) ?? null;
    }
    async cambios(db, sql, params = []) {
        const r = await db.query(sql, params);
        return { affectedRows: num(r?.affectedRows), insertId: num(r?.insertId) };
    }
    async pago(db, id) {
        return this.uno(db, 'SELECT * FROM cobro_pagos WHERE id = ?', [id]);
    }
    async empresaDe(scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.ds, scope, BANDERA);
        const e = await this.uno(this.ds, 'SELECT id, tenant_id, nombre FROM empresas WHERE id = ?', [scope.empresa_id]);
        if (!e)
            throw err('NO_ENCONTRADO', 'Empresa no encontrada.', common_1.HttpStatus.NOT_FOUND);
        return { empresaId: Number(e.id), tenantId: Number(e.tenant_id), nombre: e.nombre };
    }
    usuarioDe(scope) {
        const id = Number(scope?.id || scope?.sub);
        return Number.isInteger(id) && id > 0 ? id : null;
    }
    exigirCobro(v) {
        if (!this.servicio(v).cobro) {
            throw err('COBRO_NO_DISPONIBLE', 'La contratación en línea aún no está disponible. Escríbenos y te ayudamos a activar tu plan.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
    exigirStripe(v) {
        if (!bool(v.cfg.activo) || !v.stripe.configurado) {
            throw err('COBRO_NO_DISPONIBLE', 'El cobro en línea no está disponible en este momento. Escríbenos y lo resolvemos.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
    errorStripe(e, que) {
        if (e instanceof common_1.HttpException)
            throw e;
        if (e instanceof stripe_1.StripeError && e.status === 402) {
            throw err('PAGO_RECHAZADO', 'Tu banco rechazó el cargo, así que no hicimos ningún cambio. Actualiza tu tarjeta en Plan y facturación e intenta de nuevo.', common_1.HttpStatus.CONFLICT);
        }
        this.logger.error(`Stripe (${que}): ${e instanceof Error ? e.message : String(e)}`);
        throw err('STRIPE_ERROR', `No pudimos ${que} con el procesador de pagos. Intenta de nuevo en unos minutos.`, common_1.HttpStatus.BAD_GATEWAY);
    }
    presentarPlan(v, p) {
        const mensual = num(p.precio_mensual);
        const anual = num(p.precio_anual);
        return {
            clave: p.clave,
            nombre: p.nombre,
            descripcion: p.descripcion,
            max_tiendas: num(p.max_tiendas),
            max_usuarios: num(p.max_usuarios),
            precio_mensual: mensual,
            precio_anual: anual,
            desglose_mensual: (0, fiscal_1.desglosarIva)(mensual),
            desglose_anual: (0, fiscal_1.desglosarIva)(anual),
            ahorro_anual: Math.max(0, Math.round((mensual * 12 - anual) * 100) / 100),
            precio_mensual_pm: this.precioPersonaMoral(v, mensual),
            precio_anual_pm: this.precioPersonaMoral(v, anual),
            activo: bool(p.activo),
        };
    }
    async pruebaDe(db, tenantId) {
        const l = await this.uno(db, `SELECT estado, DATE_FORMAT(fecha_fin, '%Y-%m-%d') AS fin FROM licencias WHERE tenant_id = ? ORDER BY id DESC LIMIT 1`, [tenantId]);
        const fin = finDeDiaCdmx(l?.fin);
        const enPrueba = l?.estado === 'trial' && !!fin && fin.getTime() > Date.now();
        return { enPrueba, fin: l?.estado === 'trial' ? fin : null, estado: l?.estado ?? null, suspendida: l?.estado === 'suspendida' };
    }
    async estado(scope) {
        const { empresaId, tenantId } = await this.empresaDe(scope);
        const v = await this.vigente();
        const prueba = await this.pruebaDe(this.ds, tenantId);
        const lic = await this.uno(this.ds, `SELECT plan, estado, DATE_FORMAT(fecha_fin, '%Y-%m-%d') AS fin, permanente FROM licencias WHERE tenant_id = ? ORDER BY id DESC LIMIT 1`, [tenantId]);
        const sus = await this.uno(this.ds, `SELECT s.*, p.nombre AS plan_nombre, p.max_tiendas, p.max_usuarios FROM cobro_suscripciones s LEFT JOIN cobro_planes p ON p.clave = s.plan WHERE s.empresa_id = ?`, [empresaId]);
        const datos = await this.uno(this.ds, 'SELECT rfc, razon_social, regimen, cp, uso_cfdi, correo, actualizado_en FROM cobro_datos_fiscales WHERE empresa_id = ?', [empresaId]);
        const pagos = await this.ds.query(`SELECT ${COLUMNAS_PAGO} FROM cobro_pagos WHERE empresa_id = ? ORDER BY pagado_en DESC LIMIT 36`, [empresaId]);
        const planes = await this.ds.query('SELECT * FROM cobro_planes WHERE activo = 1 OR clave = ? ORDER BY orden, precio_mensual', [sus?.plan ?? '']);
        const pref = await this.uno(this.ds, 'SELECT whatsapp_avisos FROM cobro_empresas WHERE empresa_id = ?', [empresaId]);
        return {
            servicio: this.servicio(v),
            licencia: lic ? { plan: lic.plan, estado: lic.estado, fecha_fin: lic.fin, permanente: bool(lic.permanente) } : null,
            prueba: { activa: prueba.enPrueba, fin: prueba.fin },
            suscripcion: sus
                ? {
                    plan: sus.plan,
                    plan_nombre: sus.plan_nombre ?? sus.plan,
                    max_tiendas: num(sus.max_tiendas),
                    max_usuarios: num(sus.max_usuarios),
                    periodicidad: sus.periodicidad,
                    monto: num(sus.monto),
                    estado: sus.estado,
                    periodo_fin: sus.periodo_fin,
                    cancelar_al_fin: bool(sus.cancelar_al_fin),
                    cancelada_en: sus.cancelada_en,
                    tarjeta: !!sus.stripe_cliente,
                    retencion_isr: bool(sus.retencion_isr),
                }
                : null,
            retencion_isr_pm: String(v.cfg.regimen_emisor || '626') === '626',
            datos_fiscales: datos,
            pagos: (pagos || []).map((p) => ({
                ...p,
                monto: num(p.monto),
                reembolsado: num(p.reembolsado),
                cfdi_retencion_isr: numONull(p.cfdi_retencion_isr),
                cfdi_confirmando: bool(p.cfdi_confirmando),
                cfdi_por_ajustar: bool(p.cfdi_por_ajustar),
            })),
            uso: await this.uso(this.ds, empresaId),
            planes: (planes || []).map((p) => this.presentarPlan(v, p)),
            regimenes: fiscal_1.REGIMENES.map(([clave, nombre, tipo]) => ({ clave, nombre, tipo })),
            whatsapp_avisos: bool(pref?.whatsapp_avisos),
        };
    }
    async uso(db, empresaId) {
        const t = await this.uno(db, 'SELECT COUNT(*) AS n FROM tiendas WHERE empresa_id = ? AND activo = 1', [empresaId]);
        const u = await this.uno(db, `SELECT COUNT(*) AS n FROM users WHERE empresa_id = ? AND activo = 1 AND rol <> 'superadmin'`, [empresaId]);
        return { tiendas: num(t?.n), usuarios: num(u?.n) };
    }
    exigirCapacidad(uso, plan) {
        if (uso.tiendas > num(plan.max_tiendas)) {
            throw err('PLAN_INSUFICIENTE', `Tienes ${uso.tiendas} tiendas activas y el plan ${plan.nombre} incluye hasta ${plan.max_tiendas}. Elige un plan mayor.`, common_1.HttpStatus.CONFLICT);
        }
        if (uso.usuarios > num(plan.max_usuarios)) {
            throw err('PLAN_INSUFICIENTE', `Tienes ${uso.usuarios} usuarios activos y el plan ${plan.nombre} incluye hasta ${plan.max_usuarios}. Elige un plan mayor o desactiva usuarios.`, common_1.HttpStatus.CONFLICT);
        }
    }
    async preferencias(scope, dto) {
        const { empresaId } = await this.empresaDe(scope);
        const w = dto?.whatsapp_avisos === true ? 1 : 0;
        await this.ds.query('INSERT INTO cobro_empresas (empresa_id, whatsapp_avisos) VALUES (?, ?) ON DUPLICATE KEY UPDATE whatsapp_avisos = VALUES(whatsapp_avisos)', [empresaId, w]);
        return { ok: true, mensaje: w ? 'Recibirás los avisos de tu cuenta también por WhatsApp.' : 'Ya no recibirás avisos por WhatsApp.' };
    }
    async prepararConsentimiento(db, v, empresaId, tenantId, accion, planClave, periodicidad) {
        const sus = await this.uno(db, 'SELECT * FROM cobro_suscripciones WHERE empresa_id = ?', [empresaId]);
        const ahora = new Date();
        const app = v.app;
        if (accion === 'contratar') {
            if (!planClave || (periodicidad !== 'mensual' && periodicidad !== 'anual'))
                throw err('DATOS_INVALIDOS', 'Elige un plan y si pagarás mensual o anual.');
            const plan = await this.uno(db, 'SELECT * FROM cobro_planes WHERE clave = ? AND activo = 1', [planClave]);
            if (!plan)
                throw err('PLAN_NO_ENCONTRADO', 'Ese plan no está disponible.', common_1.HttpStatus.NOT_FOUND);
            const prueba = await this.pruebaDe(db, tenantId);
            const finPrueba = (0, reglas_1.finDePruebaParaStripe)(prueba.enPrueba, prueba.fin, ahora);
            const monto = periodicidad === 'anual' ? num(plan.precio_anual) : num(plan.precio_mensual);
            const montoPm = this.precioPersonaMoral(v, monto);
            const texto = (0, reglas_1.textoConsentimiento)({ app, accion, plan: plan.nombre, periodicidad, monto, fecha: finPrueba ?? ahora, inmediato: !finPrueba, montoPersonaMoral: montoPm });
            return { accion, plan, periodicidad, monto, montoPm, finPrueba, texto, sus, prueba };
        }
        if (!sus || !sus.stripe_suscripcion || sus.estado === 'cancelada' || sus.estado === 'pendiente') {
            throw err('SIN_SUSCRIPCION', 'No tienes un plan contratado.', common_1.HttpStatus.CONFLICT);
        }
        const fechaSig = fecha(sus.periodo_fin) ?? ahora;
        const per = (sus.periodicidad === 'anual' ? 'anual' : 'mensual');
        if (accion === 'reanudar') {
            const plan = await this.uno(db, 'SELECT * FROM cobro_planes WHERE clave = ?', [sus.plan]);
            const texto = (0, reglas_1.textoConsentimiento)({ app, accion, plan: plan?.nombre ?? sus.plan, periodicidad: per, monto: num(sus.monto), fecha: fechaSig, retencion: bool(sus.retencion_isr) });
            return { accion, plan: plan ?? { clave: sus.plan, nombre: sus.plan }, periodicidad: per, monto: num(sus.monto), montoPm: null, finPrueba: null, texto, sus, prueba: null };
        }
        if (!planClave)
            throw err('DATOS_INVALIDOS', 'Elige el nuevo plan.');
        const plan = await this.uno(db, 'SELECT * FROM cobro_planes WHERE clave = ? AND activo = 1', [planClave]);
        if (!plan)
            throw err('PLAN_NO_ENCONTRADO', 'Ese plan no está disponible.', common_1.HttpStatus.NOT_FOUND);
        const precio = per === 'anual' ? num(plan.precio_anual) : num(plan.precio_mensual);
        const monto = bool(sus.retencion_isr) ? (0, fiscal_1.netoConRetencion)(precio) : precio;
        const texto = (0, reglas_1.textoConsentimiento)({ app, accion, plan: plan.nombre, periodicidad: per, monto, fecha: fechaSig, retencion: bool(sus.retencion_isr), subida: monto > num(sus.monto) });
        return { accion, plan, periodicidad: per, monto, montoPm: null, finPrueba: null, texto, sus, prueba: null };
    }
    async consentimiento(scope, q) {
        const { empresaId, tenantId } = await this.empresaDe(scope);
        const v = await this.vigente();
        const accion = (['contratar', 'cambiar_plan', 'reanudar'].includes(q?.accion) ? q.accion : 'contratar');
        const c = await this.prepararConsentimiento(this.ds, v, empresaId, tenantId, accion, q?.plan, q?.periodicidad);
        return {
            texto: c.texto,
            monto: c.monto,
            monto_pm: c.montoPm,
            retencion_isr: accion !== 'contratar' && bool(c.sus?.retencion_isr),
            periodicidad: c.periodicidad,
            plan: c.plan?.clave,
            primer_cargo: c.finPrueba ?? (accion === 'contratar' ? new Date() : c.sus?.periodo_fin),
        };
    }
    async guardarConsentimiento(db, empresaId, usuarioId, c, ip, agente) {
        await db.query('INSERT INTO cobro_consentimientos (empresa_id, usuario_id, accion, plan, periodicidad, monto, texto, ip, agente) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [empresaId, usuarioId, c.accion, c.plan?.clave ?? '', c.periodicidad, c.monto, c.texto, ip?.slice(0, 60) ?? null, agente?.slice(0, 300) ?? null]);
    }
    async asegurarPrecio(v, clave, periodicidad, retencion = false) {
        return this.ds.transaction(async (m) => {
            const p = await this.uno(m, 'SELECT * FROM cobro_planes WHERE clave = ? FOR UPDATE', [clave]);
            if (!p)
                throw err('PLAN_NO_ENCONTRADO', 'Ese plan no está disponible.', common_1.HttpStatus.NOT_FOUND);
            const columna = `stripe_precio_${periodicidad === 'anual' ? 'anual' : 'mensual'}${retencion ? '_pm' : ''}`;
            if (p[columna])
                return p[columna];
            let producto = p.stripe_producto;
            if (!producto) {
                const prod = await v.stripe.peticion('POST', '/v1/products', { name: `${v.app} ${p.nombre}`, metadata: { app: stripe_1.APP_STRIPE, plan: p.clave } }, `producto-${p.clave}`);
                producto = prod.id;
                await m.query('UPDATE cobro_planes SET stripe_producto = ? WHERE clave = ?', [producto, clave]);
            }
            const lista = periodicidad === 'anual' ? num(p.precio_anual) : num(p.precio_mensual);
            const monto = retencion ? (0, fiscal_1.netoConRetencion)(lista) : lista;
            const cent = Math.round(monto * 100);
            const precio = await v.stripe.peticion('POST', '/v1/prices', {
                product: producto,
                currency: 'mxn',
                unit_amount: cent,
                tax_behavior: 'inclusive',
                recurring: { interval: periodicidad === 'anual' ? 'year' : 'month' },
                nickname: `${p.nombre} ${periodicidad}${retencion ? ' (persona moral, neto de retención ISR)' : ''}`,
                metadata: retencion ? { app: stripe_1.APP_STRIPE, plan: p.clave, periodicidad, retencion_isr: '1' } : { app: stripe_1.APP_STRIPE, plan: p.clave, periodicidad },
            }, `precio-${p.clave}-${periodicidad}${retencion ? '-pm' : ''}-${cent}`);
            await m.query(`UPDATE cobro_planes SET ${columna} = ? WHERE clave = ?`, [precio.id, clave]);
            return precio.id;
        });
    }
    async suscribir(scope, dto, ip, agente) {
        const { empresaId, tenantId, nombre } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirCobro(v);
        const usuarioId = this.usuarioDe(scope);
        const c = await this.prepararConsentimiento(this.ds, v, empresaId, tenantId, 'contratar', dto?.plan, dto?.periodicidad);
        const emp = await this.uno(this.ds, 'SELECT activo FROM empresas WHERE id = ?', [empresaId]);
        if (!bool(emp?.activo) || c.prueba?.suspendida)
            throw err('CUENTA_INACTIVA', 'Tu cuenta no está activa. Escríbenos para revisarla.', common_1.HttpStatus.FORBIDDEN);
        if (c.sus && (c.sus.estado === 'activa' || c.sus.estado === 'atrasada')) {
            throw err('YA_TIENE_PLAN', 'Ya tienes un plan contratado. Puedes cambiarlo o reanudarlo desde esta misma pantalla.', common_1.HttpStatus.CONFLICT);
        }
        this.exigirCapacidad(await this.uso(this.ds, empresaId), c.plan);
        let retencion = false;
        if (dto?.factura) {
            const f = await this.uno(this.ds, 'SELECT rfc, regimen, razon_social, correo FROM cobro_datos_fiscales WHERE empresa_id = ?', [empresaId]);
            if (!f || !f.correo)
                throw err('FALTAN_DATOS_FISCALES', 'Para facturar necesitamos tus datos fiscales completos (incluido el correo para enviarte la factura). Guárdalos y vuelve a intentar.');
            const motivo = (0, fiscal_1.motivoDatosFiscales)(f.rfc, f.regimen, f.razon_social);
            if (motivo)
                throw err('DATOS_FISCALES_INVALIDOS', motivo);
            retencion = this.retieneIsr(v, f.rfc);
        }
        const monto = retencion ? (0, fiscal_1.netoConRetencion)(c.monto) : c.monto;
        const usuario = usuarioId ? await this.uno(this.ds, 'SELECT email FROM users WHERE id = ?', [usuarioId]) : null;
        const email = correoValido(usuario?.email) && !destinoDePrueba(usuario.email) ? usuario.email : null;
        if (c.sus?.estado === 'pendiente' && c.sus.stripe_cliente) {
            const yaPagada = await this.suscripcionYaPagada(v, empresaId, c.sus.stripe_cliente, c.sus.stripe_checkout).catch((e) => {
                this.logger.warn(`Revisión de pago previo de la empresa ${empresaId}: ${e.message}`);
                return false;
            });
            if (yaPagada)
                throw err('YA_TIENE_PLAN', 'Tu pago anterior ya se confirmó: tu plan está activo. Recarga la página.', common_1.HttpStatus.CONFLICT);
        }
        try {
            const precio = await this.asegurarPrecio(v, c.plan.clave, c.periodicidad, retencion);
            let cliente = c.sus?.stripe_cliente ?? null;
            if (!cliente) {
                const huella = (0, crypto_1.createHash)('sha256').update(`${nombre}|${email ?? ''}`).digest('hex').slice(0, 12);
                const cl = await v.stripe.peticion('POST', '/v1/customers', { name: String(nombre || 'Empresa').slice(0, 200), email: email ?? undefined, preferred_locales: ['es-419'], metadata: { app: stripe_1.APP_STRIPE, empresa_id: String(empresaId) } }, `cliente-${empresaId}-${huella}`);
                cliente = cl.id;
            }
            if (c.sus?.estado === 'pendiente' && c.sus.stripe_checkout) {
                await v.stripe.peticion('POST', `/v1/checkout/sessions/${encodeURIComponent(c.sus.stripe_checkout)}/expire`).catch(() => undefined);
            }
            const metadata = { app: stripe_1.APP_STRIPE, empresa_id: String(empresaId), plan: c.plan.clave, periodicidad: c.periodicidad };
            const sesion = await v.stripe.peticion('POST', '/v1/checkout/sessions', {
                mode: 'subscription',
                customer: cliente,
                client_reference_id: (0, stripe_1.referenciaEmpresa)(empresaId),
                line_items: [{ price: precio, quantity: 1 }],
                payment_method_types: ['card'],
                subscription_data: {
                    metadata: retencion ? { ...metadata, retencion_isr: '1' } : metadata,
                    trial_end: c.finPrueba ? Math.floor(c.finPrueba.getTime() / 1000) : undefined,
                },
                metadata,
                locale: 'es-419',
                custom_text: { submit: { message: c.texto.slice(0, 1200) } },
                success_url: `${v.url}${RUTA_PLAN}?pago=listo&sesion={CHECKOUT_SESSION_ID}`,
                cancel_url: `${v.url}${RUTA_PLAN}?pago=cancelado`,
            });
            if (!sesion.url)
                throw new stripe_1.StripeError('Stripe no devolvió la liga de pago.', 502);
            await this.ds.transaction(async (m) => {
                await m.query(`INSERT INTO cobro_suscripciones (tenant_id, empresa_id, plan, periodicidad, monto, estado, stripe_cliente, stripe_checkout, consentimiento_en, retencion_isr)
           VALUES (?, ?, ?, ?, ?, 'pendiente', ?, ?, NOW(), ?)
           ON DUPLICATE KEY UPDATE tenant_id = VALUES(tenant_id), plan = VALUES(plan), periodicidad = VALUES(periodicidad), monto = VALUES(monto),
             estado = 'pendiente', stripe_cliente = VALUES(stripe_cliente), stripe_checkout = VALUES(stripe_checkout), stripe_suscripcion = NULL,
             periodo_fin = NULL, cancelar_al_fin = 0, cancelada_en = NULL, consentimiento_en = NOW(), retencion_isr = VALUES(retencion_isr)`, [tenantId, empresaId, c.plan.clave, c.periodicidad, monto, cliente, sesion.id, retencion ? 1 : 0]);
                await this.guardarConsentimiento(m, empresaId, usuarioId, { ...c, monto }, ip, agente);
            });
            this.logger.log(`Empresa ${empresaId}: inicia contratación del plan ${c.plan.clave} (${c.periodicidad}).`);
            return { url: sesion.url };
        }
        catch (e) {
            this.errorStripe(e, 'iniciar el pago');
        }
    }
    async suscripcionYaPagada(v, empresaId, cliente, checkout) {
        if (checkout) {
            const ses = await v.stripe.peticion('GET', `/v1/checkout/sessions/${encodeURIComponent(checkout)}`);
            if (ses.status === 'complete' && ses.subscription && (0, stripe_1.empresaDeReferencia)(ses.client_reference_id) === empresaId) {
                const s = await this.sincronizar(v, ses.subscription, { empresaId, checkout: ses.id });
                if (s?.latest_invoice)
                    await this.registrarPago(v, s.latest_invoice);
                return !!s && (0, reglas_1.stripeOperativa)(s.status);
            }
        }
        const l = await v.stripe.peticion('GET', '/v1/subscriptions', { customer: cliente, status: 'all', limit: 10 });
        for (const sub of l.data ?? []) {
            if ((0, stripe_1.empresaDeMetadata)(sub.metadata) !== empresaId || !(0, reglas_1.stripeOperativa)(sub.status))
                continue;
            const s = await this.sincronizar(v, sub.id, { empresaId });
            if (s)
                return true;
        }
        return false;
    }
    async confirmar(scope, sesionId) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirStripe(v);
        if (!sesionId || !/^cs_[A-Za-z0-9_]+$/.test(sesionId))
            throw err('NO_ENCONTRADO', 'No encontramos esa sesión de pago.', common_1.HttpStatus.NOT_FOUND);
        let sesion;
        try {
            sesion = await v.stripe.peticion('GET', `/v1/checkout/sessions/${encodeURIComponent(sesionId)}`);
        }
        catch (e) {
            if (e instanceof stripe_1.StripeError && e.status === 404)
                throw err('NO_ENCONTRADO', 'No encontramos esa sesión de pago.', common_1.HttpStatus.NOT_FOUND);
            this.errorStripe(e, 'confirmar el pago');
        }
        if ((0, stripe_1.empresaDeReferencia)(sesion.client_reference_id) !== empresaId)
            throw err('NO_ENCONTRADO', 'No encontramos esa sesión de pago.', common_1.HttpStatus.NOT_FOUND);
        let estado = 'pendiente';
        if (sesion.status === 'complete' && sesion.subscription) {
            try {
                const s = await this.sincronizar(v, sesion.subscription, { empresaId, checkout: sesion.id });
                if (s)
                    estado = (0, reglas_1.estadoDesdeStripe)(s.status);
                if (s?.latest_invoice)
                    await this.registrarPago(v, s.latest_invoice);
            }
            catch (e) {
                this.errorStripe(e, 'confirmar el pago');
            }
        }
        return { checkout: sesion.status, estado };
    }
    async suscripcionVigente(empresaId) {
        const s = await this.uno(this.ds, 'SELECT s.*, p.nombre AS plan_nombre FROM cobro_suscripciones s LEFT JOIN cobro_planes p ON p.clave = s.plan WHERE s.empresa_id = ?', [empresaId]);
        if (!s || !s.stripe_suscripcion || (s.estado !== 'activa' && s.estado !== 'atrasada')) {
            throw err('SIN_SUSCRIPCION', 'No tienes un plan contratado.', common_1.HttpStatus.CONFLICT);
        }
        return s;
    }
    async cancelar(scope) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirStripe(v);
        const s = await this.suscripcionVigente(empresaId);
        const inmediata = s.estado === 'atrasada';
        try {
            if (inmediata)
                await v.stripe.peticion('DELETE', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`);
            else if (!bool(s.cancelar_al_fin))
                await v.stripe.peticion('POST', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`, { cancel_at_period_end: true });
            await this.sincronizar(v, s.stripe_suscripcion);
        }
        catch (e) {
            this.errorStripe(e, 'cancelar la renovación');
        }
        const fin = fecha(s.periodo_fin);
        const mensaje = inmediata
            ? 'Cancelamos tu plan. No se harán más cargos a tu tarjeta.'
            : `Cancelamos la renovación. Conservas tu plan hasta el ${fin ? (0, reglas_1.fechaLarga)(fin) : 'fin del periodo pagado'} y no se harán más cargos.`;
        void this.avisarPropietario(v, empresaId, {
            asunto: `Cancelaste la renovación de tu plan de ${v.app}`,
            titulo: 'Renovación cancelada',
            parrafos: [mensaje, 'Si cambias de opinión, puedes reanudarla desde Plan y facturación.'],
            boton: { texto: 'Ver mi plan', url: `${v.url}${RUTA_PLAN}` },
        });
        this.logger.log(`Empresa ${empresaId}: cancela la renovación${inmediata ? ' (inmediata, pago atrasado)' : ''}.`);
        return { ok: true, mensaje };
    }
    async reanudar(scope, ip, agente) {
        const { empresaId, tenantId } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirStripe(v);
        const s = await this.suscripcionVigente(empresaId);
        if (s.estado !== 'activa' || !bool(s.cancelar_al_fin))
            throw err('SIN_CAMBIOS', 'Tu plan ya se renueva automáticamente.', common_1.HttpStatus.CONFLICT);
        const c = await this.prepararConsentimiento(this.ds, v, empresaId, tenantId, 'reanudar');
        try {
            await v.stripe.peticion('POST', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`, { cancel_at_period_end: false });
            await this.sincronizar(v, s.stripe_suscripcion);
        }
        catch (e) {
            this.errorStripe(e, 'reanudar la renovación');
        }
        await this.ds.query('UPDATE cobro_suscripciones SET consentimiento_en = NOW() WHERE empresa_id = ?', [empresaId]);
        await this.guardarConsentimiento(this.ds, empresaId, this.usuarioDe(scope), c, ip, agente);
        return { ok: true, mensaje: 'Listo: tu plan vuelve a renovarse automáticamente.' };
    }
    async cambiarPlan(scope, dto, ip, agente) {
        const { empresaId, tenantId } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirCobro(v);
        const s = await this.suscripcionVigente(empresaId);
        if (s.estado === 'atrasada')
            throw err('PAGO_ATRASADO', 'Tienes un pago pendiente. Actualiza tu tarjeta antes de cambiar de plan.', common_1.HttpStatus.CONFLICT);
        if (bool(s.cancelar_al_fin))
            throw err('RENOVACION_CANCELADA', 'Tu renovación está cancelada. Reanúdala antes de cambiar de plan.', common_1.HttpStatus.CONFLICT);
        if (dto?.plan === s.plan)
            throw err('SIN_CAMBIOS', 'Ya tienes ese plan.', common_1.HttpStatus.CONFLICT);
        const c = await this.prepararConsentimiento(this.ds, v, empresaId, tenantId, 'cambiar_plan', dto?.plan);
        this.exigirCapacidad(await this.uso(this.ds, empresaId), c.plan);
        const subida = c.monto > num(s.monto);
        try {
            const precio = await this.asegurarPrecio(v, c.plan.clave, c.periodicidad, bool(s.retencion_isr));
            const sub = await v.stripe.peticion('GET', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`);
            const item = sub.items?.data?.[0]?.id;
            if (!item)
                throw new stripe_1.StripeError('La suscripción no tiene concepto.', 502);
            const metadata = { app: stripe_1.APP_STRIPE, empresa_id: String(empresaId), plan: c.plan.clave, periodicidad: c.periodicidad };
            if (bool(s.retencion_isr))
                metadata.retencion_isr = '1';
            await v.stripe.peticion('POST', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`, {
                items: [{ id: item, price: precio }],
                ...(subida ? { proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' } : { proration_behavior: 'none' }),
                metadata,
            });
            if (subida) {
                const nueva = await v.stripe.peticion('GET', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`);
                if (nueva.latest_invoice)
                    await this.registrarPago(v, nueva.latest_invoice);
            }
            await this.sincronizar(v, s.stripe_suscripcion);
        }
        catch (e) {
            this.errorStripe(e, 'cambiar tu plan');
        }
        await this.ds.query('UPDATE cobro_suscripciones SET consentimiento_en = NOW() WHERE empresa_id = ?', [empresaId]);
        await this.guardarConsentimiento(this.ds, empresaId, this.usuarioDe(scope), c, ip, agente);
        this.logger.log(`Empresa ${empresaId}: cambia al plan ${c.plan.clave}.`);
        return { ok: true, mensaje: subida ? `Listo: ya tienes el plan ${c.plan.nombre}. Cobramos la diferencia proporcional del periodo.` : `Listo: tu plan cambia a ${c.plan.nombre}.` };
    }
    async portal(scope) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        this.exigirStripe(v);
        const s = await this.uno(this.ds, 'SELECT stripe_cliente FROM cobro_suscripciones WHERE empresa_id = ?', [empresaId]);
        if (!s?.stripe_cliente)
            throw err('SIN_SUSCRIPCION', 'Aún no tienes una tarjeta registrada.', common_1.HttpStatus.CONFLICT);
        try {
            const configuracion = await this.asegurarPortal(v);
            const ses = await v.stripe.peticion('POST', '/v1/billing_portal/sessions', {
                customer: s.stripe_cliente,
                configuration: configuracion,
                return_url: `${v.url}${RUTA_PLAN}`,
                locale: 'es-419',
            });
            return { url: ses.url };
        }
        catch (e) {
            if (e instanceof stripe_1.StripeError && e.status === 400) {
                v.portal = undefined;
                throw err('PORTAL_NO_DISPONIBLE', 'El portal de pagos no está disponible en este momento. Intenta más tarde.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
            }
            this.errorStripe(e, 'abrir el portal de pagos');
        }
    }
    asegurarPortal(v) {
        if (!v.portal) {
            const p = (async () => {
                const l = await v.stripe.peticion('GET', '/v1/billing_portal/configurations', { active: true, limit: 100 });
                const propia = (l.data ?? []).find((c) => c.metadata?.app === stripe_1.APP_STRIPE);
                if (propia)
                    return propia.id;
                const nueva = await v.stripe.peticion('POST', '/v1/billing_portal/configurations', (0, stripe_1.configuracionPortal)(`${v.url}`, v.app), 'portal-v1');
                return nueva.id;
            })();
            v.portal = p;
            p.catch(() => {
                if (v.portal === p)
                    v.portal = undefined;
            });
        }
        return v.portal;
    }
    async webhook(cuerpo, firma) {
        const v = await this.vigente();
        if (!v.stripe.configurado || !v.webhook)
            throw err('COBRO_NO_DISPONIBLE', 'Cobro no configurado.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        if (!cuerpo || !(0, stripe_1.verificarFirmaStripe)(cuerpo, firma, v.webhook))
            throw err('FIRMA_INVALIDA', 'Firma inválida.', common_1.HttpStatus.BAD_REQUEST);
        let evento;
        try {
            evento = JSON.parse(cuerpo.toString('utf8'));
        }
        catch {
            throw err('CUERPO_INVALIDO', 'Cuerpo inválido.', common_1.HttpStatus.BAD_REQUEST);
        }
        if (!evento?.id || !evento.type)
            throw err('CUERPO_INVALIDO', 'Cuerpo inválido.', common_1.HttpStatus.BAD_REQUEST);
        const r = await this.cambios(this.ds, 'INSERT IGNORE INTO cobro_stripe_eventos (id, tipo) VALUES (?, ?)', [String(evento.id).slice(0, 80), String(evento.type).slice(0, 80)]);
        if (!r.affectedRows)
            return { recibido: true };
        try {
            await this.procesarEvento(v, evento);
        }
        catch (e) {
            if (e instanceof stripe_1.StripeError && e.status === 404) {
                this.logger.warn(`Evento ${evento.type} (${evento.id}): el objeto ya no existe en Stripe; se da por atendido.`);
                return { recibido: true };
            }
            await this.ds.query('DELETE FROM cobro_stripe_eventos WHERE id = ?', [evento.id]).catch(() => undefined);
            this.logger.error(`Evento ${evento.type} (${evento.id}) falló: ${e.message}`);
            throw e;
        }
        return { recibido: true };
    }
    async procesarEvento(v, evento) {
        const o = evento.data?.object ?? {};
        switch (evento.type) {
            case 'checkout.session.completed': {
                const empresaId = (0, stripe_1.empresaDeReferencia)(o.client_reference_id);
                if (typeof o.subscription === 'string' && empresaId) {
                    const s = await this.sincronizar(v, o.subscription, { empresaId, checkout: o.id });
                    if (s?.latest_invoice)
                        await this.registrarPago(v, s.latest_invoice);
                }
                return;
            }
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
            case 'customer.subscription.paused':
            case 'customer.subscription.resumed':
                if (o.id)
                    await this.sincronizar(v, o.id);
                return;
            case 'invoice.paid': {
                const sub = (0, stripe_1.suscripcionDeFactura)(o);
                if (sub)
                    await this.sincronizar(v, sub);
                if (o.id)
                    await this.registrarPago(v, o.id);
                return;
            }
            case 'charge.refunded':
                await this.registrarReembolso(v, o);
                return;
            case 'invoice.payment_failed': {
                const sub = (0, stripe_1.suscripcionDeFactura)(o);
                if (sub)
                    await this.sincronizar(v, sub);
                await this.avisarPagoFallido(v, o);
                return;
            }
            default:
                return;
        }
    }
    async avisarPagoFallido(v, f) {
        const sub = (0, stripe_1.suscripcionDeFactura)(f);
        const s = sub
            ? await this.uno(this.ds, 'SELECT empresa_id FROM cobro_suscripciones WHERE stripe_suscripcion = ?', [sub])
            : await this.uno(this.ds, 'SELECT empresa_id FROM cobro_suscripciones WHERE stripe_cliente = ?', [f.customer]);
        if (!s)
            return;
        void this.avisarPropietario(v, Number(s.empresa_id), {
            asunto: `No pudimos cobrar tu plan de ${v.app}`,
            titulo: 'Tu pago no pasó',
            parrafos: [
                'El banco rechazó el cargo de tu plan. Stripe lo reintentará en los próximos días.',
                'Para no perder el servicio, revisa o cambia tu tarjeta desde Plan y facturación.',
            ],
            boton: { texto: 'Actualizar tarjeta', url: `${v.url}${RUTA_PLAN}` },
        });
    }
    async sincronizar(v, subId, pista) {
        const s = await v.stripe.peticion('GET', `/v1/subscriptions/${encodeURIComponent(subId)}`);
        const r = await this.ds.transaction(async (m) => {
            let fila = await this.uno(m, 'SELECT * FROM cobro_suscripciones WHERE stripe_suscripcion = ? FOR UPDATE', [s.id]);
            if (!fila) {
                if (s.status === 'canceled' || s.status === 'incomplete_expired')
                    return null;
                const empresaId = pista?.empresaId ?? (0, stripe_1.empresaDeMetadata)(s.metadata);
                if (!empresaId) {
                    this.logger.warn(`Suscripción ${s.id}: no trae la marca de ${stripe_1.APP_STRIPE}; se ignora.`);
                    return null;
                }
                const checkout = pista?.checkout ?? null;
                fila = await this.uno(m, `SELECT * FROM cobro_suscripciones WHERE empresa_id = ? AND stripe_cliente = ? AND stripe_suscripcion IS NULL AND (? IS NULL OR stripe_checkout IS NULL OR stripe_checkout = ?) FOR UPDATE`, [empresaId, s.customer, checkout, checkout]);
                if (!fila) {
                    const otra = await this.uno(m, `SELECT stripe_suscripcion FROM cobro_suscripciones WHERE empresa_id = ? AND estado IN ('activa','atrasada') AND stripe_suscripcion IS NOT NULL`, [empresaId]);
                    if (otra)
                        this.logger.error(`POSIBLE COBRO DOBLE: la empresa ${empresaId} ya tiene ${otra.stripe_suscripcion} y llegó ${s.id}. Revísalo en Stripe.`);
                    else
                        this.logger.warn(`Suscripción ${s.id} de la empresa ${empresaId}: no hay una contratación pendiente que ligar.`);
                    return null;
                }
            }
            const precio = s.items?.data?.[0]?.price;
            let plan = fila.plan;
            let retencion = bool(fila.retencion_isr);
            const porPrecio = precio?.id
                ? await this.uno(m, `SELECT clave, (stripe_precio_mensual_pm = ? OR stripe_precio_anual_pm = ?) AS pm FROM cobro_planes
              WHERE stripe_precio_mensual = ? OR stripe_precio_anual = ? OR stripe_precio_mensual_pm = ? OR stripe_precio_anual_pm = ? LIMIT 1`, [precio.id, precio.id, precio.id, precio.id, precio.id, precio.id])
                : null;
            if (porPrecio) {
                plan = porPrecio.clave;
                retencion = bool(porPrecio.pm);
            }
            else if (s.metadata?.plan) {
                const existe = await this.uno(m, 'SELECT clave FROM cobro_planes WHERE clave = ?', [s.metadata.plan]);
                if (existe)
                    plan = existe.clave;
                if (s.metadata.retencion_isr === '1')
                    retencion = true;
            }
            const periodicidad = precio?.recurring?.interval === 'year' ? 'anual' : precio?.recurring?.interval === 'month' ? 'mensual' : fila.periodicidad;
            const monto = typeof precio?.unit_amount === 'number' ? precio.unit_amount / 100 : num(fila.monto);
            const estado = (0, reglas_1.estadoDesdeStripe)(s.status);
            const fin = (0, stripe_1.finDePeriodo)(s);
            const canceladaEn = estado === 'cancelada' ? (s.canceled_at ? new Date(s.canceled_at * 1000) : new Date()) : null;
            await m.query(`UPDATE cobro_suscripciones SET stripe_suscripcion = ?, stripe_cliente = ?, plan = ?, periodicidad = ?, monto = ?, retencion_isr = ?,
                estado = ?, periodo_fin = ?, cancelar_al_fin = ?, cancelada_en = ? WHERE id = ?`, [s.id, s.customer, plan, periodicidad, monto, retencion ? 1 : 0, estado, fin, s.cancel_at_period_end ? 1 : 0, canceladaEn, fila.id]);
            const p = await this.uno(m, 'SELECT licencia_plan, max_tiendas, max_usuarios FROM cobro_planes WHERE clave = ?', [plan]);
            return { tenantId: Number(fila.tenant_id), empresaId: Number(fila.empresa_id), fin, plan: p };
        });
        if (r && r.fin && (0, reglas_1.stripeOperativa)(s.status)) {
            try {
                await this.licencias.extenderPorSuscripcion(r.tenantId, {
                    hasta: r.fin,
                    plan: r.plan?.licencia_plan || undefined,
                    max_tiendas: r.plan ? num(r.plan.max_tiendas) : undefined,
                    max_usuarios: r.plan ? num(r.plan.max_usuarios) : undefined,
                });
            }
            catch (e) {
                this.logger.error(`No se pudo extender la licencia del tenant ${r.tenantId}: ${e.message}`);
            }
        }
        return r ? s : null;
    }
    async registrarPago(v, facturaId, op = {}) {
        const f = await v.stripe.peticion('GET', `/v1/invoices/${encodeURIComponent(facturaId)}`, { expand: ['charge'] });
        if (f.status !== 'paid' || !(f.amount_paid > 0))
            return null;
        const subId = (0, stripe_1.suscripcionDeFactura)(f);
        const sus = (subId ? await this.uno(this.ds, 'SELECT s.*, p.nombre AS plan_nombre FROM cobro_suscripciones s LEFT JOIN cobro_planes p ON p.clave = s.plan WHERE s.stripe_suscripcion = ?', [subId]) : null) ??
            (await this.uno(this.ds, 'SELECT s.*, p.nombre AS plan_nombre FROM cobro_suscripciones s LEFT JOIN cobro_planes p ON p.clave = s.plan WHERE s.stripe_cliente = ?', [f.customer]));
        if (!sus) {
            this.logger.warn(`Factura ${f.id}: no corresponde a ninguna suscripción de ${v.app}; se ignora.`);
            return null;
        }
        const { plan: linea, extras } = (0, stripe_1.partesFactura)(f);
        const inicio = linea?.period?.start ? new Date(linea.period.start * 1000) : null;
        const finP = linea?.period?.end ? new Date(linea.period.end * 1000) : null;
        const per = sus.periodicidad === 'anual' ? 'anual' : 'mensual';
        const base = `${v.app} plan ${sus.plan_nombre ?? sus.plan} (${per})${inicio && finP ? ` del ${(0, reglas_1.fechaLarga)(inicio)} al ${(0, reglas_1.fechaLarga)(finP)}` : ''}`;
        const concepto = (0, stripe_1.conceptoConExtras)(base, extras, v.app);
        const monto = f.amount_paid / 100;
        const pagadoEn = f.status_transitions?.paid_at ? new Date(f.status_transitions.paid_at * 1000) : new Date();
        const datos = await this.uno(this.ds, 'SELECT rfc FROM cobro_datos_fiscales WHERE empresa_id = ?', [sus.empresa_id]);
        const r = await this.cambios(this.ds, `INSERT IGNORE INTO cobro_pagos (empresa_id, stripe_factura, concepto, plan, periodicidad, monto, periodo_inicio, periodo_fin, pagado_en, forma_pago, recibo_url, cfdi_estado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [sus.empresa_id, f.id, concepto, sus.plan, per, monto, inicio, finP, pagadoEn, (0, stripe_1.formaPagoSat)(f), f.hosted_invoice_url?.slice(0, 500) ?? null, datos?.rfc ? 'pendiente' : 'sin_datos']);
        if (!r.affectedRows)
            return this.uno(this.ds, 'SELECT * FROM cobro_pagos WHERE stripe_factura = ?', [f.id]);
        const pagoId = r.insertId;
        this.logger.log(`Empresa ${sus.empresa_id}: pago registrado ${(0, reglas_1.pesos)(monto)} (${f.id}).`);
        void this.avisarPropietario(v, Number(sus.empresa_id), {
            asunto: `Recibimos tu pago de ${(0, reglas_1.pesos)(monto)}`,
            titulo: 'Pago recibido',
            parrafos: [
                `Gracias. Recibimos ${(0, reglas_1.pesos)(monto)} por ${concepto}.`,
                datos?.rfc ? 'Tu factura (CFDI) llegará a tu correo en cuanto se emita.' : 'Si necesitas factura, captura tus datos fiscales en Plan y facturación antes de que termine el mes.',
            ],
            boton: { texto: 'Ver mis pagos', url: `${v.url}${RUTA_PLAN}` },
        });
        if (datos?.rfc && !op.sinFacturar) {
            void this.facturar(pagoId).catch((e) => this.logger.warn(`Facturar pago ${pagoId}: ${e.message}`));
        }
        return this.pago(this.ds, pagoId);
    }
    async registrarReembolso(v, cargo) {
        let facturaId = (0, stripe_1.facturaDeCargo)(cargo);
        if (!facturaId && cargo.id) {
            const c = await v.stripe.peticion('GET', `/v1/charges/${encodeURIComponent(cargo.id)}`);
            facturaId = (0, stripe_1.facturaDeCargo)(c);
        }
        if (!facturaId) {
            this.logger.warn(`Reembolso del cargo ${cargo.id}: no viene de una factura de suscripción; se ignora.`);
            return;
        }
        const existe = await this.uno(this.ds, 'SELECT id FROM cobro_pagos WHERE stripe_factura = ?', [facturaId]);
        if (!existe)
            await this.registrarPago(v, facturaId, { sinFacturar: true });
        const r = await this.ds.transaction(async (m) => {
            const p = await this.uno(m, 'SELECT * FROM cobro_pagos WHERE stripe_factura = ? FOR UPDATE', [facturaId]);
            if (!p)
                return null;
            const monto = num(p.monto);
            const antes = num(p.reembolsado);
            const reemb = (0, reglas_1.reembolsoEnPesos)(cargo.amount_refunded, monto);
            if (reemb <= antes)
                return null;
            const efecto = (0, reglas_1.efectoReembolsoEnCfdi)({ cfdi_estado: p.cfdi_estado, cfdi_total: numONull(p.cfdi_total), monto, reembolsado: reemb, dudoso: !!p.cfdi_dudoso_en });
            await m.query(`UPDATE cobro_pagos SET reembolsado = ?, reembolsado_en = NOW(), cfdi_por_cancelar = (cfdi_por_cancelar OR ?),
                cfdi_estado = IF(?, 'no_aplica', cfdi_estado) WHERE id = ?`, [reemb, efecto === 'ajustar' ? 1 : 0, efecto === 'no_aplica' ? 1 : 0, p.id]);
            return { p: { ...p, reembolsado: reemb, cfdi_por_cancelar: efecto === 'ajustar' ? 1 : p.cfdi_por_cancelar }, delta: Math.round((reemb - antes) * 100) / 100, efecto };
        });
        if (!r)
            return;
        const sobreFactura = r.efecto === 'ajustar' ? 'Tu factura de ese pago se ajustará; te avisaremos cuando quede.' : r.efecto === 'no_aplica' ? 'Ese pago ya no se facturará.' : '';
        void this.avisarPropietario(v, Number(r.p.empresa_id), {
            asunto: `Te reembolsamos ${(0, reglas_1.pesos)(r.delta)}`,
            titulo: 'Reembolso aplicado',
            parrafos: [`Reembolsamos ${(0, reglas_1.pesos)(r.delta)} de tu pago «${r.p.concepto}». Según tu banco, puede tardar de 5 a 10 días hábiles en verse en tu estado de cuenta.`, sobreFactura].filter(Boolean),
        });
        if (r.efecto === 'ajustar')
            void this.avisarFacturaPorAjustar(v, r.p);
    }
    async guardarDatosFiscales(scope, dto) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        const rfc = String(dto?.rfc || '').trim().toUpperCase();
        const razon = String(dto?.razon_social || '').trim().toUpperCase();
        const regimen = String(dto?.regimen || '').trim();
        const cp = String(dto?.cp || '').trim();
        const uso = String(dto?.uso_cfdi || 'G03').trim().toUpperCase();
        const correo = dto?.correo ? String(dto.correo).trim().toLowerCase() : null;
        const motivo = (0, fiscal_1.motivoDatosFiscales)(rfc, regimen, razon);
        if (motivo)
            throw err('DATOS_FISCALES_INVALIDOS', motivo);
        if (!/^\d{5}$/.test(cp))
            throw err('DATOS_FISCALES_INVALIDOS', 'El código postal fiscal debe tener 5 dígitos.');
        if (!/^[A-Z0-9]{3,4}$/.test(uso))
            throw err('DATOS_FISCALES_INVALIDOS', 'El uso de CFDI no es válido.');
        if (correo && !correoValido(correo))
            throw err('DATOS_FISCALES_INVALIDOS', 'El correo para la factura no es válido.');
        await this.ds.query(`INSERT INTO cobro_datos_fiscales (empresa_id, rfc, razon_social, regimen, cp, uso_cfdi, correo) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rfc = VALUES(rfc), razon_social = VALUES(razon_social), regimen = VALUES(regimen), cp = VALUES(cp), uso_cfdi = VALUES(uso_cfdi), correo = VALUES(correo)`, [empresaId, rfc, razon.slice(0, 300), regimen, cp, uso, correo]);
        const pendientes = await this.ds.query(`SELECT id FROM cobro_pagos WHERE empresa_id = ? AND cfdi_estado = 'sin_datos' AND reembolsado < monto
         AND DATE_FORMAT(CONVERT_TZ(pagado_en, @@session.time_zone, '-06:00'), '%Y-%m') = DATE_FORMAT(CONVERT_TZ(NOW(), @@session.time_zone, '-06:00'), '%Y-%m')`, [empresaId]);
        for (const p of pendientes || []) {
            await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'pendiente' WHERE id = ? AND cfdi_estado = 'sin_datos'`, [p.id]);
            void this.facturar(Number(p.id)).catch((e) => this.logger.warn(`Facturar pago ${p.id}: ${e.message}`));
        }
        let mensajeExtra = '';
        const s = await this.uno(this.ds, `SELECT * FROM cobro_suscripciones WHERE empresa_id = ? AND estado IN ('activa','atrasada') AND stripe_suscripcion IS NOT NULL`, [empresaId]);
        if (s && !bool(s.retencion_isr) && !bool(s.cancelar_al_fin) && this.retieneIsr(v, rfc) && v.stripe.configurado && bool(v.cfg.activo)) {
            try {
                const nuevo = await this.pasarAPrecioPersonaMoral(v, s);
                if (nuevo != null)
                    mensajeExtra = ` Como tu RFC es de persona moral, a partir de tu próxima renovación se cobrarán ${(0, reglas_1.pesos)(nuevo)} (precio menos la retención de ISR de 1.25 %).`;
            }
            catch (e) {
                this.logger.warn(`Precio persona moral de la empresa ${empresaId}: ${e.message}`);
            }
        }
        return { ok: true, mensaje: `Datos fiscales guardados.${pendientes?.length ? ' Ya estamos emitiendo las facturas pendientes de este mes.' : ''}${mensajeExtra}` };
    }
    async pasarAPrecioPersonaMoral(v, s) {
        const per = (s.periodicidad === 'anual' ? 'anual' : 'mensual');
        const plan = await this.uno(this.ds, 'SELECT * FROM cobro_planes WHERE clave = ?', [s.plan]);
        if (!plan)
            return null;
        const precio = await this.asegurarPrecio(v, s.plan, per, true);
        const sub = await v.stripe.peticion('GET', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`);
        const item = sub.items?.data?.[0]?.id;
        if (!item)
            return null;
        await v.stripe.peticion('POST', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`, {
            items: [{ id: item, price: precio }],
            proration_behavior: 'none',
            metadata: { app: stripe_1.APP_STRIPE, empresa_id: String(s.empresa_id), plan: s.plan, periodicidad: per, retencion_isr: '1' },
        });
        await this.sincronizar(v, s.stripe_suscripcion);
        return (0, fiscal_1.netoConRetencion)(per === 'anual' ? num(plan.precio_anual) : num(plan.precio_mensual));
    }
    async solicitarFactura(scope, pagoId) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        const p = await this.uno(this.ds, 'SELECT * FROM cobro_pagos WHERE id = ? AND empresa_id = ?', [pagoId, empresaId]);
        if (!p)
            throw err('NO_ENCONTRADO', 'Pago no encontrado.', common_1.HttpStatus.NOT_FOUND);
        if (p.cfdi_estado === 'emitida')
            throw err('YA_FACTURADO', 'Ese pago ya tiene factura.', common_1.HttpStatus.CONFLICT);
        if (p.cfdi_estado === 'no_aplica' || p.cfdi_estado === 'cancelada')
            throw err('REEMBOLSADO', 'Ese pago se reembolsó: ya no se factura.', common_1.HttpStatus.CONFLICT);
        const datos = await this.uno(this.ds, 'SELECT rfc FROM cobro_datos_fiscales WHERE empresa_id = ?', [empresaId]);
        if (!datos?.rfc)
            throw err('SIN_DATOS_FISCALES', 'Primero captura tus datos fiscales.', common_1.HttpStatus.CONFLICT);
        if (p.cfdi_estado === 'sin_datos') {
            const mes = (d) => new Date(d.getTime() - 6 * 3600_000).toISOString().slice(0, 7);
            if (mes(new Date(p.pagado_en)) !== mes(new Date())) {
                throw err('FUERA_DE_PLAZO', 'Ese pago es de un mes anterior: el SAT no permite facturarlo ya. Escríbenos si necesitas ayuda.', common_1.HttpStatus.CONFLICT);
            }
        }
        await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'pendiente' WHERE id = ? AND cfdi_dudoso_en IS NULL AND cfdi_estado IN ('sin_datos','error')`, [pagoId]);
        if (!this.servicio(v).facturacion)
            return { ok: true, mensaje: 'Solicitud registrada: emitiremos tu factura en cuanto la facturación esté disponible.' };
        const r = await this.facturar(pagoId);
        if (r?.cfdi_estado === 'emitida')
            return { ok: true, mensaje: 'Factura emitida. Ya puedes descargar el PDF y el XML.' };
        if (r?.cfdi_dudoso_en)
            return { ok: true, mensaje: 'Estamos confirmando tu factura con el SAT; en unos minutos aparecerá aquí.' };
        return { ok: false, mensaje: r?.cfdi_error || 'No se pudo emitir la factura; reintentaremos automáticamente.' };
    }
    async descargarCfdi(scope, pagoId, formato) {
        const { empresaId } = await this.empresaDe(scope);
        const v = await this.vigente();
        const p = await this.uno(this.ds, 'SELECT * FROM cobro_pagos WHERE id = ? AND empresa_id = ?', [pagoId, empresaId]);
        if (!p)
            throw err('NO_ENCONTRADO', 'Pago no encontrado.', common_1.HttpStatus.NOT_FOUND);
        if (p.cfdi_estado !== 'emitida' && p.cfdi_estado !== 'cancelada')
            throw err('SIN_CFDI', 'Ese pago aún no tiene factura.', common_1.HttpStatus.CONFLICT);
        if (!p.cfdi_id || !v.cfdi.configurado)
            throw err('SIN_CFDI', 'La factura no está disponible para descargar.', common_1.HttpStatus.CONFLICT);
        const fmt = formato === 'xml' ? 'xml' : 'pdf';
        try {
            const archivo = await v.cfdi.descargar(p.cfdi_id, fmt);
            return { archivo, nombre: `${v.app}-${p.cfdi_serie ?? ''}${p.cfdi_folio ?? ''}.${fmt}`.replace(/[^\w.-]+/g, '_') };
        }
        catch (e) {
            if (e instanceof cfdi_express_1.CfdiExpressError && e.status === 409)
                throw err('FACTURA_EN_PROCESO', 'La factura aún se está generando. Intenta en unos minutos.', common_1.HttpStatus.CONFLICT);
            throw err('CFDI_EXPRESS', 'No se pudo descargar la factura. Intenta más tarde.', common_1.HttpStatus.BAD_GATEWAY);
        }
    }
    emisorCfdi(v) {
        const id = String(v.cfg.cfdi_merchant_id || '').trim();
        if (id)
            return Promise.resolve(id);
        if (!v.emisor) {
            const p = v.cfdi.emisores().then((lista) => {
                if (lista.length === 1)
                    return lista[0].id;
                throw new cfdi_express_1.CfdiExpressError(lista.length
                    ? 'Hay varios emisores activos en CFDI Express: indica cuál usar en Superadmin › Cobro y facturación (ID del emisor).'
                    : 'No hay emisores activos en CFDI Express: da de alta el RFC y su CSD en dash.cfdi.express.', 400, 'emisor');
            });
            v.emisor = p;
            p.catch(() => {
                if (v.emisor === p)
                    v.emisor = undefined;
            });
        }
        return v.emisor;
    }
    async facturar(pagoId) {
        const v = await this.vigente();
        if (!this.servicio(v).facturacion)
            return null;
        const lock = await this.cambios(this.ds, 'UPDATE cobro_pagos SET cfdi_bloqueo_hasta = NOW() + INTERVAL 2 MINUTE WHERE id = ? AND (cfdi_bloqueo_hasta IS NULL OR cfdi_bloqueo_hasta < NOW())', [pagoId]);
        if (!lock.affectedRows)
            return this.pago(this.ds, pagoId);
        try {
            return await this.facturarConCandado(v, pagoId);
        }
        finally {
            await this.ds.query('UPDATE cobro_pagos SET cfdi_bloqueo_hasta = NULL WHERE id = ?', [pagoId]).catch(() => undefined);
        }
    }
    async facturarConCandado(v, pagoId) {
        const cliente = v.cfdi;
        const serie = String(v.cfg.cfdi_serie || 'POS');
        const p = await this.uno(this.ds, `SELECT p.*, d.rfc, d.razon_social, d.regimen, d.cp, d.uso_cfdi, d.correo FROM cobro_pagos p LEFT JOIN cobro_datos_fiscales d ON d.empresa_id = p.empresa_id WHERE p.id = ?`, [pagoId]);
        if (!p || p.cfdi_estado === 'emitida' || p.cfdi_estado === 'no_aplica' || p.cfdi_estado === 'cancelada')
            return p;
        const monto = num(p.monto);
        const neto = (0, reglas_1.netoFacturable)(monto, num(p.reembolsado));
        const dudosoEn = fecha(p.cfdi_dudoso_en);
        if (neto === 0 && !dudosoEn)
            return this.marcarNoAplica(pagoId);
        if (!p.rfc) {
            await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'sin_datos' WHERE id = ?`, [pagoId]);
            return this.pago(this.ds, pagoId);
        }
        let folio = p.cfdi_folio != null ? Number(p.cfdi_folio) : 0;
        if (!folio) {
            folio = (await this.cambios(this.ds, 'INSERT INTO cobro_folios (pago_id) VALUES (?)', [pagoId])).insertId;
            await this.ds.query('UPDATE cobro_pagos SET cfdi_folio = ? WHERE id = ?', [folio, pagoId]);
        }
        let fechaCf = (0, reglas_1.fechaCfdiVigente)(p.cfdi_fecha) ? p.cfdi_fecha : (0, reglas_1.fechaCfdi)(new Date(Date.now() - 2 * 60_000));
        const motivo = (0, fiscal_1.motivoDatosFiscales)(p.rfc, p.regimen, p.razon_social);
        const retencionIsr = this.retieneIsr(v, p.rfc);
        let total = neto;
        let isr = null;
        let idem = null;
        let solicitud = null;
        let facturaId = null;
        let enDuda = false;
        try {
            if (dudosoEn && p.cfdi_idem && p.cfdi_solicitud) {
                if (Date.now() - dudosoEn.getTime() < ESPERA_CONFIRMACION_MIN * 60_000)
                    return p;
                const previa = JSON.parse(p.cfdi_solicitud);
                enDuda = true;
                idem = p.cfdi_idem;
                solicitud = p.cfdi_solicitud;
                facturaId = p.cfdi_id;
                fechaCf = previa.fecha;
                total = p.cfdi_total != null ? num(p.cfdi_total) : neto;
                isr = numONull(p.cfdi_retencion_isr);
                let previo;
                try {
                    previo = facturaId
                        ? await cliente.obtener(facturaId)
                        : await cliente.buscarPorFolio(previa.merchantId, previa.serie, String(folio), new Date(new Date(p.pagado_en).getTime() - 86_400_000));
                }
                catch (e) {
                    throw new cfdi_express_1.CfdiExpressError(`No pudimos confirmar con CFDI Express si la factura anterior se emitió; reintentaremos. (${e.message})`, 0);
                }
                if (previo?.status === 'stamped' && previo.uuid) {
                    this.logger.warn(`CFDI del pago ${pagoId}: ya estaba timbrado (${previo.uuid}); se adopta en lugar de timbrar otro.`);
                    return await this.marcarEmitida(v, p, previo, folio, fechaCf, total, isr);
                }
                if (previo?.status === 'stamping' || previo?.status === 'stamped') {
                    throw new cfdi_express_1.CfdiExpressError('La factura sigue timbrándose en CFDI Express; se confirmará en unos minutos.', 202, 'stamping', previo.id);
                }
                if (!previo && neto > 0) {
                    const r = await cliente.emitir(solicitud, idem);
                    return await this.marcarEmitida(v, p, r, folio, fechaCf, total, isr);
                }
                enDuda = false;
                idem = solicitud = facturaId = null;
                fechaCf = (0, reglas_1.fechaCfdi)(new Date(Date.now() - 2 * 60_000));
                total = neto;
                isr = null;
            }
            if (neto === 0)
                return await this.marcarNoAplica(pagoId);
            if (motivo)
                throw new cfdi_express_1.CfdiExpressError(motivo, 400, 'datos_fiscales');
            const datos = {
                merchantId: await this.emisorCfdi(v),
                receptor: { rfc: p.rfc, razon_social: p.razon_social, regimen: p.regimen, cp: p.cp, uso_cfdi: p.uso_cfdi },
                descripcion: p.concepto,
                formaPago: p.forma_pago === '28' ? '28' : '04',
                serie,
                folio: String(folio),
                fecha: fechaCf,
                retencionIsr,
            };
            let elegido = null;
            for (const modo of (0, cfdi_express_1.modosDePrecio)(neto, retencionIsr)) {
                const cuerpo = (0, cfdi_express_1.cuerpoFactura)(datos, modo);
                const vista = await cliente.previsualizar(cuerpo);
                if ((0, cfdi_express_1.centavos)(vista.total) === (0, cfdi_express_1.centavos)(neto)) {
                    elegido = { cuerpo, vista };
                    break;
                }
            }
            if (!elegido)
                throw new cfdi_express_1.CfdiExpressError(`El total del CFDI no cuadra con lo cobrado (${(0, reglas_1.pesos)(neto)}); no se timbró.`, 400, 'total');
            isr = retencionIsr ? (elegido.vista.isrRetenido ?? (0, fiscal_1.desglosarConRetencion)(neto).isr) : null;
            solicitud = JSON.stringify(elegido.cuerpo);
            idem = `posiados-${p.id}-${Date.now().toString(36)}`;
            enDuda = true;
            const r = await cliente.emitir(solicitud, idem);
            return await this.marcarEmitida(v, p, r, folio, fechaCf, neto, isr);
        }
        catch (e) {
            const detalle = e instanceof Error ? e.message : String(e);
            const dudoso = enDuda && (0, cfdi_express_1.errorDudoso)(e);
            const plataforma = !dudoso && (0, cfdi_express_1.errorDePlataforma)(e);
            const msg = plataforma ? MENSAJE_FACTURA_DEMORADA : detalle;
            if (plataforma && p.cfdi_error !== MENSAJE_FACTURA_DEMORADA)
                void this.avisarFacturacionDetenida(v, p, detalle);
            this.logger.warn(`CFDI del pago ${pagoId} no se emitió${dudoso ? ' (en duda: se confirmará antes de reintentar)' : ''}: ${detalle}`);
            await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'error', cfdi_error = ?, cfdi_folio = ?, cfdi_fecha = ?,
                cfdi_intentos = cfdi_intentos + ?, cfdi_dudoso_en = IF(?, NOW(), NULL), cfdi_total = ?, cfdi_retencion_isr = ?,
                cfdi_idem = ?, cfdi_solicitud = ?, cfdi_id = ?
          WHERE id = ?`, [
                msg.slice(0, 500),
                folio,
                fechaCf,
                !dudoso && !plataforma ? 1 : 0,
                dudoso ? 1 : 0,
                dudoso ? total : neto,
                isr,
                dudoso ? idem : null,
                dudoso ? solicitud : null,
                dudoso ? ((e instanceof cfdi_express_1.CfdiExpressError ? e.facturaId : null) ?? facturaId) : null,
                pagoId,
            ]);
            return this.pago(this.ds, pagoId);
        }
    }
    async marcarEmitida(v, p, r, folio, fechaCf, total, isr) {
        const ajustar = (0, reglas_1.efectoReembolsoEnCfdi)({ cfdi_estado: 'emitida', cfdi_total: total, monto: num(p.monto), reembolsado: num(p.reembolsado), dudoso: false }) === 'ajustar';
        await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'emitida', cfdi_id = ?, cfdi_uuid = ?, cfdi_serie = ?, cfdi_folio = ?, cfdi_fecha = ?,
              cfdi_error = NULL, cfdi_dudoso_en = NULL, cfdi_idem = NULL, cfdi_solicitud = NULL,
              cfdi_intentos = cfdi_intentos + 1, cfdi_emitida_en = NOW(),
              cfdi_total = ?, cfdi_por_cancelar = (cfdi_por_cancelar OR ?), cfdi_retencion_isr = ?
        WHERE id = ?`, [r.id, r.uuid, r.serie ?? String(v.cfg.cfdi_serie || 'POS'), folio, fechaCf, total, ajustar ? 1 : 0, isr, p.id]);
        const fila = await this.pago(this.ds, p.id);
        this.logger.log(`CFDI emitido del pago ${p.id}: ${r.uuid} por ${(0, reglas_1.pesos)(total)}.`);
        const conRetencion = isr ? ` Incluye la retención de ISR de ${(0, reglas_1.pesos)(isr)} (1.25 %, art. 113-J LISR): tu empresa la entera al SAT y te sirve para acreditarla.` : '';
        void this.avisarPropietario(v, Number(p.empresa_id), {
            asunto: `Tu factura de ${v.app} está lista`,
            titulo: 'Tu factura está lista',
            parrafos: [`Emitimos tu CFDI por ${(0, reglas_1.pesos)(total)} (${p.concepto}).${conRetencion}`, 'Descarga el PDF y el XML desde Plan y facturación.'],
            boton: { texto: 'Descargar factura', url: `${v.url}${RUTA_PLAN}` },
        }, p.correo);
        if (ajustar && fila)
            void this.avisarFacturaPorAjustar(v, fila);
        return fila;
    }
    async marcarNoAplica(pagoId) {
        await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = 'no_aplica', cfdi_error = NULL, cfdi_dudoso_en = NULL WHERE id = ?`, [pagoId]);
        return this.pago(this.ds, pagoId);
    }
    async correosSuperadmin() {
        const filas = await this.ds.query(`SELECT email FROM users WHERE rol = 'superadmin' AND activo = 1`);
        return [...new Set((filas || []).map((u) => String(u.email || '').toLowerCase()))].filter((x) => correoValido(x) && !destinoDePrueba(x));
    }
    async nombreEmpresa(empresaId) {
        const e = await this.uno(this.ds, 'SELECT nombre FROM empresas WHERE id = ?', [empresaId]);
        return e?.nombre ?? 'Una empresa';
    }
    async avisarFacturacionDetenida(v, p, detalle) {
        if (!v.avisos.correoActivo)
            return;
        try {
            const destinos = await this.correosSuperadmin();
            if (!destinos.length)
                return;
            const empresa = await this.nombreEmpresa(Number(p.empresa_id));
            await v.avisos.enviarCorreo(destinos, {
                asunto: `Facturación detenida en ${v.app}`,
                titulo: 'Una factura no se pudo emitir',
                parrafos: [
                    `No se emitió el CFDI del pago de ${empresa} por ${(0, reglas_1.pesos)(num(p.monto))} del ${(0, reglas_1.fechaLarga)(new Date(p.pagado_en))} (${p.concepto}).`,
                    `CFDI Express respondió: ${detalle.slice(0, 400)}`,
                    'Suele ser saldo de timbres, la llave o el CSD del emisor. Al corregirlo, el sistema reintenta cada hora sin que el cliente haga nada.',
                ],
                boton: { texto: 'Abrir CFDI Express', url: 'https://dash.cfdi.express' },
                nota: `Aviso interno de ${v.app}.`,
            });
        }
        catch (e) {
            this.logger.warn(`Aviso de facturación detenida (pago ${p.id}): ${e.message}`);
        }
    }
    async avisarFacturaPorAjustar(v, p) {
        if (!v.avisos.correoActivo)
            return;
        try {
            const destinos = await this.correosSuperadmin();
            if (!destinos.length)
                return;
            const empresa = await this.nombreEmpresa(Number(p.empresa_id));
            const monto = num(p.monto);
            const total = p.cfdi_total != null ? num(p.cfdi_total) : monto;
            const neto = (0, reglas_1.netoFacturable)(monto, num(p.reembolsado));
            const folio = `${p.cfdi_serie ?? v.cfg.cfdi_serie ?? ''}${p.cfdi_folio ?? ''}`;
            await v.avisos.enviarCorreo(destinos, {
                asunto: `Factura por ajustar: reembolso a ${empresa}`,
                titulo: 'Un pago con factura tuvo reembolso',
                parrafos: [
                    `${empresa} tiene un reembolso acumulado de ${(0, reglas_1.pesos)(num(p.reembolsado))} sobre su pago de ${(0, reglas_1.pesos)(monto)} del ${(0, reglas_1.fechaLarga)(new Date(p.pagado_en))} (${p.concepto}).`,
                    `Su CFDI ${folio}${p.cfdi_uuid ? ` (UUID ${p.cfdi_uuid})` : ''} se emitió por ${(0, reglas_1.pesos)(total)} y lo que quedó cobrado es ${(0, reglas_1.pesos)(neto)}.`,
                    neto === 0
                        ? 'Reembolso total: si el servicio no se prestó, lo usual es cancelar el CFDI con motivo 03; hazlo con «Cancelar ante el SAT» en Superadmin › Cobro y facturación. Si sí se prestó, emite una nota de crédito por el total.'
                        : `Reembolso parcial: lo usual es emitir una nota de crédito por ${(0, reglas_1.pesos)((0, reglas_1.netoFacturable)(total, neto))} relacionada con el original (tipo de relación 01).`,
                    'Confírmalo con tu contador. Si lo resuelves en el panel de CFDI Express, márcalo como atendido en Superadmin › Cobro y facturación.',
                ],
                boton: { texto: 'Ver facturas por ajustar', url: `${v.url}/superadmin/cobro` },
                nota: `Aviso interno de ${v.app}.`,
            });
        }
        catch (e) {
            this.logger.warn(`Aviso de factura por ajustar (pago ${p.id}): ${e.message}`);
        }
    }
    async avisarPropietario(v, empresaId, m, tambien) {
        try {
            const e = await this.uno(this.ds, 'SELECT e.nombre, e.telefono, ce.whatsapp_avisos FROM empresas e LEFT JOIN cobro_empresas ce ON ce.empresa_id = e.id WHERE e.id = ?', [empresaId]);
            if (!e)
                return;
            const admins = await this.ds.query(`SELECT nombre, email FROM users WHERE empresa_id = ? AND rol = 'admin' AND activo = 1 ORDER BY id`, [empresaId]);
            const fiscal = await this.uno(this.ds, 'SELECT correo FROM cobro_datos_fiscales WHERE empresa_id = ?', [empresaId]);
            const destinos = [...new Set([...(admins || []).map((a) => a.email), fiscal?.correo, tambien].filter(correoValido).map((x) => x.toLowerCase()))].filter((x) => !destinoDePrueba(x));
            if (v.avisos.correoActivo && destinos.length) {
                await v.avisos.enviarCorreo(destinos, { ...m, nota: m.nota ?? NOTA_AVISO }).catch((x) => this.logger.warn(`Correo a la empresa ${empresaId}: ${x.message}`));
            }
            if (bool(v.cfg.whatsapp_activo) && bool(e.whatsapp_avisos) && v.avisos.whatsappActivo) {
                const tel = (0, avisos_1.telefonoWhatsapp)(e.telefono);
                if (tel) {
                    const nombre = String(admins?.[0]?.nombre || 'Hola').split(' ')[0];
                    await v.avisos.enviarWhatsapp(tel, [nombre, e.nombre, (0, avisos_1.fraseDeAviso)(m.asunto)]).catch((x) => this.logger.warn(`WhatsApp a la empresa ${empresaId}: ${x.message}`));
                }
            }
        }
        catch (x) {
            this.logger.warn(`Aviso a la empresa ${empresaId}: ${x.message}`);
        }
    }
    async reintentarFacturas() {
        try {
            const v = await this.vigente();
            if (!this.servicio(v).facturacion)
                return;
            const filas = await this.ds.query(`SELECT id FROM cobro_pagos WHERE cfdi_estado IN ('pendiente','error') AND cfdi_intentos < 5 AND pagado_en > NOW() - INTERVAL 40 DAY ORDER BY pagado_en LIMIT 20`);
            for (const f of filas || [])
                await this.facturar(Number(f.id)).catch((e) => this.logger.warn(`Reintento CFDI ${f.id}: ${e.message}`));
        }
        catch (e) {
            this.logger.warn(`Reintento de facturas: ${e.message}`);
        }
    }
    async avisosRenovacion() {
        try {
            const v = await this.vigente();
            if (!bool(v.cfg.activo) || !v.avisos.correoActivo)
                return;
            const filas = await this.ds.query(`SELECT s.*, p.nombre AS plan_nombre FROM cobro_suscripciones s LEFT JOIN cobro_planes p ON p.clave = s.plan
          WHERE s.estado = 'activa' AND s.cancelar_al_fin = 0 AND s.periodo_fin BETWEEN NOW() AND NOW() + INTERVAL 8 DAY
            AND (s.aviso_renovacion_para IS NULL OR s.aviso_renovacion_para <> s.periodo_fin)
            AND (s.consentimiento_en IS NULL OR s.consentimiento_en < s.periodo_fin - INTERVAL 8 DAY)`);
            for (const s of filas || []) {
                const fin = new Date(s.periodo_fin);
                await this.avisarPropietario(v, Number(s.empresa_id), {
                    asunto: `Tu plan de ${v.app} se renueva el ${(0, reglas_1.fechaLarga)(fin)}`,
                    titulo: 'Próxima renovación',
                    parrafos: [
                        `El ${(0, reglas_1.fechaLarga)(fin)} se cargarán ${(0, reglas_1.pesos)(num(s.monto))} (IVA incluido) a tu tarjeta por el plan ${s.plan_nombre ?? s.plan} (${s.periodicidad}).`,
                        'No tienes que hacer nada. Si ya no quieres renovarlo, cancélalo antes de esa fecha desde Plan y facturación, sin penalización.',
                    ],
                    boton: { texto: 'Ver mi plan', url: `${v.url}${RUTA_PLAN}` },
                });
                await this.ds.query('UPDATE cobro_suscripciones SET aviso_renovacion_para = periodo_fin WHERE id = ?', [s.id]);
            }
        }
        catch (e) {
            this.logger.warn(`Avisos de renovación: ${e.message}`);
        }
    }
    async avisosPrueba() {
        try {
            const v = await this.vigente();
            if (!this.servicio(v).cobro)
                return;
            const filas = await this.ds.query(`SELECT e.id AS empresa_id, e.nombre, e.config_especial, DATE_FORMAT(l.fecha_fin, '%Y-%m-%d') AS fin, ce.aviso_prueba_para, ce.aviso_vencida_para
           FROM empresas e
           JOIN licencias l ON l.tenant_id = e.tenant_id
           LEFT JOIN cobro_empresas ce ON ce.empresa_id = e.id
           LEFT JOIN cobro_suscripciones s ON s.empresa_id = e.id AND s.estado IN ('activa','atrasada')
          WHERE e.activo = 1 AND l.estado = 'trial' AND l.fecha_fin IS NOT NULL AND s.id IS NULL
            AND l.fecha_fin BETWEEN CURDATE() - INTERVAL 4 DAY AND CURDATE() + INTERVAL 5 DAY`);
            const ahora = new Date();
            for (const f of filas || []) {
                let cfg = {};
                try {
                    cfg = typeof f.config_especial === 'string' ? JSON.parse(f.config_especial) : f.config_especial || {};
                }
                catch {
                    cfg = {};
                }
                if (!(0, banderas_util_1.banderaActiva)(cfg, BANDERA))
                    continue;
                const fin = finDeDiaCdmx(f.fin);
                if (!fin)
                    continue;
                const empresaId = Number(f.empresa_id);
                const boton = { texto: 'Elegir mi plan', url: `${v.url}${RUTA_PLAN}` };
                if (fin.getTime() > ahora.getTime()) {
                    const dias = (0, reglas_1.diasDeCalendario)(fin, reglas_1.ZONA_COBRO, ahora);
                    if (dias <= reglas_1.DIAS_AVISO_PRUEBA && f.aviso_prueba_para !== f.fin) {
                        await this.avisarPropietario(v, empresaId, { ...(0, reglas_1.avisoFinPrueba)(v.app, f.nombre, dias, fin, ahora), boton });
                        await this.ds.query('INSERT INTO cobro_empresas (empresa_id, aviso_prueba_para) VALUES (?, ?) ON DUPLICATE KEY UPDATE aviso_prueba_para = VALUES(aviso_prueba_para)', [empresaId, f.fin]);
                    }
                }
                else if (ahora.getTime() - fin.getTime() <= 72 * 3600_000 && f.aviso_vencida_para !== f.fin) {
                    await this.avisarPropietario(v, empresaId, { ...(0, reglas_1.avisoPruebaVencida)(v.app, f.nombre, fin), boton });
                    await this.ds.query('INSERT INTO cobro_empresas (empresa_id, aviso_vencida_para) VALUES (?, ?) ON DUPLICATE KEY UPDATE aviso_vencida_para = VALUES(aviso_vencida_para)', [empresaId, f.fin]);
                }
            }
        }
        catch (e) {
            this.logger.warn(`Avisos de prueba: ${e.message}`);
        }
    }
    mascara(prefijo, final, cifrada) {
        if (!cifrada)
            return null;
        return `${prefijo}…${final || '****'}`;
    }
    async obtenerConfig() {
        this.olvidar();
        const v = await this.vigente();
        const c = v.cfg;
        return {
            activo: bool(c.activo),
            stripe_llave: this.mascara(v.stripe.modoPrueba ? 'sk_test_' : 'sk_live_', c.stripe_llave_final, c.stripe_llave),
            stripe_webhook: this.mascara('whsec_', c.stripe_webhook_final, c.stripe_webhook),
            cfdi_llave: this.mascara(v.cfdi.modoPrueba ? 'sk_test_' : 'sk_live_', c.cfdi_llave_final, c.cfdi_llave),
            cfdi_merchant_id: c.cfdi_merchant_id || '',
            cfdi_serie: c.cfdi_serie || 'POS',
            regimen_emisor: c.regimen_emisor || '626',
            facturacion_activa: bool(c.facturacion_activa),
            twilio_sid: c.twilio_sid ? `${String(c.twilio_sid).slice(0, 6)}…${String(c.twilio_sid).slice(-4)}` : null,
            twilio_token: this.mascara('', c.twilio_token_final, c.twilio_token),
            twilio_from: c.twilio_from || '',
            twilio_servicio: c.twilio_servicio || '',
            twilio_plantilla_cuenta: c.twilio_plantilla_cuenta || '',
            whatsapp_activo: bool(c.whatsapp_activo),
            resend_llave: this.mascara('re_', c.resend_llave_final, c.resend_llave),
            correo_remitente: c.correo_remitente || '',
            app_url: c.app_url || '',
            app_nombre: c.app_nombre || 'POS-iaDoS',
            actualizado_en: c.actualizado_en,
            servicio: this.servicio(v),
            webhook_url: `${v.url}/api/cobro/webhook/stripe`,
            eventos: exports.EVENTOS_STRIPE,
            plantillas: (0, avisos_1.definicionesPlantillas)(v.app).map((p) => ({ clave: p.clave, nombre: p.nombre, titulo: p.titulo, cuerpo: p.cuerpo })),
            regimenes_emisor: ['626', '612', '601'],
        };
    }
    async guardarConfig(dto, usuarioId) {
        const sets = [];
        const vals = [];
        const poner = (col, val) => {
            sets.push(`${col} = ?`);
            vals.push(val);
        };
        const secreto = (campo, patron, nombre, conFinal = true) => {
            const val = dto?.[campo];
            if (val === null) {
                poner(campo, null);
                if (conFinal)
                    poner(`${campo}_final`, null);
                return;
            }
            if (typeof val !== 'string' || !val.trim())
                return;
            const limpio = val.trim();
            if (patron && !patron.test(limpio))
                throw err('LLAVE_INVALIDA', `${nombre} no tiene el formato esperado.`);
            poner(campo, this.cifrar(limpio));
            if (conFinal)
                poner(`${campo}_final`, limpio.slice(-4));
        };
        const texto = (campo, max, patron, nombre) => {
            if (dto?.[campo] === undefined)
                return;
            const val = dto[campo] === null ? '' : String(dto[campo]).trim();
            if (val && patron && !patron.test(val))
                throw err('DATO_INVALIDO', `${nombre || campo} no es válido.`);
            poner(campo, val ? val.slice(0, max) : null);
        };
        const bandera = (campo) => {
            if (typeof dto?.[campo] === 'boolean')
                poner(campo, dto[campo] ? 1 : 0);
        };
        bandera('activo');
        bandera('facturacion_activa');
        bandera('whatsapp_activo');
        secreto('stripe_llave', /^(sk|rk)_(test|live)_\S{10,}$/, 'La llave secreta de Stripe');
        secreto('stripe_webhook', /^whsec_\S{10,}$/, 'El secreto del webhook de Stripe');
        secreto('cfdi_llave', /^sk_(test|live)_\S{6,}$/, 'La llave de CFDI Express');
        secreto('resend_llave', /^re_\S{6,}$/, 'La llave de Resend');
        secreto('twilio_token', /^\S{16,}$/, 'El token de Twilio');
        texto('twilio_sid', 64, /^AC[0-9a-fA-F]{32}$/, 'El Account SID de Twilio');
        texto('twilio_from', 20, /^\+?\d{10,15}$/, 'El número de WhatsApp');
        texto('twilio_servicio', 64, /^MG[0-9a-fA-F]{32}$/, 'El Messaging Service de Twilio');
        texto('twilio_plantilla_cuenta', 64, /^HX[0-9a-fA-F]{32}$/, 'La plantilla de WhatsApp');
        texto('cfdi_merchant_id', 80);
        texto('correo_remitente', 200, /^([^<>]+<)?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/, 'El correo remitente');
        texto('app_url', 200, /^https?:\/\/[^\s]+$/, 'La URL del sistema');
        if (dto?.cfdi_serie !== undefined) {
            const s = String(dto.cfdi_serie || '').trim().toUpperCase();
            if (!/^[A-Z0-9]{1,10}$/.test(s))
                throw err('DATO_INVALIDO', 'La serie debe tener de 1 a 10 letras o números.');
            poner('cfdi_serie', s);
        }
        if (dto?.regimen_emisor !== undefined) {
            const r = String(dto.regimen_emisor || '').trim();
            if (!['626', '612', '601'].includes(r))
                throw err('DATO_INVALIDO', 'Régimen del emisor no válido (626, 612 o 601).');
            poner('regimen_emisor', r);
        }
        if (dto?.app_nombre !== undefined) {
            const n = String(dto.app_nombre || '').trim();
            poner('app_nombre', (n || 'POS-iaDoS').slice(0, 80));
        }
        if (!sets.length)
            return { ok: true, mensaje: 'Sin cambios.' };
        poner('actualizado_por', usuarioId);
        await this.ds.query(`UPDATE cobro_config SET ${sets.join(', ')}, actualizado_en = NOW(6) WHERE id = 1`, vals);
        this.olvidar();
        const v = await this.vigente();
        this.logger.log(`Configuración de cobro actualizada por el usuario ${usuarioId ?? '—'}.`);
        return { ok: true, mensaje: 'Configuración guardada.', servicio: this.servicio(v) };
    }
    async probarStripe() {
        const v = await this.vigente();
        if (!v.stripe.configurado)
            return { ok: false, mensaje: 'No hay llave de Stripe: captúrala y guarda antes de probar.' };
        const modo = v.stripe.modoPrueba ? 'Llave de prueba: no se cobra dinero real.' : 'Llave real.';
        try {
            await v.stripe.peticion('GET', '/v1/balance');
            const faltaWebhook = v.webhook ? '' : ' Falta el secreto del webhook (whsec_).';
            return { ok: !faltaWebhook, mensaje: `${modo} Stripe respondió correctamente.${faltaWebhook}` };
        }
        catch (e) {
            const m = e instanceof stripe_1.StripeError && e.status === 401 ? 'Stripe rechazó la llave (401): revisa que esté completa y vigente.' : `No se pudo conectar con Stripe: ${e.message}`;
            return { ok: false, mensaje: `${modo} ${m}` };
        }
    }
    async probarFacturacion() {
        const v = await this.vigente();
        if (!v.cfdi.configurado)
            return { ok: false, mensaje: 'No hay llave de CFDI Express: captúrala y guarda antes de probar.' };
        const modo = v.cfdi.modoPrueba ? 'Llave de prueba (sk_test_): los CFDI no son válidos ante el SAT.' : 'Llave real (sk_live_).';
        const regimen = String(v.cfg.regimen_emisor || '626');
        const merchant = String(v.cfg.cfdi_merchant_id || '').trim();
        try {
            let emisor;
            if (merchant)
                emisor = await v.cfdi.emisor(merchant);
            else {
                const lista = await v.cfdi.emisores();
                if (lista.length !== 1) {
                    const falta = lista.length
                        ? `Hay ${lista.length} emisores activos: captura el ID del que se usa (${lista.map((e) => `${e.id} · ${e.legalName}`).join('; ')}).`
                        : 'No hay emisores activos: da de alta el RFC y su CSD en dash.cfdi.express.';
                    return { ok: false, mensaje: `${modo} ${falta}` };
                }
                emisor = lista[0];
            }
            const datosEmisor = `Emisor: ${emisor.legalName} (${emisor.rfc}), régimen ${emisor.regimenFiscal || '—'}, CP ${emisor.zip || '—'}.`;
            const problemas = (0, cfdi_express_1.problemasDelEmisor)(emisor, v.cfdi.modoPrueba, regimen);
            const csd = emisor.csd && !problemas.length ? ` CSD ${emisor.csd.serie} vigente hasta ${(0, reglas_1.fechaLarga)(new Date(emisor.csd.vence))}.` : '';
            const saldo = await v.cfdi.saldo().catch(() => null);
            const textoSaldo = saldo ? ` Saldo: ${(0, reglas_1.pesos)(saldo.saldo)} (${saldo.timbres} timbres).` : ' No se pudo leer el saldo.';
            if (saldo && saldo.timbres < 1)
                problemas.push('No hay saldo para timbrar: recarga en dash.cfdi.express.');
            let previa = '';
            if (!problemas.length) {
                const neto = 375.84;
                const datos = {
                    merchantId: emisor.id,
                    receptor: { rfc: emisor.rfc, razon_social: emisor.legalName, regimen: emisor.regimenFiscal, cp: emisor.zip, uso_cfdi: 'G03' },
                    descripcion: `${v.app} plan Básico (mensual) · vista previa`,
                    formaPago: '04',
                    serie: String(v.cfg.cfdi_serie || 'POS'),
                    folio: 'PRUEBA',
                    fecha: (0, reglas_1.fechaCfdi)(new Date(Date.now() - 2 * 60_000)),
                    retencionIsr: false,
                };
                try {
                    let cuadra = false;
                    for (const m of (0, cfdi_express_1.modosDePrecio)(neto, false)) {
                        const p = await v.cfdi.previsualizar((0, cfdi_express_1.cuerpoFactura)(datos, m));
                        if ((0, cfdi_express_1.centavos)(p.total) === (0, cfdi_express_1.centavos)(neto)) {
                            cuadra = true;
                            break;
                        }
                    }
                    if (cuadra)
                        previa = ` Vista previa sin timbrar: un cobro de ${(0, reglas_1.pesos)(neto)} cuadra al centavo.`;
                    else
                        problemas.push(`La vista previa no cuadra con ${(0, reglas_1.pesos)(neto)}: revisa el emisor en CFDI Express.`);
                }
                catch (e) {
                    problemas.push(`La vista previa falló: ${e instanceof cfdi_express_1.CfdiExpressError ? e.message : 'error inesperado'}.`);
                }
            }
            const ok = !problemas.length;
            return { ok, mensaje: `${modo} ${datosEmisor}${csd}${textoSaldo}${previa}${ok ? ' Listo para timbrar.' : ` Falta: ${problemas.join(' ')}`}` };
        }
        catch (e) {
            const msg = e instanceof cfdi_express_1.CfdiExpressError ? (e.status === 401 ? 'CFDI Express rechazó la llave (401): revisa que esté completa y vigente.' : e.message) : 'No se pudo probar la facturación.';
            return { ok: false, mensaje: `${modo} ${msg}` };
        }
    }
    async probarCorreo(para) {
        const v = await this.vigente();
        if (!correoValido(para))
            return { ok: false, mensaje: 'Escribe un correo válido para la prueba.' };
        return v.avisos.probarCorreo(para.trim().toLowerCase());
    }
    async probarWhatsapp(para) {
        const v = await this.vigente();
        return v.avisos.probarWhatsapp(para ? String(para).trim() : undefined);
    }
    async plantillasWhatsapp(crear) {
        const v = await this.vigente();
        let r;
        try {
            r = await v.avisos.plantillas(!!crear);
        }
        catch (e) {
            if (e instanceof avisos_1.AvisoError)
                throw err('TWILIO', e.message, e.status === 400 ? common_1.HttpStatus.BAD_REQUEST : common_1.HttpStatus.BAD_GATEWAY);
            throw e;
        }
        const sid = r.sids?.cuenta;
        if (sid && sid !== v.cfg.twilio_plantilla_cuenta) {
            await this.ds.query('UPDATE cobro_config SET twilio_plantilla_cuenta = ?, actualizado_en = NOW(6) WHERE id = 1', [sid]);
            this.olvidar();
        }
        return r;
    }
    async adminPlanes() {
        const v = await this.vigente();
        const filas = await this.ds.query(`SELECT p.*, (SELECT COUNT(*) FROM cobro_suscripciones s WHERE s.plan = p.clave AND s.estado IN ('activa','atrasada')) AS suscripciones
         FROM cobro_planes p ORDER BY p.orden, p.precio_mensual`);
        return (filas || []).map((p) => ({ ...this.presentarPlan(v, p), licencia_plan: p.licencia_plan, orden: num(p.orden), suscripciones: num(p.suscripciones) }));
    }
    async guardarPlan(clave, dto, crear = false) {
        const k = String(clave || '').trim().toLowerCase();
        if (!/^[a-z0-9_-]{2,20}$/.test(k))
            throw err('DATO_INVALIDO', 'La clave del plan debe tener de 2 a 20 letras minúsculas, números, guion o guion bajo.');
        const actual = await this.uno(this.ds, 'SELECT * FROM cobro_planes WHERE clave = ?', [k]);
        if (crear && actual)
            throw err('YA_EXISTE', 'Ya existe un plan con esa clave.', common_1.HttpStatus.CONFLICT);
        if (!crear && !actual)
            throw err('NO_ENCONTRADO', 'Plan no encontrado.', common_1.HttpStatus.NOT_FOUND);
        const precio = (campo) => {
            if (dto?.[campo] === undefined)
                return actual ? num(actual[campo]) : undefined;
            const n = Math.round(Number(dto[campo]) * 100) / 100;
            if (!Number.isFinite(n) || n <= 0 || n > 999999)
                throw err('DATO_INVALIDO', 'Los precios deben ser mayores a cero.');
            return n;
        };
        const entero = (campo, def) => {
            if (dto?.[campo] === undefined)
                return actual ? num(actual[campo]) : def;
            const n = Math.trunc(Number(dto[campo]));
            if (!Number.isFinite(n) || n < 0 || n > 9999)
                throw err('DATO_INVALIDO', `${campo} no es válido.`);
            return n;
        };
        const mensual = precio('precio_mensual');
        const anual = precio('precio_anual');
        if (mensual === undefined || anual === undefined)
            throw err('DATO_INVALIDO', 'Captura el precio mensual y el anual.');
        const nombre = dto?.nombre !== undefined ? String(dto.nombre || '').trim().slice(0, 80) : actual?.nombre;
        if (!nombre)
            throw err('DATO_INVALIDO', 'El plan necesita un nombre.');
        const descripcion = dto?.descripcion !== undefined ? String(dto.descripcion || '').trim().slice(0, 300) || null : actual?.descripcion ?? null;
        const licencia = dto?.licencia_plan !== undefined ? String(dto.licencia_plan) : actual?.licencia_plan ?? 'basico';
        if (!['basico', 'pro', 'enterprise'].includes(licencia))
            throw err('DATO_INVALIDO', 'La licencia debe ser basico, pro o enterprise.');
        const activo = typeof dto?.activo === 'boolean' ? dto.activo : actual ? bool(actual.activo) : true;
        const tiendas = entero('max_tiendas', 1);
        const usuarios = entero('max_usuarios', 3);
        const orden = entero('orden', 0);
        if (crear) {
            await this.ds.query(`INSERT INTO cobro_planes (clave, nombre, descripcion, precio_mensual, precio_anual, licencia_plan, max_tiendas, max_usuarios, activo, orden) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [k, nombre, descripcion, mensual, anual, licencia, tiendas, usuarios, activo ? 1 : 0, orden]);
            return { ok: true, mensaje: `Plan ${nombre} creado.` };
        }
        const cambiaMensual = Math.round(num(actual.precio_mensual) * 100) !== Math.round(mensual * 100);
        const cambiaAnual = Math.round(num(actual.precio_anual) * 100) !== Math.round(anual * 100);
        await this.ds.query(`UPDATE cobro_planes SET nombre = ?, descripcion = ?, precio_mensual = ?, precio_anual = ?, licencia_plan = ?, max_tiendas = ?, max_usuarios = ?, activo = ?, orden = ?,
              stripe_precio_mensual = IF(?, NULL, stripe_precio_mensual), stripe_precio_mensual_pm = IF(?, NULL, stripe_precio_mensual_pm),
              stripe_precio_anual = IF(?, NULL, stripe_precio_anual), stripe_precio_anual_pm = IF(?, NULL, stripe_precio_anual_pm)
        WHERE clave = ?`, [nombre, descripcion, mensual, anual, licencia, tiendas, usuarios, activo ? 1 : 0, orden, cambiaMensual ? 1 : 0, cambiaMensual ? 1 : 0, cambiaAnual ? 1 : 0, cambiaAnual ? 1 : 0, k]);
        return {
            ok: true,
            mensaje: cambiaMensual || cambiaAnual ? `Plan ${nombre} guardado. El nuevo precio aplica a contrataciones nuevas; las suscripciones vigentes conservan el suyo.` : `Plan ${nombre} guardado.`,
        };
    }
    async adminSuscripciones() {
        const filas = await this.ds.query(`SELECT s.id, s.empresa_id, e.nombre AS empresa, s.plan, p.nombre AS plan_nombre, s.periodicidad, s.monto, s.estado, s.periodo_fin, s.cancelar_al_fin,
              s.retencion_isr, s.creada_en, s.actualizada_en,
              (SELECT COUNT(*) FROM cobro_pagos g WHERE g.empresa_id = s.empresa_id) AS pagos,
              (SELECT COALESCE(SUM(g.monto - g.reembolsado), 0) FROM cobro_pagos g WHERE g.empresa_id = s.empresa_id) AS cobrado
         FROM cobro_suscripciones s JOIN empresas e ON e.id = s.empresa_id LEFT JOIN cobro_planes p ON p.clave = s.plan
        ORDER BY FIELD(s.estado, 'atrasada', 'activa', 'pendiente', 'cancelada'), e.nombre LIMIT 500`);
        return (filas || []).map((s) => ({ ...s, monto: num(s.monto), cobrado: num(s.cobrado), pagos: num(s.pagos), cancelar_al_fin: bool(s.cancelar_al_fin), retencion_isr: bool(s.retencion_isr) }));
    }
    async adminPagos() {
        const filas = await this.ds.query(`SELECT g.id, g.empresa_id, e.nombre AS empresa, g.concepto, g.monto, g.reembolsado, g.pagado_en, g.cfdi_estado, g.cfdi_error, g.cfdi_serie, g.cfdi_folio,
              g.cfdi_uuid, g.cfdi_intentos, (g.cfdi_dudoso_en IS NOT NULL) AS cfdi_confirmando, g.cfdi_por_cancelar, g.cfdi_cancelacion, g.cfdi_nota, g.recibo_url
         FROM cobro_pagos g JOIN empresas e ON e.id = g.empresa_id ORDER BY g.pagado_en DESC LIMIT 200`);
        return (filas || []).map((g) => ({ ...g, monto: num(g.monto), reembolsado: num(g.reembolsado), cfdi_confirmando: bool(g.cfdi_confirmando), cfdi_por_cancelar: bool(g.cfdi_por_cancelar) }));
    }
    async adminReintentarFactura(pagoId) {
        const v = await this.vigente();
        if (!this.servicio(v).facturacion)
            throw err('FACTURACION_NO_DISPONIBLE', 'La facturación está apagada o falta la llave de CFDI Express.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        const p = await this.pago(this.ds, pagoId);
        if (!p)
            throw err('NO_ENCONTRADO', 'Pago no encontrado.', common_1.HttpStatus.NOT_FOUND);
        if (p.cfdi_estado === 'emitida' || p.cfdi_estado === 'cancelada' || p.cfdi_estado === 'no_aplica')
            throw err('SIN_CAMBIOS', 'Ese pago no necesita factura nueva.', common_1.HttpStatus.CONFLICT);
        await this.ds.query(`UPDATE cobro_pagos SET cfdi_estado = IF(cfdi_estado = 'sin_datos', cfdi_estado, 'pendiente'), cfdi_intentos = 0 WHERE id = ?`, [pagoId]);
        const r = await this.facturar(pagoId);
        return { ok: r?.cfdi_estado === 'emitida', mensaje: r?.cfdi_estado === 'emitida' ? 'Factura emitida.' : r?.cfdi_error || 'Se reintentará automáticamente.' };
    }
    async adminFacturasPorAjustar() {
        const filas = await this.ds.query(`SELECT g.id, g.empresa_id, e.nombre AS empresa, g.concepto, g.monto, g.reembolsado, g.pagado_en, g.cfdi_serie, g.cfdi_folio, g.cfdi_uuid, g.cfdi_total, g.cfdi_estado, g.cfdi_cancelacion
         FROM cobro_pagos g JOIN empresas e ON e.id = g.empresa_id WHERE g.cfdi_por_cancelar = 1 ORDER BY g.reembolsado_en DESC LIMIT 200`);
        return (filas || []).map((g) => ({ ...g, monto: num(g.monto), reembolsado: num(g.reembolsado), cfdi_total: numONull(g.cfdi_total), neto: (0, reglas_1.netoFacturable)(num(g.monto), num(g.reembolsado)) }));
    }
    async adminAtenderFactura(pagoId, dto) {
        const p = await this.pago(this.ds, pagoId);
        if (!p)
            throw err('NO_ENCONTRADO', 'Pago no encontrado.', common_1.HttpStatus.NOT_FOUND);
        if (!bool(p.cfdi_por_cancelar))
            throw err('SIN_CAMBIOS', 'Esa factura no está por ajustar.', common_1.HttpStatus.CONFLICT);
        const resultado = dto?.resultado === 'cancelada' ? 'cancelada' : dto?.resultado === 'nota_credito' ? 'nota_credito' : null;
        if (!resultado)
            throw err('DATO_INVALIDO', 'Indica si se canceló o se emitió nota de crédito.');
        if (resultado === 'cancelada' && (0, reglas_1.netoFacturable)(num(p.monto), num(p.reembolsado)) > 0) {
            throw err('REEMBOLSO_PARCIAL', 'Queda saldo cobrado: no corresponde cancelar, sino emitir una nota de crédito.', common_1.HttpStatus.CONFLICT);
        }
        const nota = `${resultado === 'cancelada' ? 'Cancelada en el panel de CFDI Express' : 'Nota de crédito emitida'}${dto?.nota ? `: ${String(dto.nota).trim()}` : ''}`.slice(0, 500);
        await this.ds.query(`UPDATE cobro_pagos SET cfdi_por_cancelar = 0, cfdi_nota = ?, cfdi_estado = IF(? = 'cancelada', 'cancelada', cfdi_estado), cfdi_cancelada_en = IF(? = 'cancelada', NOW(), cfdi_cancelada_en) WHERE id = ?`, [nota, resultado, resultado, pagoId]);
        return { ok: true, mensaje: 'Marcada como atendida.' };
    }
    async adminCancelarFactura(pagoId, motivo) {
        const v = await this.vigente();
        if (!v.cfdi.configurado)
            throw err('FACTURACION_NO_DISPONIBLE', 'Falta la llave de CFDI Express.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        if (motivo !== '02' && motivo !== '03')
            throw err('DATO_INVALIDO', 'Motivo de cancelación no válido (02 o 03).');
        const p = await this.ds.transaction(async (m) => {
            const f = await this.uno(m, 'SELECT * FROM cobro_pagos WHERE id = ? FOR UPDATE', [pagoId]);
            if (!f)
                throw err('NO_ENCONTRADO', 'Pago no encontrado.', common_1.HttpStatus.NOT_FOUND);
            if (f.cfdi_estado === 'cancelada')
                throw err('SIN_CAMBIOS', 'Esa factura ya está cancelada.', common_1.HttpStatus.CONFLICT);
            if (f.cfdi_estado !== 'emitida' || !f.cfdi_id)
                throw err('SIN_CFDI', 'Ese pago no tiene una factura timbrada que cancelar.', common_1.HttpStatus.CONFLICT);
            const neto = (0, reglas_1.netoFacturable)(num(f.monto), num(f.reembolsado));
            if (neto > 0)
                throw err('REEMBOLSO_PARCIAL', `La factura sigue amparando ${(0, reglas_1.pesos)(neto)} cobrados: no se cancela. Lo que procede es una nota de crédito por lo reembolsado.`, common_1.HttpStatus.CONFLICT);
            const lock = await this.cambios(m, `UPDATE cobro_pagos SET cfdi_cancelacion_intento = cfdi_cancelacion_intento + 1, cfdi_bloqueo_hasta = NOW() + INTERVAL 1 MINUTE
          WHERE id = ? AND (cfdi_bloqueo_hasta IS NULL OR cfdi_bloqueo_hasta < NOW())`, [pagoId]);
            if (!lock.affectedRows)
                throw err('EN_CURSO', 'Hace menos de un minuto se pidió cancelar o timbrar esta factura. Espera un momento y vuelve a cargar.', common_1.HttpStatus.CONFLICT);
            return { ...f, intento: num(f.cfdi_cancelacion_intento) + 1 };
        });
        const folio = `${p.cfdi_serie ?? ''}${p.cfdi_folio ?? ''}`;
        const registrar = (estado, mensaje) => this.ds.query(`UPDATE cobro_pagos SET cfdi_cancelacion = ?, cfdi_nota = ?,
                cfdi_cancelada_en = IF(? = 'cancelada', NOW(), cfdi_cancelada_en),
                cfdi_estado = IF(? = 'cancelada', 'cancelada', cfdi_estado),
                cfdi_por_cancelar = IF(? = 'cancelada', 0, cfdi_por_cancelar)
          WHERE id = ?`, [estado, mensaje?.slice(0, 500) ?? null, estado, estado, estado, pagoId]);
        let f;
        try {
            f = await v.cfdi.cancelar(p.cfdi_id, motivo, `posiados-cancelar-${p.id}-${p.intento}`);
        }
        catch (e) {
            if (!(e instanceof cfdi_express_1.CfdiExpressError))
                throw e;
            if ((0, cfdi_express_1.errorDudoso)(e)) {
                await registrar('en_duda', e.message);
                throw err('CANCELACION_EN_DUDA', `CFDI Express no confirmó la cancelación (${e.message}). Vuelve a intentarlo en unos minutos: si ya quedó, lo reconocerá.`, common_1.HttpStatus.BAD_GATEWAY);
            }
            const r = e.codigo === 'sat_rejected' ? (0, cfdi_express_1.rechazoSat)(e.sat) : null;
            await registrar('rechazada', e.message);
            if (r)
                throw err('SAT_RECHAZO', `${r.explicacion} Respuesta del SAT: ${e.message}`, common_1.HttpStatus.UNPROCESSABLE_ENTITY);
            if (e.status === 402)
                throw err('SIN_SALDO', 'No hay saldo en CFDI Express para cancelar (cuesta un timbre). Recarga y vuelve a intentarlo.', common_1.HttpStatus.CONFLICT);
            if (e.codigo === 'imported_not_cancellable')
                throw err('NO_CANCELABLE', 'Esa factura se importó a CFDI Express: cancélala desde el sistema donde se timbró.', common_1.HttpStatus.CONFLICT);
            throw err('CFDI_EXPRESS', `CFDI Express no aceptó la cancelación: ${e.message}`, common_1.HttpStatus.BAD_GATEWAY);
        }
        if (!(0, cfdi_express_1.quedoCancelada)(f)) {
            await registrar('en_duda', `Estado en CFDI Express: ${f.cancelacion?.status || f.status}`);
            throw err('CANCELACION_EN_DUDA', `El SAT aún no confirma la cancelación (estado «${f.cancelacion?.status || f.status}»). Vuelve a intentarlo más tarde.`, common_1.HttpStatus.CONFLICT);
        }
        await registrar('cancelada', `Cancelada ante el SAT (motivo ${motivo}).`);
        this.logger.log(`CFDI ${folio} del pago ${pagoId} cancelado ante el SAT (motivo ${motivo}).`);
        void this.avisarPropietario(v, Number(p.empresa_id), {
            asunto: `Cancelamos tu factura ${folio} de ${v.app}`,
            titulo: 'Factura cancelada',
            parrafos: [
                `Como reembolsamos tu pago «${p.concepto}», cancelamos ante el SAT la factura ${folio} (folio fiscal ${p.cfdi_uuid ?? '—'}).`,
                'No necesitas hacer nada. Si la registraste en tu contabilidad, tu contador verá la cancelación en el portal del SAT.',
            ],
        });
        return { ok: true, mensaje: `Factura ${folio} cancelada ante el SAT.` };
    }
    async adminCancelarSuscripcion(empresaId) {
        const v = await this.vigente();
        if (!v.stripe.configurado)
            throw err('COBRO_NO_DISPONIBLE', 'Falta la llave de Stripe.', common_1.HttpStatus.SERVICE_UNAVAILABLE);
        const s = await this.uno(this.ds, 'SELECT * FROM cobro_suscripciones WHERE empresa_id = ?', [empresaId]);
        if (!s?.stripe_suscripcion || s.estado === 'cancelada')
            throw err('SIN_SUSCRIPCION', 'Esa empresa no tiene una suscripción vigente.', common_1.HttpStatus.CONFLICT);
        try {
            await v.stripe.peticion('DELETE', `/v1/subscriptions/${encodeURIComponent(s.stripe_suscripcion)}`);
            await this.sincronizar(v, s.stripe_suscripcion);
        }
        catch (e) {
            this.errorStripe(e, 'cancelar la suscripción');
        }
        void this.avisarPropietario(v, empresaId, {
            asunto: `Tu plan de ${v.app} fue cancelado`,
            titulo: 'Plan cancelado',
            parrafos: ['Cancelamos tu suscripción. No se harán más cargos a tu tarjeta.', 'Si crees que es un error, escríbenos y lo revisamos.'],
        });
        this.logger.log(`Superadmin cancela la suscripción de la empresa ${empresaId}.`);
        return { ok: true, mensaje: 'Suscripción cancelada. No se harán más cargos.' };
    }
};
exports.CobroService = CobroService;
__decorate([
    (0, schedule_1.Cron)('15 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CobroService.prototype, "reintentarFacturas", null);
__decorate([
    (0, schedule_1.Cron)('0 9 * * *', { timeZone: reglas_1.ZONA_COBRO }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CobroService.prototype, "avisosRenovacion", null);
__decorate([
    (0, schedule_1.Cron)('10 9 * * *', { timeZone: reglas_1.ZONA_COBRO }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CobroService.prototype, "avisosPrueba", null);
exports.CobroService = CobroService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        licencias_service_1.LicenciasService])
], CobroService);
//# sourceMappingURL=cobro.service.js.map