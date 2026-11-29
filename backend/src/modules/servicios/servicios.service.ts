import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  banderaActiva, configEspecialEmpresa, exigirBanderaEmpresa, resumenBanderas, parseJson, NOMBRE_BANDERA,
} from '../../common/utils/banderas.util';
import {
  PLANTILLAS_GIRO, PASOS_INICIO, NOMBRE_CONFIG_POS, plantillaPorClave,
} from '../../common/utils/plantillas-giro.util';

const n = (v: any) => Number(v ?? 0) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
const soloDigitos = (v: any) => String(v ?? '').replace(/\D/g, '').slice(0, 20);
const METODOS_ABONO = ['efectivo', 'tarjeta', 'transferencia'];
const ROLES_GESTION = ['superadmin', 'admin', 'manager'];

/**
 * Consultas y altas del módulo de Servicios: configuración de servicios y kits por
 * producto, empleadas del día, clientes de mostrador, paquetes de sesiones y saldos.
 * Lo que pasa al cobrar vive en VentaExtensionesService.
 *
 * Cada función exige su bandera de empresa (403 con mensaje claro si está apagada),
 * salvo `estado()`, que el menú y el POS consultan para saber qué mostrar.
 */
@Injectable()
export class ServiciosService {
  constructor(@InjectDataSource() private db: DataSource) {}

  // ── Estado (nunca da 403) ─────────────────────────────────────────────

  async estado(scope: any) {
    if (!scope?.empresa_id) return { empresa_id: null, banderas: resumenBanderas({}) };
    const cfg = await configEspecialEmpresa(this.db, scope.empresa_id);
    return {
      empresa_id: scope.empresa_id,
      banderas: resumenBanderas(cfg),
      empleados_enabled: cfg.empleados_enabled === true,
      giro_plantilla: cfg.giro_plantilla || null,
      plantilla: this.resumenPlantilla(cfg.giro_plantilla),
    };
  }

  private resumenPlantilla(clave: any) {
    const p = plantillaPorClave(clave);
    return p ? { clave: p.clave, nombre: p.nombre, icono: p.icono, menu: p.menu } : null;
  }

  // ── Plantillas por giro (solo superadmin) ─────────────────────────────

  private nombreLlave(k: string) {
    if (k === 'empleados_enabled') return 'Empleados con foto y asistencia';
    return NOMBRE_BANDERA[k] || NOMBRE_CONFIG_POS[k] || k;
  }

  /** Catálogo de plantillas y, si se indica la empresa, lo que ya tiene encendido. */
  async plantillas(empresaId?: number) {
    const lista = PLANTILLAS_GIRO.map((p) => ({
      clave: p.clave, nombre: p.nombre, descripcion: p.descripcion, icono: p.icono,
      empresa: Object.keys(p.empresa).map((k) => ({ clave: k, nombre: this.nombreLlave(k) })),
      tienda: Object.keys(p.tienda).map((k) => ({ clave: k, nombre: this.nombreLlave(k) })),
      pasos: p.pasos.map((k) => PASOS_INICIO[k]?.titulo).filter(Boolean),
    }));
    if (!empresaId) return { plantillas: lista, actual: null };
    const [emp] = await this.db.query('SELECT id, nombre, config_especial FROM empresas WHERE id = ?', [empresaId]);
    if (!emp) throw new NotFoundException('Empresa no encontrada');
    const cfg = parseJson(emp.config_especial);
    const tiendas = await this.db.query('SELECT id, nombre, config_pos FROM tiendas WHERE empresa_id = ? ORDER BY id', [empresaId]);
    const llavesEmpresa = [...new Set([...PLANTILLAS_GIRO.flatMap((p) => Object.keys(p.empresa)), ...Object.keys(NOMBRE_BANDERA)])];
    const llavesTienda = Object.keys(NOMBRE_CONFIG_POS);
    return {
      plantillas: lista,
      actual: {
        empresa_id: Number(emp.id),
        empresa_nombre: emp.nombre,
        giro_plantilla: cfg.giro_plantilla || null,
        empresa: Object.fromEntries(llavesEmpresa.map((k) => [k, cfg[k] === true])),
        tiendas: tiendas.map((t: any) => {
          const cp = parseJson(t.config_pos);
          return { id: Number(t.id), nombre: t.nombre, config: Object.fromEntries(llavesTienda.map((k) => [k, cp[k] ?? null])) };
        }),
      },
    };
  }

