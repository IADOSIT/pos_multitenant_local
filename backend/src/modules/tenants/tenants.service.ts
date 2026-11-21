import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Tenant } from './tenant.entity';
import { LicenciasService } from '../licencias/licencias.service';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger('TenantsService');

  constructor(
    @InjectRepository(Tenant) private repo: Repository<Tenant>,
    private dataSource: DataSource,
    private licencias: LicenciasService,
  ) {}

  findAll() {
    return this.repo.find({ order: { nombre: 'ASC' }, relations: ['empresas'] });
  }

  findOne(id: number) {
    return this.repo.findOne({ where: { id }, relations: ['empresas', 'empresas.tiendas'] });
  }

  async create(data: Partial<Tenant>) {
    const slug = data.nombre!.toLowerCase().replace(/\s+/g, '-');
    const exists = await this.repo.findOne({ where: { slug } });
    if (exists) throw new BadRequestException('Ya existe un tenant con ese nombre');
    const tenant = await this.repo.save(this.repo.create({ ...data, slug }));
    // Cliente nuevo: nace con 30 días de prueba y licencia exigida. Si algo falla aquí,
    // el alta del cliente no se cae (el superadmin puede activarla después).
    try {
      await this.licencias.crearParaClienteNuevo(tenant.id);
    } catch (e: any) {
      this.logger.warn(`No se pudo crear la licencia del cliente ${tenant.id}: ${e?.message || e}`);
    }
    return tenant;
  }

  async update(id: number, data: Partial<Tenant>) {
    const { id: _id, created_at, updated_at, empresas, ...clean } = data as any;
    await this.repo.update(id, clean);
    return this.findOne(id);
  }

  async softDelete(id: number) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      // Delete children in order (deepest first)
      await qr.query('DELETE FROM venta_detalles WHERE venta_id IN (SELECT id FROM ventas WHERE tenant_id = ?)', [id]);
      await qr.query('DELETE FROM ventas WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM pedido_detalles WHERE pedido_id IN (SELECT id FROM pedidos WHERE tenant_id = ?)', [id]);
      await qr.query('DELETE FROM pedidos WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM movimientos_caja WHERE caja_id IN (SELECT id FROM cajas WHERE tenant_id = ?)', [id]);
      await qr.query('DELETE FROM cajas WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM venta_pagos WHERE venta_id IN (SELECT id FROM ventas WHERE tenant_id = ?)', [id]);
      await qr.query('DELETE FROM materia_prima WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM movimientos_inventario WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM producto_tienda WHERE producto_id IN (SELECT id FROM productos WHERE tenant_id = ?)', [id]);
      await qr.query('DELETE FROM productos WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM categorias WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM ticket_configs WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM auditoria WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM licencias WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM tiendas WHERE tenant_id = ?', [id]);
      await qr.query("DELETE FROM users WHERE tenant_id = ? AND rol != 'superadmin'", [id]);
      await qr.query('DELETE FROM empresas WHERE tenant_id = ?', [id]);
      await qr.query('DELETE FROM tenants WHERE id = ?', [id]);
      await qr.commitTransaction();
      return { deleted: true };
    } catch (err) {
      await qr.rollbackTransaction();
      throw new BadRequestException('Error al eliminar tenant: ' + (err as any).message);
    } finally {
      await qr.release();
    }
  }
}
