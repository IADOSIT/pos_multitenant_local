import { DataSource } from 'typeorm';

// Consultas del asistente: SOLO LECTURA y siempre dentro del alcance del usuario
// (tenant + empresa, y tienda cuando la tiene). Todo con parametros, nada armado con texto
// del modelo. Las fechas se interpretan en hora del centro de Mexico (UTC-6 todo el año).

export interface AlcanceAsistente {
  tenant_id: number;
  empresa_id: number;
  tienda_id: number | null;
  rol: string;
}

const TZ = 'America/Mexico_City';
const MAX_DIAS = 366;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function hoyCdmx(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function ahoraCdmxTexto(): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TZ, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date());
}

// Minutos que hay que restar a created_at (guardado en la hora del proceso) para leerlo en
// hora CDMX. VPS en UTC → 360; equipo local ya en CDMX → 0.
function desfaseMin(): number {
  return -new Date().getTimezoneOffset() + 360;
}

function rango(desde?: string, hasta?: string, maxDias = MAX_DIAS) {
  const hoy = hoyCdmx();
  const d = desde && RE_FECHA.test(desde) ? desde : hoy;
  const h = hasta && RE_FECHA.test(hasta) ? hasta : d;
  const ini = new Date(`${d}T00:00:00-06:00`);
  const fin = new Date(`${h}T23:59:59.999-06:00`);
  if (isNaN(ini.getTime()) || isNaN(fin.getTime())) throw new Error('Fecha inválida; usa AAAA-MM-DD.');
  if (fin < ini) throw new Error('La fecha final es anterior a la inicial.');
  const dias = Math.round((fin.getTime() - ini.getTime()) / 86400000);
  if (dias > maxDias) throw new Error(`El rango máximo para esta consulta es de ${maxDias} días.`);
  return { ini, fin, desde: d, hasta: h };
}

