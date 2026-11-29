import { ComisionesService } from './comisiones.service';
export declare class ComisionesController {
    private service;
    constructor(service: ComisionesService);
    listarReglas(scope: any): Promise<any>;
    crearRegla(body: any, scope: any): Promise<any>;
    actualizarRegla(id: number, body: any, scope: any): Promise<any>;
    eliminarRegla(id: number, scope: any): Promise<any>;
    simular(body: any, scope: any): Promise<{
        periodo: string;
        personas: {
            beneficiario_tipo: string;
            beneficiario_id: number;
            beneficiario_nombre: string;
            movimientos: number;
            base: number;
            comision: number;
            tasa_aplicada: number;
        }[];
        total: number;
    }>;
    avance(tipo: string, id: number, scope: any): Promise<{
        periodo: string;
        beneficiario_tipo: string;
        beneficiario_id: number;
        nombre: any;
        movimientos: number;
        base: number;
        comision: number;
        por_regla: {
            regla_id: number;
            regla_nombre: string;
            tipo: string;
            acumulado: number;
            valor_aplicado: number;
            siguiente: {
                desde: number;
                valor: number;
                falta: number;
            } | null;
            comision: number;
        }[];
    }>;
    listar(periodo: string, scope: any): Promise<{
        periodo: string;
        liquidaciones: any;
        totales: {
            comision: number;
            ajustes: number;
            total: number;
            pagado: number;
        };
    }>;
    calcular(body: any, scope: any): Promise<{
        periodo: string;
        liquidaciones: any;
        totales: {
            comision: number;
            ajustes: number;
            total: number;
            pagado: number;
        };
    }>;
    detalle(id: number, scope: any): Promise<{
        liquidacion: {
            id: number;
            periodo: any;
            beneficiario_tipo: any;
            beneficiario_id: number;
            beneficiario_nombre: any;
            movimientos: number;
            base_total: number;
            comision: number;
            ajustes: number;
            total: number;
            estado: any;
            calculada_at: any;
            cerrada_at: any;
            cerrada_por: any;
            pagada_at: any;
            pagada_por: any;
            metodo_pago: any;
            nota: any;
        };
        detalle: any;
        ajustes: any;
    }>;
    ajuste(id: number, body: any, scope: any): Promise<{
        liquidacion: {
            id: number;
            periodo: any;
            beneficiario_tipo: any;
            beneficiario_id: number;
            beneficiario_nombre: any;
            movimientos: number;
            base_total: number;
            comision: number;
            ajustes: number;
            total: number;
            estado: any;
            calculada_at: any;
            cerrada_at: any;
            cerrada_por: any;
            pagada_at: any;
            pagada_por: any;
            metodo_pago: any;
            nota: any;
        };
        detalle: any;
        ajustes: any;
    }>;
    cerrar(id: number, scope: any): Promise<{
        liquidacion: {
            id: number;
            periodo: any;
            beneficiario_tipo: any;
            beneficiario_id: number;
            beneficiario_nombre: any;
            movimientos: number;
            base_total: number;
            comision: number;
            ajustes: number;
            total: number;
            estado: any;
            calculada_at: any;
            cerrada_at: any;
            cerrada_por: any;
            pagada_at: any;
            pagada_por: any;
            metodo_pago: any;
            nota: any;
        };
        detalle: any;
        ajustes: any;
    }>;
    reabrir(id: number, scope: any): Promise<{
        liquidacion: {
            id: number;
            periodo: any;
            beneficiario_tipo: any;
            beneficiario_id: number;
            beneficiario_nombre: any;
            movimientos: number;
            base_total: number;
            comision: number;
            ajustes: number;
            total: number;
            estado: any;
            calculada_at: any;
            cerrada_at: any;
            cerrada_por: any;
            pagada_at: any;
            pagada_por: any;
            metodo_pago: any;
            nota: any;
        };
        detalle: any;
        ajustes: any;
    }>;
    pagar(id: number, body: any, scope: any): Promise<{
        liquidacion: {
            id: number;
            periodo: any;
            beneficiario_tipo: any;
            beneficiario_id: number;
            beneficiario_nombre: any;
            movimientos: number;
            base_total: number;
            comision: number;
            ajustes: number;
            total: number;
            estado: any;
            calculada_at: any;
            cerrada_at: any;
            cerrada_por: any;
            pagada_at: any;
            pagada_por: any;
            metodo_pago: any;
            nota: any;
        };
        detalle: any;
        ajustes: any;
    }>;
}
