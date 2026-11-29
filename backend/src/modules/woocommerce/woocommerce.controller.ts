import {
  Controller, Get, Post, Put, Delete, Param, Body, Query, Req, Headers, HttpCode, UseGuards, ParseIntPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { TenantScope } from '../../common/decorators/tenant.decorator';
import { WoocommerceService } from './woocommerce.service';

const GESTION = ['superadmin', 'admin', 'manager'];
const ADMIN = ['superadmin', 'admin'];

/**
 * Conector WooCommerce. Todas las rutas responden 403 si el superadmin no encendió
 * `woocommerce_enabled` para la empresa. Las claves solo las cambia un administrador.
 */
@Controller('woocommerce')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class WoocommerceController {
  constructor(private service: WoocommerceService) {}

  @Get('estado')
  @Roles(...GESTION)
  estado(@TenantScope() scope) {
    return this.service.estado(scope);
  }

  @Put('config')
  @Roles(...ADMIN)
  guardarConfig(@Body() body, @TenantScope() scope) {
    return this.service.guardarConfig(body, scope);
  }

  @Get('webhook-secreto')
  @Roles(...ADMIN)
  secretoWebhook(@TenantScope() scope) {
    return this.service.secretoWebhook(scope);
  }

  @Post('probar')
  @Roles(...GESTION)
  probar(@TenantScope() scope) {
    return this.service.probar(scope);
  }

  @Post('emparejar')
  @Roles(...GESTION)
  emparejar(@TenantScope() scope) {
    return this.service.emparejar(scope);
  }

  @Get('parejas')
  @Roles(...GESTION)
  parejas(@TenantScope() scope) {
    return this.service.parejas(scope);
  }

  @Get('buscar')
  @Roles(...GESTION)
  buscar(@Query('q') q: string, @TenantScope() scope) {
    return this.service.buscarEnTienda(q, scope);
  }

  @Post('parejas')
  @Roles(...GESTION)
  emparejarManual(@Body() body, @TenantScope() scope) {
    return this.service.emparejarManual(body, scope);
  }

  @Delete('parejas/:productoId')
  @Roles(...GESTION)
  quitarPareja(@Param('productoId', ParseIntPipe) productoId: number, @TenantScope() scope) {
    return this.service.quitarPareja(productoId, scope);
  }

  @Post('sincronizar')
  @Roles(...GESTION)
  sincronizar(@Body() body, @TenantScope() scope) {
    return this.service.sincronizarAhora(scope, body?.forzar === true);
  }

  @Post('pedidos/traer')
  @Roles(...GESTION)
  traerPedidos(@TenantScope() scope) {
    return this.service.traerPedidosAhora(scope);
  }

  @Post('pedidos/:id/reintentar')
  @Roles(...GESTION)
  reintentar(@Param('id', ParseIntPipe) id: number, @TenantScope() scope) {
    return this.service.reintentar(id, scope);
  }
}

/**
 * Aviso de WooCommerce (Ajustes → Avanzado → Webhooks). Público: lo autentica el token
 * de la dirección más la firma HMAC del cuerpo con el secreto de la empresa.
 */
@Controller('woocommerce/webhook')
export class WoocommerceWebhookController {
  constructor(private service: WoocommerceService) {}

  @Post(':token')
  @HttpCode(200)
  recibir(@Param('token') token: string, @Headers() headers: Record<string, any>, @Req() req: any, @Body() body: any) {
    return this.service.recibirWebhook(token, headers, req.rawBody, body);
  }
}
