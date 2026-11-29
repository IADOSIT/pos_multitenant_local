import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

/**
 * Conector con una tienda WooCommerce del cliente (bandera `woocommerce_enabled`).
 * Solo tablas nuevas. Las claves se guardan cifradas y nunca se devuelven completas.
 */

@Entity('woocommerce_config')
@Index(['empresa_id'], { unique: true })
@Index(['webhook_token'], { unique: true })
export class WoocommerceConfig {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  // Dirección de la tienda, p. ej. https://mitienda.com
  @Column({ type: 'varchar', length: 255 }) url: string;
  @Column({ type: 'text', nullable: true }) consumer_key_cifrada: string | null;
  @Column({ type: 'text', nullable: true }) consumer_secret_cifrada: string | null;
  // Últimos 4 caracteres de la clave, solo para mostrar "ck_…a1b2".
  @Column({ type: 'varchar', length: 8, nullable: true }) key_final: string | null;
  @Column({ type: 'text', nullable: true }) webhook_secret_cifrado: string | null;
  // Va en la dirección del webhook para saber de qué empresa es el pedido.
  @Column({ type: 'varchar', length: 40 }) webhook_token: string;
  // Sucursal que surte lo que se vende en línea (su stock es el que se publica).
  @Column({ type: 'int', nullable: true }) tienda_id: number | null;
  @Column({ default: true }) sync_stock: boolean;
  @Column({ default: false }) sync_precio: boolean;
  @Column({ default: true }) importar_pedidos: boolean;
  @Column({ default: true }) activo: boolean;
  // sin_probar | ok | error
  @Column({ type: 'varchar', length: 20, default: 'sin_probar' }) estado: string;
  @Column({ type: 'varchar', length: 255, nullable: true }) ultimo_error: string | null;
  @Column({ type: 'datetime', nullable: true }) ultima_sync: Date | null;
  @Column({ type: 'datetime', nullable: true }) ultimo_pedido_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** Pareja producto del POS ↔ producto (o variación) de WooCommerce. */
@Entity('woocommerce_productos')
@Index(['empresa_id', 'producto_id'], { unique: true })
@Index(['empresa_id', 'woo_product_id', 'woo_variation_id'])
export class WoocommerceProducto {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() producto_id: number;
  @Column() woo_product_id: number;
  // 0 = producto simple
  @Column({ type: 'int', default: 0 }) woo_variation_id: number;
  @Column({ type: 'varchar', length: 100, nullable: true }) woo_sku: string | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) woo_nombre: string | null;
  @Column({ type: 'int', nullable: true }) ultimo_stock: number | null;
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true }) ultimo_precio: number | null;
  @Column({ type: 'datetime', nullable: true }) ultima_sync: Date | null;
  @CreateDateColumn() created_at: Date;
}

/** Cada pedido de WooCommerce una sola vez (evita ventas duplicadas si el aviso llega dos veces). */
@Entity('woocommerce_pedidos')
@Index(['empresa_id', 'woo_order_id'], { unique: true })
@Index(['empresa_id', 'created_at'])
export class WoocommercePedido {
  @PrimaryGeneratedColumn() id: number;
  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column() woo_order_id: number;
  @Column({ type: 'varchar', length: 30, nullable: true }) woo_numero: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) estado_woo: string | null;
  // procesando | importado | cancelado | error | omitido (cancelado en la tienda antes de importarse)
  @Column({ type: 'varchar', length: 20, default: 'procesando' }) estado: string;
  @Column({ type: 'int', nullable: true }) venta_id: number | null;
  @Column({ type: 'varchar', length: 50, nullable: true }) folio: string | null;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) total: number;
  @Column({ type: 'varchar', length: 150, nullable: true }) cliente: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) mensaje: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

/** Bitácora sin datos sensibles (nunca claves ni datos completos del cliente). */
@Entity('woocommerce_log')
@Index(['empresa_id', 'created_at'])
export class WoocommerceLog {
  @PrimaryGeneratedColumn() id: number;
  @Column() empresa_id: number;
  // salida (POS → Woo) | entrada (Woo → POS)
  @Column({ type: 'varchar', length: 10 }) direccion: string;
  @Column({ type: 'varchar', length: 30 }) tipo: string;
  @Column({ default: true }) ok: boolean;
  @Column({ type: 'varchar', length: 500 }) resumen: string;
  @CreateDateColumn() created_at: Date;
}

export const WOOCOMMERCE_ENTITIES = [WoocommerceConfig, WoocommerceProducto, WoocommercePedido, WoocommerceLog];
