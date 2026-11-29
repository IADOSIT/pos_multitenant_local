export declare class WoocommerceConfig {
    id: number;
    tenant_id: number;
    empresa_id: number;
    url: string;
    consumer_key_cifrada: string | null;
    consumer_secret_cifrada: string | null;
    key_final: string | null;
    webhook_secret_cifrado: string | null;
    webhook_token: string;
    tienda_id: number | null;
    sync_stock: boolean;
    sync_precio: boolean;
    importar_pedidos: boolean;
    activo: boolean;
    estado: string;
    ultimo_error: string | null;
    ultima_sync: Date | null;
    ultimo_pedido_at: Date | null;
    created_at: Date;
    updated_at: Date;
}
export declare class WoocommerceProducto {
    id: number;
    tenant_id: number;
    empresa_id: number;
    producto_id: number;
    woo_product_id: number;
    woo_variation_id: number;
    woo_sku: string | null;
    woo_nombre: string | null;
    ultimo_stock: number | null;
    ultimo_precio: number | null;
    ultima_sync: Date | null;
    created_at: Date;
}
export declare class WoocommercePedido {
    id: number;
    tenant_id: number;
    empresa_id: number;
    woo_order_id: number;
    woo_numero: string | null;
    estado_woo: string | null;
    estado: string;
    venta_id: number | null;
    folio: string | null;
    total: number;
    cliente: string | null;
    mensaje: string | null;
    created_at: Date;
    updated_at: Date;
}
export declare class WoocommerceLog {
    id: number;
    empresa_id: number;
    direccion: string;
    tipo: string;
    ok: boolean;
    resumen: string;
    created_at: Date;
}
export declare const WOOCOMMERCE_ENTITIES: (typeof WoocommerceConfig | typeof WoocommerceProducto | typeof WoocommercePedido | typeof WoocommerceLog)[];
