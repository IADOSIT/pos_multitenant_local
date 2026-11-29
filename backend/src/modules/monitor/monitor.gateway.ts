import {
  WebSocketGateway, WebSocketServer, SubscribeMessage,
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MonitorService } from './monitor.service';
import { parseUserAgent } from './user-agent.util';
import { IdentidadSesion, ResumenPresencia } from './monitor.types';

/** Room a la que se unen los superadmins que tienen el monitor abierto. */
export const ROOM_MONITOR = 'monitor';
/** Indicador «En vivo» de la barra superior: superadmin (todo) o admin/gerente (su empresa). */
const ROOM_RESUMEN_TODO = 'resumen:todo';
const PREFIJO_RESUMEN_EMPRESA = 'resumen:empresa:';
/** Altas/bajas en rafaga (redeploy) se agrupan en un solo envio. */
const RESUMEN_MS = 1500;
/** Nombres de empresa/tienda: se refrescan cada 10 min. */
const NOMBRES_TTL = 10 * 60 * 1000;

// Con `namespace: '/presencia'`, Nest inyecta en @WebSocketServer() un Namespace
// de socket.io, NO un Server (lo hace decorateWithNamespace, en
// @nestjs/websockets/socket-server-provider). El Namespace expone `.sockets`
// como un Map de sockets, que NO tiene `.adapter`: las rooms viven en
// `nsp.adapter.rooms`. Declararlo `Server` y leer `server.sockets.adapter.rooms`
// compila sin quejas y devuelve undefined SIEMPRE, o sea que no se difunde nada.
// Se aisla aqui para que check-monitor.ts pueda verificarlo contra un socket.io
// real y detectar el dia que la biblioteca cambie de forma.
export function roomsDelNamespace(nsp: Namespace | undefined): Map<string, Set<string>> | undefined {
  return nsp?.adapter?.rooms as any;
}

// Presencia en vivo del POS. A diferencia de BiometricoGateway, que confia en un
// token de empresa, aqui SI se verifica el JWT: se maneja identidad de personas, y
// un cliente no debe poder decir "soy Juan". BasculaGateway tambien lo verifica ya,
// pero solo para el navegador que ESCUCHA: su bridge sigue entrando con el token de
// tienda, asi que ahi la comprobacion no puede vivir en handleConnection.
//
// La IP no se lee del handshake a proposito: quedo fuera de alcance.
@WebSocketGateway({ cors: { origin: '*' }, namespace: '/presencia' })
export class MonitorGateway implements OnGatewayConnection, OnGatewayDisconnect {
  // Namespace, no Server: es lo que Nest inyecta cuando el gateway declara
  // `namespace`. `.to(room).emit(...)` funciona igual sobre un Namespace.
  @WebSocketServer() server: Namespace;

  constructor(
    private readonly monitor: MonitorService,
    private readonly jwt: JwtService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  private timerResumen: ReturnType<typeof setTimeout> | null = null;
  private nombresEmpresa = new Map<number, string>();
  private nombresTienda = new Map<number, string>();
  private nombresDesde = 0;

  handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    let payload: any;
    try {
      payload = this.jwt.verify(token);
    } catch {
      client.disconnect(true);
      return;
    }

    const identidad: IdentidadSesion = {
      usuario_id: payload.sub,
      nombre: payload.nombre || payload.email || 'Sin nombre',
      rol: payload.rol,
      tenant_id: payload.tenant_id,
      empresa_id: payload.empresa_id,
      tienda_id: payload.tienda_id ?? null,
    };

    const dispositivo = parseUserAgent(client.handshake.headers['user-agent']);
    const rutaInicial = client.handshake.auth?.ruta || '/';

    const sesion = this.monitor.alta(client.id, identidad, dispositivo, rutaInicial);
    this.emitirSiHayMonitores('presencia:alta', sesion);
    this.programarResumen();
  }

  handleDisconnect(client: Socket) {
    const sesion = this.monitor.baja(client.id);
    if (sesion) {
      this.emitirSiHayMonitores('presencia:baja', { socket_id: client.id });
      this.programarResumen();
    }
  }

  @SubscribeMessage('pantalla')
  handlePantalla(@ConnectedSocket() client: Socket, @MessageBody() data: { ruta?: string }) {
    if (!data?.ruta) return;
    const delta = this.monitor.cambiarPantalla(client.id, data.ruta);
    if (delta) {
      this.emitirSiHayMonitores('presencia:pantalla', delta);
      this.programarResumen();
    }
  }

  // Indicador «En vivo» de la barra superior. El alcance sale de la sesion (JWT
  // verificado): superadmin ve todo; admin y gerente, solo su empresa; el resto, nada.
  @SubscribeMessage('resumen-join')
  async handleResumenJoin(@ConnectedSocket() client: Socket) {
    const room = this.roomResumen(client.id);
    if (!room) return;
    client.join(room);
    client.emit('presencia:resumen', await this.resumen(room));
  }

