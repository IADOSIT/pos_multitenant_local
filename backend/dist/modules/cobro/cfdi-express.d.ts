import { type Receptor } from './fiscal';
export declare const API_CFDI_EXPRESS = "https://api.cfdi.express";
export declare class CfdiExpressError extends Error {
    readonly status: number;
    readonly codigo: string | null;
    readonly facturaId: string | null;
    readonly sat: string | null;
    constructor(message: string, status: number, codigo?: string | null, facturaId?: string | null, sat?: string | null);
}
export type MotivoCancelacion = '01' | '02' | '03' | '04';
export declare const MOTIVOS_CANCELACION: Record<MotivoCancelacion, string>;
export interface Cancelacion {
    motivo: string | null;
    folioSustitucion: string | null;
    status: string;
    acuseUrl: string | null;
    solicitadaEn: string | null;
    resueltaEn: string | null;
}
export declare function rechazoSat(codigo: string | null): {
    tipo: 'reintentar' | 'plazo' | 'csd' | 'otro';
    explicacion: string;
};
export interface FacturaCfdi {
    id: string;
    status: string;
    uuid: string | null;
    serie: string | null;
    folio: string | null;
    fecha: string | null;
    total: number | null;
    files: {
        status?: string;
        xmlUrl?: string;
        pdfUrl?: string;
    } | null;
    cancelacion: Cancelacion | null;
}
export interface VistaPrevia {
    subtotal: number;
    total: number;
    isrRetenido: number | null;
}
export interface ModoPrecio {
    precio: number;
    incluyeIva: boolean;
    decimales: 2 | 6;
}
export interface DatosFactura {
    merchantId: string;
    receptor: Receptor;
    descripcion: string;
    formaPago: '04' | '28';
    serie: string;
    folio: string;
    fecha: string;
    retencionIsr: boolean;
    claveProducto?: string;
    noIdentificacion?: string;
}
export declare const centavos: (n: number) => number;
export declare const CLAVE_PRODUCTO_SAT = "81112106";
export declare const NO_IDENTIFICACION = "POS-IADOS";
export declare function modosDePrecio(neto: number, retencionIsr: boolean): ModoPrecio[];
export declare function cuerpoFactura(d: DatosFactura, m: ModoPrecio): Record<string, unknown>;
export interface DatosNotaCredito {
    merchantId: string;
    facturaId: string;
    relacion: '01' | '03';
    formaPago: string;
    importe: number;
    retencionIsr: boolean;
    receptor: {
        rfc: string;
        razon_social: string;
        regimen: string;
        cp: string;
    };
    descripcion: string;
    serie: string;
    claveProducto?: string;
    noIdentificacion?: string;
}
export declare function cuerpoNotaCredito(d: DatosNotaCredito): Record<string, unknown>;
export declare function importeEnCfdi(cfdi: unknown, atributo: string, profundidad?: number): number | null;
export declare function mensajeCfdiExpress(json: unknown, status: number): string;
export declare function errorDudoso(e: unknown): boolean;
export declare function rechazoPorCsdDelEmisor(e: CfdiExpressError): boolean;
export declare function errorDePlataforma(e: unknown): boolean;
export declare function facturaDeApi(x: unknown): FacturaCfdi | null;
export declare function cancelacionDeApi(x: unknown): Cancelacion | null;
export declare function quedoCancelada(f: FacturaCfdi): boolean;
export declare function facturaDeFolio(lista: unknown, serie: string, folio: string): FacturaCfdi | null;
export declare function exigirTimbrada(f: FacturaCfdi): FacturaCfdi;
export interface Emisor {
    id: string;
    rfc: string;
    legalName: string;
    livemode: boolean;
    activo: boolean;
    regimenFiscal: string;
    zip: string;
    csd: {
        serie: string;
        status: string;
        registradoPac: boolean;
        vence: string;
    } | null;
}
export interface Saldo {
    livemode: boolean;
    saldo: number;
    precioTimbre: number;
    timbres: number;
}
export declare function emisorDeApi(m: Record<string, unknown>): Emisor;
export declare function problemasDelEmisor(e: Emisor, modoPrueba: boolean, regimenConfigurado: string, ahora?: Date): string[];
export type RecursoCfdi = 'invoices' | 'nominas';
export interface VistaPreviaNomina {
    totalPercepciones: number;
    totalDeducciones: number;
    totalOtrosPagos: number;
    total: number;
    html: string | null;
}
export declare class CfdiExpressCliente {
    private readonly llave;
    private readonly base;
    private readonly espera;
    constructor(llave: string, base?: string, espera?: {
        veces: number;
        ms: number;
    });
    get configurado(): boolean;
    get modoPrueba(): boolean;
    private peticion;
    previsualizar(cuerpo: Record<string, unknown>): Promise<VistaPrevia>;
    emitir(cuerpo: string, idem: string): Promise<FacturaCfdi>;
    notaCredito(cuerpo: string, idem: string): Promise<FacturaCfdi>;
    obtener(id: string, recurso?: RecursoCfdi): Promise<FacturaCfdi>;
    cancelar(id: string, motivo: MotivoCancelacion, idem: string, folioSustitucion?: string, recurso?: RecursoCfdi): Promise<FacturaCfdi>;
    previsualizarNomina(cuerpo: Record<string, unknown>): Promise<VistaPreviaNomina>;
    emitirNomina(cuerpo: string, idem: string): Promise<FacturaCfdi>;
    buscarNomina(merchantId: string, folio: string): Promise<FacturaCfdi | null>;
    crearEmisor(datos: {
        rfc: string;
        legalName: string;
        regimenFiscal: string;
        zip: string;
        serie?: string;
    }, idem: string): Promise<Emisor>;
    cargarCsd(merchantId: string, csd: {
        cer: string;
        key: string;
        password: string;
    }): Promise<Emisor>;
    buscarPorFolio(merchantId: string, serie: string, folio: string, desde: Date): Promise<FacturaCfdi | null>;
    emisores(): Promise<Emisor[]>;
    emisor(id: string): Promise<Emisor>;
    saldo(): Promise<Saldo>;
    descargar(id: string, formato: 'pdf' | 'xml', recurso?: RecursoCfdi): Promise<Buffer>;
}
