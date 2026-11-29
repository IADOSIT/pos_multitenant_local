import { Injectable, BadRequestException, InternalServerErrorException, Logger, HttpException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, Between, DataSource } from 'typeorm';
import { Venta, VentaDetalle, VentaPago, VentaEstado } from './venta.entity';
import { Auditoria } from './auditoria.entity';
import { Caja, CajaEstado } from '../caja/caja.entity';
import { EmpresasService } from '../empresas/empresas.service';
import { ApartadosService } from '../apartados/apartados.service';
import { VentaExtensionesService, ContextoVenta } from '../servicios/venta-extensiones.service';
import { v4 as uuid } from 'uuid';

@Injectable()
export class VentasService {
  private logger = new Logger('VentasService');

  constructor(
    @InjectRepository(Venta) private ventasRepo: Repository<Venta>,
    @InjectRepository(Auditoria) private auditoriaRepo: Repository<Auditoria>,
    @InjectRepository(Caja) private cajaRepo: Repository<Caja>,
    @InjectDataSource() private dataSource: DataSource,
    private empresasService: EmpresasService,
    private apartadosService: ApartadosService,
    private ventaExt: VentaExtensionesService,
  ) {}

  // Igual que en pedidos: el folio no cambia, solo se expone tambien el consecutivo
  // crudo para poder mostrarlo corto y comparable en pantalla.
  private async generateFolio(tienda_id: number): Promise<{ folio: string; numero: number }> {
    return this.dataSource.transaction(async (manager) => {
      const [tienda] = await manager.query(
        'SELECT folio_venta_counter, nombre FROM tiendas WHERE id = ? FOR UPDATE',
        [tienda_id],
      );
      const newCounter = (tienda?.folio_venta_counter || 0) + 1;
      await manager.query(
        'UPDATE tiendas SET folio_venta_counter = ? WHERE id = ?',
        [newCounter, tienda_id],
      );
      const initial = (tienda?.nombre || 'X')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z]/g, '')
        .charAt(0).toUpperCase() || 'X';
      return { folio: `I${initial}${String(newCounter).padStart(8, '0')}`, numero: newCounter };
    });
  }

  /**
   * Caja a la que se engancha la venta.
   *
   * En una venta normal tiene que estar abierta. Una venta que llega de la cola
   * offline ya ocurrio fisicamente (el dinero esta en el cajon), asi que nunca se
   * rechaza: se busca la caja abierta de la tienda y, si el turno ya se cerro, se
   * registra con la caja que traia sin tocar totales de un corte ya cuadrado.
   */
  private async resolverCaja(caja_id: number, scope: any, offline: boolean): Promise<Caja | null> {
    const abierta = caja_id
      ? await this.cajaRepo.findOne({ where: { id: caja_id, estado: CajaEstado.ABIERTA } })
      : null;
    if (abierta || !offline) return abierta;
    return this.cajaRepo.findOne({
      where: { tienda_id: scope.tienda_id, estado: CajaEstado.ABIERTA },
      order: { id: 'DESC' },
    });
  }

  async crear(data: any, scope: any, opciones: { offline?: boolean; canalExterno?: boolean } = {}) {
    const esOffline = !!opciones.offline;
    // Pedido de una tienda en línea (WooCommerce): ya se cobró allá, así que no entra a
    // ninguna caja (caja_id 0, fuera de todo corte) y, como ya ocurrió, no se rechaza por stock.
    const externo = !!opciones.canalExterno;
    const caja = externo ? null : await this.resolverCaja(data.caja_id, scope, esOffline);
    if (!caja && !esOffline && !externo) throw new BadRequestException('La caja no está abierta');
    const yaOcurrio = esOffline || externo;

    // Con "inventario compartido" activo, el stock que manda es el de ESTA tienda
    // (producto_tienda.stock) en vez del acumulado de la empresa (productos.stock_actual).
    const { inventario_compartido } = await this.empresasService.getConfigEspecial(scope.empresa_id);

    // Validate stock before committing the sale.
    // La venta offline ya salio de la tienda: validar stock aqui solo lograria
    // rechazarla para siempre, asi que se acepta (el stock puede quedar en negativo
    // y eso es justamente lo que hay que ver en inventario).
    for (const item of yaOcurrio ? [] : data.items || []) {
      if (!item.producto_id || !item.cantidad) continue;
      if (inventario_compartido) {
        // apartado_tienda_id: el cashier eligio surtir este renglon desde otra tienda de la
        // empresa (stock local insuficiente) — validar stock ALLA, no aqui.
        const tiendaAValidar = item.apartado_tienda_id || scope.tienda_id;
        const [prod] = await this.dataSource.query(
          `SELECT p.controla_stock, p.nombre, COALESCE(pt.stock, 0) AS stock_actual
             FROM productos p
             LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
            WHERE p.id = ? AND p.tenant_id = ?`,
          [tiendaAValidar, item.producto_id, scope.tenant_id],
        );
        if (prod?.controla_stock && Number(prod.stock_actual) < Number(item.cantidad)) {
          throw new BadRequestException(
            item.apartado_tienda_id
              ? `Stock insuficiente en la tienda seleccionada para apartar "${prod.nombre}": disponible ${Number(prod.stock_actual)}, solicitado ${item.cantidad}`
              : `Stock insuficiente en esta tienda para "${prod.nombre}": disponible ${Number(prod.stock_actual)}, solicitado ${item.cantidad}`,
          );
        }
      } else {
        const [prod] = await this.dataSource.query(
          'SELECT controla_stock, stock_actual, nombre FROM productos WHERE id = ? AND tenant_id = ?',
          [item.producto_id, scope.tenant_id],
        );
        if (prod?.controla_stock && Number(prod.stock_actual) < Number(item.cantidad)) {
          throw new BadRequestException(
            `Stock insuficiente para "${prod.nombre}": disponible ${Number(prod.stock_actual)}, solicitado ${item.cantidad}`,
          );
        }
      }
    }

    // Funciones opcionales de la empresa (servicios, kits, sesiones, saldos). Sin ninguna
    // encendida, `ext` es null y la venta sigue exactamente igual que siempre.
    let ext: ContextoVenta | null = null;
    try {
      ext = await this.ventaExt.contexto(scope);
    } catch (e: any) {
      this.logger.error(`No se pudieron leer las funciones opcionales: ${e?.message}`);
    }
    if (ext) {
      try {
        await this.ventaExt.validarAntes(ext, data, scope, yaOcurrio);
      } catch (e: any) {
        if (e instanceof HttpException) throw e;
        this.logger.error(`Validación de servicios/kits: ${e?.message}`, e?.stack);
      }
    }

    const { folio, numero: numero_orden } = await this.generateFolio(scope.tienda_id);

    const venta = this.ventasRepo.create({
      tenant_id: scope.tenant_id,
      empresa_id: scope.empresa_id,
      tienda_id: scope.tienda_id,
      caja_id: externo ? 0 : caja?.id ?? data.caja_id ?? null,
      usuario_id: scope.id || scope.sub,
      folio,
      numero_orden,
      folio_offline: data.folio_offline || null,
      subtotal: data.subtotal,
      descuento: data.descuento || 0,
      impuestos: data.impuestos || 0,
      total: data.total,
      metodo_pago: data.metodo_pago,
      pago_efectivo: data.pago_efectivo,
      pago_tarjeta: data.pago_tarjeta,
      pago_transferencia: data.pago_transferencia,
      cambio: data.cambio || 0,
      propina: data.propina || 0,
      notas: data.notas,
      cliente_nombre: data.cliente_nombre,
      cliente_telefono: data.cliente_telefono,
      cliente_direccion: data.cliente_direccion,
      tipo_servicio: data.tipo_servicio || 'en_sitio',
      sincronizado: !data.folio_offline,
      detalles: data.items.map((item: any) => ({
        producto_id: item.producto_id,
        producto_nombre: item.nombre,
        producto_sku: item.sku,
        cantidad: item.cantidad,
        precio_unitario: item.precio,
        descuento: item.descuento || 0,
        impuesto: item.impuesto || 0,
        subtotal: item.cantidad * item.precio - (item.descuento || 0),
        modificadores: item.modificadores,
        notas: item.notas,
      })),
      pagos: data.pagos || [],
    });

    const saved = await this.ventasRepo.save(venta);

    // Actualizar totales de caja (si el turno ya se cerro no se toca: su corte ya cuadro)
    if (caja) {
      caja.total_ventas = Number(caja.total_ventas) + Number(data.total);
      await this.cajaRepo.save(caja);
    }

    // Descontar stock para productos que controlan inventario
    let apartadoIndex = 0;
    for (const item of data.items || []) {
      if (!item.producto_id || !item.cantidad) continue;
      try {
        await this.dataSource.transaction(async (manager) => {
          const [prod] = await manager.query(
            'SELECT id, controla_stock, stock_actual, nombre, sku FROM productos WHERE id = ? AND tenant_id = ? FOR UPDATE',
            [item.producto_id, scope.tenant_id],
          );
          if (!prod?.controla_stock) return;
          let stockAnterior: number;
          let stockNuevo: number;
          if (inventario_compartido) {
            // Si el renglon se aparto en otra tienda, el stock que se descuenta es el de ALLA
            // (donde fisicamente esta el producto), no el de la tienda donde se cobro.
            const tiendaStock = item.apartado_tienda_id || scope.tienda_id;
            const [pt] = await manager.query(
              'SELECT id, stock FROM producto_tienda WHERE producto_id = ? AND tienda_id = ? FOR UPDATE',
              [prod.id, tiendaStock],
            );
            stockAnterior = Number(pt?.stock || 0);
            stockNuevo = stockAnterior - Number(item.cantidad);
            if (pt) {
              await manager.query('UPDATE producto_tienda SET stock = ? WHERE id = ?', [stockNuevo, pt.id]);
            } else {
              await manager.query(
                'INSERT INTO producto_tienda (tenant_id, tienda_id, producto_id, stock, disponible) VALUES (?, ?, ?, ?, 1)',
                [scope.tenant_id, tiendaStock, prod.id, stockNuevo],
              );
            }
            await manager.query(
              `INSERT INTO movimientos_inventario
                (tenant_id, empresa_id, tienda_id, producto_id, producto_nombre, producto_sku,
                 tipo, cantidad, stock_anterior, stock_nuevo, concepto, usuario_id, usuario_nombre)
               VALUES (?, ?, ?, ?, ?, ?, 'salida', ?, ?, ?, ?, ?, ?)`,
              [
                scope.tenant_id, scope.empresa_id, tiendaStock,
                prod.id, prod.nombre, prod.sku,
                Number(item.cantidad), stockAnterior, stockNuevo,
                item.apartado_tienda_id ? `Apartado de venta ${folio}` : `Venta ${folio}`,
                scope.id || scope.sub,
                scope.nombre || 'Sistema',
              ],
            );
            if (item.apartado_tienda_id) {
              apartadoIndex++;
              const folioApartado = apartadoIndex === 1 ? folio : `${folio}-${apartadoIndex}`;
              await this.apartadosService.crearDentroDeTransaccion(manager, {
                tenant_id: scope.tenant_id,
                empresa_id: scope.empresa_id,
                tienda_origen_id: scope.tienda_id,
                tienda_destino_id: item.apartado_tienda_id,
                venta_id: saved.id,
                folio: folioApartado,
                producto_id: prod.id,
                producto_nombre: prod.nombre,
                cantidad: Number(item.cantidad),
                cliente_nombre: data.cliente_nombre,
                cliente_telefono: data.cliente_telefono,
                usuario_creo_id: scope.id || scope.sub,
                usuario_creo_nombre: scope.nombre || 'Sistema',
              });
            }
            return;
          }
          stockAnterior = Number(prod.stock_actual || 0);
          stockNuevo = stockAnterior - Number(item.cantidad);
          await manager.query(
            'UPDATE productos SET stock_actual = ? WHERE id = ?',
            [stockNuevo, prod.id],
          );
          await manager.query(
            `INSERT INTO movimientos_inventario
              (tenant_id, empresa_id, tienda_id, producto_id, producto_nombre, producto_sku,
               tipo, cantidad, stock_anterior, stock_nuevo, concepto, usuario_id, usuario_nombre)
             VALUES (?, ?, ?, ?, ?, ?, 'salida', ?, ?, ?, ?, ?, ?)`,
            [
              scope.tenant_id, scope.empresa_id, scope.tienda_id,
              prod.id, prod.nombre, prod.sku,
              Number(item.cantidad), stockAnterior, stockNuevo,
              `Venta ${folio}`,
              scope.id || scope.sub,
              scope.nombre || 'Sistema',
            ],
          );
        });
      } catch (e: any) {
        // No abortar la venta por error de inventario — solo loguear
        this.logger.error(`Error descontando stock producto ${item.producto_id}: ${e?.message}`, e?.stack);
      }
    }

    // Empleada que atendió, componentes de kits, sesiones y pago con saldo (nunca truena).
    if (ext) {
      try {
        await this.ventaExt.aplicarDespues(ext, saved, data, scope, folio);
      } catch (e: any) {
        this.logger.error(`Venta ${folio}: error en funciones opcionales: ${e?.message}`, e?.stack);
      }
    }

    // WhatsApp stock-low alerts via Fonnte. Sin esperarla: la venta ya quedo
    // guardada, y sin internet (o con un modem sin salida) el cobro se quedaba
    // colgado hasta que la llamada a Fonnte se rindiera.
    this.sendStockAlerts(scope, folio).catch((e: any) => {
      this.logger.warn(`WhatsApp alert error: ${e?.message}`);
    });

    // Auditoría
    await this.auditoriaRepo.save(this.auditoriaRepo.create({
      tenant_id: scope.tenant_id,
      empresa_id: scope.empresa_id,
      tienda_id: scope.tienda_id,
      usuario_id: scope.id || scope.sub,
      usuario_nombre: scope.nombre,
      accion: 'crear',
      entidad: 'venta',
      entidad_id: saved.id,
      datos_nuevos: { folio, total: data.total, items: data.items.length },
    }));

    return saved;
  }

  async cancelar(id: number, motivo: string, scope: any) {
    const venta = await this.ventasRepo.findOne({ where: { id }, relations: ['detalles'] });
    if (!venta) throw new BadRequestException('Venta no encontrada');
    if (venta.estado === VentaEstado.CANCELADA) throw new BadRequestException('Ya está cancelada');

    venta.estado = VentaEstado.CANCELADA;
    venta.notas = `${venta.notas || ''} | CANCELADA: ${motivo}`;
    const saved = await this.ventasRepo.save(venta);

    // Regresa sesiones y saldo usados y quita la atención de comisiones (nunca truena).
    await this.ventaExt.alCancelar(venta, scope);

    await this.auditoriaRepo.save(this.auditoriaRepo.create({
      tenant_id: scope.tenant_id,
      empresa_id: scope.empresa_id,
      tienda_id: scope.tienda_id,
      usuario_id: scope.id || scope.sub,
      usuario_nombre: scope.nombre,
      accion: 'cancelar',
      entidad: 'venta',
      entidad_id: id,
      datos_anteriores: { estado: VentaEstado.COMPLETADA },
      datos_nuevos: { estado: VentaEstado.CANCELADA, motivo },
    }));

    return saved;
  }

  findAll(scope: any, fecha_inicio?: string, fecha_fin?: string) {
    const where: any = {
      tenant_id: scope.tenant_id,
      empresa_id: scope.empresa_id,
      tienda_id: scope.tienda_id,
    };
    if (fecha_inicio && fecha_fin) {
      where.created_at = Between(new Date(fecha_inicio), new Date(fecha_fin));
    }
    return this.ventasRepo.find({ where, relations: ['detalles'], order: { created_at: 'DESC' }, take: 100 });
  }

  findOne(id: number) {
    return this.ventasRepo.findOne({ where: { id }, relations: ['detalles', 'pagos'] });
  }

  async buscar(scope: any, q: string) {
    try {
      if (!q || q.trim().length < 1) {
        // Sin query: devuelve las últimas 30 ventas completadas del día
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        return await this.dataSource.query(
          `SELECT v.id, v.folio, v.total, v.estado, v.created_at,
                  u.nombre AS usuario_nombre, v.cliente_nombre, v.metodo_pago
           FROM ventas v
           LEFT JOIN users u ON u.id = v.usuario_id
           WHERE v.tenant_id=? AND v.tienda_id=? AND v.estado='completada'
             AND v.created_at >= ?
           ORDER BY v.created_at DESC LIMIT 30`,
          [scope.tenant_id ?? null, scope.tienda_id ?? null, hoy],
        );
      }
      const term = q.trim();
      const likeQ = `%${term}%`;
      const numQ = parseFloat(term) || null;
      return await this.dataSource.query(
        `SELECT v.id, v.folio, v.total, v.estado, v.created_at,
                u.nombre AS usuario_nombre, v.cliente_nombre, v.metodo_pago
         FROM ventas v
         LEFT JOIN users u ON u.id = v.usuario_id
         WHERE v.tenant_id=? AND v.tienda_id=? AND v.estado='completada'
           AND (v.folio LIKE ? OR v.cliente_nombre LIKE ? ${numQ ? 'OR v.total = ?' : ''})
         ORDER BY v.created_at DESC LIMIT 20`,
        numQ
          ? [scope.tenant_id ?? null, scope.tienda_id ?? null, likeQ, likeQ, numQ]
          : [scope.tenant_id ?? null, scope.tienda_id ?? null, likeQ, likeQ],
      );
    } catch (e: any) {
      this.logger.error(`Error en buscar ventas (q="${q}"): ${e?.message}`, e?.stack);
      throw new InternalServerErrorException(`Error buscando ventas: ${e?.message}`);
    }
  }

  async getClientes(scope: any, q?: string) {
    const likeV = q && q.length >= 2 ? 'AND v.cliente_telefono LIKE ?' : '';
    const likeP = q && q.length >= 2 ? 'AND p.cliente_telefono LIKE ?' : '';
    const qParams: any[] = [scope.tenant_id, scope.empresa_id];
    if (q && q.length >= 2) qParams.push(`${q}%`);
    qParams.push(scope.tenant_id, scope.empresa_id);
    if (q && q.length >= 2) qParams.push(`${q}%`);

    const rows = await this.dataSource.query(
      `SELECT
         telefono,
         MAX(nombre)            AS nombre,
         MAX(direccion)         AS direccion,
         COUNT(*)               AS total_compras,
         SUM(total)             AS total_gastado,
         MAX(ultima_visita)     AS ultima_visita,
         MIN(primera_visita)    AS primera_visita
       FROM (
         SELECT v.cliente_telefono AS telefono, v.cliente_nombre AS nombre,
                v.cliente_direccion AS direccion, v.total,
                v.created_at AS ultima_visita, v.created_at AS primera_visita
         FROM ventas v
         WHERE v.tenant_id = ? AND v.empresa_id = ?
           AND v.cliente_telefono IS NOT NULL AND v.cliente_telefono != ''
           ${likeV}
         UNION ALL
         SELECT p.cliente_telefono, p.cliente_nombre, p.cliente_direccion, p.total,
                p.created_at, p.created_at
         FROM pedidos p
         WHERE p.tenant_id = ? AND p.empresa_id = ?
           AND p.cliente_telefono IS NOT NULL AND p.cliente_telefono != ''
           ${likeP}
       ) t
       GROUP BY telefono
       ORDER BY total_gastado DESC
       LIMIT 500`,
      qParams,
    );
    return rows.map((r: any) => ({
      telefono: r.telefono,
      nombre: r.nombre,
      direccion: r.direccion,
      total_compras: Number(r.total_compras),
      total_gastado: Number(r.total_gastado),
      ultima_visita: r.ultima_visita,
      primera_visita: r.primera_visita,
    }));
  }

  private async sendStockAlerts(scope: any, folio: string) {
    // Load tienda config_pos for WhatsApp settings
    const [tienda] = await this.dataSource.query(
      'SELECT config_pos FROM tiendas WHERE id = ?',
      [scope.tienda_id],
    );
    const cp = tienda?.config_pos || {};
    if (!cp.whatsapp_enabled || !cp.whatsapp_phone || !cp.whatsapp_token) return;

    // Find products that just dropped below minimum
    const lowStock = await this.dataSource.query(
      `SELECT nombre, stock_actual, stock_minimo, unidad
       FROM productos
       WHERE tenant_id = ? AND empresa_id = ? AND activo = 1
         AND controla_stock = 1 AND stock_minimo > 0
         AND stock_actual <= stock_minimo
       ORDER BY stock_actual ASC
       LIMIT 10`,
      [scope.tenant_id, scope.empresa_id],
    );
    if (!lowStock.length) return;

    const lineas = lowStock.map((p: any) =>
      `• ${p.nombre}: ${Number(p.stock_actual)} ${p.unidad || 'pza'} (min ${Number(p.stock_minimo)})`,
    ).join('\n');
    const mensaje = `⚠️ STOCK BAJO — Venta ${folio}\n${lineas}`;
    await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        'Authorization': cp.whatsapp_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: cp.whatsapp_phone,
        message: mensaje,
      }),
      signal: AbortSignal.timeout(10000),
    });
  }

  // Sync offline sales
  /**
   * Sube la cola de ventas que el POS cobro sin internet.
   *
   * Idempotente por `folio_offline`: reintentar el mismo lote nunca duplica. Una
   * venta que truene no arrastra al resto del lote — se devuelve su error para que
   * el navegador la deje pendiente y la muestre en pantalla.
   */
  async syncOffline(ventas: any[], scope: any) {
    const results: any[] = [];
    for (const v of ventas || []) {
      try {
        // La venta se registra con el scope de quien esta logueado al subirla, no con el
        // de quien la cobro. Si la cola la drena otro usuario (el superadmin sin tienda, un
        // demo de otra tienda) quedaria en la tienda equivocada: mejor dejarla pendiente en
        // el navegador hasta que entre alguien de su tienda. Mariscos perdio asi 110 ventas
        // de vista al pasar a la v2.4.7.
        const tiendaVenta = await this.tiendaDeVentaOffline(v);
        if (!scope.tienda_id || (tiendaVenta && Number(tiendaVenta) !== Number(scope.tienda_id))) {
          results.push({
            folio_offline: v?.folio_offline,
            status: 'error',
            message: scope.tienda_id
              ? 'Esta venta se cobro en otra tienda: entra con un usuario de esa tienda para subirla'
              : 'Elige la tienda (arriba, en "Elegir tienda...") para subir las ventas sin internet',
          });
          continue;
        }
        // Acotado al tenant: el folio offline lo genera el navegador, no la base.
        const existing = await this.ventasRepo.findOne({
          where: { folio_offline: v.folio_offline, tenant_id: scope.tenant_id },
        });
        if (existing) {
          results.push({ folio_offline: v.folio_offline, status: 'already_synced', id: existing.id, folio: existing.folio });
          continue;
        }
        const saved = await this.crear(v, scope, { offline: true });
        results.push({ folio_offline: v.folio_offline, status: 'synced', id: saved.id, folio: saved.folio });
      } catch (e: any) {
        this.logger.error(`Error sincronizando venta offline ${v?.folio_offline}: ${e?.message}`, e?.stack);
        results.push({ folio_offline: v?.folio_offline, status: 'error', message: e?.message || 'Error al sincronizar' });
      }
    }
    return results;
  }

  // Tienda donde se cobro: la anota el navegador desde la v2.4.8; las que ya estaban en
  // cola la heredan de la caja con la que se cobraron. Sin ninguna de las dos, null.
  private async tiendaDeVentaOffline(v: any): Promise<number | null> {
    if (v?.tienda_id) return Number(v.tienda_id);
    if (!v?.caja_id) return null;
    const caja = await this.cajaRepo.findOne({ where: { id: v.caja_id } });
    return caja?.tienda_id ?? null;
  }
}
