export interface ReglaCalculo {
    id: number;
    nombre: string;
    beneficiario_tipo: string;
    beneficiario_id: number | null;
    aplica_a: string;
    producto_id: number | null;
    categoria_id: number | null;
    tipo: string;
    valor: number;
    escalones: {
        desde: number;
        valor: number;
    }[];
    paquetes: string;
    prioridad: number;
}
export interface MovimientoCalculo {
    origen: 'atencion' | 'entrega';
    origen_id: number;
    beneficiario_tipo: string;
    beneficiario_id: number;
    beneficiario_nombre: string;
    venta_id: number | null;
    tienda_id: number | null;
    folio: string | null;
    fecha: Date | string | null;
    concepto: string;
    producto_id: number | null;
    categoria_id: number | null;
    cantidad: number;
    importe: number;
    paquete_id: number | null;
    valor_sesion: number | null;
    es_venta_paquete: boolean;
}
export interface DetalleCalculo extends MovimientoCalculo {
    base: number;
    regla_id: number | null;
    regla_nombre: string | null;
    tasa: string | null;
    comision: number;
}
export interface ResultadoPersona {
    beneficiario_tipo: string;
    beneficiario_id: number;
    beneficiario_nombre: string;
    movimientos: number;
    base_total: number;
    comision: number;
    detalle: DetalleCalculo[];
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
}
export declare function parseEscalones(v: any): {
    desde: number;
    valor: number;
}[];
export declare function reglaPara(reglas: ReglaCalculo[], m: MovimientoCalculo): ReglaCalculo | null;
export declare function textoTasa(tipo: string, valor: number): string;
export declare function calcularComisiones(reglas: ReglaCalculo[], movimientos: MovimientoCalculo[]): ResultadoPersona[];
