export declare class ProductoServicioConfig {
    id: number;
    tenant_id: number;
    empresa_id: number;
    producto_id: number;
    es_servicio: boolean;
    requiere_empleado: boolean;
    sesiones: number | null;
    vigencia_dias: number | null;
    duracion_min: number | null;
    updated_at: Date;
}
export declare class ProductoComponente {
    id: number;
    tenant_id: number;
    empresa_id: number;
    producto_id: number;
    componente_producto_id: number;
    cantidad: number;
    created_at: Date;
}
export declare class VentaDetalleAtencion {
    id: number;
    tenant_id: number;
    empresa_id: number;
    tienda_id: number;
    venta_id: number;
    venta_detalle_id: number | null;
    producto_id: number;
    producto_nombre: string;
    cantidad: number;
    importe: number;
    empleado_id: number;
    empleado_nombre: string;
    paquete_id: number | null;
    cliente_id: number | null;
    estado: string;
    created_at: Date;
}
export declare class ClienteServicio {
    id: number;
    tenant_id: number;
    empresa_id: number;
    nombre: string;
    telefono: string | null;
    email: string | null;
    notas: string | null;
    activo: boolean;
    created_at: Date;
    updated_at: Date;
}
export declare class ClientePaquete {
    id: number;
    tenant_id: number;
    empresa_id: number;
    tienda_id: number;
    cliente_id: number;
    producto_id: number;
    producto_nombre: string;
    sesiones_total: number;
    sesiones_usadas: number;
    importe_total: number;
    venta_id: number;
    vence_at: Date | null;
    estado: string;
    created_at: Date;
    updated_at: Date;
}
export declare class ClientePaqueteConsumo {
    id: number;
    paquete_id: number;
    venta_id: number;
    tienda_id: number;
    sesiones: number;
    empleado_id: number | null;
    empleado_nombre: string | null;
    usuario_id: number | null;
    estado: string;
    created_at: Date;
}
export declare class ClienteSaldoMovimiento {
    id: number;
    tenant_id: number;
    empresa_id: number;
    tienda_id: number;
    cliente_id: number;
    tipo: string;
    monto: number;
    metodo_pago: string | null;
    venta_id: number | null;
    caja_id: number | null;
    usuario_id: number | null;
    usuario_nombre: string | null;
    nota: string | null;
    created_at: Date;
}
export declare const SERVICIOS_ENTITIES: (typeof ProductoServicioConfig | typeof ProductoComponente | typeof VentaDetalleAtencion | typeof ClienteServicio | typeof ClientePaquete | typeof ClientePaqueteConsumo | typeof ClienteSaldoMovimiento)[];
