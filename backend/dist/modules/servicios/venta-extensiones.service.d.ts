import { DataSource } from 'typeorm';
export interface ContextoVenta {
    servicios: boolean;
    kits: boolean;
    sesiones: boolean;
    saldos: boolean;
    woocommerce: boolean;
    inventario_compartido: boolean;
}
export declare class VentaExtensionesService {
    private dataSource;
    private logger;
    constructor(dataSource: DataSource);
    contexto(scope: any): Promise<ContextoVenta | null>;
    private configsServicio;
    private componentesDe;
    private componentesAplicables;
    saldoCliente(db: any, cliente_id: number, empresa_id: number): Promise<number>;
    private idsProductos;
    validarAntes(ctx: ContextoVenta, data: any, scope: any, esOffline: boolean): Promise<void>;
    aplicarDespues(ctx: ContextoVenta, saved: any, data: any, scope: any, folio: string): Promise<void>;
    alCancelar(venta: any, scope: any): Promise<void>;
}