  /**
   * Aplica una plantilla: SOLO enciende lo que la plantilla trae (nunca apaga ni borra)
   * y guarda el giro. Con `clave` vacía solo olvida el giro; lo encendido se queda.
   * `tienda_ids` elige a qué tiendas de la empresa se les mueve config_pos (todas si no viene).
   */
  async aplicarPlantilla(body: any, scope: any) {
    if (scope?.rol !== 'superadmin') throw new ForbiddenException('Solo el superadmin aplica plantillas');
    const empresaId = Number(body?.empresa_id) || 0;
    const quitar = body?.clave == null || body?.clave === '';
    const p = quitar ? undefined : plantillaPorClave(body.clave);
    if (!quitar && !p) throw new BadRequestException('Esa plantilla no existe');

    return this.db.transaction(async (m) => {
      const [emp] = await m.query('SELECT id, nombre, config_especial FROM empresas WHERE id = ? FOR UPDATE', [empresaId]);
      if (!emp) throw new NotFoundException('Empresa no encontrada');
      const cfg = parseJson(emp.config_especial);

      if (!p) {
        cfg.giro_plantilla = null;
        await m.query('UPDATE empresas SET config_especial = ? WHERE id = ?', [JSON.stringify(cfg), empresaId]);
        return { plantilla: null, empresa: { encendidas: [] }, tiendas: [] };
      }

      const encendidas: { clave: string; nombre: string }[] = [];
      for (const [k, v] of Object.entries(p.empresa)) {
        if (cfg[k] !== v) { cfg[k] = v; encendidas.push({ clave: k, nombre: this.nombreLlave(k) }); }
      }
      cfg.giro_plantilla = p.clave;
      await m.query('UPDATE empresas SET config_especial = ? WHERE id = ?', [JSON.stringify(cfg), empresaId]);

      const tiendasRes: { id: number; nombre: string; cambios: { clave: string; nombre: string }[] }[] = [];
      const llaves = Object.entries(p.tienda);
      if (llaves.length) {
        const todas = await m.query('SELECT id, nombre, config_pos FROM tiendas WHERE empresa_id = ? FOR UPDATE', [empresaId]);
        const pedidas: number[] | null = Array.isArray(body?.tienda_ids)
          ? [...new Set<number>(body.tienda_ids.map((x: any) => Number(x)))]
          : null;
        const elegidas = pedidas ? todas.filter((t: any) => pedidas.includes(Number(t.id))) : todas;
        if (pedidas && elegidas.length !== pedidas.length) {
          throw new BadRequestException('Alguna de las tiendas elegidas no es de esta empresa');
        }
        for (const t of elegidas) {
          const cp = parseJson(t.config_pos);
          const cambios: { clave: string; nombre: string }[] = [];
          for (const [k, v] of llaves) {
            if (cp[k] !== v) { cp[k] = v; cambios.push({ clave: k, nombre: this.nombreLlave(k) }); }
          }
          if (cambios.length) {
            await m.query('UPDATE tiendas SET config_pos = ? WHERE id = ?', [JSON.stringify(cp), t.id]);
          }
          tiendasRes.push({ id: Number(t.id), nombre: t.nombre, cambios });
        }
      }
      return { plantilla: { clave: p.clave, nombre: p.nombre }, empresa: { encendidas }, tiendas: tiendasRes };
    });
  }

  // ── Primeros pasos (lista que se marca sola) ──────────────────────────

  private async hay(sql: string, params: any[]): Promise<boolean> {
    try {
      const [r] = await this.db.query(`SELECT EXISTS(${sql}) AS hay`, params);
      return Number(r?.hay) === 1;
    } catch {
      return false;
    }
  }

