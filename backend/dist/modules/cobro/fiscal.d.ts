export interface Receptor {
    rfc: string;
    razon_social: string;
    regimen: string;
    cp: string;
    uso_cfdi: string;
}
export declare function desglosarIva(total: number): {
    subtotal: number;
    iva: number;
    total: number;
};
export declare function impuestoDentroDeTolerancia(base: number, importe: number, tasa: number): boolean;
export declare function ivaDentroDeTolerancia(base: number, iva: number): boolean;
export declare const TASA_RETENCION_ISR = 0.0125;
export declare const REGIMENES_EMISOR: string[];
export declare function aplicaRetencionIsr(regimenEmisor: string, rfcReceptor: string | null | undefined): boolean;
export declare function netoConRetencion(precioConIva: number): number;
export interface DesgloseConRetencion {
    subtotal: number;
    iva: number;
    isr: number;
    total: number;
}
export declare function desglosarConRetencion(pagado: number): DesgloseConRetencion;
export declare const RFC_GENERICOS: string[];
export declare const REGIMENES: [string, string, string][];
export declare function motivoDatosFiscales(rfc: string, regimen: string, razon?: string): string | null;
export declare function regimenSocietario(razon: string): string | null;
