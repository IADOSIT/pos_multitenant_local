import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

/**
 * Tablas del módulo de Servicios (servicios, kits, clientes, sesiones y saldos).
 * Todas son nuevas: no se agregó ninguna columna a productos, ventas ni venta_detalles.
 * Solo se usan si la empresa tiene encendida la bandera correspondiente en
 * empresas.config_especial (ver common/utils/banderas.util.ts).
 *
 * Regla de synchronize: los índices únicos van SOLO a nivel clase (@Index), nunca
 * combinados con @Column({ unique: true }).
 */

/** Configuración de servicio de un producto (es servicio, requiere empleada, sesiones). */
@Entity('producto_servicio_config')
@Index(['producto_id'], { unique: true })
@Index(['empresa_id'])
export class ProductoServicioConfig {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() producto_id: number;
  @Column({ default: true }) es_servicio: boolean;
  @Column({ default: true }) requiere_empleado: boolean;
  // > 1 = se vende como paquete de varias sesiones.
  @Column({ type: 'int', nullable: true }) sesiones: number | null;
  // Días que dura el paquete desde la compra (null = no vence).
  @Column({ type: 'int', nullable: true }) vigencia_dias: number | null;
  @Column({ type: 'int', nullable: true }) duracion_min: number | null;
  @UpdateDateColumn() updated_at: Date;
}

/** Componentes de un kit o insumos de un servicio: se descuentan al vender. */
@Entity('producto_componentes')
@Index(['producto_id', 'componente_producto_id'], { unique: true })
@Index(['empresa_id'])
export class ProductoComponente {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() producto_id: number;
  @Column() componente_producto_id: number;
  @Column({ type: 'decimal', precision: 10, scale: 3, default: 1 }) cantidad: number;
  @CreateDateColumn() created_at: Date;
}

/** Quién atendió cada renglón de servicio de una venta (base de las comisiones). */
@Entity('venta_detalle_atencion')
@Index(['empresa_id', 'created_at'])
@Index(['empleado_id', 'created_at'])
@Index(['venta_id'])
@Index(['cliente_id'])
export class VentaDetalleAtencion {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() tienda_id: number;
  @Column() venta_id: number;
  @Column({ type: 'int', nullable: true }) venta_detalle_id: number | null;
  @Column() producto_id: number;
  @Column({ type: 'varchar', length: 200 }) producto_nombre: string;
  @Column({ type: 'decimal', precision: 10, scale: 3, default: 1 }) cantidad: number;
  // Importe cobrado por el renglón (0 cuando la visita se paga con una sesión de paquete).
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) importe: number;
  @Column() empleado_id: number;
  @Column({ type: 'varchar', length: 200 }) empleado_nombre: string;
  @Column({ type: 'int', nullable: true }) paquete_id: number | null;
  // Cliente de mostrador (clientes_servicio), para su historial de visitas.
  @Column({ type: 'int', nullable: true }) cliente_id: number | null;
  // activa | cancelada (cancelada no comisiona)
  @Column({ type: 'varchar', length: 12, default: 'activa' }) estado: string;
  @CreateDateColumn() created_at: Date;
}

/** Cliente de mostrador (los de la tienda en línea viven en `clientes`, con login). */
@Entity('clientes_servicio')
@Index(['empresa_id', 'telefono'], { unique: true })
@Index(['empresa_id', 'nombre'])
export class ClienteServicio {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column({ type: 'varchar', length: 150 }) nombre: string;
  // Solo dígitos; es la llave de búsqueda en el POS.
  @Column({ type: 'varchar', length: 20, nullable: true }) telefono: string | null;
  @Column({ type: 'varchar', length: 150, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) notas: string | null;
  @Column({ default: true }) activo: boolean;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** Paquete de varias sesiones comprado por un cliente. */
@Entity('cliente_paquetes')
@Index(['empresa_id', 'cliente_id'])
@Index(['venta_id'])
export class ClientePaquete {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() tienda_id: number;
  @Column() cliente_id: number;
  @Column() producto_id: number;
  @Column({ type: 'varchar', length: 200 }) producto_nombre: string;
  @Column({ type: 'int' }) sesiones_total: number;
  @Column({ type: 'int', default: 0 }) sesiones_usadas: number;
  // Lo que se cobró por el paquete; con él se calcula el valor de cada sesión (comisiones).
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) importe_total: number;
  @Column() venta_id: number;
  @Column({ type: 'datetime', nullable: true }) vence_at: Date | null;
  // activo | terminado | cancelado
  @Column({ type: 'varchar', length: 12, default: 'activo' }) estado: string;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** Cada sesión usada de un paquete (la visita es una venta en $0 con ese servicio). */
@Entity('cliente_paquete_consumos')
@Index(['paquete_id'])
@Index(['venta_id'])
export class ClientePaqueteConsumo {
  @PrimaryGeneratedColumn() id: number;
  @Column() paquete_id: number;
  @Column() venta_id: number;
  @Column() tienda_id: number;
  @Column({ type: 'int', default: 1 }) sesiones: number;
  @Column({ type: 'int', nullable: true }) empleado_id: number | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) empleado_nombre: string | null;
  @Column({ type: 'int', nullable: true }) usuario_id: number | null;
  // activo | cancelado (al cancelar la venta la sesión se regresa)
  @Column({ type: 'varchar', length: 12, default: 'activo' }) estado: string;
  @CreateDateColumn() created_at: Date;
}

/**
 * Movimientos del saldo de un cliente. El saldo es la SUMA de `monto`:
 * abono (+), cargo por pagar con saldo (−), ajuste (±), devolucion (+, al cancelar).
 * Nunca se guarda el saldo como columna editable.
 */
@Entity('cliente_saldo_movimientos')
@Index(['empresa_id', 'cliente_id'])
@Index(['venta_id'])
@Index(['caja_id'])
export class ClienteSaldoMovimiento {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() tienda_id: number;
  @Column() cliente_id: number;
  // abono | cargo | ajuste | devolucion
  @Column({ type: 'varchar', length: 12 }) tipo: string;
  @Column({ type: 'decimal', precision: 10, scale: 2 }) monto: number;
  @Column({ type: 'varchar', length: 20, nullable: true }) metodo_pago: string | null;
  @Column({ type: 'int', nullable: true }) venta_id: number | null;
  @Column({ type: 'int', nullable: true }) caja_id: number | null;
  @Column({ type: 'int', nullable: true }) usuario_id: number | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) usuario_nombre: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) nota: string | null;
  @CreateDateColumn() created_at: Date;
}

export const SERVICIOS_ENTITIES = [
  ProductoServicioConfig,
  ProductoComponente,
  VentaDetalleAtencion,
  ClienteServicio,
  ClientePaquete,
  ClientePaqueteConsumo,
  ClienteSaldoMovimiento,
];
