export declare class CobroConfig {
    id: number;
    activo: boolean;
    stripe_llave: string | null;
    stripe_llave_final: string | null;
    stripe_webhook: string | null;
    stripe_webhook_final: string | null;
    cfdi_llave: string | null;
    cfdi_llave_final: string | null;
    cfdi_merchant_id: string | null;
    cfdi_serie: string;
    regimen_emisor: string;
    facturacion_activa: boolean;
    twilio_sid: string | null;
    twilio_token: string | null;
    twilio_token_final: string | null;
    twilio_from: string | null;
    twilio_servicio: string | null;
    twilio_plantilla_cuenta: string | null;
    whatsapp_activo: boolean;
    resend_llave: string | null;
    resend_llave_final: string | null;
    correo_remitente: string | null;
    app_url: string | null;
    app_nombre: string;
    actualizado_por: number | null;
    actualizado_en: Date;
}
export declare class CobroPlan {
    clave: string;
    nombre: string;
    descripcion: string | null;
    precio_mensual: number;
    precio_anual: number;
    licencia_plan: string;
    max_tiendas: number;
    max_usuarios: number;
    activo: boolean;
    orden: number;
    stripe_producto: string | null;
    stripe_precio_mensual: string | null;
    stripe_precio_anual: string | null;
    stripe_precio_mensual_pm: string | null;
    stripe_precio_anual_pm: string | null;
    actualizado_en: Date;
}
export declare class CobroDatosFiscales {
    empresa_id: number;
    rfc: string;
    razon_social: string;
    regimen: string;
    cp: string;
    uso_cfdi: string;
    correo: string | null;
    actualizado_en: Date;
}
export declare class CobroSuscripcion {
    id: number;
    tenant_id: number;
    empresa_id: number;
    plan: string;
    periodicidad: string;
    monto: number;
    retencion_isr: boolean;
    estado: string;
    stripe_cliente: string | null;
    stripe_suscripcion: string | null;
    stripe_checkout: string | null;
    periodo_fin: Date | null;
    cancelar_al_fin: boolean;
    cancelada_en: Date | null;
    tarjeta: string | null;
    consentimiento_en: Date | null;
    aviso_renovacion_para: Date | null;
    creada_en: Date;
    actualizada_en: Date;
}
export declare class CobroEmpresa {
    empresa_id: number;
    whatsapp_avisos: boolean;
    aviso_prueba_para: string | null;
    aviso_vencida_para: string | null;
    actualizado_en: Date;
}
export declare class CobroConsentimiento {
    id: number;
    empresa_id: number;
    usuario_id: number | null;
    accion: string;
    plan: string;
    periodicidad: string;
    monto: number;
    texto: string;
    ip: string | null;
    agente: string | null;
    creado_en: Date;
}
export declare class CobroPago {
    id: number;
    empresa_id: number;
    stripe_factura: string;
    concepto: string;
    plan: string;
    periodicidad: string;
    monto: number;
    periodo_inicio: Date | null;
    periodo_fin: Date | null;
    pagado_en: Date;
    forma_pago: string;
    recibo_url: string | null;
    reembolsado: number;
    reembolsado_en: Date | null;
    cfdi_estado: string;
    cfdi_error: string | null;
    cfdi_intentos: number;
    cfdi_id: string | null;
    cfdi_uuid: string | null;
    cfdi_serie: string | null;
    cfdi_folio: number | null;
    cfdi_fecha: string | null;
    cfdi_total: number | null;
    cfdi_retencion_isr: number | null;
    cfdi_dudoso_en: Date | null;
    cfdi_idem: string | null;
    cfdi_solicitud: string | null;
    cfdi_emitida_en: Date | null;
    cfdi_por_cancelar: boolean;
    cfdi_bloqueo_hasta: Date | null;
    cfdi_cancelacion: string | null;
    cfdi_cancelacion_intento: number;
    cfdi_cancelada_en: Date | null;
    cfdi_nota: string | null;
    creado_en: Date;
}
export declare class CobroStripeEvento {
    id: string;
    tipo: string;
    recibido_en: Date;
}
export declare class CobroFolio {
    id: number;
    pago_id: number;
    creado_en: Date;
}
export declare const ENTIDADES_COBRO: (typeof CobroConfig | typeof CobroPlan | typeof CobroDatosFiscales | typeof CobroSuscripcion | typeof CobroEmpresa | typeof CobroConsentimiento | typeof CobroPago | typeof CobroStripeEvento | typeof CobroFolio)[];
