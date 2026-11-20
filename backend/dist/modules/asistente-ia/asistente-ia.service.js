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
exports.AsistenteIaService = exports.MODELOS_ASISTENTE = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const crypto_1 = require("crypto");
const asistente_ia_config_entity_1 = require("./asistente-ia-config.entity");
const asistente_ia_herramientas_1 = require("./asistente-ia.herramientas");
exports.MODELOS_ASISTENTE = [
    { id: 'claude-opus-5-5', nombre: 'Opus 5.5 (el más capaz)' },
    { id: 'claude-sonnet-5-5', nombre: 'Sonnet 5.5 (equilibrado)' },
    { id: 'claude-haiku-5-5', nombre: 'Haiku 5.5 (rápido y económico)' },
];
const ROLES_ELEGIBLES = ['admin', 'manager', 'cajero', 'mesero'];
const ROLES_POR_OMISION = ['admin', 'manager'];
const MAX_VUELTAS = 6;
const MAX_MENSAJES = 20;
const MAX_TEXTO = 2000;
const LIMITE_POR_HORA = 60;
const INSTRUCCIONES = [
    'Eres el asistente de negocio del punto de venta POS-iaDoS. Atiendes al dueño, gerente o personal de un comercio en México (restaurantes, tiendas, papelerías, etc.).',
    'Respondes en español de México, claro y directo, como un buen gerente que conoce los números del negocio.',
    '',
    'Cómo trabajar:',
    '- Para cualquier dato del negocio (ventas, productos, existencias, caja, pedidos, cajeros) consulta primero con las herramientas. Nunca inventes ni estimes cifras: si una herramienta no trae el dato, dilo.',
    '- Interpreta los periodos relativos ("hoy", "ayer", "esta semana", "el mes pasado") con la fecha actual que viene en el mensaje del usuario; la semana empieza en lunes. Usa fechas AAAA-MM-DD.',
    '- Para comparar periodos, consulta cada periodo por separado y da la diferencia en pesos y en porcentaje.',
    '- Montos en pesos mexicanos con formato $1,234.50. Redondea porcentajes a un decimal.',
    '- Sé breve: primero la respuesta, luego el detalle importante. Usa listas cortas solo cuando ayuden. Si la respuesta se va a escuchar en voz alta, evita tablas.',
    '- Si ves algo que merezca atención (inventario agotado, diferencia en caja, caída de ventas, pedidos con mucho tiempo abiertos), menciónalo en una línea con una sugerencia práctica.',
    '- Solo lees información: no puedes registrar, modificar ni cancelar nada. Si te piden una acción, explica en qué pantalla del sistema se hace.',
    '- Los datos son solo de la empresa y tienda del usuario; no tienes acceso a otros negocios.',
    '- Si la pregunta no tiene que ver con el negocio, responde con amabilidad y en pocas palabras.',
].join('\n');
let sdkCargado;
function cargarSdk() {
    if (sdkCargado === undefined) {
        try {
            const m = require('@anthropic-ai/sdk');
            sdkCargado = m.default || m.Anthropic || m;
        }
        catch {
            sdkCargado = null;
        }
    }
    return sdkCargado;
}
let AsistenteIaService = class AsistenteIaService {
    constructor(repo, ds) {
        this.repo = repo;
        this.ds = ds;
        this.log = new common_1.Logger('AsistenteIa');
        this.uso = new Map();
        this.herramientas = new asistente_ia_herramientas_1.HerramientasAsistente(ds);
    }
    llave() {
        const base = process.env.ASISTENTE_IA_SECRET || process.env.JWT_SECRET || 'CAMBIAR_EN_PRODUCCION_iados_jwt_secret_key_2024';
        return (0, crypto_1.createHash)('sha256').update(`asistente-ia::${base}`).digest();
    }
    cifrar(texto) {
        const iv = (0, crypto_1.randomBytes)(12);
        const c = (0, crypto_1.createCipheriv)('aes-256-gcm', this.llave(), iv);
        const enc = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
        return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
    }
    descifrar(valor) {
        if (!valor)
            return null;
        try {
            const [v, iv, tag, enc] = valor.split(':');
            if (v !== 'v1')
                return null;
            const d = (0, crypto_1.createDecipheriv)('aes-256-gcm', this.llave(), Buffer.from(iv, 'base64'));
            d.setAuthTag(Buffer.from(tag, 'base64'));
            return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
        }
        catch {
            return null;
        }
    }
    mascara(cfg) {
        if (!cfg?.api_key_cifrada)
            return null;
        return `sk-ant-…${cfg.api_key_final || '****'}`;
    }
    async renglones(tenantId, empresaId, tiendaId) {
        const empresa = await this.repo.findOne({
            where: { tenant_id: tenantId, empresa_id: empresaId, tienda_id: (0, typeorm_2.IsNull)() },
            order: { id: 'DESC' },
        });
        const tienda = tiendaId
            ? await this.repo.findOne({ where: { tenant_id: tenantId, empresa_id: empresaId, tienda_id: tiendaId }, order: { id: 'DESC' } })
            : null;
        return { empresa, tienda };
    }
    async efectiva(scope) {
        const tenantId = Number(scope?.tenant_id) || 0;
        const empresaId = Number(scope?.empresa_id) || 0;
        const tiendaId = Number(scope?.tienda_id) || null;
        if (!tenantId || !empresaId)
            return null;
        const { empresa, tienda } = await this.renglones(tenantId, empresaId, tiendaId);
        const cfg = tienda || empresa;
        if (!cfg)
            return null;
        const clave = this.descifrar(tienda?.api_key_cifrada ?? null) ||
            this.descifrar(empresa?.api_key_cifrada ?? null) ||
            process.env.ANTHROPIC_API_KEY ||
            null;
        return { cfg, clave, tenantId, empresaId, tiendaId };
    }
    rolPermitido(cfg, rol) {
        if (rol === 'superadmin')
            return true;
        const roles = Array.isArray(cfg.roles) && cfg.roles.length ? cfg.roles : ROLES_POR_OMISION;
        return roles.includes(rol);
    }
    async estado(scope) {
        const ef = await this.efectiva(scope);
        if (!ef || !ef.cfg.activo || !this.rolPermitido(ef.cfg, scope?.rol))
            return { habilitado: false };
        const sdk = !!cargarSdk();
        return {
            habilitado: true,
            listo: sdk && !!ef.clave,
            motivo: !sdk ? 'Falta instalar el componente del asistente en este servidor.' : !ef.clave ? 'Falta configurar la clave de Anthropic.' : null,
            voz: ef.cfg.voz_habilitada !== false,
        };
    }
    async validarDestino(empresaId, tiendaId) {
        const eId = Number(empresaId);
        if (!eId)
            throw new common_1.BadRequestException('Elige una empresa.');
        const [emp] = await this.ds.query('SELECT id, tenant_id FROM empresas WHERE id = ?', [eId]);
        if (!emp)
            throw new common_1.BadRequestException('La empresa no existe.');
        let tId = null;
        if (tiendaId !== undefined && tiendaId !== null && tiendaId !== '') {
            tId = Number(tiendaId);
            const [t] = await this.ds.query('SELECT id, empresa_id FROM tiendas WHERE id = ?', [tId]);
            if (!t || Number(t.empresa_id) !== eId)
                throw new common_1.BadRequestException('La tienda no pertenece a esa empresa.');
        }
        return { tenantId: Number(emp.tenant_id), empresaId: eId, tiendaId: tId };
    }
    vista(cfg) {
        return {
            existe: !!cfg,
            activo: !!cfg?.activo,
            clave: this.mascara(cfg),
            modelo: cfg?.modelo || exports.MODELOS_ASISTENTE[0].id,
            roles: Array.isArray(cfg?.roles) && cfg.roles.length ? cfg.roles : ROLES_POR_OMISION,
            voz_habilitada: cfg ? cfg.voz_habilitada !== false : true,
            actualizado: cfg?.updated_at || null,
        };
    }
    async obtenerConfig(empresaId, tiendaId) {
        const d = await this.validarDestino(empresaId, tiendaId);
        const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
        return {
            alcance: d.tiendaId ? 'tienda' : 'empresa',
            config: this.vista(d.tiendaId ? tienda : empresa),
            empresa: d.tiendaId ? this.vista(empresa) : null,
            clave_servidor: !!process.env.ANTHROPIC_API_KEY,
            componente_instalado: !!cargarSdk(),
            modelos: exports.MODELOS_ASISTENTE,
            roles_elegibles: ROLES_ELEGIBLES,
        };
    }
    async guardarConfig(body, usuarioId) {
        const d = await this.validarDestino(body?.empresa_id, body?.tienda_id);
        const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
        const cfg = (d.tiendaId ? tienda : empresa) ||
            this.repo.create({ tenant_id: d.tenantId, empresa_id: d.empresaId, tienda_id: d.tiendaId });
        if (body.activo !== undefined)
            cfg.activo = !!body.activo;
        if (body.voz_habilitada !== undefined)
            cfg.voz_habilitada = !!body.voz_habilitada;
        if (body.modelo !== undefined) {
            if (!exports.MODELOS_ASISTENTE.some((m) => m.id === body.modelo))
                throw new common_1.BadRequestException('Modelo no válido.');
            cfg.modelo = body.modelo;
        }
        if (body.roles !== undefined) {
            const roles = Array.isArray(body.roles) ? body.roles.filter((r) => ROLES_ELEGIBLES.includes(r)) : [];
            cfg.roles = Array.from(new Set(roles));
        }
        if (body.borrar_clave) {
            cfg.api_key_cifrada = null;
            cfg.api_key_final = null;
        }
        else if (typeof body.api_key === 'string' && body.api_key.trim() && !body.api_key.includes('…') && !body.api_key.includes('***')) {
            const k = body.api_key.trim();
            if (k.length < 20 || /\s/.test(k))
                throw new common_1.BadRequestException('La clave no parece válida.');
            cfg.api_key_cifrada = this.cifrar(k);
            cfg.api_key_final = k.slice(-4);
        }
        cfg.actualizado_por = usuarioId || null;
        await this.repo.save(cfg);
        this.log.log(`Configuración guardada: empresa ${d.empresaId}${d.tiendaId ? ` tienda ${d.tiendaId}` : ''} activo=${cfg.activo}`);
        return this.obtenerConfig(d.empresaId, d.tiendaId);
    }
    async heredar(empresaId, tiendaId) {
        const d = await this.validarDestino(empresaId, tiendaId);
        if (!d.tiendaId)
            throw new common_1.BadRequestException('Elige una tienda.');
        await this.repo.delete({ tenant_id: d.tenantId, empresa_id: d.empresaId, tienda_id: d.tiendaId });
        this.log.log(`Configuración de la tienda ${d.tiendaId} eliminada; usa la de la empresa ${d.empresaId}`);
        return this.obtenerConfig(d.empresaId, d.tiendaId);
    }
    async probar(body) {
        const d = await this.validarDestino(body?.empresa_id, body?.tienda_id);
        let clave = null;
        let modelo = exports.MODELOS_ASISTENTE.some((m) => m.id === body?.modelo) ? body.modelo : null;
        if (typeof body?.api_key === 'string' && body.api_key.trim() && !body.api_key.includes('…') && !body.api_key.includes('***')) {
            clave = body.api_key.trim();
        }
        else {
            const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
            clave = this.descifrar(tienda?.api_key_cifrada ?? null) || this.descifrar(empresa?.api_key_cifrada ?? null) || process.env.ANTHROPIC_API_KEY || null;
            modelo = modelo || tienda?.modelo || empresa?.modelo;
        }
        if (!clave)
            throw new common_1.BadRequestException('No hay clave que probar.');
        const cliente = this.cliente(clave);
        const ini = Date.now();
        try {
            const r = await cliente.messages.create({
                model: modelo || exports.MODELOS_ASISTENTE[0].id,
                max_tokens: 32,
                messages: [{ role: 'user', content: 'Responde solo: OK' }],
            });
            const texto = (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
            return { ok: true, modelo: r.model, respuesta: texto.slice(0, 40), ms: Date.now() - ini };
        }
        catch (e) {
            throw this.traducirError(e);
        }
    }
    cliente(clave) {
        const Sdk = cargarSdk();
        if (!Sdk)
            throw new common_1.ServiceUnavailableException('Falta instalar el componente del asistente en este servidor.');
        return new Sdk({
            apiKey: clave,
            baseURL: process.env.ASISTENTE_IA_BASE_URL || undefined,
            timeout: 60000,
            maxRetries: 1,
        });
    }
    traducirError(e) {
        if (e instanceof common_1.HttpException)
            return e;
        const st = Number(e?.status) || 0;
        const msg = String(e?.error?.error?.message || e?.message || '');
        this.log.warn(`Error del proveedor (${st || e?.name || 'sin estado'}): ${msg.slice(0, 200)}`);
        if (st === 401)
            return new common_1.BadRequestException('La clave de Anthropic no es válida o fue revocada.');
        if (st === 403)
            return new common_1.BadRequestException('La clave de Anthropic no tiene permiso para este modelo.');
        if (st === 404)
            return new common_1.BadRequestException('El modelo elegido no está disponible para esta clave.');
        if (st === 429)
            return new common_1.HttpException('Se alcanzó el límite de consultas de la cuenta de Anthropic. Intenta en un momento.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        if (st === 400 && /credit|balance|billing/i.test(msg))
            return new common_1.BadRequestException('La cuenta de Anthropic no tiene saldo disponible.');
        if (st === 400)
            return new common_1.BadRequestException('El proveedor rechazó la consulta. Intenta reformularla.');
        if (st >= 500)
            return new common_1.ServiceUnavailableException('El servicio del asistente está saturado. Intenta en un momento.');
        return new common_1.HttpException('No se pudo conectar con el servicio del asistente.', common_1.HttpStatus.BAD_GATEWAY);
    }
    revisarLimite(usuarioId) {
        const ahora = Date.now();
        const lista = (this.uso.get(usuarioId) || []).filter((t) => ahora - t < 3600000);
        if (lista.length >= LIMITE_POR_HORA) {
            throw new common_1.HttpException('Llegaste al límite de consultas por hora. Intenta más tarde.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        lista.push(ahora);
        this.uso.set(usuarioId, lista);
        if (this.uso.size > 2000) {
            for (const [k, v] of this.uso)
                if (!v.some((t) => ahora - t < 3600000))
                    this.uso.delete(k);
        }
    }
    historial(mensajes) {
        if (!Array.isArray(mensajes) || !mensajes.length)
            throw new common_1.BadRequestException('Escribe tu pregunta.');
        const limpios = mensajes
            .slice(-MAX_MENSAJES)
            .map((m) => ({
            role: m?.rol === 'asistente' ? 'assistant' : 'user',
            content: String(m?.texto ?? '').trim().slice(0, m?.rol === 'asistente' ? 4000 : MAX_TEXTO),
        }))
            .filter((m) => m.content);
        const salida = [];
        for (const m of limpios) {
            const prev = salida[salida.length - 1];
            if (prev && prev.role === m.role)
                prev.content += `\n\n${m.content}`;
            else
                salida.push({ ...m });
        }
        while (salida.length && salida[0].role !== 'user')
            salida.shift();
        if (!salida.length || salida[salida.length - 1].role !== 'user')
            throw new common_1.BadRequestException('Escribe tu pregunta.');
        return salida;
    }
    async contexto(a, scope) {
        const [emp] = await this.ds.query('SELECT nombre FROM empresas WHERE id = ?', [a.empresa_id]);
        const tienda = a.tienda_id ? (await this.ds.query('SELECT nombre FROM tiendas WHERE id = ?', [a.tienda_id]))[0] : null;
        const usuario = scope?.id || scope?.sub ? (await this.ds.query('SELECT nombre FROM users WHERE id = ?', [scope.id || scope.sub]))[0] : null;
        return [
            `[Contexto: ahora es ${(0, asistente_ia_herramientas_1.ahoraCdmxTexto)()} (hora del centro de México; hoy = ${(0, asistente_ia_herramientas_1.hoyCdmx)()}).`,
            `Empresa: ${emp?.nombre || a.empresa_id}. ${tienda ? `Tienda: ${tienda.nombre}.` : 'Alcance: todas las tiendas de la empresa.'}`,
            `Usuario: ${usuario?.nombre || 'sin nombre'} (rol ${a.rol}).]`,
        ].join(' ');
    }
    async chat(body, scope) {
        const ef = await this.efectiva(scope);
        if (!ef || !ef.cfg.activo || !this.rolPermitido(ef.cfg, scope?.rol)) {
            throw new common_1.ForbiddenException('El asistente no está habilitado para este usuario.');
        }
        if (!ef.clave)
            throw new common_1.BadRequestException('Falta configurar la clave de Anthropic.');
        const usuarioId = Number(scope?.id || scope?.sub) || 0;
        this.revisarLimite(usuarioId);
        const alcance = { tenant_id: ef.tenantId, empresa_id: ef.empresaId, tienda_id: ef.tiendaId, rol: scope?.rol };
        const mensajes = this.historial(body?.mensajes);
        const ultimo = mensajes[mensajes.length - 1];
        ultimo.content = `${await this.contexto(alcance, scope)}\n\n${ultimo.content}`;
        const cliente = this.cliente(ef.clave);
        const modelo = exports.MODELOS_ASISTENTE.some((m) => m.id === ef.cfg.modelo) ? ef.cfg.modelo : exports.MODELOS_ASISTENTE[0].id;
        const esHaiku = modelo.includes('haiku');
        const consultas = [];
        const ini = Date.now();
        let respuesta = null;
        try {
            for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
                const params = {
                    model: modelo,
                    max_tokens: 16000,
                    cache_control: { type: 'ephemeral' },
                    system: INSTRUCCIONES,
                    tools: asistente_ia_herramientas_1.HERRAMIENTAS,
                    messages: mensajes,
                };
                if (!esHaiku) {
                    params.betas = ['server-side-fallback-2026-07-01'];
                    params.fallbacks = 'default';
                    params.output_config = { effort: 'medium' };
                }
                respuesta = await cliente.beta.messages.create(params);
                if (respuesta.stop_reason === 'refusal') {
                    return { texto: 'No puedo ayudarte con esa consulta. Prueba preguntando sobre ventas, productos, inventario o caja.', consultas, ms: Date.now() - ini };
                }
                if (respuesta.stop_reason === 'pause_turn') {
                    mensajes.push({ role: 'assistant', content: respuesta.content });
                    continue;
                }
                if (respuesta.stop_reason !== 'tool_use')
                    break;
                mensajes.push({ role: 'assistant', content: respuesta.content });
                const resultados = [];
                for (const b of respuesta.content || []) {
                    if (b.type !== 'tool_use')
                        continue;
                    if (!consultas.includes(asistente_ia_herramientas_1.NOMBRE_CONSULTA[b.name] || b.name))
                        consultas.push(asistente_ia_herramientas_1.NOMBRE_CONSULTA[b.name] || b.name);
                    try {
                        const datos = await this.herramientas.ejecutar(b.name, b.input, alcance);
                        resultados.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(datos) });
                    }
                    catch (err) {
                        const m = err?.message && !/ER_|SQL|sql/.test(err.message) ? err.message : 'No se pudo hacer la consulta.';
                        if (m === 'No se pudo hacer la consulta.')
                            this.log.warn(`Consulta ${b.name} falló: ${String(err?.message || err).slice(0, 200)}`);
                        resultados.push({ type: 'tool_result', tool_use_id: b.id, content: m, is_error: true });
                    }
                }
                mensajes.push({ role: 'user', content: resultados });
            }
        }
        catch (e) {
            throw this.traducirError(e);
        }
        let texto = (respuesta?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
        if (respuesta?.stop_reason === 'tool_use') {
            texto = texto || 'La consulta necesitó demasiados pasos. Intenta hacer una pregunta más concreta.';
        }
        if (respuesta?.stop_reason === 'max_tokens')
            texto = `${texto}\n\n(La respuesta se cortó por ser muy larga.)`.trim();
        if (!texto)
            texto = 'No obtuve una respuesta. Intenta de nuevo.';
        const u = respuesta?.usage;
        this.log.log(`Consulta empresa ${ef.empresaId}${ef.tiendaId ? `/tienda ${ef.tiendaId}` : ''} · ${respuesta?.model || modelo} · ${Date.now() - ini} ms` +
            (u ? ` · tokens in ${u.input_tokens}/cache ${u.cache_read_input_tokens || 0}/out ${u.output_tokens}` : ''));
        return { texto, consultas, ms: Date.now() - ini };
    }
};
exports.AsistenteIaService = AsistenteIaService;
exports.AsistenteIaService = AsistenteIaService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(asistente_ia_config_entity_1.AsistenteIaConfig)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource])
], AsistenteIaService);
//# sourceMappingURL=asistente-ia.service.js.map