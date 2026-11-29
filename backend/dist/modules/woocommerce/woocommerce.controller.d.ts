import { WoocommerceService } from './woocommerce.service';
export declare class WoocommerceController {
    private service;
    constructor(service: WoocommerceService);
    estado(scope: any): Promise<{
        configurado: boolean;
        tiendas: any;
        config?: undefined;
        emparejados?: undefined;
        pedidos?: undefined;
        bitacora?: undefined;
    } | {
        configurado: boolean;
        tiendas: any;
        config: {
            url: any;
            clave: string | null;
            tienda_id: any;
            sync_stock: boolean;
            sync_precio: boolean;
            importar_pedidos: boolean;
            activo: boolean;
            estado: any;
            ultimo_error: any;
            ultima_sync: any;
            ultimo_pedido_at: any;
            webhook_ruta: string;
        };
        emparejados: number;
        pedidos: any;
        bitacora: any;
    }>;
    guardarConfig(body: any, scope: any): Promise<{
        configurado: boolean;
        tiendas: any;
        config?: undefined;
        emparejados?: undefined;
        pedidos?: undefined;
        bitacora?: undefined;
    } | {
        configurado: boolean;
        tiendas: any;
        config: {
            url: any;
            clave: string | null;
            tienda_id: any;
            sync_stock: boolean;
            sync_precio: boolean;
            importar_pedidos: boolean;
            activo: boolean;
            estado: any;
            ultimo_error: any;
            ultima_sync: any;
            ultimo_pedido_at: any;
            webhook_ruta: string;
        };
        emparejados: number;
        pedidos: any;
        bitacora: any;
    }>;
    secretoWebhook(scope: any): Promise<{
        secreto: string | null;
        ruta: string;
    }>;
    probar(scope: any): Promise<{
        ok: boolean;
        productos_tienda: number;
        mensaje: string;
    } | {
        ok: boolean;
        mensaje: string;
        productos_tienda?: undefined;
    }>;
    emparejar(scope: any): Promise<{
        productos_tienda: number;
        nuevos: number;
        emparejados: number;
        sin_pareja_tienda: {
            woo_product_id: number;
            woo_variation_id: number;
            sku: string;
            nombre: string;
        }[];
        sin_pareja_pos: any;
        total_sin_pareja_tienda: number;
        total_sin_pareja_pos: any;
    }>;
    parejas(scope: any): Promise<any>;
    buscar(q: string, scope: any): Promise<{
        woo_product_id: number;
        woo_variation_id: number;
        sku: any;
        nombre: any;
        tipo: any;
    }[]>;
    emparejarManual(body: any, scope: any): Promise<any>;
    quitarPareja(productoId: number, scope: any): Promise<any>;
    sincronizar(body: any, scope: any): Promise<{
        enviados: number;
        errores: number;
        en_curso?: undefined;
    } | {
        enviados: number;
        errores: number;
        en_curso: boolean;
    }>;
    traerPedidos(scope: any): Promise<{
        revisados: number;
    }>;
    reintentar(id: number, scope: any): Promise<{
        configurado: boolean;
        tiendas: any;
        config?: undefined;
        emparejados?: undefined;
        pedidos?: undefined;
        bitacora?: undefined;
    } | {
        configurado: boolean;
        tiendas: any;
        config: {
            url: any;
            clave: string | null;
            tienda_id: any;
            sync_stock: boolean;
            sync_precio: boolean;
            importar_pedidos: boolean;
            activo: boolean;
            estado: any;
            ultimo_error: any;
            ultima_sync: any;
            ultimo_pedido_at: any;
            webhook_ruta: string;
        };
        emparejados: number;
        pedidos: any;
        bitacora: any;
    }>;
}
export declare class WoocommerceWebhookController {
    private service;
    constructor(service: WoocommerceService);
    recibir(token: string, headers: Record<string, any>, req: any, body: any): Promise<{
        ok: boolean;
        ignorado?: undefined;
    } | {
        ok: boolean;
        ignorado: boolean;
    }>;
}
