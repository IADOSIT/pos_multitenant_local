import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { VentasService } from '../ventas/ventas.service';
export declare class WoocommerceService implements OnModuleInit, OnModuleDestroy {
    private db;
    private ventas;
    private logger;
    private pendientes;
    private sincronizando;
    private escucha;
    constructor(db: DataSource, ventas: VentasService);
    onModuleInit(): void;
    onModuleDestroy(): void;
    private llave;
    private cifrar;
    private descifrar;
    private validarUrl;
    private peticion;
    private aMensaje;
    private log;
    private cfgEmpresa;
    private cfgObligatoria;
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
    guardarConfig(data: any, scope: any): Promise<{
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
    private productosWoo;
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
    buscarEnTienda(q: string, scope: any): Promise<{
        woo_product_id: number;
        woo_variation_id: number;
        sku: any;
        nombre: any;
        tipo: any;
    }[]>;
    emparejarManual(data: any, scope: any): Promise<any>;
    quitarPareja(productoId: number, scope: any): Promise<any>;
    private alCambiarStock;
    private stockPublicable;
    sincronizarStock(empresaId: number, productoIds?: number[], forzar?: boolean): Promise<{
        enviados: number;
        errores: number;
        en_curso?: undefined;
    } | {
        enviados: number;
        errores: number;
        en_curso: boolean;
    }>;
    sincronizarAhora(scope: any, forzar: boolean): Promise<{
        enviados: number;
        errores: number;
        en_curso?: undefined;
    } | {
        enviados: number;
        errores: number;
        en_curso: boolean;
    }>;
    conciliar(): Promise<void>;
    recibirWebhook(token: string, headers: Record<string, any>, cuerpoCrudo: Buffer | undefined, cuerpo: any): Promise<{
        ok: boolean;
        ignorado?: undefined;
    } | {
        ok: boolean;
        ignorado: boolean;
    }>;
    private scopeSistema;
    private reclamar;
    private nombreCliente;
    procesarPedido(cfg: any, order: any): Promise<void>;
    private importar;
    private cancelarVenta;
    traerPedidos(empresaId: number): Promise<{
        revisados: number;
    }>;
    traerPedidosAhora(scope: any): Promise<{
        revisados: number;
    }>;
    reintentar(pedidoId: number, scope: any): Promise<{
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
