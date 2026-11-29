import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { banderaActiva, configEspecialEmpresa } from '../../common/utils/banderas.util';
import { moverStock, stockDisponible } from '../../common/utils/stock.util';
import { emitirCambioStock } from '../../common/utils/eventos-stock.util';

const n = (v: any) => Number(v ?? 0) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Banderas leídas una sola vez por venta. */
export interface ContextoVenta {
  servicios: boolean;
  kits: boolean;
  sesiones: boolean;
  saldos: boolean;
  woocommerce: boolean;
  inventario_compartido: boolean;
}

/**
 * Lo que agregan los módulos opcionales a una venta normal: empleada que atendió,
 * descuento de componentes (kits e insumos), paquetes de sesiones y pago con saldo.
 *
 * VentasService lo llama en tres puntos (validar, aplicar y cancelar). Si la empresa
 * no tiene ninguna bandera encendida, `contexto()` devuelve null y la venta sigue
 * exactamente igual que siempre.
 *
 * Campos opcionales que el POS manda en el payload de la venta:
 * - items[i].empleado_id / empleado_nombre: quién atendió el renglón de servicio.
 * - items[i].paquete_id: la visita usa una sesión de ese paquete (renglón en $0).
 * - cliente_id: cliente de mostrador (clientes_servicio).
 * - saldo_cliente.monto: parte del total pagada con el saldo a favor del cliente.
 */
@Injectable()
export class VentaExtensionesService {
  private logger = new Logger('VentaExtensiones');

  constructor(@InjectDataSource() private dataSource: DataSource) {}

  async contexto(scope: any): Promise<ContextoVenta | null> {
    if (!scope?.empresa_id) return null;
    const cfg = await configEspecialEmpresa(this.dataSource, scope.empresa_id);
    const ctx: ContextoVenta = {
      servicios: banderaActiva(cfg, 'servicios_enabled'),
      kits: banderaActiva(cfg, 'kits_enabled'),
      sesiones: banderaActiva(cfg, 'sesiones_enabled'),
      saldos: banderaActiva(cfg, 'saldos_clientes_enabled'),
      woocommerce: banderaActiva(cfg, 'woocommerce_enabled'),
      inventario_compartido: cfg.inventario_compartido === true,
    };
    if (!ctx.servicios && !ctx.kits && !ctx.sesiones && !ctx.saldos && !ctx.woocommerce) return null;
    return ctx;
  }

  // ── Datos de apoyo ──────────────────────────────────────────────────

  private async configsServicio(db: any, productoIds: number[]): Promise<Map<number, any>> {
    const mapa = new Map<number, any>();
    if (!productoIds.length) return mapa;
    const filas = await db.query(
      `SELECT * FROM producto_servicio_config WHERE producto_id IN (${productoIds.map(() => '?').join(',')})`,
      productoIds,
    );
    for (const f of filas) mapa.set(Number(f.producto_id), f);
    return mapa;
  }

  private async componentesDe(db: any, productoIds: number[], tenant_id: number): Promise<Map<number, any[]>> {
    const mapa = new Map<number, any[]>();
    if (!productoIds.length) return mapa;
    const filas = await db.query(
      `SELECT producto_id, componente_producto_id, cantidad FROM producto_componentes
        WHERE tenant_id = ? AND producto_id IN (${productoIds.map(() => '?').join(',')})`,
      [tenant_id, ...productoIds],
    );
    for (const f of filas) {
      const k = Number(f.producto_id);
      if (!mapa.has(k)) mapa.set(k, []);
      mapa.get(k)!.push({ producto_id: Number(f.componente_producto_id), cantidad: n(f.cantidad) });
    }
    return mapa;
  }

  /** Componentes que aplican a un renglón: kits con `kits`, insumos de servicio con `servicios`. */
  private componentesAplicables(ctx: ContextoVenta, productoId: number, configs: Map<number, any>, comps: Map<number, any[]>) {
    const lista = comps.get(productoId) || [];
    if (!lista.length) return [];
    const esServicio = !!configs.get(productoId)?.es_servicio;
    if (esServicio ? ctx.servicios : ctx.kits) return lista;
    return [];
  }