  private roomResumen(socketId: string): string | null {
    const sesion = this.monitor.getSesion(socketId);
    if (!sesion) return null;
    if (sesion.rol === 'superadmin') return ROOM_RESUMEN_TODO;
    if ((sesion.rol === 'admin' || sesion.rol === 'manager') && sesion.empresa_id) {
      return PREFIJO_RESUMEN_EMPRESA + sesion.empresa_id;
    }
    return null;
  }

  private programarResumen() {
    if (this.timerResumen) return;
    this.timerResumen = setTimeout(() => {
      this.timerResumen = null;
      this.difundirResumen().catch(() => { /* opcional: nunca tumba la presencia */ });
    }, RESUMEN_MS);
  }

  private async difundirResumen() {
    const rooms = roomsDelNamespace(this.server);
    if (!rooms) return;
    for (const [room, miembros] of rooms) {
      if (!room.startsWith('resumen:') || !miembros?.size) continue;
      this.server.to(room).emit('presencia:resumen', await this.resumen(room));
    }
  }

  private async resumen(room: string): Promise<ResumenPresencia> {
    const empresaId = room.startsWith(PREFIJO_RESUMEN_EMPRESA)
      ? Number(room.slice(PREFIJO_RESUMEN_EMPRESA.length)) : null;
    const usuarios = this.monitor.resumenUsuarios(empresaId);
    await this.cargarNombres(usuarios.map(u => u.empresa_id), usuarios.map(u => u.tienda_id));
    const empresas: Record<number, string> = {};
    const tiendas: Record<number, string> = {};
    for (const u of usuarios) {
      if (u.empresa_id && this.nombresEmpresa.has(u.empresa_id)) empresas[u.empresa_id] = this.nombresEmpresa.get(u.empresa_id)!;
      if (u.tienda_id && this.nombresTienda.has(u.tienda_id)) tiendas[u.tienda_id] = this.nombresTienda.get(u.tienda_id)!;
    }
    return { total_usuarios: usuarios.length, usuarios, empresas, tiendas };
  }

  private async cargarNombres(empresaIds: (number | null)[], tiendaIds: (number | null)[]) {
    if (Date.now() - this.nombresDesde > NOMBRES_TTL) {
      this.nombresEmpresa.clear();
      this.nombresTienda.clear();
      this.nombresDesde = Date.now();
    }
    const faltanE = [...new Set(empresaIds.filter((id): id is number => !!id && !this.nombresEmpresa.has(id)))];
    const faltanT = [...new Set(tiendaIds.filter((id): id is number => !!id && !this.nombresTienda.has(id)))];
    try {
      if (faltanE.length) {
        const filas = await this.ds.query(`SELECT id, nombre FROM empresas WHERE id IN (${faltanE.map(() => '?').join(',')})`, faltanE);
        for (const f of filas) this.nombresEmpresa.set(Number(f.id), f.nombre);
      }
      if (faltanT.length) {
        const filas = await this.ds.query(`SELECT id, nombre FROM tiendas WHERE id IN (${faltanT.map(() => '?').join(',')})`, faltanT);
        for (const f of filas) this.nombresTienda.set(Number(f.id), f.nombre);
      }
    } catch { /* sin BD: se muestran sin nombre */ }
  }

  @SubscribeMessage('monitor-join')
  handleMonitorJoin(@ConnectedSocket() client: Socket) {
    // El rol sale de la sesion, que se construyo con el JWT verificado.
    // No se le pregunta al cliente que rol tiene.
    const sesion = this.monitor.getSesion(client.id);
    if (sesion?.rol !== 'superadmin') return;
    client.join(ROOM_MONITOR);
    client.emit('presencia:snapshot', this.monitor.snapshot());
  }

  // Al cerrar el monitor, el socket sigue vivo (lo abrio MainLayout) pero ya no
  // debe recibir deltas: sin esto la room nunca se vacia y "difusion con el
  // monitor cerrado: 0" deja de ser cierto tras la primera visita.
  @SubscribeMessage('monitor-leave')
  handleMonitorLeave(@ConnectedSocket() client: Socket) {
    client.leave(ROOM_MONITOR);
  }

  // El Map se actualiza siempre; difundir solo cuesta cuando alguien mira.
  // Con el monitor cerrado — lo normal — esto no emite nada.
  private emitirSiHayMonitores(evento: string, carga: any) {
    const room = roomsDelNamespace(this.server)?.get(ROOM_MONITOR);
    if (!room || room.size === 0) return;
    this.server.to(ROOM_MONITOR).emit(evento, carga);
  }
}
