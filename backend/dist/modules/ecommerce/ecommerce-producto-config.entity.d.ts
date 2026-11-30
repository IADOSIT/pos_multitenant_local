export declare class EcommerceProductoConfig {
    id: number;
    producto_id: number;
    tenant_id: number;
    empresa_id: number;
    precio_mayoreo: number;
    qty_min_mayoreo: number;
    precio_antes: number | null;
    visible_ecommerce: boolean;
    descripcion_larga: string;
    imagenes_extra: string[];
    slug: string;
    etiquetas: string[];
    orden_ecommerce: number;
    created_at: Date;
    updated_at: Date;
}