  /** Revisa cada paso de la plantilla de la empresa. Nunca truena: un paso que no se pudo revisar sale pendiente. */
  async primerosPasos(scope: any) {
    const vacio = { plantilla: null, pasos: [], hechos: 0, total: 0, completo: false };
    if (!scope?.empresa_id) return vacio;
    const cfg = await configEspecialEmpresa(this.db, scope.empresa_id);
    const p = plantillaPorClave(cfg.giro_plantilla);
    if (!p) return vacio;
    const e = scope.empresa_id;
    const t = scope.tienda_id;

    const revisar: Record<string, () => Promise<{ hecho: boolean; detalle?: string }>> = {
      datos_ticket: async () => ({
        hecho: await this.hay(`SELECT 1 FROM ticket_configs WHERE empresa_id = ? AND COALESCE(encabezado_linea1, '') <> ''`, [e]),
      }),
      impresora: async () => {
        try {
          const filas = await this.db.query(
            t ? 'SELECT config_impresora FROM tiendas WHERE id = ? AND empresa_id = ?' : 'SELECT config_impresora FROM tiendas WHERE empresa_id = ?',
            t ? [t, e] : [e],
          );
          const configurada = (f: any) => Object.values(parseJson(f.config_impresora)).some((v) => v !== null && v !== '' && v !== false);
          return { hecho: filas.some(configurada) };
        } catch { return { hecho: false }; }
      },
      categorias: async () => ({ hecho: await this.hay('SELECT 1 FROM categorias WHERE empresa_id = ? AND activo = 1', [e]) }),
      productos: async () => ({ hecho: await this.hay('SELECT 1 FROM productos WHERE empresa_id = ? AND activo = 1', [e]) }),
      empleadas: async () => {
        try {
          const [r] = await this.db.query(
            `SELECT COUNT(*) AS total, SUM(COALESCE(imagen_url, '') <> '') AS con_foto
               FROM empleados WHERE empresa_id = ? AND activo = 1`,
            [e],
          );
          const total = n(r?.total);
          const conFoto = n(r?.con_foto);
          return { hecho: total > 0 && conFoto > 0, detalle: total ? `${conFoto} de ${total} con foto` : undefined };
        } catch { return { hecho: false }; }
      },
      servicios: async () => ({ hecho: await this.hay('SELECT 1 FROM producto_servicio_config WHERE empresa_id = ? AND es_servicio = 1', [e]) }),
      paquetes: async () => ({ hecho: await this.hay('SELECT 1 FROM producto_servicio_config WHERE empresa_id = ? AND sesiones > 1', [e]) }),
      comisiones: async () => ({ hecho: await this.hay('SELECT 1 FROM comision_reglas WHERE empresa_id = ? AND activo = 1', [e]) }),
      repartidores: async () => ({ hecho: await this.hay('SELECT 1 FROM repartidores WHERE empresa_id = ? AND activo = 1', [e]) }),
      mesas: async () => ({ hecho: await this.hay('SELECT 1 FROM mesas WHERE empresa_id = ? AND activo = 1', [e]) }),
      usuarios: async () => ({
        hecho: await this.hay(`SELECT 1 FROM users WHERE empresa_id = ? AND activo = 1 AND rol IN ('cajero', 'mesero', 'manager')`, [e]),
      }),
      caja: async () => ({ hecho: await this.hay('SELECT 1 FROM cajas WHERE empresa_id = ?', [e]) }),
      primera_venta: async () => ({ hecho: await this.hay(`SELECT 1 FROM ventas WHERE empresa_id = ? AND estado = 'completada'`, [e]) }),
      primer_despacho: async () => ({ hecho: await this.hay('SELECT 1 FROM repartidor_asignaciones WHERE empresa_id = ?', [e]) }),
      primera_liquidacion: async () => ({ hecho: await this.hay('SELECT 1 FROM repartidor_liquidaciones WHERE empresa_id = ?', [e]) }),
    };

    const pasos = await Promise.all(p.pasos.filter((k) => PASOS_INICIO[k]).map(async (k) => {
      const r = revisar[k] ? await revisar[k]() : { hecho: false };
      return { ...PASOS_INICIO[k], hecho: r.hecho, ...(r.detalle ? { detalle: r.detalle } : {}) };
    }));
    const hechos = pasos.filter((x) => x.hecho).length;
    return {
      plantilla: { clave: p.clave, nombre: p.nombre, icono: p.icono },
      pasos, hechos, total: pasos.length, completo: hechos === pasos.length,
    };
  }

  private async exigirAlguna(scope: any, claves: string[]) {
    if (!scope?.empresa_id) {
      throw new BadRequestException('Elige la tienda (arriba, en "Elegir tienda...") para usar esta función');
    }
    const cfg = await configEspecialEmpresa(this.db, scope.empresa_id);
    if (!claves.some((k) => banderaActiva(cfg, k))) {
      throw new ForbiddenException('Esta función no está activada para esta empresa');
    }
    return cfg;
  }

  private async productoDeEmpresa(productoId: number, scope: any) {
    const [p] = await this.db.query(
      'SELECT id, nombre, sku, controla_stock FROM productos WHERE id = ? AND tenant_id = ? AND empresa_id = ?',
      [productoId, scope.tenant_id, scope.empresa_id],
    );
    if (!p) throw new NotFoundException('El producto no existe en esta empresa');
    return p;
  }

  // ── Configuración de servicios y kits (lo que el POS necesita al arrancar) ──

  /** Todos los servicios y kits de la empresa, en un solo viaje, para el POS. */
  async catalogo(scope: any) {
    const cfg = await this.exigirAlguna(scope, ['servicios_enabled', 'kits_enabled']);
    const configs = await this.db.query(
      `SELECT producto_id, es_servicio, requiere_empleado, sesiones, vigencia_dias, duracion_min
         FROM producto_servicio_config WHERE empresa_id = ?`,
      [scope.empresa_id],
    );
    const comps = await this.db.query(
      `SELECT c.producto_id, c.componente_producto_id, c.cantidad, p.nombre AS componente_nombre
         FROM producto_componentes c
         JOIN productos p ON p.id = c.componente_producto_id
        WHERE c.empresa_id = ?`,
      [scope.empresa_id],
    );
    return {
      banderas: resumenBanderas(cfg),
      servicios: configs.map((c: any) => ({
        producto_id: Number(c.producto_id),
        es_servicio: !!c.es_servicio,
        requiere_empleado: !!c.requiere_empleado,
        sesiones: c.sesiones != null ? Number(c.sesiones) : null,
        vigencia_dias: c.vigencia_dias != null ? Number(c.vigencia_dias) : null,
        duracion_min: c.duracion_min != null ? Number(c.duracion_min) : null,
      })),
      componentes: comps.map((c: any) => ({
        producto_id: Number(c.producto_id),
        componente_producto_id: Number(c.componente_producto_id),
        componente_nombre: c.componente_nombre,
        cantidad: n(c.cantidad),
      })),
    };
  }

