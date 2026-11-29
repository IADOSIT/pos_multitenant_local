import type { StripeSuscripcion } from './stripe';
export declare const ZONA_COBRO = "America/Mexico_City";
export type EstadoSuscripcion = 'pendiente' | 'activa' | 'atrasada' | 'cancelada';
export declare function pesos(n: number): string;
export declare function fechaLarga(d: Date): string;
export declare function fechaCfdi(d?: Date): string;
export declare function fechaDia(d: Date): string;
export declare function fechaCfdiVigente(fecha: string | null, ahora?: Date): boolean;
export declare function reembolsoEnPesos(amountRefunded: number, monto: number): number;
export declare function netoFacturable(monto: number, reembolsado: number): number;
export declare function efectoReembolsoEnCfdi(p: {
    cfdi_estado: string;
    cfdi_total: number | null;
    monto: number;
    reembolsado: number;
    dudoso: boolean;
}): 'ajustar' | 'no_aplica' | 'nada';
export declare function estadoDesdeStripe(status: StripeSuscripcion['status']): EstadoSuscripcion;
export declare function stripeOperativa(status: StripeSuscripcion['status']): boolean;
export declare function finDePruebaParaStripe(enPrueba: boolean, pruebaFin: Date | null, ahora?: Date): Date | null;
export declare const DIAS_AVISO_PRUEBA = 3;
export declare function diasDeCalendario(fin: Date, zona?: string, ahora?: Date): number;
export interface CorreoAviso {
    asunto: string;
    titulo: string;
    parrafos: string[];
}
export declare function avisoFinPrueba(app: string, empresa: string, dias: number, fin: Date, ahora?: Date): CorreoAviso;
export declare function avisoPruebaVencida(app: string, empresa: string, fin: Date): CorreoAviso;
export interface DatosConsentimiento {
    app: string;
    accion: 'contratar' | 'cambiar_plan' | 'reanudar';
    plan: string;
    periodicidad: 'mensual' | 'anual';
    monto: number;
    fecha: Date;
    inmediato?: boolean;
    retencion?: boolean;
    montoPersonaMoral?: number | null;
    subida?: boolean;
}
export declare function textoConsentimiento(d: DatosConsentimiento): string;
