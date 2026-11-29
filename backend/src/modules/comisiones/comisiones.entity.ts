import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

/**
 * Comisiones mensuales para empleadas (por servicio atendido) y repartidores (por
 * pedido entregado). Solo tablas nuevas; leen venta_detalle_atencion y
 * repartidor_asignaciones sin alterarlas. Requiere `comisiones_enabled` en la empresa.
 */

/**
 * Regla de comisión, pensada para leerse como una frase:
 * "Gana el 10 % de los servicios de Corte; si en el mes pasa de $20,000, el 12 %".
 */
@Entity('comision_reglas')
@Index(['empresa_id', 'activo'])
export class ComisionRegla {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column({ type: 'varchar', length: 120 }) nombre: string;
  @Column({ default: true }) activo: boolean;
  // empleado | repartidor
  @Column({ type: 'varchar', length: 12, default: 'empleado' }) beneficiario_tipo: string;
  // null = aplica a todas las personas de ese tipo
  @Column({ type: 'int', nullable: true }) beneficiario_id: number | null;
  // todo | producto | categoria
  @Column({ type: 'varchar', length: 12, default: 'todo' }) aplica_a: string;
  @Column({ type: 'int', nullable: true }) producto_id: number | null;
  @Column({ type: 'int', nullable: true }) categoria_id: number | null;
  // porcentaje (del importe) | fijo (pesos por servicio o por entrega)
  @Column({ type: 'varchar', length: 12, default: 'porcentaje' }) tipo: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) valor: number;
  // JSON [{ desde, valor }]: si el mes llega a `desde` (pesos con porcentaje, piezas con fijo), todo el mes se paga a `valor`.
  @Column({ type: 'text', nullable: true }) escalones: string | null;
  // Paquetes de sesiones: por_sesion (cada sesión vale precio/sesiones) | por_venta (todo al vender)
  @Column({ type: 'varchar', length: 12, default: 'por_sesion' }) paquetes: string;
  // Desempate cuando dos reglas aplican al mismo servicio (mayor gana).
  @Column({ type: 'int', default: 0 }) prioridad: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** Liquidación del mes de una persona: borrador → cerrada → pagada. */
@Entity('comision_liquidaciones')
@Index(['empresa_id', 'periodo', 'beneficiario_tipo', 'beneficiario_id'], { unique: true })
export class ComisionLiquidacion {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  // AAAA-MM, Q2611-1, S261123 o D261129 (ver comisiones.periodos.ts). No cambiar el largo:
  // TypeORM borra y vuelve a crear la columna al cambiarlo.
  @Column({ type: 'varchar', length: 7 }) periodo: string;
  @Column({ type: 'varchar', length: 12 }) beneficiario_tipo: string;
  @Column() beneficiario_id: number;
  @Column({ type: 'varchar', length: 200 }) beneficiario_nombre: string;
  @Column({ type: 'int', default: 0 }) movimientos: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) base_total: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) comision: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) ajustes: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) total: number;
  // borrador | cerrada | pagada
  @Column({ type: 'varchar', length: 12, default: 'borrador' }) estado: string;
  @Column({ type: 'datetime', nullable: true }) calculada_at: Date | null;
  @Column({ type: 'datetime', nullable: true }) cerrada_at: Date | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) cerrada_por: string | null;
  @Column({ type: 'datetime', nullable: true }) pagada_at: Date | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) pagada_por: string | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) metodo_pago: string | null;
  @Column({ type: 'int', nullable: true }) caja_id: number | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) nota: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** De dónde sale cada peso de la liquidación (se recalcula mientras es borrador). */
@Entity('comision_detalle')
@Index(['liquidacion_id'])
@Index(['origen', 'origen_id'])
export class ComisionDetalle {
  @PrimaryGeneratedColumn() id: number;
  @Column() liquidacion_id: number;
  // atencion | entrega
  @Column({ type: 'varchar', length: 12 }) origen: string;
  @Column() origen_id: number;
  @Column({ type: 'int', nullable: true }) venta_id: number | null;
  @Column({ type: 'int', nullable: true }) tienda_id: number | null;
  @Column({ type: 'varchar', length: 50, nullable: true }) folio: string | null;
  @Column({ type: 'datetime', nullable: true }) fecha: Date | null;
  @Column({ type: 'varchar', length: 200 }) concepto: string;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) base: number;
  @Column({ type: 'int', nullable: true }) regla_id: number | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) regla_nombre: string | null;
  // Texto de la tasa aplicada, p. ej. "12 %" o "$15 c/u"
  @Column({ type: 'varchar', length: 30, nullable: true }) tasa: string | null;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) comision: number;
}

/** Bonos o descuentos manuales sobre una liquidación (siempre con motivo). */
@Entity('comision_ajustes')
@Index(['liquidacion_id'])
export class ComisionAjuste {
  @PrimaryGeneratedColumn() id: number;
  @Column() liquidacion_id: number;
  @Column({ type: 'decimal', precision: 12, scale: 2 }) monto: number;
  @Column({ type: 'varchar', length: 255 }) motivo: string;
  @Column({ type: 'int', nullable: true }) usuario_id: number | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) usuario_nombre: string | null;
  @CreateDateColumn() created_at: Date;
}

export const COMISIONES_ENTITIES = [ComisionRegla, ComisionLiquidacion, ComisionDetalle, ComisionAjuste];
