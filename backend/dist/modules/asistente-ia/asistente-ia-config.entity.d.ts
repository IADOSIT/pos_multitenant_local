export declare class AsistenteIaConfig {
    id: number;
    tenant_id: number;
    empresa_id: number;
    tienda_id: number | null;
    activo: boolean;
    api_key_cifrada: string | null;
    api_key_final: string | null;
    modelo: string;
    roles: string[] | null;
    voz_habilitada: boolean;
    actualizado_por: number | null;
    created_at: Date;
    updated_at: Date;
}
