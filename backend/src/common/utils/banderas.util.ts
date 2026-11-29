import { BadRequestException, ForbiddenException } from '@nestjs/common';

/**
 * Funciones opcionales que se encienden por empresa (empresas.config_especial) o por
 * tienda (tiendas.config_pos). Todas nacen apagadas y SOLO el superadmin las mueve:
 * si otro rol las manda en un guardado, se ignoran.
 *
 * Con una bandera apagada, el sistema se comporta exactamente igual que antes de que
 * existiera. Apagarla oculta la función, nunca borra datos.
 */

// Banderas de empresa que solo el superadmin puede mover.
export const BANDERAS_EMPRESA_SOLO_SUPERADMIN = [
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
] as const;

// Una bandera solo cuenta como encendida si también lo están las que necesita.
// Comisiones no depende de Servicios: también sirve solo para repartidores.
export const DEPENDENCIAS_EMPRESA: Record<string, string[]> = {
  sesiones_enabled: ['servicios_enabled'],
  comisiones_avance_visible: ['comisiones_enabled'],
};

// Llaves de config_pos (por tienda) que solo el superadmin puede mover.
export const CONFIG_POS_SOLO_SUPERADMIN = [
  'repartidores_control_enabled',
  'repartidores_preguntar',
  'repartidores_modo_asignacion',
  'repartidores_codigo_ticket',
  'repartidores_hoja_ruta',
  'repartidores_conteo_billetes',
];

export const NOMBRE_BANDERA: Record<string, string> = {
  servicios_enabled: 'Servicios y empleada que atiende',
  kits_enabled: 'Kits e insumos',
  sesiones_enabled: 'Paquetes de sesiones',
  saldos_clientes_enabled: 'Anticipos y saldos de clientes',
  comisiones_enabled: 'Comisiones',
  comisiones_avance_visible: 'Avance de comisión visible para la empleada',
  woocommerce_enabled: 'Conexión con WooCommerce',
  cobro_enabled: 'Cobro de suscripción en línea',
};

export function parseJson(v: any): any {
  if (v == null) return {};
  if (typeof v === 'string') {
    try { return JSON.parse(v) || {}; } catch { return {}; }
  }
  return v;
}

/** true solo si la bandera y todas sus dependencias están encendidas. */
export function banderaActiva(cfg: any, clave: string, visitadas: string[] = []): boolean {
  if (!cfg || cfg[clave] !== true) return false;
  if (visitadas.includes(clave)) return true;
  return (DEPENDENCIAS_EMPRESA[clave] || []).every((d) => banderaActiva(cfg, d, [...visitadas, clave]));
}

/** config_especial de la empresa (objeto vacío si no hay). `db` = DataSource o EntityManager. */
export async function configEspecialEmpresa(db: { query: (...a: any[]) => Promise<any> }, empresaId: number): Promise<any> {
  if (!empresaId) return {};
  const [row] = await db.query('SELECT config_especial FROM empresas WHERE id = ?', [empresaId]);
  return parseJson(row?.config_especial);
}

/** Lanza 403 si la bandera no está encendida para la empresa en contexto. Devuelve config_especial. */
export async function exigirBanderaEmpresa(db: { query: (...a: any[]) => Promise<any> }, scope: any, clave: string): Promise<any> {
  if (!scope?.empresa_id) {
    throw new BadRequestException('Elige la tienda (arriba, en "Elegir tienda...") para usar esta función');
  }
  const cfg = await configEspecialEmpresa(db, scope.empresa_id);
  if (!banderaActiva(cfg, clave)) {
    throw new ForbiddenException(`${NOMBRE_BANDERA[clave] || 'Esta función'} no está activada para esta empresa`);
  }
  return cfg;
}

/** Resumen de banderas de la empresa para el frontend (nunca truena). */
export function resumenBanderas(cfg: any) {
  const r: Record<string, boolean> = {};
  for (const k of Object.keys(NOMBRE_BANDERA)) r[k] = banderaActiva(cfg, k);
  return r;
}
