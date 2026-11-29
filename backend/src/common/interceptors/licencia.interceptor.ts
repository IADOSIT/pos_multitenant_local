import { Injectable, NestInterceptor, ExecutionContext, CallHandler, ForbiddenException, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { LicenciasService } from '../../modules/licencias/licencias.service';

// Rutas que nunca se frenan por licencia.
// - /api/auth y /api/licencias: entrar y activar/renovar es justo lo que necesita un cliente bloqueado.
// - /api/ventas/sync: ventas que ya se cobraron sin internet; se suben siempre para no perder ninguna.
// - /api/mantenimiento: respaldar y revertir (su controlador exige admin/superadmin).
// - El resto son llamadas sin usuario (públicas, servicio a servicio o puentes de hardware).
const RUTAS_LIBRES = [
  '/api/auth', '/api/licencias', '/api/ventas/sync', '/api/health', '/api/deploy', '/api/mantenimiento',
  '/api/notificaciones', '/api/uploads', '/api/menu-digital/view', '/api/menu-digital/receive',
  '/api/public/logistica', '/api/public/biometrico', '/api/internal/', '/api/bridge', '/api/cobro',
];

const METODOS_DE_LECTURA = ['GET', 'HEAD', 'OPTIONS'];

/**
 * Aplica la licencia en el servidor. Es interceptor (no guard global) porque corre DESPUÉS de los
 * guards de cada ruta: para entonces AuthGuard('jwt') ya puso req.user y se sabe de qué cliente es.
 *
 * Solo frena escrituras (POST/PUT/PATCH/DELETE) de clientes cuya licencia está marcada como
 * obligatoria y está vencida (pasada la gracia) o suspendida. Leer siempre se permite.
 * El superadmin nunca se frena, ni cuando entra viendo a un cliente.
 */
@Injectable()
export class LicenciaInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Licencia');

  constructor(private readonly licencias: LicenciasService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest();
    const metodo = String(req?.method || 'GET').toUpperCase();
    if (METODOS_DE_LECTURA.includes(metodo)) return next.handle();

    const ruta = String(req.path || req.url || '');
    if (RUTAS_LIBRES.some((p) => ruta.startsWith(p))) return next.handle();

    const user = req.user;
    if (!user || user.rol === 'superadmin') return next.handle();
    const tenantId = Number(user.tenant_id);
    if (!tenantId) return next.handle();

    let motivo: string | null = null;
    try {
      motivo = await this.licencias.motivoDeBloqueo(tenantId);
    } catch (e: any) {
      // Si la consulta falla nunca se frena la operación: es preferible dejar pasar que detener una venta.
      this.logger.warn(`No se pudo revisar la licencia del cliente ${tenantId}: ${e?.message || e}`);
      return next.handle();
    }
    if (!motivo) return next.handle();

    req.licenciaBloqueada = motivo;
    throw new ForbiddenException({
      statusCode: 403,
      code: motivo,
      message: motivo === 'LICENSE_SUSPENDED'
        ? 'La licencia está suspendida. Solo se puede consultar información; contacta a tu proveedor.'
        : 'La licencia venció. Solo se puede consultar información; renueva la licencia para seguir operando.',
    });
  }
}
