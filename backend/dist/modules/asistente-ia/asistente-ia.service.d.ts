import { DataSource, Repository } from 'typeorm';
import { AsistenteIaConfig } from './asistente-ia-config.entity';
export declare const MODELOS_ASISTENTE: {
    id: string;
    nombre: string;
}[];
export declare class AsistenteIaService {
    private repo;
    private ds;
    private readonly log;
    private readonly herramientas;
    private readonly uso;
    constructor(repo: Repository<AsistenteIaConfig>, ds: DataSource);
    private llave;
    private cifrar;
    private descifrar;
    private mascara;
    private renglones;
    private efectiva;
    private rolPermitido;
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
    private validarDestino;
    private vista;
    obtenerConfig(empresaId: any, tiendaId: any): Promise<{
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
    guardarConfig(body: any, usuarioId: number): Promise<{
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
    heredar(empresaId: any, tiendaId: any): Promise<{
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
    private cliente;
    private traducirError;
    private revisarLimite;
    private historial;
    private contexto;
    chat(body: any, scope: any): Promise<{
        texto: any;
        consultas: string[];
        ms: number;
    }>;
}
