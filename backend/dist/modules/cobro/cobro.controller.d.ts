import { CobroService } from './cobro.service';
export declare class CobroController {
    private readonly service;
    constructor(service: CobroService);
    estado(scope: any): Promise<{
        servicio: {
            activo: boolean;
            cobro: boolean;
            modoPrueba: boolean;
            facturacion: boolean;
            facturacionPrueba: boolean;
            correo: boolean;
            whatsapp: boolean;
            motivo: string | null;
        };
        licencia: {
            plan: any;
            estado: any;
            fecha_fin: any;
            permanente: boolean;
        } | null;
        prueba: {
            activa: boolean;
            fin: Date | null;
        };
        suscripcion: {
            plan: any;
            plan_nombre: any;
            max_tiendas: number;
            max_usuarios: number;
            periodicidad: any;
            monto: number;
            estado: any;
            periodo_fin: any;
            cancelar_al_fin: boolean;
            cancelada_en: any;
            tarjeta: boolean;
            retencion_isr: boolean;
        } | null;
        retencion_isr_pm: boolean;
        datos_fiscales: any;
        pagos: any;
        uso: {
            tiendas: number;
            usuarios: number;
        };
        planes: any;
        regimenes: {
            clave: string;
            nombre: string;
            tipo: string;
        }[];
        whatsapp_avisos: boolean;
    }>;
    consentimiento(scope: any, q: any): Promise<{
        texto: string;
        monto: number;
        monto_pm: number | null;
        retencion_isr: boolean;
        periodicidad: "mensual" | "anual";
        plan: any;
        primer_cargo: any;
    }>;
    suscribir(scope: any, dto: any, req: any): Promise<{
        url: string;
    }>;
    confirmar(scope: any, sesion: string): Promise<{
        checkout: "open" | "complete" | "expired" | null;
        estado: import("./reglas").EstadoSuscripcion;
    }>;
    cancelar(scope: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    reanudar(scope: any, req: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    cambiarPlan(scope: any, dto: any, req: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    portal(scope: any): Promise<{
        url: string;
    }>;
    preferencias(scope: any, dto: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    datosFiscales(scope: any, dto: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    facturar(scope: any, id: number): Promise<{
        ok: boolean;
        mensaje: any;
    }>;
    descargar(scope: any, id: number, formato: string, res: any): Promise<void>;
    obtenerConfig(): Promise<{
        activo: boolean;
        stripe_llave: string | null;
        stripe_webhook: string | null;
        cfdi_llave: string | null;
        cfdi_merchant_id: any;
        cfdi_serie: any;
        regimen_emisor: any;
        facturacion_activa: boolean;
        twilio_sid: string | null;
        twilio_token: string | null;
        twilio_from: any;
        twilio_servicio: any;
        twilio_plantilla_cuenta: any;
        whatsapp_activo: boolean;
        resend_llave: string | null;
        correo_remitente: any;
        app_url: any;
        app_nombre: any;
        actualizado_en: any;
        servicio: {
            activo: boolean;
            cobro: boolean;
            modoPrueba: boolean;
            facturacion: boolean;
            facturacionPrueba: boolean;
            correo: boolean;
            whatsapp: boolean;
            motivo: string | null;
        };
        webhook_url: string;
        eventos: string[];
        plantillas: {
            clave: "cuenta";
            nombre: string;
            titulo: string;
            cuerpo: string;
        }[];
        regimenes_emisor: string[];
    }>;
    guardarConfig(dto: any, req: any): Promise<{
        ok: boolean;
        mensaje: string;
        servicio?: undefined;
    } | {
        ok: boolean;
        mensaje: string;
        servicio: {
            activo: boolean;
            cobro: boolean;
            modoPrueba: boolean;
            facturacion: boolean;
            facturacionPrueba: boolean;
            correo: boolean;
            whatsapp: boolean;
            motivo: string | null;
        };
    }>;
    probarStripe(): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    probarFacturacion(): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    probarCorreo(para: string): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    probarWhatsapp(para: string): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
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
    planes(): Promise<any>;
    crearPlan(dto: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    guardarPlan(clave: string, dto: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    suscripciones(): Promise<any>;
    cancelarSuscripcion(empresaId: number): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    pagos(): Promise<any>;
    reintentar(id: number): Promise<{
        ok: boolean;
        mensaje: any;
    }>;
    porAjustar(): Promise<any>;
    atender(id: number, dto: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    cancelarCfdi(id: number, motivo: '02' | '03'): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
}
export declare class CobroWebhookController {
    private readonly service;
    constructor(service: CobroService);
    recibir(req: any, firma: string): Promise<{
        recibido: boolean;
    }>;
}
