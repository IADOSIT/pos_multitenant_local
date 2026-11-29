import { Entity, PrimaryColumn, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

/**
 * Cobro de suscripción en línea (Stripe), CFDI 4.0 (CFDI Express) y avisos
 * (Resend + Twilio). Tablas nuevas e independientes: no tocan empresas, tiendas,
 * licencias, pagos-gateway ni el WhatsApp de logística. Sin llaves y con
 * `activo = false` el módulo no hace nada.
 */

const decimal = {
  to: (v: number | null | undefined) => v,
  from: (v: string | number | null) => (v === null || v === undefined ? null : Number(v)),
};

/** Configuración global (un solo renglón, id = 1). Solo la ve y la mueve el superadmin. */
@Entity('cobro_config')
export class CobroConfig {
  @PrimaryColumn({ type: 'int' }) id: number;

  /** Interruptor general: apagado no se cobra, no se factura y no corre ningún aviso. */
  @Column({ default: false }) activo: boolean;

  // Llaves cifradas (AES-256-GCM) + sus últimos caracteres para mostrarlas enmascaradas.
  @Column({ type: 'text', nullable: true }) stripe_llave: string | null;
  @Column({ type: 'varchar', length: 12, nullable: true }) stripe_llave_final: string | null;
  @Column({ type: 'text', nullable: true }) stripe_webhook: string | null;
  @Column({ type: 'varchar', length: 12, nullable: true }) stripe_webhook_final: string | null;

  @Column({ type: 'text', nullable: true }) cfdi_llave: string | null;
  @Column({ type: 'varchar', length: 12, nullable: true }) cfdi_llave_final: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) cfdi_merchant_id: string | null;
  @Column({ type: 'varchar', length: 10, default: 'POS' }) cfdi_serie: string;
  @Column({ type: 'varchar', length: 3, default: '626' }) regimen_emisor: string;
  /** Facturar automáticamente los pagos (si está apagado, solo se cobra). */
  @Column({ default: false }) facturacion_activa: boolean;

  @Column({ type: 'varchar', length: 64, nullable: true }) twilio_sid: string | null;
  @Column({ type: 'text', nullable: true }) twilio_token: string | null;
  @Column({ type: 'varchar', length: 12, nullable: true }) twilio_token_final: string | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) twilio_from: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) twilio_servicio: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) twilio_plantilla_cuenta: string | null;
  @Column({ default: false }) whatsapp_activo: boolean;

  @Column({ type: 'text', nullable: true }) resend_llave: string | null;
  @Column({ type: 'varchar', length: 12, nullable: true }) resend_llave_final: string | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) correo_remitente: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true }) app_url: string | null;
  @Column({ type: 'varchar', length: 80, default: 'POS-iaDoS' }) app_nombre: string;

  @Column({ type: 'int', nullable: true }) actualizado_por: number | null;
  @UpdateDateColumn() actualizado_en: Date;
}

/** Planes que se venden en línea. Cada uno dice qué licencia y qué límites da. */
@Entity('cobro_planes')
export class CobroPlan {
  @PrimaryColumn({ type: 'varchar', length: 20 }) clave: string;
  @Column({ type: 'varchar', length: 80 }) nombre: string;
  @Column({ type: 'varchar', length: 300, nullable: true }) descripcion: string | null;
  /** Precios con IVA incluido. */
  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }) precio_mensual: number;
  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }) precio_anual: number;
  /** Plan de licencia que se aplica al tenant (basico | pro | enterprise). */
  @Column({ type: 'varchar', length: 20, default: 'basico' }) licencia_plan: string;
  @Column({ type: 'int', default: 1 }) max_tiendas: number;
  @Column({ type: 'int', default: 3 }) max_usuarios: number;
  @Column({ default: true }) activo: boolean;
  @Column({ type: 'int', default: 0 }) orden: number;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_producto: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_precio_mensual: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_precio_anual: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_precio_mensual_pm: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_precio_anual_pm: string | null;
  @UpdateDateColumn() actualizado_en: Date;
}

/** Datos fiscales del receptor (la empresa cliente). */
@Entity('cobro_datos_fiscales')
export class CobroDatosFiscales {
  @PrimaryColumn({ type: 'int' }) empresa_id: number;
  @Column({ type: 'varchar', length: 13 }) rfc: string;
  @Column({ type: 'varchar', length: 300 }) razon_social: string;
  @Column({ type: 'varchar', length: 3 }) regimen: string;
  @Column({ type: 'varchar', length: 5 }) cp: string;
  @Column({ type: 'varchar', length: 4, default: 'G03' }) uso_cfdi: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) correo: string | null;
  @UpdateDateColumn() actualizado_en: Date;
}

/** Suscripción de Stripe de cada empresa (una por empresa). */
@Entity('cobro_suscripciones')
@Index(['empresa_id'], { unique: true })
@Index(['stripe_suscripcion'])
export class CobroSuscripcion {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column({ type: 'varchar', length: 20 }) plan: string;
  @Column({ type: 'varchar', length: 10, default: 'mensual' }) periodicidad: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimal }) monto: number;
  @Column({ default: false }) retencion_isr: boolean;
  /** pendiente | activa | atrasada | cancelada */
  @Column({ type: 'varchar', length: 20, default: 'pendiente' }) estado: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_cliente: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stripe_suscripcion: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) stripe_checkout: string | null;
  @Column({ type: 'datetime', nullable: true }) periodo_fin: Date | null;
  @Column({ default: false }) cancelar_al_fin: boolean;
  @Column({ type: 'datetime', nullable: true }) cancelada_en: Date | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) tarjeta: string | null;
  @Column({ type: 'datetime', nullable: true }) consentimiento_en: Date | null;
  /** periodo_fin del que ya se mandó el aviso de renovación. */
  @Column({ type: 'datetime', nullable: true }) aviso_renovacion_para: Date | null;
  @CreateDateColumn() creada_en: Date;
  @UpdateDateColumn() actualizada_en: Date;
}