  async getConfigProducto(productoId: number, scope: any) {
    await this.exigirAlguna(scope, ['servicios_enabled', 'kits_enabled']);
    const producto = await this.productoDeEmpresa(productoId, scope);
    const [config] = await this.db.query('SELECT * FROM producto_servicio_config WHERE producto_id = ?', [productoId]);
    const componentes = await this.db.query(
      `SELECT c.componente_producto_id, c.cantidad, p.nombre, p.sku, p.controla_stock
         FROM producto_componentes c JOIN productos p ON p.id = c.componente_producto_id
        WHERE c.producto_id = ? ORDER BY p.nombre`,
      [productoId],
    );
    return {
      producto,
      config: config
        ? {
            es_servicio: !!config.es_servicio,
            requiere_empleado: !!config.requiere_empleado,
            sesiones: config.sesiones != null ? Number(config.sesiones) : null,
            vigencia_dias: config.vigencia_dias != null ? Number(config.vigencia_dias) : null,
            duracion_min: config.duracion_min != null ? Number(config.duracion_min) : null,
          }
        : null,
      componentes: componentes.map((c: any) => ({
        componente_producto_id: Number(c.componente_producto_id),
        nombre: c.nombre,
        sku: c.sku,
        controla_stock: !!c.controla_stock,
        cantidad: n(c.cantidad),
      })),
    };
  }

  /** Marca (o desmarca con es_servicio=false y sin sesiones) un producto como servicio. */
  async setConfigProducto(productoId: number, data: any, scope: any) {
    const cfg = await exigirBanderaEmpresa(this.db, scope, 'servicios_enabled');
    await this.productoDeEmpresa(productoId, scope);
    const es_servicio = data?.es_servicio !== false;
    let sesiones = data?.sesiones == null || data?.sesiones === '' ? null : Math.floor(n(data.sesiones));
    if (sesiones != null && (sesiones < 1 || sesiones > 365)) {
      throw new BadRequestException('Las sesiones van de 1 a 365');
    }
    if (sesiones != null && sesiones > 1 && !banderaActiva(cfg, 'sesiones_enabled')) {
      throw new BadRequestException('Los paquetes de sesiones no están activados para esta empresa');
    }
    if (sesiones === 1) sesiones = null;
    const vigencia = data?.vigencia_dias == null || data?.vigencia_dias === '' ? null : Math.floor(n(data.vigencia_dias));
    if (vigencia != null && (vigencia < 1 || vigencia > 3650)) {
      throw new BadRequestException('La vigencia va de 1 a 3650 días');
    }
    const duracion = data?.duracion_min == null || data?.duracion_min === '' ? null : Math.floor(n(data.duracion_min));

    if (!es_servicio && sesiones == null) {
      await this.db.query('DELETE FROM producto_servicio_config WHERE producto_id = ?', [productoId]);
      return this.getConfigProducto(productoId, scope);
    }
    await this.db.query(
      `INSERT INTO producto_servicio_config
        (tenant_id, empresa_id, producto_id, es_servicio, requiere_empleado, sesiones, vigencia_dias, duracion_min)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE es_servicio = VALUES(es_servicio), requiere_empleado = VALUES(requiere_empleado),
         sesiones = VALUES(sesiones), vigencia_dias = VALUES(vigencia_dias), duracion_min = VALUES(duracion_min)`,
      [scope.tenant_id, scope.empresa_id, productoId, es_servicio ? 1 : 0,
       data?.requiere_empleado === false ? 0 : 1, sesiones, sesiones ? vigencia : null, duracion],
    );
    return this.getConfigProducto(productoId, scope);
  }

