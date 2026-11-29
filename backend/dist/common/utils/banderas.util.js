"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOMBRE_BANDERA = exports.CONFIG_POS_SOLO_SUPERADMIN = exports.DEPENDENCIAS_EMPRESA = exports.BANDERAS_EMPRESA_SOLO_SUPERADMIN = void 0;
exports.parseJson = parseJson;
exports.banderaActiva = banderaActiva;
exports.configEspecialEmpresa = configEspecialEmpresa;
exports.exigirBanderaEmpresa = exigirBanderaEmpresa;
exports.resumenBanderas = resumenBanderas;
const common_1 = require("@nestjs/common");
exports.BANDERAS_EMPRESA_SOLO_SUPERADMIN = [
    'empleados_enabled',
    'servicios_enabled',
    'kits_enabled',
    'sesiones_enabled',
    'saldos_clientes_enabled',
    'comisiones_enabled',
    'comisiones_avance_visible',
    'woocommerce_enabled',
    'giro_plantilla',
    'cobro_enabled',
];
exports.DEPENDENCIAS_EMPRESA = {
    sesiones_enabled: ['servicios_enabled'],
    comisiones_avance_visible: ['comisiones_enabled'],
};
exports.CONFIG_POS_SOLO_SUPERADMIN = [
    'repartidores_control_enabled',
    'repartidores_preguntar',
    'repartidores_modo_asignacion',
    'repartidores_codigo_ticket',
    'repartidores_hoja_ruta',
    'repartidores_conteo_billetes',
];
exports.NOMBRE_BANDERA = {
    servicios_enabled: 'Servicios y empleada que atiende',
    kits_enabled: 'Kits e insumos',
    sesiones_enabled: 'Paquetes de sesiones',
    saldos_clientes_enabled: 'Anticipos y saldos de clientes',
    comisiones_enabled: 'Comisiones',
    comisiones_avance_visible: 'Avance de comisión visible para la empleada',
    woocommerce_enabled: 'Conexión con WooCommerce',
    cobro_enabled: 'Cobro de suscripción en línea',
};
function parseJson(v) {
    if (v == null)
        return {};
    if (typeof v === 'string') {
        try {
            return JSON.parse(v) || {};
        }
        catch {
            return {};
        }
    }
    return v;
}
function banderaActiva(cfg, clave, visitadas = []) {
    if (!cfg || cfg[clave] !== true)
        return false;
    if (visitadas.includes(clave))
        return true;
    return (exports.DEPENDENCIAS_EMPRESA[clave] || []).every((d) => banderaActiva(cfg, d, [...visitadas, clave]));
}
async function configEspecialEmpresa(db, empresaId) {
    if (!empresaId)
        return {};
    const [row] = await db.query('SELECT config_especial FROM empresas WHERE id = ?', [empresaId]);
    return parseJson(row?.config_especial);
}
async function exigirBanderaEmpresa(db, scope, clave) {
    if (!scope?.empresa_id) {
        throw new common_1.BadRequestException('Elige la tienda (arriba, en "Elegir tienda...") para usar esta función');
    }
    const cfg = await configEspecialEmpresa(db, scope.empresa_id);
    if (!banderaActiva(cfg, clave)) {
        throw new common_1.ForbiddenException(`${exports.NOMBRE_BANDERA[clave] || 'Esta función'} no está activada para esta empresa`);
    }
    return cfg;
}
function resumenBanderas(cfg) {
    const r = {};
    for (const k of Object.keys(exports.NOMBRE_BANDERA))
        r[k] = banderaActiva(cfg, k);
    return r;
}
//# sourceMappingURL=banderas.util.js.map