  async saldoCliente(db: any, cliente_id: number, empresa_id: number): Promise<number> {
    const [row] = await db.query(
      'SELECT COALESCE(SUM(monto), 0) AS saldo FROM cliente_saldo_movimientos WHERE cliente_id = ? AND empresa_id = ?',
      [cliente_id, empresa_id],
    );
    return r2(n(row?.saldo));
  }

  private idsProductos(items: any[]): number[] {
    return Array.from(new Set((items || []).map((i) => Number(i?.producto_id)).filter((x) => x > 0)));
  }

  // ── 1. Validar ANTES de guardar la venta (solo en línea) ──────────────

  /**
   * Lanza 400 con un mensaje claro si algo no cuadra. Una venta que llega de la cola
   * sin internet ya ocurrió en el mostrador: nunca se rechaza, solo se aplica.
   */
  async validarAntes(ctx: ContextoVenta, data: any, scope: any, esOffline: boolean): Promise<void> {
    if (esOffline) return;
    const items: any[] = data?.items || [];
    const ids = this.idsProductos(items);
    const configs = (ctx.servicios || ctx.kits) ? await this.configsServicio(this.dataSource, ids) : new Map();
    const comps = (ctx.servicios || ctx.kits) ? await this.componentesDe(this.dataSource, ids, scope.tenant_id) : new Map();
    const clienteId = Number(data?.cliente_id) || null;

    if (clienteId) {
      const [cli] = await this.dataSource.query(
        'SELECT id FROM clientes_servicio WHERE id = ? AND empresa_id = ?',
        [clienteId, scope.empresa_id],
      );
      if (!cli) throw new BadRequestException('El cliente elegido no es de esta empresa');
    }

    // Empleada que atendió
    if (ctx.servicios) {
      const empleados = Array.from(new Set(items.map((i) => Number(i?.empleado_id)).filter((x) => x > 0)));
      if (empleados.length) {
        const filas = await this.dataSource.query(
          `SELECT id FROM empleados WHERE empresa_id = ? AND activo = 1 AND id IN (${empleados.map(() => '?').join(',')})`,
          [scope.empresa_id, ...empleados],
        );
        if (filas.length !== empleados.length) {
          throw new BadRequestException('Una de las personas elegidas ya no está activa en Empleados; elígela de nuevo');
        }
      }
      for (const it of items) {
        const cfg = configs.get(Number(it?.producto_id));
        if (cfg?.es_servicio && cfg?.requiere_empleado && !(Number(it?.empleado_id) > 0)) {
          throw new BadRequestException(`Elige quién atendió "${it?.nombre || 'el servicio'}"`);
        }
      }
    }

    // Paquetes de sesiones
    if (ctx.sesiones) {
      for (const it of items) {
        const cfg = configs.get(Number(it?.producto_id));
        if (!it?.paquete_id && n(cfg?.sesiones) > 1 && !clienteId) {
          throw new BadRequestException(`"${it?.nombre}" es un paquete de sesiones: elige al cliente antes de cobrar`);
        }
        if (it?.paquete_id) {
          const [p] = await this.dataSource.query(
            'SELECT * FROM cliente_paquetes WHERE id = ? AND empresa_id = ?',
            [Number(it.paquete_id), scope.empresa_id],
          );
          if (!p) throw new BadRequestException('El paquete de sesiones no existe');
          if (p.estado !== 'activo') throw new BadRequestException(`El paquete de ${p.producto_nombre} ya no está activo`);
          if (p.vence_at && new Date(p.vence_at).getTime() < Date.now()) {
            throw new BadRequestException(`El paquete de ${p.producto_nombre} venció`);
          }
          if (n(p.sesiones_total) - n(p.sesiones_usadas) < n(it.cantidad || 1)) {
            throw new BadRequestException(`Al paquete de ${p.producto_nombre} ya no le quedan sesiones`);
          }
          if (clienteId && Number(p.cliente_id) !== clienteId) {
            throw new BadRequestException('Ese paquete es de otro cliente');
          }
        }
      }
    } else if (items.some((i) => i?.paquete_id)) {
      throw new BadRequestException('Los paquetes de sesiones no están activados para esta empresa');
    }

    // Stock de componentes (kits e insumos)
    if (ctx.kits || ctx.servicios) {
      // Llave "tienda:producto": un renglón apartado en otra tienda toma sus componentes de allá.
      const requerido = new Map<string, number>();
      for (const it of items) {
        const tiendaId = Number(it?.apartado_tienda_id) || scope.tienda_id;
        for (const c of this.componentesAplicables(ctx, Number(it?.producto_id), configs, comps)) {
          const k = `${tiendaId}:${c.producto_id}`;
          requerido.set(k, (requerido.get(k) || 0) + c.cantidad * n(it.cantidad || 1));
        }
      }
      for (const [k, cantidad] of requerido) {
        const [tienda_id, producto_id] = k.split(':').map(Number);
        const s = await stockDisponible(this.dataSource, {
          tenant_id: scope.tenant_id, tienda_id, producto_id,
          inventario_compartido: ctx.inventario_compartido,
        });
        if (s?.controla_stock && s.stock < cantidad) {
          throw new BadRequestException(
            `No alcanza "${s.nombre}" (componente): hay ${s.stock}, se necesitan ${r2(cantidad)}`,
          );
        }
      }
    }

    // Pago con saldo del cliente
    const montoSaldo = r2(n(data?.saldo_cliente?.monto));
    if (montoSaldo > 0) {
      if (!ctx.saldos) throw new BadRequestException('El pago con saldo no está activado para esta empresa');
      if (!clienteId) throw new BadRequestException('Elige al cliente para pagar con su saldo');
      const saldo = await this.saldoCliente(this.dataSource, clienteId, scope.empresa_id);
      if (saldo < montoSaldo) {
        throw new BadRequestException(`El saldo del cliente es $${saldo.toFixed(2)}; no alcanza para $${montoSaldo.toFixed(2)}`);
      }
      if (montoSaldo > r2(n(data?.total)) + 0.009) {
        throw new BadRequestException('El pago con saldo no puede ser mayor al total');
      }
    }
  }