  /**
   * Reemplaza los componentes de un kit o los insumos de un servicio.
   * Un solo nivel: un componente no puede tener a su vez componentes (evita ciclos
   * y descuentos en cascada difíciles de explicar en el inventario).
   */
  async setComponentes(productoId: number, lista: any[], scope: any) {
    await this.exigirAlguna(scope, ['servicios_enabled', 'kits_enabled']);
    await this.productoDeEmpresa(productoId, scope);
    if (!Array.isArray(lista)) throw new BadRequestException('Manda la lista de componentes');
    if (lista.length > 50) throw new BadRequestException('Máximo 50 componentes por producto');

    const limpia = new Map<number, number>();
    for (const c of lista) {
      const id = Number(c?.componente_producto_id);
      const cant = Math.round(n(c?.cantidad) * 1000) / 1000;
      if (!id) continue;
      if (id === productoId) throw new BadRequestException('Un producto no puede ser componente de sí mismo');
      if (!(cant > 0) || cant > 10000) throw new BadRequestException('Cada componente necesita una cantidad mayor a 0');
      limpia.set(id, cant);
    }
    const ids = Array.from(limpia.keys());
    if (ids.length) {
      const encontrados = await this.db.query(
        `SELECT id FROM productos WHERE tenant_id = ? AND empresa_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
        [scope.tenant_id, scope.empresa_id, ...ids],
      );
      if (encontrados.length !== ids.length) throw new BadRequestException('Uno de los componentes no es de esta empresa');
      const anidados = await this.db.query(
        `SELECT DISTINCT p.nombre FROM producto_componentes c JOIN productos p ON p.id = c.producto_id
          WHERE c.producto_id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      if (anidados.length) {
        throw new BadRequestException(`"${anidados[0].nombre}" ya es un kit; un kit no puede llevar otro kit dentro`);
      }
      const [usado] = await this.db.query(
        `SELECT p.nombre FROM producto_componentes c JOIN productos p ON p.id = c.producto_id
          WHERE c.componente_producto_id = ? LIMIT 1`,
        [productoId],
      );
      if (usado) {
        throw new BadRequestException(`Este producto ya es componente de "${usado.nombre}"; no puede llevar componentes`);
      }
    }

    await this.db.transaction(async (m) => {
      await m.query('DELETE FROM producto_componentes WHERE producto_id = ?', [productoId]);
      for (const [id, cantidad] of limpia) {
        await m.query(
          `INSERT INTO producto_componentes (tenant_id, empresa_id, producto_id, componente_producto_id, cantidad)
           VALUES (?, ?, ?, ?, ?)`,
          [scope.tenant_id, scope.empresa_id, productoId, id, cantidad],
        );
      }
    });
    return this.getConfigProducto(productoId, scope);
  }

  // ── Empleadas que atienden ────────────────────────────────────────────

  /**
   * Empleadas activas de la empresa con foto, marcando quién checó entrada hoy.
   * `registros_asistencia` no guarda la tienda, así que el filtro es por empresa;
   * el POS muestra primero a quien checó y ofrece "Ver todas".
   */
  async empleadas(scope: any) {
    await exigirBanderaEmpresa(this.db, scope, 'servicios_enabled');
    const ahora = new Date();
    const hoy = ahora.toISOString().split('T')[0];
    const ayer = new Date(ahora.getTime() - 86400000).toISOString().split('T')[0];
    const filas = await this.db.query(
      `SELECT e.id, e.nombre, e.apellido, e.cargo, e.imagen_url,
              EXISTS (
                SELECT 1 FROM registros_asistencia r
                 WHERE r.empleado_id = e.id AND r.empresa_id = e.empresa_id
                   AND r.fecha IN (?, ?) AND r.timestamp_entrada >= DATE_SUB(NOW(), INTERVAL 16 HOUR)
              ) AS checo_hoy
         FROM empleados e
        WHERE e.empresa_id = ? AND e.tenant_id = ? AND e.activo = 1
        ORDER BY checo_hoy DESC, e.nombre ASC`,
      [hoy, ayer, scope.empresa_id, scope.tenant_id],
    );
    return filas.map((e: any) => ({
      id: Number(e.id),
      nombre: [e.nombre, e.apellido].filter(Boolean).join(' '),
      cargo: e.cargo || null,
      imagen_url: e.imagen_url || null,
      checo_hoy: !!Number(e.checo_hoy),
    }));
  }

  // ── Clientes de mostrador ─────────────────────────────────────────────

  private async exigirClientes(scope: any) {
    return this.exigirAlguna(scope, ['servicios_enabled', 'sesiones_enabled', 'saldos_clientes_enabled']);
  }

  async buscarClientes(q: string, scope: any) {
    await this.exigirClientes(scope);
    const texto = String(q || '').trim().slice(0, 80);
    const digitos = soloDigitos(texto);
    const params: any[] = [scope.empresa_id];
    let where = 'c.empresa_id = ? AND c.activo = 1';
    if (texto) {
      if (digitos.length >= 3) {
        where += ' AND (c.telefono LIKE ? OR c.nombre LIKE ?)';
        params.push(`%${digitos}%`, `%${texto}%`);
      } else {
        where += ' AND c.nombre LIKE ?';
        params.push(`%${texto}%`);
      }
    }
    const filas = await this.db.query(
      `SELECT c.id, c.nombre, c.telefono, c.email,
              (SELECT COALESCE(SUM(s.monto), 0) FROM cliente_saldo_movimientos s WHERE s.cliente_id = c.id) AS saldo,
              (SELECT COUNT(*) FROM cliente_paquetes p
                WHERE p.cliente_id = c.id AND p.estado = 'activo'
                  AND (p.vence_at IS NULL OR p.vence_at >= NOW())) AS paquetes_activos
         FROM clientes_servicio c
        WHERE ${where}
        ORDER BY c.nombre ASC
        LIMIT 30`,
      params,
    );
    return filas.map((c: any) => ({
      id: Number(c.id), nombre: c.nombre, telefono: c.telefono, email: c.email,
      saldo: r2(n(c.saldo)), paquetes_activos: Number(c.paquetes_activos || 0),
    }));
  }

  private limpiarCliente(data: any) {
    const nombre = String(data?.nombre || '').trim().slice(0, 150);
    const telefono = soloDigitos(data?.telefono) || null;
    const email = String(data?.email || '').trim().slice(0, 150) || null;
    const notas = String(data?.notas || '').trim().slice(0, 500) || null;
    if (telefono && telefono.length < 7) throw new BadRequestException('El teléfono debe tener al menos 7 dígitos');
    return { nombre, telefono, email, notas };
  }

  async crearCliente(data: any, scope: any) {
    await this.exigirClientes(scope);
    const c = this.limpiarCliente(data);
    if (!c.nombre) throw new BadRequestException('Escribe el nombre del cliente');
    if (c.telefono) {
      const [dup] = await this.db.query(
        'SELECT id, nombre FROM clientes_servicio WHERE empresa_id = ? AND telefono = ?',
        [scope.empresa_id, c.telefono],
      );
      if (dup) throw new BadRequestException(`Ese teléfono ya es de ${dup.nombre}`);
    }
    const res = await this.db.query(
      `INSERT INTO clientes_servicio (tenant_id, empresa_id, nombre, telefono, email, notas, activo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [scope.tenant_id, scope.empresa_id, c.nombre, c.telefono, c.email, c.notas],
    );
    return this.fichaCliente(Number(res.insertId), scope);
  }

  async actualizarCliente(id: number, data: any, scope: any) {
    await this.exigirClientes(scope);
    await this.clienteDeEmpresa(id, scope);
    const c = this.limpiarCliente(data);
    if (!c.nombre) throw new BadRequestException('Escribe el nombre del cliente');
    if (c.telefono) {
      const [dup] = await this.db.query(
        'SELECT id, nombre FROM clientes_servicio WHERE empresa_id = ? AND telefono = ? AND id <> ?',
        [scope.empresa_id, c.telefono, id],
      );
      if (dup) throw new BadRequestException(`Ese teléfono ya es de ${dup.nombre}`);
    }
    const activo = data?.activo === false ? 0 : 1;
    await this.db.query(
      'UPDATE clientes_servicio SET nombre = ?, telefono = ?, email = ?, notas = ?, activo = ? WHERE id = ?',
      [c.nombre, c.telefono, c.email, c.notas, activo, id],
    );
    return this.fichaCliente(id, scope);
  }

  private async clienteDeEmpresa(id: number, scope: any) {
    const [c] = await this.db.query(
      'SELECT * FROM clientes_servicio WHERE id = ? AND empresa_id = ?',
      [id, scope.empresa_id],
    );
    if (!c) throw new NotFoundException('El cliente no existe en esta empresa');
    return c;
  }

  /** Ficha del cliente: saldo, paquetes (para la tarjeta de sellos) y últimas visitas. */
  async fichaCliente(id: number, scope: any) {
    await this.exigirClientes(scope);
    const c = await this.clienteDeEmpresa(id, scope);
    const [s] = await this.db.query(
      'SELECT COALESCE(SUM(monto), 0) AS saldo FROM cliente_saldo_movimientos WHERE cliente_id = ?',
      [id],
    );
    const paquetes = await this.db.query(
      `SELECT p.*, (SELECT MAX(k.created_at) FROM cliente_paquete_consumos k
                     WHERE k.paquete_id = p.id AND k.estado = 'activo') AS ultima_sesion
         FROM cliente_paquetes p
        WHERE p.cliente_id = ? AND p.estado <> 'cancelado'
        ORDER BY (p.estado = 'activo') DESC, p.created_at DESC
        LIMIT 20`,
      [id],
    );
    const visitas = await this.db.query(
      `SELECT a.venta_id, a.producto_nombre, a.empleado_nombre, a.importe, a.paquete_id, a.created_at, v.folio
         FROM venta_detalle_atencion a JOIN ventas v ON v.id = a.venta_id
        WHERE a.cliente_id = ? AND a.empresa_id = ? AND a.estado = 'activa'
        ORDER BY a.created_at DESC
        LIMIT 15`,
      [id, scope.empresa_id],
    );
    const movimientos = await this.db.query(
      `SELECT id, tipo, monto, metodo_pago, venta_id, usuario_nombre, nota, created_at
         FROM cliente_saldo_movimientos WHERE cliente_id = ?
        ORDER BY created_at DESC, id DESC LIMIT 20`,
      [id],
    );
    const ahora = Date.now();
    return {
      cliente: {
        id: Number(c.id), nombre: c.nombre, telefono: c.telefono, email: c.email,
        notas: c.notas, activo: !!c.activo, created_at: c.created_at,
      },
      saldo: r2(n(s?.saldo)),
      paquetes: paquetes.map((p: any) => {
        const vencido = p.vence_at && new Date(p.vence_at).getTime() < ahora;
        return {
          id: Number(p.id),
          producto_id: Number(p.producto_id),
          producto_nombre: p.producto_nombre,
          sesiones_total: Number(p.sesiones_total),
          sesiones_usadas: Number(p.sesiones_usadas),
          restantes: Math.max(0, Number(p.sesiones_total) - Number(p.sesiones_usadas)),
          vence_at: p.vence_at,
          ultima_sesion: p.ultima_sesion,
          estado: p.estado === 'activo' && vencido ? 'vencido' : p.estado,
          usable: p.estado === 'activo' && !vencido && Number(p.sesiones_total) > Number(p.sesiones_usadas),
          created_at: p.created_at,
        };
      }),
      visitas: visitas.map((v: any) => ({
        venta_id: Number(v.venta_id), folio: v.folio, servicio: v.producto_nombre,
        atendio: v.empleado_nombre, importe: r2(n(v.importe)), con_paquete: !!v.paquete_id, fecha: v.created_at,
      })),
      movimientos: movimientos.map((m: any) => ({
        id: Number(m.id), tipo: m.tipo, monto: r2(n(m.monto)), metodo_pago: m.metodo_pago,
        venta_id: m.venta_id ? Number(m.venta_id) : null, usuario: m.usuario_nombre, nota: m.nota, fecha: m.created_at,
      })),
    };
  }

  // ── Saldos (anticipos) ────────────────────────────────────────────────

  /**
   * Abono a favor del cliente. En efectivo entra como "Entrada" de la caja abierta de la
   * tienda (así el corte cuadra con el dinero del cajón); con tarjeta o transferencia
   * solo queda el movimiento de saldo, ligado a la caja si hay una abierta.
   */
  async abonar(clienteId: number, data: any, scope: any) {
    await exigirBanderaEmpresa(this.db, scope, 'saldos_clientes_enabled');
    const cliente = await this.clienteDeEmpresa(clienteId, scope);
    const monto = r2(n(data?.monto));
    if (!(monto > 0) || monto > 1000000) throw new BadRequestException('Escribe un monto mayor a 0');
    const metodo = String(data?.metodo_pago || 'efectivo');
    if (!METODOS_ABONO.includes(metodo)) throw new BadRequestException('Forma de pago no válida');
    const nota = String(data?.nota || '').trim().slice(0, 200) || null;
    const usuario_id = scope.id || scope.sub || null;
    const usuario_nombre = String(scope.nombre || 'Sistema').slice(0, 100);

    await this.db.transaction(async (m) => {
      const [caja] = await m.query(
        `SELECT id FROM cajas WHERE tienda_id = ? AND estado = 'abierta' ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        [scope.tienda_id],
      );
      if (metodo === 'efectivo' && !caja) {
        throw new BadRequestException('Abre la caja para recibir un abono en efectivo');
      }
      if (metodo === 'efectivo') {
        await m.query(
          `INSERT INTO movimientos_caja (caja_id, usuario_id, tipo, monto, concepto, notas)
           VALUES (?, ?, 'entrada', ?, ?, ?)`,
          [caja.id, usuario_id ?? 0, monto, `Abono a saldo de ${cliente.nombre}`.slice(0, 200), nota],
        );
        await m.query('UPDATE cajas SET total_entradas = total_entradas + ? WHERE id = ?', [monto, caja.id]);
      }
      await m.query(
        `INSERT INTO cliente_saldo_movimientos
          (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
         VALUES (?, ?, ?, ?, 'abono', ?, ?, NULL, ?, ?, ?, ?)`,
        [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, monto, metodo,
         caja?.id ?? null, usuario_id, usuario_nombre, nota],
      );
    });
    return this.fichaCliente(clienteId, scope);
  }

  /** Ajuste manual del saldo (solo encargados). Siempre con motivo; nunca deja saldo negativo. */
  async ajustarSaldo(clienteId: number, data: any, scope: any) {
    if (!ROLES_GESTION.includes(scope?.rol)) throw new ForbiddenException('Solo un encargado puede ajustar saldos');
    await exigirBanderaEmpresa(this.db, scope, 'saldos_clientes_enabled');
    await this.clienteDeEmpresa(clienteId, scope);
    const monto = r2(n(data?.monto));
    if (!monto || Math.abs(monto) > 1000000) throw new BadRequestException('Escribe el monto del ajuste (positivo suma, negativo resta)');
    const nota = String(data?.nota || '').trim().slice(0, 200);
    if (nota.length < 3) throw new BadRequestException('Escribe el motivo del ajuste');

    await this.db.transaction(async (m) => {
      await m.query('SELECT id FROM clientes_servicio WHERE id = ? FOR UPDATE', [clienteId]);
      const [s] = await m.query(
        'SELECT COALESCE(SUM(monto), 0) AS saldo FROM cliente_saldo_movimientos WHERE cliente_id = ?',
        [clienteId],
      );
      if (r2(n(s?.saldo) + monto) < 0) {
        throw new BadRequestException(`El saldo es $${r2(n(s?.saldo)).toFixed(2)}; el ajuste lo dejaría en negativo`);
      }
      await m.query(
        `INSERT INTO cliente_saldo_movimientos
          (tenant_id, empresa_id, tienda_id, cliente_id, tipo, monto, metodo_pago, venta_id, caja_id, usuario_id, usuario_nombre, nota)
         VALUES (?, ?, ?, ?, 'ajuste', ?, NULL, NULL, NULL, ?, ?, ?)`,
        [scope.tenant_id, scope.empresa_id, scope.tienda_id, clienteId, monto,
         scope.id || scope.sub || null, String(scope.nombre || 'Sistema').slice(0, 100), nota],
      );
    });
    return this.fichaCliente(clienteId, scope);
  }

  // ── Paquetes ──────────────────────────────────────────────────────────

  async cancelarPaquete(id: number, scope: any) {
    if (!ROLES_GESTION.includes(scope?.rol)) throw new ForbiddenException('Solo un encargado puede cancelar paquetes');
    await exigirBanderaEmpresa(this.db, scope, 'sesiones_enabled');
    const [p] = await this.db.query('SELECT * FROM cliente_paquetes WHERE id = ? AND empresa_id = ?', [id, scope.empresa_id]);
    if (!p) throw new NotFoundException('El paquete no existe');
    await this.db.query(`UPDATE cliente_paquetes SET estado = 'cancelado' WHERE id = ?`, [id]);
    return this.fichaCliente(Number(p.cliente_id), scope);
  }

  // ── Reporte de atenciones (quién atendió qué) ─────────────────────────

  async reporteAtenciones(scope: any, desde?: string, hasta?: string, empleadoId?: number) {
    await exigirBanderaEmpresa(this.db, scope, 'servicios_enabled');
    const ini = /^\d{4}-\d{2}-\d{2}$/.test(String(desde)) ? `${desde} 00:00:00` : null;
    const fin = /^\d{4}-\d{2}-\d{2}$/.test(String(hasta)) ? `${hasta} 23:59:59` : null;
    const params: any[] = [scope.empresa_id];
    let where = `a.empresa_id = ? AND a.estado = 'activa'`;
    if (ini) { where += ' AND a.created_at >= ?'; params.push(ini); }
    if (fin) { where += ' AND a.created_at <= ?'; params.push(fin); }
    if (empleadoId) { where += ' AND a.empleado_id = ?'; params.push(empleadoId); }
    if (!['superadmin', 'admin'].includes(scope.rol) && scope.tienda_id) {
      where += ' AND a.tienda_id = ?'; params.push(scope.tienda_id);
    }
    const porEmpleada = await this.db.query(
      `SELECT a.empleado_id, MAX(a.empleado_nombre) AS empleado_nombre,
              COUNT(*) AS servicios, COALESCE(SUM(a.importe), 0) AS importe,
              SUM(a.paquete_id IS NOT NULL) AS con_paquete
         FROM venta_detalle_atencion a WHERE ${where}
        GROUP BY a.empleado_id ORDER BY importe DESC`,
      params,
    );
    const detalle = await this.db.query(
      `SELECT a.id, a.venta_id, v.folio, a.tienda_id, a.producto_nombre, a.cantidad, a.importe,
              a.empleado_id, a.empleado_nombre, a.paquete_id, a.created_at
         FROM venta_detalle_atencion a JOIN ventas v ON v.id = a.venta_id
        WHERE ${where} ORDER BY a.created_at DESC LIMIT 500`,
      params,
    );
    return {
      por_empleada: porEmpleada.map((r: any) => ({
        empleado_id: Number(r.empleado_id), empleado_nombre: r.empleado_nombre,
        servicios: Number(r.servicios), importe: r2(n(r.importe)), con_paquete: Number(r.con_paquete || 0),
      })),
      detalle: detalle.map((r: any) => ({
        ...r, importe: r2(n(r.importe)), cantidad: n(r.cantidad), paquete_id: r.paquete_id ? Number(r.paquete_id) : null,
      })),
    };
  }
}
