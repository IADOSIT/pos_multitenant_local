export declare const BANDERAS_EMPRESA_SOLO_SUPERADMIN: readonly ["empleados_enabled", "servicios_enabled", "kits_enabled", "sesiones_enabled", "saldos_clientes_enabled", "comisiones_enabled", "comisiones_avance_visible", "woocommerce_enabled", "giro_plantilla", "cobro_enabled"];
export declare const DEPENDENCIAS_EMPRESA: Record<string, string[]>;
export declare const CONFIG_POS_SOLO_SUPERADMIN: string[];
export declare const NOMBRE_BANDERA: Record<string, string>;
export declare function parseJson(v: any): any;
export declare function banderaActiva(cfg: any, clave: string, visitadas?: string[]): boolean;
export declare function configEspecialEmpresa(db: {
    query: (...a: any[]) => Promise<any>;
}, empresaId: number): Promise<any>;
export declare function exigirBanderaEmpresa(db: {
    query: (...a: any[]) => Promise<any>;
}, scope: any, clave: string): Promise<any>;
export declare function resumenBanderas(cfg: any): Record<string, boolean>;
