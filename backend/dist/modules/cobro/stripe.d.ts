export declare const VERSION_API_STRIPE = "2024-06-20";
export declare const APP_STRIPE = "pos-iados";
export declare function referenciaEmpresa(empresaId: number): string;
export declare function empresaDeReferencia(v: unknown): number | null;
export declare function empresaDeMetadata(md: Record<string, string> | null | undefined): number | null;
export declare function configuracionPortal(appUrl: string, appNombre: string): Record<string, Valor>;
export declare class StripeError extends Error {
    readonly status: number;
    readonly codigo: string | null;
    constructor(message: string, status: number, codigo?: string | null);
}
export type Valor = string | number | boolean | null | undefined | Valor[] | {
    [k: string]: Valor;
};
export declare function aFormulario(obj: Record<string, Valor>, prefijo?: string): [string, string][];
export declare function verificarFirmaStripe(cuerpo: Buffer | string, cabecera: string | undefined, secreto: string, toleranciaSeg?: number, ahoraMs?: number): boolean;
export interface StripeSuscripcion {
    id: string;
    status: 'incomplete' | 'incomplete_expired' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid' | 'paused';
    customer: string;
    cancel_at_period_end: boolean;
    canceled_at: number | null;
    current_period_end?: number;
    metadata: Record<string, string>;
    latest_invoice: string | null;
    items: {
        data: {
            id: string;
            current_period_end?: number;
            price: {
                id: string;
                unit_amount: number | null;
                recurring: {
                    interval: string;
                } | null;
            };
        }[];
    };
}
export interface StripeFactura {
    id: string;
    customer: string;
    status: string;
    amount_paid: number;
    currency: string;
    hosted_invoice_url: string | null;
    subscription?: string | null;
    parent?: {
        subscription_details?: {
            subscription?: string | null;
            metadata?: Record<string, string>;
        } | null;
    } | null;
    subscription_details?: {
        metadata?: Record<string, string>;
    } | null;
    status_transitions?: {
        paid_at: number | null;
    };
    lines: {
        data: LineaFactura[];
    };
    charge?: string | {
        payment_method_details?: {
            card?: {
                funding?: string;
            };
        };
    } | null;
}
export interface StripeCargo {
    id: string;
    amount: number;
    amount_refunded: number;
    refunded?: boolean;
    invoice?: string | {
        id: string;
    } | null;
}
export declare function facturaDeCargo(c: Pick<StripeCargo, 'invoice'>): string | null;
export interface StripeCheckout {
    id: string;
    url: string | null;
    status: 'open' | 'complete' | 'expired' | null;
    client_reference_id: string | null;
    customer: string | null;
    subscription: string | null;
}
export declare function finDePeriodo(s: StripeSuscripcion): Date | null;
export interface LineaFactura {
    id?: string;
    period: {
        start: number;
        end: number;
    };
    price?: {
        id: string;
    } | null;
    pricing?: {
        price_details?: {
            price?: string;
        };
    };
    description?: string | null;
    amount?: number;
    type?: 'subscription' | 'invoiceitem' | string;
    invoice_item?: string | null;
    parent?: {
        type?: string;
        invoice_item_details?: {
            invoice_item?: string | null;
        } | null;
    } | null;
}
export interface CargoExtra {
    invoiceItem: string;
    descripcion: string;
    monto: number;
}
export declare function partesFactura(f: Pick<StripeFactura, 'lines'>): {
    plan: LineaFactura | null;
    extras: CargoExtra[];
};
export declare function conceptoConExtras(plan: string, extras: CargoExtra[], appNombre?: string): string;
export declare function suscripcionDeFactura(f: StripeFactura): string | null;
export declare function formaPagoSat(f: StripeFactura): '04' | '28';
export declare class StripeCliente {
    private readonly llave;
    private readonly base;
    constructor(llave: string, base?: string);
    get configurado(): boolean;
    get modoPrueba(): boolean;
    peticion<T>(metodo: 'GET' | 'POST' | 'DELETE', ruta: string, params?: Record<string, Valor>, idempotencia?: string): Promise<T>;
}
