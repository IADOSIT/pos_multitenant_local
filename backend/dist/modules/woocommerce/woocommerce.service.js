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
exports.WoocommerceService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const schedule_1 = require("@nestjs/schedule");
const typeorm_2 = require("typeorm");
const crypto_1 = require("crypto");
const net_1 = require("net");
const banderas_util_1 = require("../../common/utils/banderas.util");
const stock_util_1 = require("../../common/utils/stock.util");
const eventos_stock_util_1 = require("../../common/utils/eventos-stock.util");
const ventas_service_1 = require("../ventas/ventas.service");
const n = (v) => Number(v ?? 0) || 0;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const recortar = (v, largo) => (v == null ? null : String(v).slice(0, largo));
const ESTADOS_IMPORTAR = ['processing', 'completed'];
const ESTADOS_CANCELAR = ['cancelled', 'refunded', 'failed'];
class ErrorWoo extends Error {
    constructor(status, mensaje) {
        super(mensaje);
        this.status = status;
    }
}
let WoocommerceService = class WoocommerceService {
    constructor(db, ventas) {
        this.db = db;
        this.ventas = ventas;
        this.logger = new common_1.Logger('WooCommerce');
        this.pendientes = new Map();
        this.sincronizando = new Set();
        this.escucha = (c) => this.alCambiarStock(c);
    }
    onModuleInit() {
        eventos_stock_util_1.eventosStock.on('cambio', this.escucha);
    }
    onModuleDestroy() {
        eventos_stock_util_1.eventosStock.off('cambio', this.escucha);
        for (const p of this.pendientes.values())
            clearTimeout(p.timer);
    }
    llave() {
        const base = process.env.WOOCOMMERCE_SECRET || process.env.JWT_SECRET || 'pos-iados-woocommerce';
        return (0, crypto_1.createHash)('sha256').update(`woocommerce::${base}`).digest();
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
    validarUrl(entrada) {
        let u;
        try {
            u = new URL(String(entrada || '').trim());
        }
        catch {
            throw new common_1.BadRequestException('Escribe la dirección completa de la tienda, por ejemplo https://mitienda.com');
        }
        if (u.protocol !== 'https:')
            throw new common_1.BadRequestException('La dirección de la tienda debe empezar con https://');
        const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        const interno = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
            !host.includes('.') ||
            ((0, net_1.isIP)(host) === 4 && /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)) ||
            ((0, net_1.isIP)(host) === 6 && /^(::1?$|f[cd]|fe80)/.test(host));
        if (interno)
            throw new common_1.BadRequestException('Esa dirección no es de una tienda en internet');
        return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
    }
    async peticion(cfg, metodo, ruta, cuerpo) {
        const key = this.descifrar(cfg.consumer_key_cifrada);
        const secret = this.descifrar(cfg.consumer_secret_cifrada);
        if (!key || !secret)
            throw new ErrorWoo(0, 'Faltan la clave y el secreto de WooCommerce');
        const base = `${String(cfg.url).replace(/\/+$/, '')}/wp-json/wc/v3${ruta}`;
        const intentar = async (enDireccion) => {
            const u = new URL(base);
            const headers = { Accept: 'application/json' };
            if (cuerpo)
                headers['Content-Type'] = 'application/json';
            if (enDireccion) {
                u.searchParams.set('consumer_key', key);
                u.searchParams.set('consumer_secret', secret);
            }
            else {
                headers.Authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
            }
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 25000);
            try {
                const res = await fetch(u.toString(), {
                    method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined,
                    signal: ctrl.signal, redirect: 'manual',
                });
                const texto = await res.text();
                let json = null;
                try {
                    json = texto ? JSON.parse(texto) : null;
                }
                catch {
                    json = null;
                }
                return { status: res.status, json, headers: res.headers };
            }
            catch (e) {
                throw new ErrorWoo(0, e?.name === 'AbortError'
                    ? 'La tienda tardó demasiado en responder'
                    : 'No se pudo conectar con la tienda; revisa la dirección');
            }
            finally {
                clearTimeout(t);
            }
        };
        let r = await intentar(false);
        if (r.status === 401)
            r = await intentar(true);
        if (r.status >= 300 && r.status < 400) {
            throw new ErrorWoo(r.status, 'La tienda redirige a otra dirección; escribe la dirección exacta (con o sin www)');
        }
        if (r.status === 401 || r.status === 403) {
            throw new ErrorWoo(r.status, 'WooCommerce rechazó las claves; revisa que sean de Lectura/Escritura');
        }
        if (r.status >= 400) {
            const msg = r.json?.message ? String(r.json.message).replace(/<[^>]+>/g, '').slice(0, 200) : '';
            throw new ErrorWoo(r.status, msg || `WooCommerce respondió con error ${r.status}`);
        }
        if (r.json == null) {
            throw new ErrorWoo(r.status, 'La dirección no respondió como WooCommerce; revisa que los enlaces permanentes estén activos');
        }
        return { json: r.json, headers: r.headers };
    }
    aMensaje(e) {
        return String(e instanceof ErrorWoo ? e.message : e?.message || 'Error desconocido').slice(0, 250);
    }
    async log(empresaId, direccion, tipo, ok, resumen) {
        try {
            await this.db.query('INSERT INTO woocommerce_log (empresa_id, direccion, tipo, ok, resumen) VALUES (?, ?, ?, ?, ?)', [empresaId, direccion, tipo, ok ? 1 : 0, String(resumen).slice(0, 500)]);
        }
        catch (e) {
            this.logger.warn(`No se pudo escribir la bitácora: ${e?.message}`);
        }
    }
    async cfgEmpresa(empresaId) {
        const [cfg] = await this.db.query('SELECT * FROM woocommerce_config WHERE empresa_id = ?', [empresaId]);
        return cfg || null;
    }
    async cfgObligatoria(scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'woocommerce_enabled');
        const cfg = await this.cfgEmpresa(scope.empresa_id);
        if (!cfg)
            throw new common_1.BadRequestException('Primero conecta la tienda (paso 1)');
        return cfg;
    }
    async estado(scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'woocommerce_enabled');
        const cfg = await this.cfgEmpresa(scope.empresa_id);
        const tiendas = await this.db.query('SELECT id, nombre FROM tiendas WHERE empresa_id = ? ORDER BY nombre', [scope.empresa_id]);
        if (!cfg)
            return { configurado: false, tiendas };
        const [cuenta] = await this.db.query('SELECT COUNT(*) AS c FROM woocommerce_productos WHERE empresa_id = ?', [scope.empresa_id]);
        const pedidos = await this.db.query(`SELECT id, woo_order_id, woo_numero, estado_woo, estado, venta_id, folio, total, cliente, mensaje, created_at, updated_at
         FROM woocommerce_pedidos WHERE empresa_id = ? ORDER BY id DESC LIMIT 25`, [scope.empresa_id]);
        const bitacora = await this.db.query('SELECT id, direccion, tipo, ok, resumen, created_at FROM woocommerce_log WHERE empresa_id = ? ORDER BY id DESC LIMIT 30', [scope.empresa_id]);
        return {
            configurado: true,
            tiendas,
            config: {
                url: cfg.url,
                clave: cfg.key_final ? `ck_…${cfg.key_final}` : null,
                tienda_id: cfg.tienda_id,
                sync_stock: !!cfg.sync_stock,
                sync_precio: !!cfg.sync_precio,
                importar_pedidos: !!cfg.importar_pedidos,
                activo: !!cfg.activo,
                estado: cfg.estado,
                ultimo_error: cfg.ultimo_error,
                ultima_sync: cfg.ultima_sync,
                ultimo_pedido_at: cfg.ultimo_pedido_at,
                webhook_ruta: `/api/woocommerce/webhook/${cfg.webhook_token}`,
            },
            emparejados: Number(cuenta?.c || 0),
            pedidos: pedidos.map((p) => ({ ...p, total: r2(n(p.total)) })),
            bitacora: bitacora.map((b) => ({ ...b, ok: !!b.ok })),
        };
    }
    async guardarConfig(data, scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'woocommerce_enabled');
        const actual = await this.cfgEmpresa(scope.empresa_id);
        const url = this.validarUrl(data?.url ?? actual?.url);
        const tiendaId = Number(data?.tienda_id ?? actual?.tienda_id) || null;
        if (!tiendaId)
            throw new common_1.BadRequestException('Elige la sucursal que surte los pedidos en línea');
        const [t] = await this.db.query('SELECT id FROM tiendas WHERE id = ? AND empresa_id = ?', [tiendaId, scope.empresa_id]);
        if (!t)
            throw new common_1.BadRequestException('La sucursal no es de esta empresa');
        const key = String(data?.consumer_key || '').trim();
        const secret = String(data?.consumer_secret || '').trim();
        if ((key && !secret) || (!key && secret))
            throw new common_1.BadRequestException('Pega la clave y el secreto juntos');
        if (key && !/^ck_[A-Za-z0-9]{20,80}$/.test(key))
            throw new common_1.BadRequestException('La clave debe empezar con ck_');
        if (secret && !/^cs_[A-Za-z0-9]{20,80}$/.test(secret))
            throw new common_1.BadRequestException('El secreto debe empezar con cs_');
        if (!actual && !key)
            throw new common_1.BadRequestException('Pega la clave (ck_…) y el secreto (cs_…) de WooCommerce');
        const bool = (v, porDefecto) => (v === undefined ? porDefecto : v === true);
        const sync_stock = bool(data?.sync_stock, actual ? !!actual.sync_stock : true);
        const sync_precio = bool(data?.sync_precio, actual ? !!actual.sync_precio : false);
        const importar_pedidos = bool(data?.importar_pedidos, actual ? !!actual.importar_pedidos : true);
        const activo = bool(data?.activo, actual ? !!actual.activo : true);
        const cambioConexion = !actual || actual.url !== url || !!key;
        if (!actual) {
            await this.db.query(`INSERT INTO woocommerce_config
          (tenant_id, empresa_id, url, consumer_key_cifrada, consumer_secret_cifrada, key_final, webhook_secret_cifrado,
           webhook_token, tienda_id, sync_stock, sync_precio, importar_pedidos, activo, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sin_probar')`, [scope.tenant_id, scope.empresa_id, url, this.cifrar(key), this.cifrar(secret), key.slice(-4),
                this.cifrar((0, crypto_1.randomBytes)(24).toString('base64url')), (0, crypto_1.randomBytes)(16).toString('hex'),
                tiendaId, sync_stock ? 1 : 0, sync_precio ? 1 : 0, importar_pedidos ? 1 : 0, activo ? 1 : 0]);
        }
        else {
            await this.db.query(`UPDATE woocommerce_config SET url = ?, tienda_id = ?, sync_stock = ?, sync_precio = ?, importar_pedidos = ?, activo = ?
         ${key ? ', consumer_key_cifrada = ?, consumer_secret_cifrada = ?, key_final = ?' : ''}
         ${cambioConexion ? ", estado = 'sin_probar', ultimo_error = NULL" : ''}
         WHERE id = ?`, [url, tiendaId, sync_stock ? 1 : 0, sync_precio ? 1 : 0, importar_pedidos ? 1 : 0, activo ? 1 : 0,
                ...(key ? [this.cifrar(key), this.cifrar(secret), key.slice(-4)] : []), actual.id]);
            if (Number(actual.tienda_id) !== tiendaId) {
                await this.db.query('UPDATE woocommerce_productos SET ultimo_stock = NULL WHERE empresa_id = ?', [scope.empresa_id]);
            }
        }
        await this.log(scope.empresa_id, 'salida', 'config', true, `Configuración guardada por ${scope.nombre || 'usuario'}`);
        return this.estado(scope);
    }
    async secretoWebhook(scope) {
        const cfg = await this.cfgObligatoria(scope);
        return { secreto: this.descifrar(cfg.webhook_secret_cifrado), ruta: `/api/woocommerce/webhook/${cfg.webhook_token}` };
    }
    async probar(scope) {
        const cfg = await this.cfgObligatoria(scope);
        try {
            const r = await this.peticion(cfg, 'GET', '/products?per_page=1&_fields=id');
            const total = Number(r.headers.get('x-wp-total') || 0);
            await this.db.query(`UPDATE woocommerce_config SET estado = 'ok', ultimo_error = NULL WHERE id = ?`, [cfg.id]);
            await this.log(scope.empresa_id, 'salida', 'prueba', true, `Conexión correcta (${total} productos en la tienda)`);
            return { ok: true, productos_tienda: total, mensaje: `Conectado. La tienda tiene ${total} productos.` };
        }
        catch (e) {
            const msg = this.aMensaje(e);
            await this.db.query(`UPDATE woocommerce_config SET estado = 'error', ultimo_error = ? WHERE id = ?`, [msg, cfg.id]);
            await this.log(scope.empresa_id, 'salida', 'prueba', false, msg);
            return { ok: false, mensaje: msg };
        }
    }
    async productosWoo(cfg) {
        const lista = [];
        for (let pagina = 1; pagina <= 50; pagina++) {
            const { json } = await this.peticion(cfg, 'GET', `/products?per_page=100&page=${pagina}&_fields=id,name,sku,type,variations`);
            if (!Array.isArray(json) || !json.length)
                break;
            for (const p of json) {
                if (p.type === 'variable' && Array.isArray(p.variations) && p.variations.length) {
                    for (let pv = 1; pv <= 5; pv++) {
                        const r = await this.peticion(cfg, 'GET', `/products/${p.id}/variations?per_page=100&page=${pv}&_fields=id,sku,attributes`);
                        if (!Array.isArray(r.json) || !r.json.length)
                            break;
                        for (const v of r.json) {
                            const atributos = Array.isArray(v.attributes) ? v.attributes.map((a) => a.option).filter(Boolean).join(' / ') : '';
                            lista.push({
                                woo_product_id: Number(p.id), woo_variation_id: Number(v.id), sku: String(v.sku || '').trim(),
                                nombre: `${p.name}${atributos ? ` — ${atributos}` : ''}`.slice(0, 200),
                            });
                        }
                        if (r.json.length < 100)
                            break;
                    }
                }
                else {
                    lista.push({ woo_product_id: Number(p.id), woo_variation_id: 0, sku: String(p.sku || '').trim(), nombre: String(p.name || '').slice(0, 200) });
                }
            }
            if (json.length < 100)
                break;
        }
        return lista;
    }
    async emparejar(scope) {
        const cfg = await this.cfgObligatoria(scope);
        let woo;
        try {
            woo = await this.productosWoo(cfg);
        }
        catch (e) {
            throw new common_1.BadRequestException(this.aMensaje(e));
        }
        const pos = await this.db.query(`SELECT id, sku, nombre FROM productos WHERE empresa_id = ? AND tenant_id = ? AND activo = 1 AND sku IS NOT NULL AND sku <> ''`, [scope.empresa_id, scope.tenant_id]);
        const parejas = await this.db.query('SELECT producto_id, woo_product_id, woo_variation_id FROM woocommerce_productos WHERE empresa_id = ?', [scope.empresa_id]);
        const productoConPareja = new Set(parejas.map((p) => Number(p.producto_id)));
        const wooConPareja = new Set(parejas.map((p) => `${p.woo_product_id}:${p.woo_variation_id}`));
        const contar = (claves) => claves.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
        const norm = (s) => String(s || '').trim().toUpperCase();
        const repetidosPos = contar(pos.map((p) => norm(p.sku)));
        const repetidosWoo = contar(woo.filter((w) => w.sku).map((w) => norm(w.sku)));
        const posPorSku = new Map(pos.map((p) => [norm(p.sku), p]));
        let nuevos = 0;
        const sinParejaWoo = [];
        for (const w of woo) {
            const claveWoo = `${w.woo_product_id}:${w.woo_variation_id}`;
            if (wooConPareja.has(claveWoo))
                continue;
            const sku = norm(w.sku);
            const p = sku && repetidosPos.get(sku) === 1 && repetidosWoo.get(sku) === 1 ? posPorSku.get(sku) : null;
            if (!p || productoConPareja.has(Number(p.id))) {
                sinParejaWoo.push(w);
                continue;
            }
            await this.db.query(`INSERT IGNORE INTO woocommerce_productos (tenant_id, empresa_id, producto_id, woo_product_id, woo_variation_id, woo_sku, woo_nombre)
         VALUES (?, ?, ?, ?, ?, ?, ?)`, [scope.tenant_id, scope.empresa_id, p.id, w.woo_product_id, w.woo_variation_id, recortar(w.sku, 100), recortar(w.nombre, 200)]);
            productoConPareja.add(Number(p.id));
            wooConPareja.add(claveWoo);
            nuevos++;
        }
        const sinParejaPos = pos.filter((p) => !productoConPareja.has(Number(p.id)));
        await this.log(scope.empresa_id, 'salida', 'emparejar', true, `${nuevos} emparejados por SKU; ${sinParejaWoo.length} de la tienda sin pareja`);
        return {
            productos_tienda: woo.length,
            nuevos,
            emparejados: productoConPareja.size,
            sin_pareja_tienda: sinParejaWoo.slice(0, 300),
            sin_pareja_pos: sinParejaPos.slice(0, 300).map((p) => ({ id: p.id, sku: p.sku, nombre: p.nombre })),
            total_sin_pareja_tienda: sinParejaWoo.length,
            total_sin_pareja_pos: sinParejaPos.length,
        };
    }
    async parejas(scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'woocommerce_enabled');
        return this.db.query(`SELECT wp.producto_id, p.nombre, p.sku, wp.woo_product_id, wp.woo_variation_id, wp.woo_sku, wp.woo_nombre,
              wp.ultimo_stock, wp.ultimo_precio, wp.ultima_sync
         FROM woocommerce_productos wp JOIN productos p ON p.id = wp.producto_id
        WHERE wp.empresa_id = ? ORDER BY p.nombre`, [scope.empresa_id]);
    }
    async buscarEnTienda(q, scope) {
        const cfg = await this.cfgObligatoria(scope);
        const texto = String(q || '').trim().slice(0, 60);
        if (texto.length < 2)
            return [];
        try {
            const { json } = await this.peticion(cfg, 'GET', `/products?per_page=20&search=${encodeURIComponent(texto)}&_fields=id,name,sku,type`);
            return (Array.isArray(json) ? json : []).map((p) => ({
                woo_product_id: Number(p.id), woo_variation_id: 0, sku: p.sku || '', nombre: p.name, tipo: p.type,
            }));
        }
        catch (e) {
            throw new common_1.BadRequestException(this.aMensaje(e));
        }
    }
    async emparejarManual(data, scope) {
        await this.cfgObligatoria(scope);
        const productoId = Number(data?.producto_id);
        const wooId = Number(data?.woo_product_id);
        const variacion = Number(data?.woo_variation_id) || 0;
        if (!productoId || !wooId)
            throw new common_1.BadRequestException('Elige el producto del POS y el de la tienda');
        const [p] = await this.db.query('SELECT id FROM productos WHERE id = ? AND empresa_id = ?', [productoId, scope.empresa_id]);
        if (!p)
            throw new common_1.BadRequestException('El producto no es de esta empresa');
        await this.db.transaction(async (m) => {
            await m.query('DELETE FROM woocommerce_productos WHERE empresa_id = ? AND woo_product_id = ? AND woo_variation_id = ?', [scope.empresa_id, wooId, variacion]);
            await m.query(`INSERT INTO woocommerce_productos (tenant_id, empresa_id, producto_id, woo_product_id, woo_variation_id, woo_sku, woo_nombre)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE woo_product_id = VALUES(woo_product_id), woo_variation_id = VALUES(woo_variation_id),
           woo_sku = VALUES(woo_sku), woo_nombre = VALUES(woo_nombre), ultimo_stock = NULL, ultimo_precio = NULL`, [scope.tenant_id, scope.empresa_id, productoId, wooId, variacion, recortar(data?.woo_sku, 100), recortar(data?.woo_nombre, 200)]);
        });
        return this.parejas(scope);
    }
    async quitarPareja(productoId, scope) {
        await (0, banderas_util_1.exigirBanderaEmpresa)(this.db, scope, 'woocommerce_enabled');
        await this.db.query('DELETE FROM woocommerce_productos WHERE empresa_id = ? AND producto_id = ?', [scope.empresa_id, productoId]);
        return this.parejas(scope);
    }
    alCambiarStock(c) {
        if (!c?.empresa_id || !Array.isArray(c.producto_ids) || !c.producto_ids.length)
            return;
        const actual = this.pendientes.get(c.empresa_id);
        if (actual) {
            c.producto_ids.forEach((id) => actual.ids.add(Number(id)));
            return;
        }
        const ids = new Set(c.producto_ids.map(Number));
        const timer = setTimeout(() => {
            this.pendientes.delete(c.empresa_id);
            this.sincronizarStock(c.empresa_id, Array.from(ids)).catch((e) => this.logger.warn(`Empresa ${c.empresa_id}: ${e?.message}`));
        }, 4000);
        this.pendientes.set(c.empresa_id, { ids, timer });
    }
    async stockPublicable(cfg, productoId, inventarioCompartido, kits) {
        if (kits) {
            const comps = await this.db.query('SELECT componente_producto_id, cantidad FROM producto_componentes WHERE producto_id = ?', [productoId]);
            if (comps.length) {
                let minimo = null;
                for (const c of comps) {
                    const s = await (0, stock_util_1.stockDisponible)(this.db, {
                        tenant_id: cfg.tenant_id, tienda_id: cfg.tienda_id, producto_id: Number(c.componente_producto_id),
                        inventario_compartido: inventarioCompartido,
                    });
                    if (!s?.controla_stock || n(c.cantidad) <= 0)
                        continue;
                    const alcanza = Math.floor(s.stock / n(c.cantidad));
                    minimo = minimo == null ? alcanza : Math.min(minimo, alcanza);
                }
                return minimo == null ? null : Math.max(0, minimo);
            }
        }
        const s = await (0, stock_util_1.stockDisponible)(this.db, {
            tenant_id: cfg.tenant_id, tienda_id: cfg.tienda_id, producto_id: productoId, inventario_compartido: inventarioCompartido,
        });
        if (!s?.controla_stock)
            return null;
        return Math.max(0, Math.floor(s.stock));
    }
    async sincronizarStock(empresaId, productoIds, forzar = false) {
        const cfg = await this.cfgEmpresa(empresaId);
        if (!cfg || !cfg.activo || !cfg.tienda_id || (!cfg.sync_stock && !cfg.sync_precio))
            return { enviados: 0, errores: 0 };
        const esp = await (0, banderas_util_1.configEspecialEmpresa)(this.db, empresaId);
        if (!(0, banderas_util_1.banderaActiva)(esp, 'woocommerce_enabled'))
            return { enviados: 0, errores: 0 };
        if (this.sincronizando.has(empresaId)) {
            if (productoIds?.length)
                this.alCambiarStock({ empresa_id: empresaId, producto_ids: productoIds });
            return { enviados: 0, errores: 0, en_curso: true };
        }
        this.sincronizando.add(empresaId);
        try {
            const inventarioCompartido = esp.inventario_compartido === true;
            const kits = (0, banderas_util_1.banderaActiva)(esp, 'kits_enabled');
            let ids = productoIds?.length ? Array.from(new Set(productoIds.map(Number))) : null;
            if (ids && kits) {
                const kitsQueLoUsan = await this.db.query('SELECT DISTINCT producto_id FROM producto_componentes WHERE componente_producto_id IN (?)', [ids]);
                ids = Array.from(new Set([...ids, ...kitsQueLoUsan.map((k) => Number(k.producto_id))]));
            }
            const parejas = await this.db.query(`SELECT wp.id, wp.producto_id, wp.woo_product_id, wp.woo_variation_id, wp.ultimo_stock, wp.ultimo_precio,
                COALESCE(pt.precio_local, p.precio) AS precio
           FROM woocommerce_productos wp
           JOIN productos p ON p.id = wp.producto_id
           LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
          WHERE wp.empresa_id = ?${ids ? ' AND wp.producto_id IN (?)' : ''}`, ids ? [cfg.tienda_id, empresaId, ids] : [cfg.tienda_id, empresaId]);
            if (!parejas.length)
                return { enviados: 0, errores: 0 };
            const lotes = new Map();
            for (const pr of parejas) {
                const cambio = {};
                let stock = null;
                let precio = null;
                if (cfg.sync_stock) {
                    stock = await this.stockPublicable(cfg, Number(pr.producto_id), inventarioCompartido, kits);
                    if (stock != null && (forzar || pr.ultimo_stock == null || Number(pr.ultimo_stock) !== stock)) {
                        cambio.manage_stock = true;
                        cambio.stock_quantity = stock;
                    }
                }
                if (cfg.sync_precio && n(pr.precio) > 0) {
                    precio = r2(n(pr.precio));
                    if (forzar || pr.ultimo_precio == null || r2(n(pr.ultimo_precio)) !== precio)
                        cambio.regular_price = precio.toFixed(2);
                }
                if (!Object.keys(cambio).length)
                    continue;
                const padre = Number(pr.woo_variation_id) ? Number(pr.woo_product_id) : 0;
                cambio.id = Number(pr.woo_variation_id) || Number(pr.woo_product_id);
                if (!lotes.has(padre))
                    lotes.set(padre, { cambios: [], filas: [] });
                lotes.get(padre).cambios.push(cambio);
                lotes.get(padre).filas.push({ id: Number(pr.id), stock, precio });
            }
            let enviados = 0;
            let errores = 0;
            let ultimoError = '';
            for (const [padre, lote] of lotes) {
                for (let i = 0; i < lote.cambios.length; i += 100) {
                    const cambios = lote.cambios.slice(i, i + 100);
                    const filas = lote.filas.slice(i, i + 100);
                    try {
                        const ruta = padre ? `/products/${padre}/variations/batch` : '/products/batch';
                        const { json } = await this.peticion(cfg, 'POST', ruta, { update: cambios });
                        const resultado = Array.isArray(json?.update) ? json.update : [];
                        const fallidos = new Set(resultado.filter((x) => x?.error).map((x) => Number(x.id)));
                        for (let k = 0; k < cambios.length; k++) {
                            if (fallidos.has(Number(cambios[k].id))) {
                                errores++;
                                continue;
                            }
                            await this.db.query(`UPDATE woocommerce_productos SET ultimo_stock = COALESCE(?, ultimo_stock), ultimo_precio = COALESCE(?, ultimo_precio),
                   ultima_sync = NOW() WHERE id = ?`, [filas[k].stock, filas[k].precio, filas[k].id]);
                            enviados++;
                        }
                        if (fallidos.size) {
                            ultimoError = String(resultado.find((x) => x?.error)?.error?.message || 'Producto no encontrado en la tienda').slice(0, 200);
                        }
                    }
                    catch (e) {
                        errores += cambios.length;
                        ultimoError = this.aMensaje(e);
                    }
                }
            }
            if (enviados || errores) {
                await this.db.query(`UPDATE woocommerce_config SET ultima_sync = NOW(), estado = ?, ultimo_error = ? WHERE id = ?`, [errores && !enviados ? 'error' : 'ok', errores ? ultimoError : null, cfg.id]);
                await this.log(empresaId, 'salida', 'stock', !errores, `${enviados} productos actualizados en la tienda${errores ? `; ${errores} con error: ${ultimoError}` : ''}`);
            }
            return { enviados, errores };
        }
        finally {
            this.sincronizando.delete(empresaId);
        }
    }
    async sincronizarAhora(scope, forzar) {
        await this.cfgObligatoria(scope);
        return this.sincronizarStock(scope.empresa_id, undefined, forzar === true);
    }
    async conciliar() {
        let empresas = [];
        try {
            empresas = await this.db.query('SELECT empresa_id, importar_pedidos FROM woocommerce_config WHERE activo = 1');
        }
        catch {
            return;
        }
        for (const e of empresas) {
            try {
                await this.sincronizarStock(Number(e.empresa_id));
                if (e.importar_pedidos)
                    await this.traerPedidos(Number(e.empresa_id));
            }
            catch (err) {
                this.logger.warn(`Conciliación empresa ${e.empresa_id}: ${err?.message}`);
            }
        }
    }
    async recibirWebhook(token, headers, cuerpoCrudo, cuerpo) {
        if (!/^[a-f0-9]{32}$/.test(String(token || '')))
            throw new common_1.NotFoundException();
        const [cfg] = await this.db.query('SELECT * FROM woocommerce_config WHERE webhook_token = ?', [token]);
        if (!cfg)
            throw new common_1.NotFoundException();
        const tema = String(headers['x-wc-webhook-topic'] || '');
        if (!tema && cuerpo?.webhook_id)
            return { ok: true };
        const firma = String(headers['x-wc-webhook-signature'] || '');
        const secreto = this.descifrar(cfg.webhook_secret_cifrado);
        if (!firma || !secreto || !cuerpoCrudo)
            throw new common_1.UnauthorizedException('Firma inválida');
        const esperada = (0, crypto_1.createHmac)('sha256', secreto).update(cuerpoCrudo).digest();
        const recibida = Buffer.from(firma, 'base64');
        if (recibida.length !== esperada.length || !(0, crypto_1.timingSafeEqual)(recibida, esperada)) {
            await this.log(cfg.empresa_id, 'entrada', 'webhook', false, 'Aviso rechazado: la firma no coincide (revisa el secreto en WooCommerce)');
            throw new common_1.UnauthorizedException('Firma inválida');
        }
        if (!tema.startsWith('order.') || tema === 'order.deleted')
            return { ok: true, ignorado: true };
        const esp = await (0, banderas_util_1.configEspecialEmpresa)(this.db, cfg.empresa_id);
        if (!cfg.activo || !cfg.importar_pedidos || !(0, banderas_util_1.banderaActiva)(esp, 'woocommerce_enabled'))
            return { ok: true, ignorado: true };
        try {
            await this.procesarPedido(cfg, cuerpo);
        }
        catch (e) {
            this.logger.error(`Pedido de WooCommerce (empresa ${cfg.empresa_id}): ${e?.message}`, e?.stack);
        }
        return { ok: true };
    }
    scopeSistema(cfg, tiendaId) {
        return {
            tenant_id: Number(cfg.tenant_id), empresa_id: Number(cfg.empresa_id), tienda_id: Number(tiendaId || cfg.tienda_id),
            id: 0, sub: 0, nombre: 'WooCommerce', rol: 'admin',
        };
    }
    async reclamar(cfg, order, desde) {
        const id = Number(order.id);
        const [ex] = await this.db.query('SELECT * FROM woocommerce_pedidos WHERE empresa_id = ? AND woo_order_id = ?', [cfg.empresa_id, id]);
        if (!ex) {
            try {
                const res = await this.db.query(`INSERT INTO woocommerce_pedidos (tenant_id, empresa_id, woo_order_id, woo_numero, estado_woo, estado, total, cliente)
           VALUES (?, ?, ?, ?, ?, 'procesando', ?, ?)`, [cfg.tenant_id, cfg.empresa_id, id, recortar(order.number || id, 30), recortar(order.status, 30),
                    r2(n(order.total)), recortar(this.nombreCliente(order), 150)]);
                return { id: res.insertId, estado: 'nuevo' };
            }
            catch {
                return null;
            }
        }
        if (!desde.includes(ex.estado)) {
            await this.db.query('UPDATE woocommerce_pedidos SET estado_woo = ? WHERE id = ?', [recortar(order.status, 30), ex.id]);
            return null;
        }
        const res = await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'procesando', estado_woo = ? WHERE id = ? AND estado = ?`, [recortar(order.status, 30), ex.id, ex.estado]);
        return Number(res?.affectedRows || 0) === 1 ? ex : null;
    }
    nombreCliente(order) {
        const b = order?.billing || {};
        return [b.first_name, b.last_name].filter(Boolean).join(' ').trim() || b.company || '';
    }
    async procesarPedido(cfg, order) {
        const wooId = Number(order?.id);
        if (!wooId)
            return;
        const status = String(order.status || '');
        if (ESTADOS_IMPORTAR.includes(status)) {
            const ped = await this.reclamar(cfg, order, ['error', 'omitido']);
            if (!ped)
                return;
            try {
                const venta = await this.importar(cfg, order);
                await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'importado', venta_id = ?, folio = ?, total = ?, cliente = ?, mensaje = NULL
           WHERE empresa_id = ? AND woo_order_id = ?`, [venta.id, venta.folio, r2(n(order.total)), recortar(this.nombreCliente(order), 150), cfg.empresa_id, wooId]);
            }
            catch (e) {
                const msg = this.aMensaje(e);
                await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'error', mensaje = ? WHERE empresa_id = ? AND woo_order_id = ?`, [msg, cfg.empresa_id, wooId]);
                await this.log(cfg.empresa_id, 'entrada', 'pedido', false, `Pedido #${order.number || wooId}: ${msg}`);
            }
            return;
        }
        if (ESTADOS_CANCELAR.includes(status)) {
            const [ex] = await this.db.query('SELECT * FROM woocommerce_pedidos WHERE empresa_id = ? AND woo_order_id = ?', [cfg.empresa_id, wooId]);
            if (!ex) {
                try {
                    await this.db.query(`INSERT INTO woocommerce_pedidos (tenant_id, empresa_id, woo_order_id, woo_numero, estado_woo, estado, total, cliente, mensaje)
             VALUES (?, ?, ?, ?, ?, 'omitido', ?, ?, 'Cancelado en la tienda antes de importarse')`, [cfg.tenant_id, cfg.empresa_id, wooId, recortar(order.number || wooId, 30), recortar(status, 30),
                        r2(n(order.total)), recortar(this.nombreCliente(order), 150)]);
                }
                catch { }
                return;
            }
            if (ex.estado !== 'importado' || !ex.venta_id) {
                if (ex.estado === 'error') {
                    await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'omitido', estado_woo = ?, mensaje = 'Cancelado en la tienda' WHERE id = ? AND estado = 'error'`, [recortar(status, 30), ex.id]);
                }
                else {
                    await this.db.query('UPDATE woocommerce_pedidos SET estado_woo = ? WHERE id = ?', [recortar(status, 30), ex.id]);
                }
                return;
            }
            const tomado = await this.reclamar(cfg, order, ['importado']);
            if (!tomado)
                return;
            try {
                await this.cancelarVenta(cfg, ex, order);
                await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'cancelado', mensaje = NULL WHERE id = ?`, [ex.id]);
            }
            catch (e) {
                const msg = this.aMensaje(e);
                await this.db.query(`UPDATE woocommerce_pedidos SET estado = 'importado', mensaje = ? WHERE id = ?`, [`No se pudo cancelar: ${msg}`, ex.id]);
                await this.log(cfg.empresa_id, 'entrada', 'cancelacion', false, `Pedido #${order.number || wooId}: ${msg}`);
            }
            return;
        }
        await this.db.query('UPDATE woocommerce_pedidos SET estado_woo = ? WHERE empresa_id = ? AND woo_order_id = ?', [recortar(status, 30), cfg.empresa_id, wooId]);
    }
    async importar(cfg, order) {
        if (!cfg.tienda_id)
            throw new Error('Elige la sucursal que surte los pedidos en línea');
        const lineas = Array.isArray(order.line_items) ? order.line_items : [];
        if (!lineas.length)
            throw new Error('El pedido no trae productos');
        const items = [];
        const faltan = [];
        for (const li of lineas) {
            const cantidad = n(li.quantity);
            if (cantidad <= 0)
                continue;
            let productoId = null;
            const [pareja] = await this.db.query('SELECT producto_id FROM woocommerce_productos WHERE empresa_id = ? AND woo_product_id = ? AND woo_variation_id = ? LIMIT 1', [cfg.empresa_id, Number(li.product_id) || 0, Number(li.variation_id) || 0]);
            if (pareja)
                productoId = Number(pareja.producto_id);
            if (!productoId && li.sku) {
                const porSku = await this.db.query('SELECT id FROM productos WHERE empresa_id = ? AND tenant_id = ? AND sku = ? LIMIT 2', [cfg.empresa_id, cfg.tenant_id, String(li.sku).trim()]);
                if (porSku.length === 1)
                    productoId = Number(porSku[0].id);
            }
            const [prod] = productoId
                ? await this.db.query('SELECT id, nombre, sku FROM productos WHERE id = ? AND empresa_id = ?', [productoId, cfg.empresa_id])
                : [null];
            if (!prod) {
                faltan.push(`${li.name}${li.sku ? ` (SKU ${li.sku})` : ''}`);
                continue;
            }
            const bruto = n(li.total) + n(li.total_tax);
            items.push({
                producto_id: prod.id,
                nombre: prod.nombre,
                sku: prod.sku,
                cantidad,
                precio: r2(bruto / cantidad),
                descuento: 0,
                impuesto: r2(n(li.total_tax)),
            });
        }
        if (faltan.length)
            throw new Error(`Sin emparejar: ${faltan.join(', ')}`.slice(0, 250));
        if (!items.length)
            throw new Error('El pedido no trae productos');
        const total = r2(n(order.total));
        const impuestos = r2(n(order.total_tax));
        const envio = r2(n(order.shipping_total) + n(order.shipping_tax));
        const dir = order.shipping?.address_1 ? order.shipping : order.billing || {};
        const direccion = [dir.address_1, dir.address_2, dir.city, dir.state, dir.postcode].filter(Boolean).join(', ');
        const notas = [
            `WooCommerce #${order.number || order.id}`,
            order.payment_method_title ? `Pago: ${order.payment_method_title}` : '',
            envio > 0 ? `Envío $${envio.toFixed(2)}` : '',
            order.customer_note ? `Nota: ${order.customer_note}` : '',
        ].filter(Boolean).join(' · ');
        const venta = await this.ventas.crear({
            caja_id: 0,
            items,
            subtotal: r2(total - impuestos),
            descuento: 0,
            impuestos,
            total,
            metodo_pago: 'transferencia',
            pago_efectivo: 0,
            pago_tarjeta: 0,
            pago_transferencia: total,
            cambio: 0,
            propina: 0,
            notas: notas.slice(0, 500),
            cliente_nombre: recortar(this.nombreCliente(order), 200),
            cliente_telefono: recortar(String(order.billing?.phone || '').replace(/[^\d+]/g, ''), 20),
            cliente_direccion: recortar(direccion, 300),
            tipo_servicio: 'para_llevar',
        }, this.scopeSistema(cfg), { canalExterno: true });
        await this.db.query('UPDATE woocommerce_config SET ultimo_pedido_at = NOW() WHERE id = ?', [cfg.id]);
        await this.log(cfg.empresa_id, 'entrada', 'pedido', true, `Pedido #${order.number || order.id} → venta ${venta.folio} ($${total.toFixed(2)})`);
        return venta;
    }
    async cancelarVenta(cfg, ped, order) {
        const [venta] = await this.db.query('SELECT id, folio, estado, tienda_id FROM ventas WHERE id = ? AND empresa_id = ?', [ped.venta_id, cfg.empresa_id]);
        if (!venta)
            throw new Error('La venta del pedido ya no existe');
        const scope = this.scopeSistema(cfg, Number(venta.tienda_id));
        if (venta.estado === 'cancelada')
            return;
        await this.ventas.cancelar(venta.id, `WooCommerce #${order.number || order.id} (${order.status})`, scope);
        const esp = await (0, banderas_util_1.configEspecialEmpresa)(this.db, cfg.empresa_id);
        const inventarioCompartido = esp.inventario_compartido === true;
        const kits = (0, banderas_util_1.banderaActiva)(esp, 'kits_enabled');
        const detalles = await this.db.query('SELECT producto_id, cantidad FROM venta_detalles WHERE venta_id = ?', [venta.id]);
        const tocados = new Set();
        const concepto = `Cancelación WooCommerce #${order.number || order.id} (venta ${venta.folio})`;
        for (const d of detalles) {
            try {
                await this.db.transaction(async (m) => {
                    const base = {
                        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, tienda_id: scope.tienda_id,
                        concepto, usuario_id: 0, usuario_nombre: 'WooCommerce', inventario_compartido: inventarioCompartido,
                        tipo: 'devolucion',
                    };
                    await (0, stock_util_1.moverStock)(m, { ...base, producto_id: Number(d.producto_id), cantidad: n(d.cantidad) });
                    tocados.add(Number(d.producto_id));
                    if (kits) {
                        const comps = await m.query('SELECT componente_producto_id, cantidad FROM producto_componentes WHERE producto_id = ?', [d.producto_id]);
                        for (const c of comps) {
                            await (0, stock_util_1.moverStock)(m, { ...base, producto_id: Number(c.componente_producto_id), cantidad: n(c.cantidad) * n(d.cantidad) });
                            tocados.add(Number(c.componente_producto_id));
                        }
                    }
                });
            }
            catch (e) {
                this.logger.error(`Regresar stock de ${concepto}: ${e?.message}`);
            }
        }
        if (tocados.size)
            (0, eventos_stock_util_1.emitirCambioStock)({ empresa_id: scope.empresa_id, tienda_id: scope.tienda_id, producto_ids: Array.from(tocados) });
        await this.log(cfg.empresa_id, 'entrada', 'cancelacion', true, `Pedido #${order.number || order.id} cancelado → venta ${venta.folio} cancelada y stock regresado`);
    }
    async traerPedidos(empresaId) {
        const cfg = await this.cfgEmpresa(empresaId);
        if (!cfg || !cfg.activo || !cfg.importar_pedidos)
            return { revisados: 0 };
        const esp = await (0, banderas_util_1.configEspecialEmpresa)(this.db, empresaId);
        if (!(0, banderas_util_1.banderaActiva)(esp, 'woocommerce_enabled'))
            return { revisados: 0 };
        const desde = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 19);
        let revisados = 0;
        for (const status of [...ESTADOS_IMPORTAR, 'cancelled', 'refunded']) {
            try {
                const { json } = await this.peticion(cfg, 'GET', `/orders?status=${status}&modified_after=${desde}&per_page=50&orderby=date&order=desc`);
                for (const o of Array.isArray(json) ? json : []) {
                    if (String(o?.status) !== status)
                        continue;
                    revisados++;
                    await this.procesarPedido(cfg, o);
                }
            }
            catch (e) {
                await this.log(empresaId, 'entrada', 'pedidos', false, `No se pudieron leer los pedidos: ${this.aMensaje(e)}`);
                break;
            }
        }
        return { revisados };
    }
    async traerPedidosAhora(scope) {
        await this.cfgObligatoria(scope);
        return this.traerPedidos(scope.empresa_id);
    }
    async reintentar(pedidoId, scope) {
        const cfg = await this.cfgObligatoria(scope);
        const [ped] = await this.db.query('SELECT * FROM woocommerce_pedidos WHERE id = ? AND empresa_id = ?', [pedidoId, scope.empresa_id]);
        if (!ped)
            throw new common_1.NotFoundException('El pedido no existe');
        if (!['error', 'omitido'].includes(ped.estado))
            throw new common_1.BadRequestException('Este pedido no tiene nada que reintentar');
        try {
            const { json } = await this.peticion(cfg, 'GET', `/orders/${ped.woo_order_id}`);
            await this.procesarPedido(cfg, json);
        }
        catch (e) {
            throw new common_1.BadRequestException(this.aMensaje(e));
        }
        return this.estado(scope);
    }
};
exports.WoocommerceService = WoocommerceService;
__decorate([
    (0, schedule_1.Cron)('*/10 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], WoocommerceService.prototype, "conciliar", null);
exports.WoocommerceService = WoocommerceService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        ventas_service_1.VentasService])
], WoocommerceService);
//# sourceMappingURL=woocommerce.service.js.map