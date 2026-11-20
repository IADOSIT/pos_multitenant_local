import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

// Asistente de negocio: lo enciende el superadmin por empresa (tienda_id = NULL, aplica a
// todas sus tiendas) o por tienda (renglon propio que manda sobre el de la empresa).
// Tabla independiente: no toca empresas, tiendas ni config_pos. Sin renglon = apagado.
@Entity('asistente_ia_config')
@Index(['tenant_id', 'empresa_id', 'tienda_id'])
export class AsistenteIaConfig {
  @PrimaryGeneratedColumn() id: number;

  @Column() tenant_id: number;
  @Column() empresa_id: number;
  @Column({ type: 'int', nullable: true }) tienda_id: number | null;

  @Column({ default: false }) activo: boolean;

  // Clave de Anthropic cifrada (AES-256-GCM). Nunca sale al navegador: solo una mascara.
  @Column({ type: 'text', nullable: true }) api_key_cifrada: string | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) api_key_final: string | null;

  @Column({ type: 'varchar', length: 60, default: 'claude-opus-5-5' }) modelo: string;

  // Roles que ven el boton (el superadmin siempre). NULL = admin y manager.
  @Column({ type: 'json', nullable: true }) roles: string[] | null;

  @Column({ default: true }) voz_habilitada: boolean;

  @Column({ type: 'int', nullable: true }) actualizado_por: number | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
