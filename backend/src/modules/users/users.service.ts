import { Injectable, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User, UserRole } from './user.entity';
import { Tenant } from '../tenants/tenant.entity';
import { Empresa } from '../empresas/empresa.entity';
import { Tienda } from '../tiendas/tienda.entity';
import { CreateUserWizardDto } from './dto/create-user.dto';
import { LicenciasService } from '../licencias/licencias.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger('UsersService');

  constructor(
    @InjectRepository(User) private usersRepo: Repository<User>,
    @InjectRepository(Tenant) private tenantsRepo: Repository<Tenant>,
    @InjectRepository(Empresa) private empresasRepo: Repository<Empresa>,
    @InjectRepository(Tienda) private tiendasRepo: Repository<Tienda>,
    private licencias: LicenciasService,
  ) {}

  async findAll(scope: any) {
    const where: any = {};
    if (scope.rol !== UserRole.SUPERADMIN) {
      where.tenant_id = scope.tenant_id;
      if (scope.rol !== UserRole.ADMIN) {
        where.empresa_id = scope.empresa_id;
      }
    }
    return this.usersRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async findOne(id: number, scope: any) {
    const user = await this.usersRepo.findOne({ where: { id } });
    if (!user) throw new BadRequestException('Usuario no encontrado');
    if (scope.rol !== UserRole.SUPERADMIN && user.tenant_id !== scope.tenant_id) {
      throw new ForbiddenException();
    }
    return user;
  }

  async createWithWizard(dto: CreateUserWizardDto, scope: any) {
    if (scope.rol !== UserRole.SUPERADMIN && scope.rol !== UserRole.ADMIN) {
      throw new ForbiddenException('Solo SuperAdmin o Admin pueden crear usuarios');
    }

    let tenant_id = dto.tenant_id;
    let empresa_id = dto.empresa_id;
    let tienda_id = dto.tienda_id;

    // SuperAdmin: puede crear tenant/empresa/tienda
    if (scope.rol === UserRole.SUPERADMIN) {
      if (dto.nuevo_tenant) {
        const tenant = this.tenantsRepo.create({
          nombre: dto.nuevo_tenant.nombre,
          slug: dto.nuevo_tenant.nombre.toLowerCase().replace(/\s+/g, '-'),
          razon_social: dto.nuevo_tenant.razon_social,
          rfc: dto.nuevo_tenant.rfc,
        });
        const saved = await this.tenantsRepo.save(tenant);
        tenant_id = saved.id;
        // Cliente nuevo: nace con 30 días de prueba y licencia exigida (si falla, el alta sigue).
        try {
          await this.licencias.crearParaClienteNuevo(saved.id);
        } catch (e: any) {
          this.logger.warn(`No se pudo crear la licencia del cliente ${saved.id}: ${e?.message || e}`);
        }
      }

      if (dto.nueva_empresa && tenant_id) {
        const empresa = this.empresasRepo.create({
          tenant_id,
          nombre: dto.nueva_empresa.nombre,
          razon_social: dto.nueva_empresa.razon_social,
        });
        const saved = await this.empresasRepo.save(empresa);
        empresa_id = saved.id;
      }

      if (dto.nueva_tienda && tenant_id && empresa_id) {
        const tienda = this.tiendasRepo.create({
          tenant_id,
          empresa_id,
          nombre: dto.nueva_tienda.nombre,
          direccion: dto.nueva_tienda.direccion,
        });
        const saved = await this.tiendasRepo.save(tienda);
        tienda_id = saved.id;
      }
    } else {
      // Admin solo puede dentro de su tenant
      tenant_id = scope.tenant_id;
      if (!empresa_id) empresa_id = scope.empresa_id;

      // Admin también puede crear una nueva tienda dentro de su tenant/empresa
      if (dto.nueva_tienda && tenant_id && empresa_id) {
        const tienda = this.tiendasRepo.create({
          tenant_id,
          empresa_id,
          nombre: dto.nueva_tienda.nombre,
          direccion: dto.nueva_tienda.direccion,
        });
        const saved = await this.tiendasRepo.save(tienda);
        tienda_id = saved.id;
      }
    }

    const exists = await this.usersRepo.findOne({ where: { email: dto.email } });
    if (exists) throw new BadRequestException('Email ya registrado');

    const hashedPass = await bcrypt.hash(dto.password, 10);

    const user = this.usersRepo.create({
      nombre: dto.nombre,
      email: dto.email,
      password: hashedPass,
      rol: dto.rol || UserRole.CAJERO,
      pin: dto.pin,
      tenant_id,
      empresa_id,
      tienda_id,
    });

    const saved = await this.usersRepo.save(user);
    const { password, ...result } = saved;
    return result;
  }

  async update(id: number, data: Partial<User>, scope: any) {
    const user = await this.findOne(id, scope);
    if (data.password) {
      data.password = await bcrypt.hash(data.password, 10);
    }

    // SuperAdmin: puede mover usuario a cualquier tenant
    // Admin: puede editar usuarios de su tenant pero no moverlos a otro tenant
    // Otros roles: no pueden cambiar tenant/empresa/tienda
    if (scope.rol === UserRole.SUPERADMIN) {
      // Sin restricciones adicionales
    } else if (scope.rol === UserRole.ADMIN) {
      // Forzar tenant_id del admin — no puede mover a otro tenant
      data.tenant_id = scope.tenant_id;
    } else {
      // Manager y otros: solo datos básicos, sin cambiar asignación
      if (data.tenant_id !== undefined || data.empresa_id !== undefined || data.tienda_id !== undefined) {
        throw new ForbiddenException('No tienes permisos para cambiar la asignación de este usuario');
      }
    }

    Object.assign(user, data);
    const saved = await this.usersRepo.save(user);
    const { password, ...result } = saved;
    return result;
  }

  async toggleActive(id: number, scope: any) {
    const user = await this.findOne(id, scope);
    user.activo = !user.activo;
    return this.usersRepo.save(user);
  }

  async hardDelete(id: number, scope: any) {
    const user = await this.findOne(id, scope);
    if (user.id === scope.sub) {
      throw new BadRequestException('No puedes eliminarte a ti mismo');
    }
    await this.usersRepo.remove(user);
    return { deleted: true };
  }
}
