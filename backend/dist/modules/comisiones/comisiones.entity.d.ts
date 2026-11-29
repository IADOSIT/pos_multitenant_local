export declare class ComisionRegla {
    id: number;
    tenant_id: number;
    empresa_id: number;
    nombre: string;
    activo: boolean;
    beneficiario_tipo: string;
    beneficiario_id: number | null;
    aplica_a: string;
    producto_id: number | null;
    categoria_id: number | null;
    tipo: string;
    valor: number;
    escalones: string | null;
    paquetes: string;
    prioridad: number;
    created_at: Date;
    updated_at: Date;
}
export declare class ComisionLiquidacion {
    id: number;
    tenant_id: number;
    empresa_id: number;
    periodo: string;
    beneficiario_tipo: string;
    beneficiario_id: number;
    beneficiario_nombre: string;
    movimientos: number;
    base_total: number;
    comision: number;
    ajustes: number;
    total: number;
    estado: string;
    calculada_at: Date | null;
    cerrada_at: Date | null;
    cerrada_por: string | null;
    pagada_at: Date | null;
    pagada_por: string | null;
    metodo_pago: string | null;
    caja_id: number | null;
    nota: string | null;
    created_at: Date;
    updated_at: Date;
}
export declare class ComisionDetalle {
    id: number;
    liquidacion_id: number;
    origen: string;
    origen_id: number;
    venta_id: number | null;
    tienda_id: number | null;
    folio: string | null;
    fecha: Date | null;
    concepto: string;
    base: number;
    regla_id: number | null;
    regla_nombre: string | null;
    tasa: string | null;
    comision: number;
}
export declare class ComisionAjuste {
    id: number;
    liquidacion_id: number;
    monto: number;
    motivo: string;
    usuario_id: number | null;
    usuario_nombre: string | null;
    created_at: Date;
}
export declare const COMISIONES_ENTITIES: (typeof ComisionRegla | typeof ComisionLiquidacion | typeof ComisionDetalle | typeof ComisionAjuste)[];
