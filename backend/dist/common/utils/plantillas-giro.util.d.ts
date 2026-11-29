export interface PasoInicio {
    clave: string;
    titulo: string;
    texto: string;
    ruta: string;
    boton: string;
}
export interface PlantillaGiro {
    clave: string;
    nombre: string;
    descripcion: string;
    icono: string;
    empresa: Record<string, true>;
    tienda: Record<string, any>;
    menu: string[];
    pasos: string[];
}
export declare const PASOS_INICIO: Record<string, PasoInicio>;
export declare const PLANTILLAS_GIRO: PlantillaGiro[];
export declare const NOMBRE_CONFIG_POS: Record<string, string>;
export declare function plantillaPorClave(clave: any): PlantillaGiro | undefined;
