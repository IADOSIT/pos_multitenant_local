export type Frecuencia = 'diario' | 'semanal' | 'quincenal' | 'mensual';
export declare const FRECUENCIAS: Frecuencia[];
interface Fecha {
    y: number;
    m: number;
    d: number;
}
export declare function hoyMx(ahora?: Date): Fecha;
export declare function frecuenciaValida(v: any): Frecuencia;
export declare function semanaInicioValida(v: any): number;
export declare function periodoValido(llave: any): string;
export declare function periodoDe(frecuencia: Frecuencia, semanaInicio?: number, f?: Fecha): string;
export declare function rangoPeriodo(llave: string): [string, string];
export declare function periodoFuturo(llave: string): boolean;
export declare function periodoVecino(llave: string, paso: 1 | -1): string;
export declare function etiquetaPeriodo(llave: string): string;
export declare function infoPeriodo(llave: string): {
    periodo: string;
    tipo: Frecuencia;
    etiqueta: string;
    anterior: string;
    siguiente: string | null;
};
export {};