/** Preferencias y avisos de prueba por empresa. */
@Entity('cobro_empresas')
export class CobroEmpresa {
  @PrimaryColumn({ type: 'int' }) empresa_id: number;
  /** La empresa acepta avisos de cuenta por WhatsApp (al teléfono de la empresa). */
  @Column({ default: false }) whatsapp_avisos: boolean;
  /** Fin de prueba del que ya se mandó el aviso «por terminar» / «terminó». */
  @Column({ type: 'varchar', length: 10, nullable: true }) aviso_prueba_para: string | null;
  @Column({ type: 'varchar', length: 10, nullable: true }) aviso_vencida_para: string | null;
  @UpdateDateColumn() actualizado_en: Date;
}

/** Constancia de cada autorización de cargo recurrente (texto exacto que se mostró). */
@Entity('cobro_consentimientos')
@Index(['empresa_id'])
export class CobroConsentimiento {
  @PrimaryGeneratedColumn() id: number;
  @Column() empresa_id: number;
  @Column({ type: 'int', nullable: true }) usuario_id: number | null;
  @Column({ type: 'varchar', length: 20 }) accion: string;
  @Column({ type: 'varchar', length: 20 }) plan: string;
  @Column({ type: 'varchar', length: 10 }) periodicidad: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }) monto: number;
  @Column({ type: 'text' }) texto: string;
  @Column({ type: 'varchar', length: 60, nullable: true }) ip: string | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) agente: string | null;
  @CreateDateColumn() creado_en: Date;
}

/** Cada factura pagada de Stripe y su CFDI. */
@Entity('cobro_pagos')
@Index(['stripe_factura'], { unique: true })
@Index(['empresa_id'])
export class CobroPago {
  @PrimaryGeneratedColumn() id: number;
  @Column() empresa_id: number;
  @Column({ type: 'varchar', length: 80 }) stripe_factura: string;
  @Column({ type: 'varchar', length: 1000 }) concepto: string;
  @Column({ type: 'varchar', length: 20 }) plan: string;
  @Column({ type: 'varchar', length: 10 }) periodicidad: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimal }) monto: number;
  @Column({ type: 'datetime', nullable: true }) periodo_inicio: Date | null;
  @Column({ type: 'datetime', nullable: true }) periodo_fin: Date | null;
  @Column({ type: 'datetime' }) pagado_en: Date;
  @Column({ type: 'varchar', length: 2, default: '04' }) forma_pago: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) recibo_url: string | null;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimal }) reembolsado: number;
  @Column({ type: 'datetime', nullable: true }) reembolsado_en: Date | null;
  /** sin_datos | pendiente | error | emitida | no_aplica | cancelada */
  @Column({ type: 'varchar', length: 20, default: 'sin_datos' }) cfdi_estado: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) cfdi_error: string | null;
  @Column({ type: 'int', default: 0 }) cfdi_intentos: number;
  @Column({ type: 'varchar', length: 80, nullable: true }) cfdi_id: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) cfdi_uuid: string | null;
  @Column({ type: 'varchar', length: 10, nullable: true }) cfdi_serie: string | null;
  @Column({ type: 'int', nullable: true }) cfdi_folio: number | null;
  @Column({ type: 'varchar', length: 19, nullable: true }) cfdi_fecha: string | null;
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimal }) cfdi_total: number | null;
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimal }) cfdi_retencion_isr: number | null;
  @Column({ type: 'datetime', nullable: true }) cfdi_dudoso_en: Date | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) cfdi_idem: string | null;
  @Column({ type: 'text', nullable: true }) cfdi_solicitud: string | null;
  @Column({ type: 'datetime', nullable: true }) cfdi_emitida_en: Date | null;
  /** Un reembolso dejó la factura por ajustar (cancelar o nota de crédito). */
  @Column({ default: false }) cfdi_por_cancelar: boolean;
  /** Candado por arrendamiento: mientras no venza, nadie más timbra ni cancela este pago. */
  @Column({ type: 'datetime', nullable: true }) cfdi_bloqueo_hasta: Date | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) cfdi_cancelacion: string | null;
  @Column({ type: 'int', default: 0 }) cfdi_cancelacion_intento: number;
  @Column({ type: 'datetime', nullable: true }) cfdi_cancelada_en: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) cfdi_nota: string | null;
  @CreateDateColumn() creado_en: Date;
}

/** Eventos de Stripe ya atendidos (evita procesar dos veces el mismo). */
@Entity('cobro_stripe_eventos')
export class CobroStripeEvento {
  @PrimaryColumn({ type: 'varchar', length: 80 }) id: string;
  @Column({ type: 'varchar', length: 80 }) tipo: string;
  @CreateDateColumn() recibido_en: Date;
}

/** Folios consecutivos de CFDI (autoincremental: nunca se repite uno). */
@Entity('cobro_folios')
export class CobroFolio {
  @PrimaryGeneratedColumn() id: number;
  @Column() pago_id: number;
  @CreateDateColumn() creado_en: Date;
}

export const ENTIDADES_COBRO = [
  CobroConfig,
  CobroPlan,
  CobroDatosFiscales,
  CobroSuscripcion,
  CobroEmpresa,
  CobroConsentimiento,
  CobroPago,
  CobroStripeEvento,
  CobroFolio,
];