function entero(v: any, def: number, min: number, max: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

const num = (v: any) => Math.round(Number(v || 0) * 100) / 100;

function filtro(a: AlcanceAsistente, alias: string) {
  let sql = `${alias}.tenant_id = ? AND ${alias}.empresa_id = ?`;
  const params: any[] = [a.tenant_id, a.empresa_id];
  if (a.tienda_id) { sql += ` AND ${alias}.tienda_id = ?`; params.push(a.tienda_id); }
  return { sql, params };
}

const PROP_DESDE = { type: 'string', description: 'Fecha inicial AAAA-MM-DD (hora del centro de México). Si se omite, hoy.' };
const PROP_HASTA = { type: 'string', description: 'Fecha final AAAA-MM-DD, inclusive. Si se omite, igual a desde.' };

// Definiciones para la API (estables: no cambian entre peticiones).
export const HERRAMIENTAS: any[] = [
  {
    name: 'resumen_ventas',
    description: 'Total vendido, número de tickets, ticket promedio, descuentos, propinas, desglose por forma de pago y ventas canceladas en un periodo. Úsala para "¿cuánto vendí hoy/ayer/esta semana/este mes?" y para comparar periodos (llámala una vez por periodo).',
    input_schema: { type: 'object', properties: { desde: PROP_DESDE, hasta: PROP_HASTA } },
  },
  {
    name: 'productos_mas_vendidos',
    description: 'Ranking de productos vendidos en un periodo, por importe o por cantidad. Con orden "menos" devuelve los que menos se vendieron (entre los que tuvieron alguna venta).',
    input_schema: {
      type: 'object',
      properties: {
        desde: PROP_DESDE, hasta: PROP_HASTA,
        limite: { type: 'integer', description: 'Cuántos productos (1-30). Por omisión 10.' },
        ordenar_por: { type: 'string', enum: ['importe', 'cantidad'] },
        orden: { type: 'string', enum: ['mas', 'menos'] },
      },
    },
  },
  {
    name: 'ventas_por_categoria',
    description: 'Importe y cantidad vendidos por categoría de producto en un periodo.',
    input_schema: { type: 'object', properties: { desde: PROP_DESDE, hasta: PROP_HASTA } },
  },
  {
    name: 'ventas_por_dia',
    description: 'Total y tickets de cada día en un periodo (máximo 92 días). Sirve para tendencias, mejor/peor día y comparar días de la semana.',
    input_schema: { type: 'object', properties: { desde: PROP_DESDE, hasta: PROP_HASTA } },
  },
  {
    name: 'ventas_por_hora',
    description: 'Total y tickets por hora del día (0-23, hora del centro de México) en un periodo. Sirve para horas pico y horas flojas.',
    input_schema: { type: 'object', properties: { desde: PROP_DESDE, hasta: PROP_HASTA } },
  },
  {
    name: 'ventas_por_usuario',
    description: 'Total vendido y tickets por cajero/usuario que cobró, en un periodo.',
    input_schema: { type: 'object', properties: { desde: PROP_DESDE, hasta: PROP_HASTA } },
  },
  {
    name: 'ultimas_ventas',
    description: 'Las ventas más recientes: folio, fecha y hora, total, forma de pago, estado y quién cobró.',
    input_schema: {
      type: 'object',
      properties: {
        limite: { type: 'integer', description: 'Cuántas (1-30). Por omisión 10.' },
        estado: { type: 'string', enum: ['completada', 'cancelada', 'todas'] },
      },
    },
  },
  {
    name: 'buscar_producto',
    description: 'Busca productos por nombre, SKU o código de barras y devuelve precio, existencia, unidad, categoría y si está activo/disponible.',
    input_schema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'Parte del nombre, SKU o código de barras.' } },
      required: ['texto'],
    },
  },
  {
    name: 'inventario_bajo',
    description: 'Productos que controlan existencia y están en o por debajo de su mínimo (o agotados).',
    input_schema: {
      type: 'object',
      properties: { limite: { type: 'integer', description: 'Cuántos listar (1-50). Por omisión 20.' } },
    },
  },
  {
    name: 'estado_caja',
    description: 'Cajas abiertas ahora en la tienda (quién la abrió, fondo, ventas por forma de pago, entradas, salidas y efectivo esperado) y el último corte cerrado con su diferencia.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'pedidos_en_curso',
    description: 'Pedidos y cuentas que siguen abiertos (recibidos, en elaboración o listos para entregar), con mesa, antigüedad y total.',
    input_schema: { type: 'object', properties: {} },
  },
];

// Nombre legible para mostrar qué se consultó.
export const NOMBRE_CONSULTA: Record<string, string> = {
  resumen_ventas: 'Resumen de ventas',
  productos_mas_vendidos: 'Productos más vendidos',
  ventas_por_categoria: 'Ventas por categoría',
  ventas_por_dia: 'Ventas por día',
  ventas_por_hora: 'Ventas por hora',
  ventas_por_usuario: 'Ventas por usuario',
  ultimas_ventas: 'Últimas ventas',
  buscar_producto: 'Productos',
  inventario_bajo: 'Inventario bajo',
  estado_caja: 'Caja',
  pedidos_en_curso: 'Pedidos en curso',
};

export class HerramientasAsistente {
  constructor(private ds: DataSource) {}

  // Misma regla que ventas: la existencia por tienda (producto_tienda) solo manda cuando la
  // empresa tiene "inventario compartido"; si no, la existencia es productos.stock_actual.
  private async existenciaPorTienda(a: AlcanceAsistente): Promise<boolean> {
    if (!a.tienda_id) return false;
    const [emp] = await this.ds.query('SELECT config_especial FROM empresas WHERE id = ?', [a.empresa_id]);
    let cfg: any = emp?.config_especial;
    if (typeof cfg === 'string') {
      try { cfg = JSON.parse(cfg); } catch { cfg = null; }
    }
    return cfg?.inventario_compartido === true;
  }

