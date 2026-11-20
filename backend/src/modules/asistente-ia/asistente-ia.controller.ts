import { Controller, Get, Post, Put, Delete, Body, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScope } from '../../common/decorators/tenant.decorator';
import { AsistenteIaService } from './asistente-ia.service';

/**
 * Asistente de negocio (opcional por empresa o tienda; lo enciende el superadmin).
 * Solo lee datos del alcance del usuario. Apagado por omision.
 */
@Controller('asistente-ia')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class AsistenteIaController {
  constructor(private service: AsistenteIaService) {}

  // Lo consulta el encabezado para saber si mostrar el boton. Nunca da 403.
  @Get('estado')
  @Roles('superadmin', 'admin', 'manager', 'cajero', 'mesero')
  estado(@TenantScope() scope) {
    return this.service.estado(scope);
  }

  @Post('chat')
  @Roles('superadmin', 'admin', 'manager', 'cajero', 'mesero')
  chat(@Body() body: any, @TenantScope() scope) {
    return this.service.chat(body, scope);
  }

  // ── Configuracion (superadmin) ─────────────────────────────────────
  @Get('config')
  @Roles('superadmin')
  obtener(@Query('empresa_id') empresaId: string, @Query('tienda_id') tiendaId?: string) {
    return this.service.obtenerConfig(empresaId, tiendaId);
  }

  @Put('config')
  @Roles('superadmin')
  guardar(@Body() body: any, @TenantScope() scope) {
    return this.service.guardarConfig(body, Number(scope?.id || scope?.sub) || 0);
  }

  @Delete('config')
  @Roles('superadmin')
  heredar(@Query('empresa_id') empresaId: string, @Query('tienda_id') tiendaId: string) {
    return this.service.heredar(empresaId, tiendaId);
  }

  @Post('probar')
  @Roles('superadmin')
  probar(@Body() body: any) {
    return this.service.probar(body);
  }
}