  // ── 2. Aplicar DESPUÉS de guardar la venta ────────────────────────────

  /**
   * Nunca lanza: la venta ya quedó guardada. Cada parte se aplica por separado y, si
   * falla, solo se registra en el log (igual que el descuento normal de stock).
   */
  async aplicarDespues(ctx: ContextoVenta, saved: any, data: any, scope: any, folio: string): Promise<void> {
    const items: any[] = data?.items || [];
    const detalles: any[] = saved?.detalles || [];
    const ids = this.idsProductos(items);
    let configs = new Map<number, any>();
    let comps = new Map<number, any[]>();
    try {
      configs = await this.configsServicio(this.dataSource, ids);
      comps = await this.componentesDe(this.dataSource, ids, scope.tenant_id);
    } catch (e: any) {
      this.logger.error(`Venta ${folio}: no se pudo leer la configuración de servicios: ${e?.message}`);
    }
    const clienteId = Number(data?.cliente_id) || null;
    const usuario_id = scope.id || scope.sub || null;
    const usuario_nombre = scope.nombre || 'Sistema';
    const tocados = new Set<number>();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const productoId = Number(it?.producto_id);
      if (!productoId) continue;
      const det = detalles[i];
      const cantidad = n(it.cantidad || 1);
      const cfg = configs.get(productoId);
      const empleadoId = Number(it?.empleado_id) || null;

      try {
        await this.dataSource.transaction(async (m) => {
          let paqueteId: number | null = null;

          // Sesión de un paquete
          if (ctx.sesiones && it?.paquete_id) {
            const [p] = await m.query(
              'SELECT * FROM cliente_paquetes WHERE id = ? AND empresa_id = ? FOR UPDATE',
              [Number(it.paquete_id), scope.empresa_id],
            );
            if (p) {
              paqueteId = p.id;
              const usadas = n(p.sesiones_usadas) + cantidad;
              if (usadas > n(p.sesiones_total)) {
                this.logger.warn(`Venta ${folio}: el paquete ${p.id} ya no tenía sesiones (se registró igual)`);
              }
              await m.query(
                `UPDATE cliente_paquetes SET sesiones_usadas = ?, estado = ? WHERE id = ?`,
                [usadas, usadas >= n(p.sesiones_total) ? 'terminado' : 'activo', p.id],
              );
              await m.query(
                `INSERT INTO cliente_paquete_consumos (paquete_id, venta_id, tienda_id, sesiones, empleado_id, empleado_nombre, usuario_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [p.id, saved.id, scope.tienda_id, cantidad, empleadoId, it?.empleado_nombre || null, usuario_id],
              );
            }
          }

          // Paquete nuevo (servicio de varias sesiones vendido ahora)
          if (ctx.sesiones && !it?.paquete_id && n(cfg?.sesiones) > 1) {
            if (!clienteId) {
              this.logger.warn(`Venta ${folio}: paquete "${it?.nombre}" vendido sin cliente; no se creó el paquete`);
            } else {
              const total = n(cfg.sesiones) * cantidad;
              // Si alguien atendió hoy, la primera sesión ya se hizo.
              const usadasHoy = empleadoId ? Math.min(cantidad, total) : 0;
              const vence = n(cfg.vigencia_dias) > 0 ? new Date(Date.now() + n(cfg.vigencia_dias) * 86400000) : null;
              const importeTotal = det?.subtotal != null ? n(det.subtotal) : cantidad * n(it?.precio) - n(it?.descuento);
              const res = await m.query(
                `INSERT INTO cliente_paquetes
                  (tenant_id, empresa_id, tienda_id, cliente_id, producto_id, producto_nombre,
                   sesiones_total, sesiones_usadas, importe_total, venta_id, vence_at, estado)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, productoId,
                 String(it?.nombre || det?.producto_nombre || '').slice(0, 200),
                 total, usadasHoy, r2(importeTotal), saved.id, vence, usadasHoy >= total ? 'terminado' : 'activo'],
              );
              paqueteId = res?.insertId || null;
              if (paqueteId && usadasHoy > 0) {
                await m.query(
                  `INSERT INTO cliente_paquete_consumos (paquete_id, venta_id, tienda_id, sesiones, empleado_id, empleado_nombre, usuario_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?)`,
                  [paqueteId, saved.id, scope.tienda_id, usadasHoy, empleadoId, it?.empleado_nombre || null, usuario_id],
                );
              }
            }
          }

          // Quién atendió
          if (ctx.servicios && empleadoId) {
            let nombre = String(it?.empleado_nombre || '').trim();
            if (!nombre) {
              const [e] = await m.query('SELECT nombre, apellido FROM empleados WHERE id = ?', [empleadoId]);
              nombre = [e?.nombre, e?.apellido].filter(Boolean).join(' ') || `Empleado ${empleadoId}`;
            }
            const importe = det?.subtotal != null ? n(det.subtotal) : cantidad * n(it?.precio) - n(it?.descuento);
            await m.query(
              `INSERT INTO venta_detalle_atencion
                (tenant_id, empresa_id, tienda_id, venta_id, venta_detalle_id, producto_id, producto_nombre,
                 cantidad, importe, empleado_id, empleado_nombre, paquete_id, cliente_id, estado)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'activa')`,
              [scope.tenant_id, scope.empresa_id, scope.tienda_id, saved.id, det?.id ?? null, productoId,
               String(it?.nombre || det?.producto_nombre || '').slice(0, 200), cantidad, r2(importe),
               empleadoId, nombre.slice(0, 200), paqueteId, clienteId],
            );
          }

          // Componentes (kits e insumos)
          for (const c of this.componentesAplicables(ctx, productoId, configs, comps)) {
            await moverStock(m, {
              tenant_id: scope.tenant_id, empresa_id: scope.empresa_id,
              // Si el renglón se apartó en otra tienda, el componente sale de allá.
              tienda_id: Number(it?.apartado_tienda_id) || scope.tienda_id,
              producto_id: c.producto_id, cantidad: -(c.cantidad * cantidad),
              concepto: `Componente de ${it?.nombre || 'kit'} · Venta ${folio}`,
              usuario_id, usuario_nombre, inventario_compartido: ctx.inventario_compartido,
            });
            tocados.add(c.producto_id);
          }
        });
      } catch (e: any) {
        this.logger.error(`Venta ${folio}: error aplicando servicios/kits del producto ${productoId}: ${e?.message}`, e?.stack);
      }
      tocados.add(productoId);
    }

    // Pago con saldo del cliente
    const montoSaldo = r2(n(data?.saldo_cliente?.monto));
    if (ctx.saldos && montoSaldo > 0 && clienteId) {
      try {
        await this.dataSource.transaction(async (m) => {
          // Bloquea al cliente para que dos cobros simultáneos no gasten el mismo saldo.
          await m.query('SELECT id FROM clientes_servicio WHERE id = ? FOR UPDATE', [clienteId]);
          const saldo = await this.saldoCliente(m, clienteId, scope.empresa_id);
          if (saldo < montoSaldo) {
            this.logger.warn(`Venta ${folio}: saldo ${saldo} menor al pago con saldo ${montoSaldo} (se registró igual)`);
          }
          await m.query(
            `INSERT INTO cliente_saldo_movimientos
              (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
             VALUES (?, ?, ?, ?, 'cargo', ?, 'saldo', ?, ?, ?, ?, ?)`,
            [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, -montoSaldo, saved.id,
             saved.caja_id ?? null, usuario_id, String(usuario_nombre).slice(0, 100), `Pago de la venta ${folio}`],
          );
        });
      } catch (e: any) {
        this.logger.error(`Venta ${folio}: error registrando el pago con saldo: ${e?.message}`, e?.stack);
      }
    }

    if (ctx.woocommerce && tocados.size) {
      emitirCambioStock({ empresa_id: scope.empresa_id, tienda_id: scope.tienda_id, producto_ids: Array.from(tocados) });
    }
  }

  // ── 3. Al cancelar una venta ──────────────────────────────────────────

  /**
   * Revierte lo que agregaron los módulos: la atención deja de comisionar, la sesión
   * usada regresa al paquete, el paquete vendido se cancela y el saldo usado se
   * devuelve. Se ejecuta aunque la bandera ya esté apagada (si hay datos, se limpian).
   * Nunca lanza.
   */
  async alCancelar(venta: any, scope: any): Promise<void> {
    if (!venta?.id) return;
    try {
      await this.dataSource.transaction(async (m) => {
        await m.query(`UPDATE venta_detalle_atencion SET estado = 'cancelada' WHERE venta_id = ?`, [venta.id]);

        const consumos = await m.query(
          `SELECT * FROM cliente_paquete_consumos WHERE venta_id = ? AND estado = 'activo' FOR UPDATE`,
          [venta.id],
        );
        for (const c of consumos) {
          const [p] = await m.query('SELECT * FROM cliente_paquetes WHERE id = ? FOR UPDATE', [c.paquete_id]);
          await m.query(`UPDATE cliente_paquete_consumos SET estado = 'cancelado' WHERE id = ?`, [c.id]);
          if (p && Number(p.venta_id) !== Number(venta.id)) {
            const usadas = Math.max(0, n(p.sesiones_usadas) - n(c.sesiones || 1));
            await m.query(
              `UPDATE cliente_paquetes SET sesiones_usadas = ?, estado = IF(estado = 'cancelado', 'cancelado', 'activo') WHERE id = ?`,
              [usadas, p.id],
            );
          }
        }
        await m.query(`UPDATE cliente_paquetes SET estado = 'cancelado' WHERE venta_id = ?`, [venta.id]);

        const [cargo] = await m.query(
          `SELECT COALESCE(SUM(monto), 0) AS total, MAX(cliente_id) AS cliente_id
             FROM cliente_saldo_movimientos WHERE venta_id = ? AND tipo IN ('cargo', 'devolucion')`,
          [venta.id],
        );
        const pendiente = r2(-n(cargo?.total));
        if (pendiente > 0 && cargo?.cliente_id) {
          await m.query(
            `INSERT INTO cliente_saldo_movimientos
              (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
             VALUES (?, ?, ?, ?, 'devolucion', ?, 'saldo', ?, ?, ?, ?, ?)`,
            [venta.tenant_id, venta.empresa_id, venta.tienda_id, cargo.cliente_id, pendiente, venta.id,
             venta.caja_id ?? null, scope?.id || scope?.sub || null, String(scope?.nombre || 'Sistema').slice(0, 100),
             `Venta ${venta.folio} cancelada`],
          );
        }
      });
    } catch (e: any) {
      this.logger.error(`Cancelación de venta ${venta.id}: error revirtiendo servicios/saldos: ${e?.message}`, e?.stack);
    }
  }
}
