import { Controller, Get, Post, Put, Delete, Param, Body, Query, UseGuards, ParseIntPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScope } from '../../common/decorators/tenant.decorator';
import { ComisionesService } from './comisiones.service';

const TODOS = ['superadmin', 'admin', 'manager', 'cajero', 'mesero'];
const GESTION = ['superadmin', 'admin', 'manager'];

/**
 * Comisiones de empleadas y repartidores. Todas las rutas responden 403 si el
 * superadmin no encendió `comisiones_enabled` para la empresa.
 */
@Controller('comisiones')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class ComisionesController {
  constructor(private service: ComisionesService) {}

  // ── Cada cuánto se paga (diario, semanal, quincenal o mensual) ─────
  @Get('config')
  @Roles(...GESTION)
  obtenerConfig(@TenantScope() scope) {
    return this.service.obtenerConfig(scope);
  }

  @Put('config')
  @Roles('superadmin', 'admin')
  guardarConfig(@Body() body, @TenantScope() scope) {
    return this.service.guardarConfig(body, scope);
  }

  // ── Reglas ──────────────────────────────────────────────────────────
  @Get('reglas')
  @Roles(...GESTION)
  listarReglas(@TenantScope() scope) {
    return this.service.listarReglas(scope);
  }

  @Post('reglas')
  @Roles(...GESTION)
  crearRegla(@Body() body, @TenantScope() scope) {
    return this.service.crearRegla(body, scope);
  }

  @Put('reglas/:id')
  @Roles(...GESTION)
  actualizarRegla(@Param('id', ParseIntPipe) id: number, @Body() body, @TenantScope() scope) {
    return this.service.actualizarRegla(id, body, scope);
  }

  @Delete('reglas/:id')
  @Roles(...GESTION)
  eliminarRegla(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.eliminarRegla(id, scope);
  }

  @Post('simular')
  @Roles(...GESTION)
  simular(@Body() body, @TenantScope() scope) {
    return this.service.simular(body, scope);
  }

  // ── Avance (mes en curso) ───────────────────────────────────────────
  @Get('avance/:tipo/:id')
  @Roles(...TODOS)
  avance(@Param('tipo') tipo: string, @Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.avance(tipo, id, scope);
  }

  // ── Liquidaciones ───────────────────────────────────────────────────
  @Get('liquidaciones')
  @Roles(...GESTION)
  listar(@Query('periodo') periodo: string, @TenantScope() scope) {
    return this.service.listar(periodo, scope);
  }

  @Post('liquidaciones/calcular')
  @Roles(...GESTION)
  calcular(@Body() body, @TenantScope() scope) {
    return this.service.calcular(body?.periodo, scope);
  }

  @Get('liquidaciones/:id')
  @Roles(...GESTION)
  detalle(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.detalle(id, scope);
  }

  @Post('liquidaciones/:id/ajustes')
  @Roles(...GESTION)
  ajuste(@Param('id', ParseIntPipe) id: number, @Body() body, @TenantScope() scope) {
    return this.service.agregarAjuste(id, body, scope);
  }

  @Put('liquidaciones/:id/cerrar')
  @Roles(...GESTION)
  cerrar(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.cerrar(id, scope);
  }

  @Put('liquidaciones/:id/reabrir')
  @Roles('superadmin', 'admin')
  reabrir(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.reabrir(id, scope);
  }

  @Put('liquidaciones/:id/pagar')
  @Roles(...GESTION)
  pagar(@Param('id', ParseIntPipe) id: number, @Body() body, @TenantScope() scope) {
    return this.service.pagar(id, body, scope);
  }
}
