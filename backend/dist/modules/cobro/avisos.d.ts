export interface MensajeAviso {
    asunto: string;
    titulo: string;
    parrafos: string[];
    boton?: {
        texto: string;
        url: string;
    };
    nota?: string;
}
export interface CuentaAvisos {
    appNombre: string;
    appUrl: string;
    resendKey: string | null;
    remitente: string | null;
    twilioSid: string | null;
    twilioToken: string | null;
    twilioFrom: string | null;
    twilioServicio: string | null;
    plantillaCuenta: string | null;
}
export declare class AvisoError extends Error {
    readonly status: number;
    constructor(message: string, status?: number);
}
export interface DefPlantilla {
    clave: 'cuenta';
    campo: 'twilio_plantilla_cuenta';
    nombre: string;
    titulo: string;
    cuerpo: string;
    muestras: Record<string, string>;
}
export declare function definicionesPlantillas(app: string): DefPlantilla[];
export declare function estadoAprobacion(s: string | undefined): string;
export declare function fraseDeAviso(asunto: string): string;
export declare function telefonoWhatsapp(t: string | null | undefined): string | null;
export declare function telefonoEnmascarado(t: string): string;
export declare function parametroPlantilla(s: string): string;
export declare function motivoFalloTwilio(codigo: number | undefined, estado?: number): string;
export declare function htmlCorreo(app: string, m: MensajeAviso): string;
export declare class Avisos {
    private readonly c;
    constructor(c: CuentaAvisos);
    get correoActivo(): boolean;
    get whatsappConfigurado(): boolean;
    get whatsappActivo(): boolean;
    enviarCorreo(para: string[], m: MensajeAviso): Promise<void>;
    private autorizacion;
    private peticion;
    private peticionContenido;
    enviarWhatsapp(para: string, parametros: string[]): Promise<string>;
    private listarPlantillas;
    plantillas(crear: boolean): Promise<{
        plantillas: {
            clave: string;
            nombre: string;
            titulo: string;
            sid: string;
            estado: string;
            motivo: string;
        }[];
        sids: Record<string, string>;
    }>;
    probarWhatsapp(para?: string): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    probarCorreo(para: string): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
}
