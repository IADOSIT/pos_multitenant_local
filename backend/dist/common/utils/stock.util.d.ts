export declare function moverStock(manager: {
    query: (...a: any[]) => Promise<any>;
}, p: {
    tenant_id: number;
    empresa_id: number;
    tienda_id: number;
    producto_id: number;
    cantidad: number;
    concepto: string;
    usuario_id?: number | null;
    usuario_nombre?: string | null;
    inventario_compartido: boolean;
    tipo?: 'entrada' | 'salida' | 'devolucion' | 'ajuste';
}): Promise<void>;
export declare function stockDisponible(db: {
    query: (...a: any[]) => Promise<any>;
}, p: {
    tenant_id: number;
    tienda_id: number;
    producto_id: number;
    inventario_compartido: boolean;
}): Promise<{
    controla_stock: boolean;
    stock: number;
    nombre: string;
} | null>;
