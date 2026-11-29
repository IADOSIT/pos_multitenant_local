import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tienda } from './tienda.entity';
import { UserRole } from '../users/user.entity';
import { CONFIG_POS_SOLO_SUPERADMIN } from '../../common/utils/banderas.util';

// Llaves de config_pos reservadas al superadmin (Control de Repartidores y demás interruptores).
const SOLO_SUPERADMIN_CONFIG_POS = CONFIG_POS_SOLO_SUPERADMIN;

@Injectable()
export class TiendasService {
  constructor(@InjectRepository(Tienda) private repo: Repository<Tienda>) {}

  private generateSlug(nombre: string, id: number): string {
    const normalized = nombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // remove accents
      .replace(/[^a-z0-9\s-]/g, '')    // remove non-alphanumeric except space/dash
      .trim()
      .replace(/\s+/g, '-')            // spaces to dashes
      .replace(/-+/g, '-');            // reduce multiple dashes
    const slug = `${normalized}-${id}`.substring(0, 80);
    return slug;
  }

  findAll(scope: any) {
    const where: any = {};
    if (scope.rol !== UserRole.SUPERADMIN) {
      where.tenant_id = scope.tenant_id;
      if (scope.rol !== UserRole.ADMIN) where.empresa_id = scope.empresa_id;
    }
    return this.repo.find({ where, order: { nombre: 'ASC' } });
  }

  async findOne(id: number) {
    const tienda = await this.repo.findOne({ where: { id } });
    if (tienda && !tienda.slug) {
      tienda.slug = this.generateSlug(tienda.nombre, tienda.id);
      await this.repo.save(tienda);
    }
    return tienda;
  }

  async create(data: Partial<Tienda>) {
    const saved = await this.repo.save(this.repo.create(data));
    if (!saved.slug) {
      saved.slug = this.generateSlug(saved.nombre, saved.id);
      await this.repo.save(saved);
    }
    return saved;
  }

  async update(id: number, data: Partial<Tienda>, scope?: any) {
    const { id: _id, created_at, updated_at, ...clean } = data as any;

    // Interruptores que solo el superadmin puede mover (Conf. Especial). Si los manda
    // otro rol se ignoran y se conserva lo que ya tenia la tienda.
    if (scope && scope.rol !== 'superadmin' && clean.config_pos && typeof clean.config_pos === 'object') {
      for (const k of SOLO_SUPERADMIN_CONFIG_POS) delete clean.config_pos[k];
    }

    // Merge config_pos y config_impresora en lugar de reemplazar.
    // Evita que un guardado parcial borre configuraciones que no estaban en el form.
    if (clean.config_pos !== undefined) {
      const existing = await this.repo.findOne({ where: { id } });
      if (existing?.config_pos) {
        clean.config_pos = { ...existing.config_pos, ...clean.config_pos };
      }
    }
    if (clean.config_impresora !== undefined) {
      const existing = await this.repo.findOne({ where: { id } });
      if (existing?.config_impresora) {
        clean.config_impresora = { ...existing.config_impresora, ...clean.config_impresora };
      }
    }

    await this.repo.update(id, clean);
    const tienda = await this.repo.findOne({ where: { id } });
    if (tienda && !tienda.slug) {
      tienda.slug = this.generateSlug(tienda.nombre, tienda.id);
      await this.repo.save(tienda);
    }
    return tienda;
  }

  async remove(id: number) {
    await this.repo.delete(id);
    return { deleted: true };
  }

  async findBySlug(slug: string) {
    return this.repo.findOne({ where: { slug, activo: true } });
  }
}
