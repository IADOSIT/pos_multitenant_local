import { Body, Controller, Get, Headers, HttpCode, Param, ParseIntPipe, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScope } from '../../common/decorators/tenant.decorator';
import { CobroService } from './cobro.service';

const ipDe = (req: any): string | null => String(req?.headers?.['x-forwarded-for'] || req?.ip || '').split(',')[0].trim() || null;
const agenteDe = (req: any): string | null => (req?.headers?.['user-agent'] ? String(req.headers['user-agent']) : null);
const usuarioDe = (req: any): number | null => {
  const id = Number(req?.user?.id || req?.user?.sub);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const conUsuario = (scope: any, req: any) => ({ ...scope, id: usuarioDe(req) });

/** Plan y facturación de la empresa (administrador) + panel del superadmin. */
@Controller('cobro')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class CobroController {
  constructor(private readonly service: CobroService) {}

  // ── empresa (administrador) ──

  @Get('estado')
  @Roles('admin', 'superadmin')
  estado(@TenantScope() scope: any) {
    return this.service.estado(scope);
  }

  @Get('consentimiento')
  @Roles('admin', 'superadmin')
  consentimiento(@TenantScope() scope: any, @Query() q: any) {
    return this.service.consentimiento(scope, q);
  }

  @Post('suscribir')
  @Roles('admin', 'superadmin')
  suscribir(@TenantScope() scope: any, @Body() dto: any, @Req() req: any) {
    return this.service.suscribir(conUsuario(scope, req), dto, ipDe(req), agenteDe(req));
  }

  @Post('confirmar')
  @Roles('admin', 'superadmin')
  confirmar(@TenantScope() scope: any, @Body('sesion') sesion: string) {
    return this.service.confirmar(scope, sesion);
  }

  @Post('cancelar')
  @Roles('admin', 'superadmin')
  cancelar(@TenantScope() scope: any) {
    return this.service.cancelar(scope);
  }

  @Post('reanudar')
  @Roles('admin', 'superadmin')
  reanudar(@TenantScope() scope: any, @Req() req: any) {
    return this.service.reanudar(conUsuario(scope, req), ipDe(req), agenteDe(req));
  }

  @Post('cambiar-plan')
  @Roles('admin', 'superadmin')
  cambiarPlan(@TenantScope() scope: any, @Body() dto: any, @Req() req: any) {
    return this.service.cambiarPlan(conUsuario(scope, req), dto, ipDe(req), agenteDe(req));
  }

  @Post('portal')
  @Roles('admin', 'superadmin')
  portal(@TenantScope() scope: any) {
    return this.service.portal(scope);
  }

  @Put('preferencias')
  @Roles('admin', 'superadmin')
  preferencias(@TenantScope() scope: any, @Body() dto: any) {
    return this.service.preferencias(scope, dto);
  }

  @Put('datos-fiscales')
  @Roles('admin', 'superadmin')
  datosFiscales(@TenantScope() scope: any, @Body() dto: any) {
    return this.service.guardarDatosFiscales(scope, dto);
  }

  @Post('pagos/:id/facturar')
  @Roles('admin', 'superadmin')
  facturar(@TenantScope() scope: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.solicitarFactura(scope, id);
  }

  @Get('pagos/:id/cfdi/:formato')
  @Roles('admin', 'superadmin')
  async descargar(@TenantScope() scope: any, @Param('id', ParseIntPipe) id: number, @Param('formato') formato: string, @Res() res: any) {
    const fmt = formato === 'xml' ? 'xml' : 'pdf';
    const { archivo, nombre } = await this.service.descargarCfdi(scope, id, fmt);
    res.setHeader('Content-Type', fmt === 'xml' ? 'application/xml' : 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(archivo);
  }

  // ── superadmin ──

  @Get('admin/config')
  @Roles('superadmin')
  obtenerConfig() {
    return this.service.obtenerConfig();
  }

  @Put('admin/config')
  @Roles('superadmin')
  guardarConfig(@Body() dto: any, @Req() req: any) {
    return this.service.guardarConfig(dto, usuarioDe(req));
  }

  @Post('admin/probar/stripe')
  @Roles('superadmin')
  probarStripe() {
    return this.service.probarStripe();
  }

  @Post('admin/probar/facturacion')
  @Roles('superadmin')
  probarFacturacion() {
    return this.service.probarFacturacion();
  }

  @Post('admin/probar/correo')
  @Roles('superadmin')
  probarCorreo(@Body('para') para: string) {
    return this.service.probarCorreo(para);
  }

  @Post('admin/probar/whatsapp')
  @Roles('superadmin')
  probarWhatsapp(@Body('para') para: string) {
    return this.service.probarWhatsapp(para);
  }

  @Post('admin/whatsapp/plantillas')
  @Roles('superadmin')
  plantillas(@Body('crear') crear: boolean) {
    return this.service.plantillasWhatsapp(!!crear);
  }

  @Get('admin/planes')
  @Roles('superadmin')
  planes() {
    return this.service.adminPlanes();
  }

  @Post('admin/planes')
  @Roles('superadmin')
  crearPlan(@Body() dto: any) {
    return this.service.guardarPlan(dto?.clave, dto, true);
  }

  @Put('admin/planes/:clave')
  @Roles('superadmin')
  guardarPlan(@Param('clave') clave: string, @Body() dto: any) {
    return this.service.guardarPlan(clave, dto, false);
  }

  @Get('admin/suscripciones')
  @Roles('superadmin')
  suscripciones() {
    return this.service.adminSuscripciones();
  }

  @Post('admin/suscripciones/:empresaId/cancelar')
  @Roles('superadmin')
  cancelarSuscripcion(@Param('empresaId', ParseIntPipe) empresaId: number) {
    return this.service.adminCancelarSuscripcion(empresaId);
  }

  @Get('admin/pagos')
  @Roles('superadmin')
  pagos() {
    return this.service.adminPagos();
  }

  @Post('admin/pagos/:id/reintentar')
  @Roles('superadmin')
  reintentar(@Param('id', ParseIntPipe) id: number) {
    return this.service.adminReintentarFactura(id);
  }

  @Get('admin/facturas-por-ajustar')
  @Roles('superadmin')
  porAjustar() {
    return this.service.adminFacturasPorAjustar();
  }

  @Post('admin/pagos/:id/atender')
  @Roles('superadmin')
  atender(@Param('id', ParseIntPipe) id: number, @Body() dto: any) {
    return this.service.adminAtenderFactura(id, dto);
  }

  @Post('admin/pagos/:id/cancelar-cfdi')
  @Roles('superadmin')
  cancelarCfdi(@Param('id', ParseIntPipe) id: number, @Body('motivo') motivo: '02' | '03') {
    return this.service.adminCancelarFactura(id, motivo);
  }
}

/** Webhook de Stripe: sin sesión; se valida con la firma. */
@Controller('cobro/webhook')
export class CobroWebhookController {
  constructor(private readonly service: CobroService) {}

  @Post('stripe')
  @HttpCode(200)
  recibir(@Req() req: any, @Headers('stripe-signature') firma: string) {
    return this.service.webhook(req.rawBody, firma);
  }
}
