import { DataSource } from 'typeorm';
export interface AlcanceAsistente {
    tenant_id: number;
    empresa_id: number;
    tienda_id: number | null;
    rol: string;
}
export declare function hoyCdmx(): string;
export declare function ahoraCdmxTexto(): string;
export declare const HERRAMIENTAS: any[];
export declare const NOMBRE_CONSULTA: Record<string, string>;
export declare class HerramientasAsistente {
    private ds;
    constructor(ds: DataSource);
    private existenciaPorTienda;
    ejecutar(nombre: string, entrada: any, a: AlcanceAsistente): Promise<any>;
    private resumenVentas;
    private productosMasVendidos;
    private ventasPorCategoria;
    private ventasPorDia;
    private ventasPorHora;
    private ventasPorUsuario;
    private ultimasVentas;
    private buscarProducto;
    private inventarioBajo;
    private estadoCaja;
    private pedidosEnCurso;
}
