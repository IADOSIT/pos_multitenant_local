import { DataSource } from 'typeorm';
export declare class ComisionesService {
    private db;
    private logger;
    constructor(db: DataSource);
    private exigir;
    private aRegla;
    listarReglas(scope: any): Promise<any>;
    private normalizarRegla;
    crearRegla(data: any, scope: any): Promise<any>;
    actualizarRegla(id: number, data: any, scope: any): Promise<any>;
    eliminarRegla(id: number, scope: any): Promise<any>;
    private movimientos;
    private reglasActivas;
    calcular(periodoIn: string, scope: any): Promise<{
        periodo: string;
        liquidaciones: any;
        totales: {
            comision: number;
            ajustes: number;
            total: number;
            pagado: number;
        };
    }>;
    listar(periodoIn: string, scope: any): Promise<{
        periodo: string;
        liquidaciones: any;
        totales: {
            comision: number;
            ajustes: number;
            total: number;
            pagado: number;
        };
    }>;
    private aLiquidacion;
    private liquidacionDeEmpresa;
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
    agregarAjuste(id: number, data: any, scope: any): Promise<{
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
    pagar(id: number, data: any, scope: any): Promise<{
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
    simular(data: any, scope: any): Promise<{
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
}
