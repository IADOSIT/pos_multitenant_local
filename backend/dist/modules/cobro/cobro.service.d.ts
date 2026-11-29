import { OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LicenciasService } from '../licencias/licencias.service';
import { Avisos } from './avisos';
import { CfdiExpressCliente } from './cfdi-express';
import { EstadoSuscripcion } from './reglas';
import { StripeCliente } from './stripe';
type Periodicidad = 'mensual' | 'anual';
type AccionConsentimiento = 'contratar' | 'cambiar_plan' | 'reanudar';
export declare const EVENTOS_STRIPE: string[];
interface Vigente {
    version: number;
    cfg: any;
    stripe: StripeCliente;
    webhook: string;
    cfdi: CfdiExpressCliente;
    avisos: Avisos;
    app: string;
    url: string;
    emisor?: Promise<string>;
    portal?: Promise<string>;
}
export declare class CobroService implements OnModuleInit {
    private readonly ds;
    private readonly licencias;
    private readonly logger;
    private memo;
    private memoEn;
    constructor(ds: DataSource, licencias: LicenciasService);
    onModuleInit(): Promise<void>;
    private llave;
    private cifrar;
    private descifrar;
    private vigente;
    private olvidar;
    servicio(v: Vigente): {
        activo: boolean;
        cobro: boolean;
        modoPrueba: boolean;
        facturacion: boolean;
        facturacionPrueba: boolean;
        correo: boolean;
        whatsapp: boolean;
        motivo: string | null;
    };
    private retieneIsr;
    private precioPersonaMoral;
    private uno;
    private cambios;
    private pago;
    private empresaDe;
    private usuarioDe;
    private exigirCobro;
    private exigirStripe;
    private errorStripe;
    private presentarPlan;
    private pruebaDe;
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
    private uso;
    private exigirCapacidad;
    preferencias(scope: any, dto: {
        whatsapp_avisos?: boolean;
    }): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    private prepararConsentimiento;
    consentimiento(scope: any, q: {
        accion: AccionConsentimiento;
        plan?: string;
        periodicidad?: Periodicidad;
    }): Promise<{
        texto: string;
        monto: number;
        monto_pm: number | null;
        retencion_isr: boolean;
        periodicidad: Periodicidad;
        plan: any;
        primer_cargo: any;
    }>;
    private guardarConsentimiento;
    private asegurarPrecio;
    suscribir(scope: any, dto: {
        plan: string;
        periodicidad: Periodicidad;
        factura?: boolean;
    }, ip: string | null, agente: string | null): Promise<{
        url: string;
    }>;
    private suscripcionYaPagada;
    confirmar(scope: any, sesionId: string): Promise<{
        checkout: "open" | "complete" | "expired" | null;
        estado: EstadoSuscripcion;
    }>;
    private suscripcionVigente;
    cancelar(scope: any): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    reanudar(scope: any, ip: string | null, agente: string | null): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    cambiarPlan(scope: any, dto: {
        plan: string;
    }, ip: string | null, agente: string | null): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    portal(scope: any): Promise<{
        url: string;
    }>;
    private asegurarPortal;
    webhook(cuerpo: Buffer | undefined, firma: string | undefined): Promise<{
        recibido: boolean;
    }>;
    private procesarEvento;
    private avisarPagoFallido;
    private sincronizar;
    private registrarPago;
    private registrarReembolso;
    guardarDatosFiscales(scope: any, dto: {
        rfc: string;
        razon_social: string;
        regimen: string;
        cp: string;
        uso_cfdi?: string;
        correo?: string;
    }): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    private pasarAPrecioPersonaMoral;
    solicitarFactura(scope: any, pagoId: number): Promise<{
        ok: boolean;
        mensaje: any;
    }>;
    descargarCfdi(scope: any, pagoId: number, formato: 'pdf' | 'xml'): Promise<{
        archivo: Buffer;
        nombre: string;
    }>;
    private emisorCfdi;
    facturar(pagoId: number): Promise<any>;
    private facturarConCandado;
    private marcarEmitida;
    private marcarNoAplica;
    private correosSuperadmin;
    private nombreEmpresa;
    private avisarFacturacionDetenida;
    private avisarFacturaPorAjustar;
    private avisarPropietario;
    reintentarFacturas(): Promise<void>;
    avisosRenovacion(): Promise<void>;
    avisosPrueba(): Promise<void>;
    private mascara;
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
    guardarConfig(dto: any, usuarioId: number | null): Promise<{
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
    probarWhatsapp(para?: string): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    plantillasWhatsapp(crear: boolean): Promise<{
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
    adminPlanes(): Promise<any>;
    guardarPlan(clave: string, dto: any, crear?: boolean): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    adminSuscripciones(): Promise<any>;
    adminPagos(): Promise<any>;
    adminReintentarFactura(pagoId: number): Promise<{
        ok: boolean;
        mensaje: any;
    }>;
    adminFacturasPorAjustar(): Promise<any>;
    adminAtenderFactura(pagoId: number, dto: {
        resultado: 'cancelada' | 'nota_credito';
        nota?: string;
    }): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    adminCancelarFactura(pagoId: number, motivo: '02' | '03'): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
    adminCancelarSuscripcion(empresaId: number): Promise<{
        ok: boolean;
        mensaje: string;
    }>;
}
export {};
