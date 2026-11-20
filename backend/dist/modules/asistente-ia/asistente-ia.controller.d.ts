import { AsistenteIaService } from './asistente-ia.service';
export declare class AsistenteIaController {
    private service;
    constructor(service: AsistenteIaService);
    estado(scope: any): Promise<{
        habilitado: boolean;
        listo?: undefined;
        motivo?: undefined;
        voz?: undefined;
    } | {
        habilitado: boolean;
        listo: boolean;
        motivo: string | null;
        voz: boolean;
    }>;
    chat(body: any, scope: any): Promise<{
        texto: any;
        consultas: string[];
        ms: number;
    }>;
    obtener(empresaId: string, tiendaId?: string): Promise<{
        alcance: string;
        config: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        };
        empresa: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        } | null;
        clave_servidor: boolean;
        componente_instalado: boolean;
        modelos: {
            id: string;
            nombre: string;
        }[];
        roles_elegibles: string[];
    }>;
    guardar(body: any, scope: any): Promise<{
        alcance: string;
        config: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        };
        empresa: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        } | null;
        clave_servidor: boolean;
        componente_instalado: boolean;
        modelos: {
            id: string;
            nombre: string;
        }[];
        roles_elegibles: string[];
    }>;
    heredar(empresaId: string, tiendaId: string): Promise<{
        alcance: string;
        config: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        };
        empresa: {
            existe: boolean;
            activo: boolean;
            clave: string | null;
            modelo: string;
            roles: string[];
            voz_habilitada: boolean;
            actualizado: Date | null;
        } | null;
        clave_servidor: boolean;
        componente_instalado: boolean;
        modelos: {
            id: string;
            nombre: string;
        }[];
        roles_elegibles: string[];
    }>;
    probar(body: any): Promise<{
        ok: boolean;
        modelo: any;
        respuesta: any;
        ms: number;
    }>;
}
