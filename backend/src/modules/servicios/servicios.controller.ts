import { Controller, Get, Post, Put, Param, Body, Query, UseGuards, ParseIntPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScope } from '../../common/decorators/tenant.decorator';
import { ServiciosService } from './servicios.service';

const TODOS = ['superadmin', 'admin', 'manager', 'cajero', 'mesero'];
const CAJA = ['superadmin', 'admin', 'manager', 'cajero'];
const GESTION = ['superadmin', 'admin', 'manager'];

/**
 * Servicios, kits, clientes de mostrador, paquetes de sesiones y saldos.
 * Cada ruta responde 403 si el superadmin no encendió la función para la empresa,
 * salvo `estado`, que el menú y el POS consultan para saber qué mostrar.
 */
@Controller('servicios')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class ServiciosController {
  constructor(private service: ServiciosService) {}

  @Get('estado')
  @Roles(...TODOS)
  estado(@TenantScope() scope) {
    return this.service.estado(scope);
  }

  // ── Plantillas por giro (solo superadmin) y primeros pasos ──────────
  @Get('plantillas')
  @Roles('superadmin')
  plantillas(@Query('empresa_id') empresaId?: string) {
    return this.service.plantillas(Number(empresaId) || undefined);
  }

  @Post('plantillas/aplicar')
  @Roles('superadmin')
  aplicarPlantilla(@Body() body: any, @TenantScope() scope) {
    return this.service.aplicarPlantilla(body, scope);
  }

  @Get('primeros-pasos')
  @Roles(...GESTION)
  primerosPasos(@TenantScope() scope) {
    return this.service.primerosPasos(scope);
  }

  // ── Servicios y kits ────────────────────────────────────────────────
  @Get('catalogo')
  @Roles(...TODOS)
  catalogo(@TenantScope() scope) {
    return this.service.catalogo(scope);
  }

  @Get('productos/:id')
  @Roles(...GESTION)
  getConfig(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.getConfigProducto(id, scope);
  }

  @Put('productos/:id')
  @Roles(...GESTION)
  setConfig(@Param('id', ParseIntPipe) id: number, @Body() data: any, @TenantScope() scope) {
    return this.service.setConfigProducto(id, data, scope);
  }

  @Put('productos/:id/componentes')
  @Roles(...GESTION)
  setComponentes(@Param('id', ParseIntPipe) id: number, @Body() data: any, @TenantScope() scope) {
    return this.service.setComponentes(id, data?.componentes, scope);
  }

  // ── Empleadas ───────────────────────────────────────────────────────
  @Get('empleadas')
  @Roles(...TODOS)
  empleadas(@TenantScope() scope) {
    return this.service.empleadas(scope);
  }

  // ── Clientes ────────────────────────────────────────────────────────
  @Get('clientes')
  @Roles(...TODOS)
  buscar(@Query('q') q: string, @TenantScope() scope) {
    return this.service.buscarClientes(q, scope);
  }

  @Post('clientes')
  @Roles(...CAJA)
  crearCliente(@Body() data: any, @TenantScope() scope) {
    return this.service.crearCliente(data, scope);
  }

  @Get('clientes/:id')
  @Roles(...TODOS)
  ficha(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.fichaCliente(id, scope);
  }

  @Put('clientes/:id')
  @Roles(...CAJA)
  actualizarCliente(@Param('id', ParseIntPipe) id: number, @Body() data: any, @TenantScope() scope) {
    return this.service.actualizarCliente(id, data, scope);
  }

  @Post('clientes/:id/abonos')
  @Roles(...CAJA)
  abonar(@Param('id', ParseIntPipe) id: number, @Body() data: any, @TenantScope() scope) {
    return this.service.abonar(id, data, scope);
  }

  @Post('clientes/:id/ajustes')
  @Roles(...GESTION)
  ajustar(@Param('id', ParseIntPipe) id: number, @Body() data: any, @TenantScope() scope) {
    return this.service.ajustarSaldo(id, data, scope);
  }

  @Put('paquetes/:id/cancelar')
  @Roles(...GESTION)
  cancelarPaquete(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.cancelarPaquete(id, scope);
  }

  // ── Reportes ────────────────────────────────────────────────────────
  @Get('reportes/atenciones')
  @Roles(...GESTION)
  atenciones(
    @Query('desde') desde: string,
    @Query('hasta') hasta: string,
    @Query('empleado_id') empleadoId: string,
    @TenantScope() scope,
  ) {
    return this.service.reporteAtenciones(scope, desde, hasta, Number(empleadoId) || undefined);
  }
}