  async ejecutar(nombre: string, entrada: any, a: AlcanceAsistente): Promise<any> {
    const e = entrada && typeof entrada === 'object' ? entrada : {};
    switch (nombre) {
      case 'resumen_ventas': return this.resumenVentas(e, a);
      case 'productos_mas_vendidos': return this.productosMasVendidos(e, a);
      case 'ventas_por_categoria': return this.ventasPorCategoria(e, a);
      case 'ventas_por_dia': return this.ventasPorDia(e, a);
      case 'ventas_por_hora': return this.ventasPorHora(e, a);
      case 'ventas_por_usuario': return this.ventasPorUsuario(e, a);
      case 'ultimas_ventas': return this.ultimasVentas(e, a);
      case 'buscar_producto': return this.buscarProducto(e, a);
      case 'inventario_bajo': return this.inventarioBajo(e, a);
      case 'estado_caja': return this.estadoCaja(a);
      case 'pedidos_en_curso': return this.pedidosEnCurso(a);
      default: throw new Error(`Consulta desconocida: ${nombre}`);
    }
  }

  private async resumenVentas(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta);
    const f = filtro(a, 'v');
    const [tot] = await this.ds.query(
      `SELECT COUNT(*) tickets, COALESCE(SUM(v.total),0) total, COALESCE(SUM(v.descuento),0) descuentos,
              COALESCE(SUM(v.propina),0) propinas,
              COALESCE(SUM(CASE WHEN v.tipo_servicio = 'para_llevar' THEN v.total ELSE 0 END),0) para_llevar
         FROM ventas v
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?`,
      [...f.params, r.ini, r.fin],
    );
    const metodos = await this.ds.query(
      `SELECT v.metodo_pago metodo, COUNT(*) tickets, COALESCE(SUM(v.total),0) total
         FROM ventas v
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY v.metodo_pago ORDER BY total DESC`,
      [...f.params, r.ini, r.fin],
    );
    const [canc] = await this.ds.query(
      `SELECT COUNT(*) tickets, COALESCE(SUM(v.total),0) total
         FROM ventas v
        WHERE ${f.sql} AND v.estado = 'cancelada' AND v.created_at BETWEEN ? AND ?`,
      [...f.params, r.ini, r.fin],
    );
    const tickets = Number(tot.tickets);
    const total = num(tot.total);
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      total_vendido: total,
      tickets,
      ticket_promedio: tickets ? num(total / tickets) : 0,
      descuentos: num(tot.descuentos),
      propinas: num(tot.propinas),
      para_llevar: num(tot.para_llevar),
      por_forma_de_pago: metodos.map((m: any) => ({ forma: m.metodo, tickets: Number(m.tickets), total: num(m.total) })),
      canceladas: { tickets: Number(canc.tickets), total: num(canc.total) },
    };
  }

  private async productosMasVendidos(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta);
    const f = filtro(a, 'v');
    const limite = entero(e.limite, 10, 1, 30);
    const col = e.ordenar_por === 'cantidad' ? 'cantidad' : 'importe';
    const dir = e.orden === 'menos' ? 'ASC' : 'DESC';
    const filas = await this.ds.query(
      `SELECT MAX(d.producto_nombre) nombre, SUM(d.cantidad) cantidad, SUM(d.subtotal) importe
         FROM venta_detalles d
         JOIN ventas v ON v.id = d.venta_id
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY d.producto_id
        ORDER BY ${col} ${dir}
        LIMIT ?`,
      [...f.params, r.ini, r.fin, limite],
    );
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      ordenado_por: col,
      productos: filas.map((p: any) => ({ nombre: p.nombre, cantidad: num(p.cantidad), importe: num(p.importe) })),
    };
  }

  private async ventasPorCategoria(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta);
    const f = filtro(a, 'v');
    const filas = await this.ds.query(
      `SELECT COALESCE(c.nombre, 'Sin categoría') categoria, SUM(d.cantidad) cantidad, SUM(d.subtotal) importe
         FROM venta_detalles d
         JOIN ventas v ON v.id = d.venta_id
         LEFT JOIN productos p ON p.id = d.producto_id
         LEFT JOIN categorias c ON c.id = p.categoria_id
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY c.id, c.nombre
        ORDER BY importe DESC
        LIMIT 40`,
      [...f.params, r.ini, r.fin],
    );
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      categorias: filas.map((c: any) => ({ categoria: c.categoria, cantidad: num(c.cantidad), importe: num(c.importe) })),
    };
  }

  private async ventasPorDia(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta, 92);
    const f = filtro(a, 'v');
    const filas = await this.ds.query(
      `SELECT DATE_FORMAT(DATE_SUB(v.created_at, INTERVAL ? MINUTE), '%Y-%m-%d') dia,
              COUNT(*) tickets, SUM(v.total) total
         FROM ventas v
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY dia ORDER BY dia`,
      [desfaseMin(), ...f.params, r.ini, r.fin],
    );
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      nota: 'Los días sin ventas no aparecen.',
      dias: filas.map((d: any) => ({
        fecha: d.dia,
        dia_semana: DIAS[new Date(`${d.dia}T12:00:00Z`).getUTCDay()],
        tickets: Number(d.tickets),
        total: num(d.total),
      })),
    };
  }

  private async ventasPorHora(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta);
    const f = filtro(a, 'v');
    const filas = await this.ds.query(
      `SELECT HOUR(DATE_SUB(v.created_at, INTERVAL ? MINUTE)) hora, COUNT(*) tickets, SUM(v.total) total
         FROM ventas v
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY hora ORDER BY hora`,
      [desfaseMin(), ...f.params, r.ini, r.fin],
    );
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      horas: filas.map((h: any) => ({ hora: Number(h.hora), tickets: Number(h.tickets), total: num(h.total) })),
    };
  }

  private async ventasPorUsuario(e: any, a: AlcanceAsistente) {
    const r = rango(e.desde, e.hasta);
    const f = filtro(a, 'v');
    const filas = await this.ds.query(
      `SELECT v.usuario_id, MAX(u.nombre) nombre, COUNT(*) tickets, SUM(v.total) total
         FROM ventas v
         LEFT JOIN users u ON u.id = v.usuario_id
        WHERE ${f.sql} AND v.estado = 'completada' AND v.created_at BETWEEN ? AND ?
        GROUP BY v.usuario_id
        ORDER BY total DESC
        LIMIT 30`,
      [...f.params, r.ini, r.fin],
    );
    return {
      periodo: { desde: r.desde, hasta: r.hasta },
      usuarios: filas.map((u: any) => ({ usuario: u.nombre || `Usuario ${u.usuario_id}`, tickets: Number(u.tickets), total: num(u.total) })),
    };
  }

  private async ultimasVentas(e: any, a: AlcanceAsistente) {
    const f = filtro(a, 'v');
    const limite = entero(e.limite, 10, 1, 30);
    let estado = '';
    const params: any[] = [desfaseMin(), ...f.params];
    if (e.estado === 'completada' || e.estado === 'cancelada') { estado = ' AND v.estado = ?'; params.push(e.estado); }
    params.push(limite);
    const filas = await this.ds.query(
      `SELECT v.folio, DATE_FORMAT(DATE_SUB(v.created_at, INTERVAL ? MINUTE), '%Y-%m-%d %H:%i') fecha,
              v.total, v.metodo_pago, v.estado, v.tipo_servicio, u.nombre usuario
         FROM ventas v
         LEFT JOIN users u ON u.id = v.usuario_id
        WHERE ${f.sql}${estado}
        ORDER BY v.id DESC
        LIMIT ?`,
      params,
    );
    return {
      ventas: filas.map((v: any) => ({
        folio: v.folio, fecha: v.fecha, total: num(v.total), forma_de_pago: v.metodo_pago,
        estado: v.estado, servicio: v.tipo_servicio, cobro: v.usuario || null,
      })),
    };
  }

  private async buscarProducto(e: any, a: AlcanceAsistente) {
    const texto = String(e.texto || '').trim().slice(0, 80);
    if (!texto) throw new Error('Indica el nombre, SKU o código del producto.');
    const like = `%${texto.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
    const filas = await this.ds.query(
      `SELECT p.nombre, p.sku, p.codigo_barras, p.unidad, p.activo, p.disponible, p.controla_stock,
              p.stock_minimo, p.stock_actual, p.costo, p.precio,
              pt.precio_local, pt.stock pt_stock, pt.disponible pt_disponible, c.nombre categoria
         FROM productos p
         LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
         LEFT JOIN categorias c ON c.id = p.categoria_id
        WHERE p.tenant_id = ? AND p.empresa_id = ?
          AND (p.nombre LIKE ? OR p.sku LIKE ? OR p.codigo_barras = ?)
        ORDER BY p.activo DESC, p.nombre
        LIMIT 15`,
      [a.tienda_id || 0, a.tenant_id, a.empresa_id, like, like, texto],
    );
    const veCosto = ['superadmin', 'admin', 'manager'].includes(a.rol);
    const porTienda = await this.existenciaPorTienda(a);
    return {
      productos: filas.map((p: any) => {
        // El punto de venta cobra productos.precio; el precio local solo existe con inventario compartido.
        const precio = porTienda && p.precio_local != null ? num(p.precio_local) : num(p.precio);
        const existencia = !Number(p.controla_stock)
          ? null
          : porTienda ? num(p.pt_stock) : num(p.stock_actual);
        const r: any = {
          nombre: p.nombre,
          sku: p.sku,
          categoria: p.categoria || null,
          precio,
          unidad: p.unidad || null,
          activo: !!Number(p.activo),
          disponible: porTienda && p.pt_disponible != null ? !!Number(p.pt_disponible) && !!Number(p.disponible) : !!Number(p.disponible),
          existencia: existencia === null ? 'no controla existencia' : existencia,
          existencia_minima: p.stock_minimo != null ? num(p.stock_minimo) : null,
        };
        if (veCosto && p.costo != null) {
          r.costo = num(p.costo);
          if (precio > 0) r.margen_pct = num(((precio - num(p.costo)) / precio) * 100);
        }
        return r;
      }),
    };
  }

  private async inventarioBajo(e: any, a: AlcanceAsistente) {
    const limite = entero(e.limite, 20, 1, 50);
    const existencia = (await this.existenciaPorTienda(a)) ? 'COALESCE(pt.stock, 0)' : 'COALESCE(p.stock_actual, 0)';
    const filas = await this.ds.query(
      `SELECT p.nombre, p.unidad, p.stock_minimo, ${existencia} existencia
         FROM productos p
         LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
        WHERE p.tenant_id = ? AND p.empresa_id = ? AND p.activo = 1 AND p.controla_stock = 1
          AND ${existencia} <= COALESCE(p.stock_minimo, 0)
        ORDER BY existencia ASC, p.nombre
        LIMIT 300`,
      [a.tienda_id || 0, a.tenant_id, a.empresa_id],
    );
    return {
      total_en_alerta: filas.length >= 300 ? '300 o más' : filas.length,
      agotados: filas.filter((p: any) => Number(p.existencia) <= 0).length,
      productos: filas.slice(0, limite).map((p: any) => ({
        nombre: p.nombre, existencia: num(p.existencia), minimo: p.stock_minimo != null ? num(p.stock_minimo) : 0, unidad: p.unidad || null,
      })),
    };
  }

  private async estadoCaja(a: AlcanceAsistente) {
    if (!a.tienda_id) throw new Error('La caja es por tienda: este usuario no tiene una tienda asignada.');
    const abiertas = await this.ds.query(
      `SELECT c.id, c.nombre, c.fondo_apertura, c.total_entradas, c.total_salidas,
              DATE_FORMAT(DATE_SUB(c.fecha_apertura, INTERVAL ? MINUTE), '%Y-%m-%d %H:%i') apertura, u.nombre usuario
         FROM cajas c
         LEFT JOIN users u ON u.id = c.usuario_id
        WHERE c.tenant_id = ? AND c.empresa_id = ? AND c.tienda_id = ? AND c.estado = 'abierta'
        ORDER BY c.id DESC
        LIMIT 5`,
      [desfaseMin(), a.tenant_id, a.empresa_id, a.tienda_id],
    );
    const cajas: any[] = [];
    for (const c of abiertas) {
      const [v] = await this.ds.query(
        `SELECT COUNT(*) tickets, COALESCE(SUM(total),0) total,
                COALESCE(SUM(CASE WHEN pago_efectivo IS NOT NULL AND pago_efectivo <> 0 THEN pago_efectivo - COALESCE(cambio,0) ELSE 0 END),0) efectivo,
                COALESCE(SUM(pago_tarjeta),0) tarjeta, COALESCE(SUM(pago_transferencia),0) transferencia
           FROM ventas WHERE caja_id = ? AND estado = 'completada'`,
        [c.id],
      );
      const efectivoEsperado = num(c.fondo_apertura) + num(v.efectivo) + num(c.total_entradas) - num(c.total_salidas);
      cajas.push({
        caja: c.nombre, abrio: c.usuario || null, apertura: c.apertura,
        fondo: num(c.fondo_apertura), tickets: Number(v.tickets), vendido: num(v.total),
        efectivo_neto: num(v.efectivo), tarjeta: num(v.tarjeta), transferencia: num(v.transferencia),
        entradas: num(c.total_entradas), salidas: num(c.total_salidas),
        efectivo_esperado_en_caja: num(efectivoEsperado),
      });
    }
    const [ult] = await this.ds.query(
      `SELECT c.nombre, DATE_FORMAT(DATE_SUB(c.fecha_cierre, INTERVAL ? MINUTE), '%Y-%m-%d %H:%i') cierre,
              c.total_esperado, c.total_real, c.diferencia, u.nombre usuario
         FROM cajas c
         LEFT JOIN users u ON u.id = c.usuario_id
        WHERE c.tenant_id = ? AND c.empresa_id = ? AND c.tienda_id = ? AND c.estado = 'cerrada'
        ORDER BY c.fecha_cierre DESC
        LIMIT 1`,
      [desfaseMin(), a.tenant_id, a.empresa_id, a.tienda_id],
    );
    return {
      cajas_abiertas: cajas,
      ultimo_corte: ult ? {
        caja: ult.nombre, cierre: ult.cierre, usuario: ult.usuario || null,
        esperado: num(ult.total_esperado), contado: num(ult.total_real), diferencia: num(ult.diferencia),
      } : null,
    };
  }

  private async pedidosEnCurso(a: AlcanceAsistente) {
    const f = filtro(a, 'p');
    const filas = await this.ds.query(
      `SELECT p.numero_orden, p.mesa, p.estado, p.total, p.cliente_nombre,
              TIMESTAMPDIFF(MINUTE, p.created_at, ?) minutos
         FROM pedidos p
        WHERE ${f.sql} AND p.estado IN ('recibido', 'en_elaboracion', 'listo_para_entrega')
        ORDER BY p.created_at ASC
        LIMIT 60`,
      [new Date(), ...f.params],
    );
    const porEstado: Record<string, number> = {};
    filas.forEach((p: any) => { porEstado[p.estado] = (porEstado[p.estado] || 0) + 1; });
    return {
      total_abiertos: filas.length,
      por_estado: porEstado,
      importe_abierto: num(filas.reduce((s: number, p: any) => s + Number(p.total || 0), 0)),
      pedidos: filas.slice(0, 25).map((p: any) => ({
        orden: p.numero_orden, mesa: p.mesa || null, estado: p.estado, total: num(p.total),
        cliente: p.cliente_nombre || null, minutos_abierto: Number(p.minutos),
      })),
    };
  }
}
