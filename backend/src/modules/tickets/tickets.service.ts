import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TicketConfig } from './ticket-config.entity';

@Injectable()
export class TicketsService {
  constructor(@InjectRepository(TicketConfig) private repo: Repository<TicketConfig>) {}

  // Herencia: Tienda > Empresa > Tenant
  async getConfig(tenant_id: number, empresa_id: number, tienda_id: number): Promise<TicketConfig> {
    const tiendaConfig = await this.repo.findOne({ where: { tenant_id, empresa_id, tienda_id } });
    if (tiendaConfig) return tiendaConfig;

    const empresaConfig = await this.repo.findOne({ where: { tenant_id, empresa_id, tienda_id: undefined as any } });
    if (empresaConfig) return empresaConfig;

    const tenantConfig = await this.repo.findOne({ where: { tenant_id, empresa_id: undefined as any, tienda_id: undefined as any } });
    return tenantConfig || this.getDefault(tenant_id);
  }

  private getDefault(tenant_id: number): TicketConfig {
    const config = new TicketConfig();
    config.tenant_id = tenant_id;
    config.encabezado_linea1 = 'POS-iaDoS';
    config.pie_linea1 = 'Gracias por su compra';
    config.pie_linea2 = 'Desarrollado por iaDoS - iados.mx';
    config.ancho_papel = 80;
    config.columnas = 42;
    config.mostrar_marca_iados = true;
    config.fuente_familia = 'Consolas';
    config.fuente_tamano = 11;
    config.logo_posicion = 'centro';
    config.copias = 1;
    config.impresion_enabled = true;
    config.modo_impresion = 'navegador';
    config.comanda_enabled = false;
    config.comanda_header = 'ORDEN';
    config.comanda_ancho = 80;
    config.comanda_auto_print = false;
    config.comanda_mostrar_precio = true;
    config.mostrar_cliente = true;
    config.comanda_mostrar_cliente = false;
    config.comanda_copias = 1;
    return config;
  }

  saveConfig(data: Partial<TicketConfig>) {
    return this.repo.save(this.repo.create(data));
  }

  async updateConfig(id: number, data: Partial<TicketConfig>) {
    // Strip auto-managed and immutable fields; replace null/undefined numerics with their defaults
    const { id: _id, created_at, updated_at, tenant_id, empresa_id, tienda_id, ...rest } = data as any;
    const clean: any = {};
    for (const [k, v] of Object.entries(rest)) {
      if (v !== undefined) clean[k] = v;
    }
    // Garantizar que campos int no sean null (causaría constraint violation en MariaDB)
    const intDefaults: Record<string, number> = {
      ancho_papel: 80, columnas: 42, fuente_tamano: 11,
      copias: 1, comanda_ancho: 80, comanda_copias: 1,
    };
    for (const [col, def] of Object.entries(intDefaults)) {
      if (clean[col] === null || clean[col] === '' || isNaN(Number(clean[col]))) {
        clean[col] = def;
      }
    }
    await this.repo.update(id, clean);
    return this.repo.findOne({ where: { id } });
  }

  // Convierte texto con acentos/caracteres especiales a ASCII puro
  // para compatibilidad con impresoras térmicas (evita simbolos ???)
  private s(text: string): string {
    if (!text) return '';
    return text
      .normalize('NFD')                      // descompone á → a + ́
      .replace(/[\u0300-\u036f]/g, '')        // elimina diacríticos (tildes, diéresis, etc.)
      .replace(/[¡¿]/g, '')                  // "¡Gracias!" → "Gracias!" (no "?Gracias!")
      .replace(/[·•–—]/g, '-')               // separadores y guiones largos
      .replace(/[“”«»]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[^\x00-\x7F]/g, '?');         // cualquier otro no-ASCII → ?
  }

  // Linea(s) de TOTAL con conversion opcional a la moneda secundaria (referencia; el cobro
  // real siempre queda registrado en pesos). `moneda` viene de Empresa.config_especial.moneda.
  private renderTotal(totalMXN: number, w: number, moneda?: { activa?: boolean; codigo?: string; tipo_cambio_actual?: number; modo_visualizacion?: string }): string[] {
    const activa = moneda?.activa && (moneda?.tipo_cambio_actual || 0) > 0;
    if (!activa) return [this.right(`TOTAL: $${this.money(totalMXN)}`, w)];
    const codigo = moneda?.codigo || 'USD';
    const totalConvertido = totalMXN / (moneda!.tipo_cambio_actual as number);
    if (moneda?.modo_visualizacion === 'solo_secundaria') {
      return [this.right(`TOTAL: $${this.money(totalConvertido)} ${codigo}`, w)];
    }
    if (moneda?.modo_visualizacion === 'solo_base') {
      return [this.right(`TOTAL: $${this.money(totalMXN)}`, w)];
    }
    return [
      this.right(`TOTAL: $${this.money(totalMXN)} MXN`, w),
      this.right(`~ $${this.money(totalConvertido)} ${codigo}`, w),
    ];
  }

  generateTicketData(venta: any, config: TicketConfig, moneda?: { activa?: boolean; codigo?: string; tipo_cambio_actual?: number; modo_visualizacion?: string }) {
    const lines: string[] = [];
    const w = config.columnas || 42;

    if (config.encabezado_linea1) lines.push(this.center(this.s(config.encabezado_linea1), w));
    if (config.encabezado_linea2) lines.push(this.center(this.s(config.encabezado_linea2), w));
    if (config.encabezado_linea3) lines.push(this.center(this.s(config.encabezado_linea3), w));
    lines.push('='.repeat(w));
    if (venta.tipo_servicio === 'para_llevar') {
      lines.push(this.center('*** PARA LLEVAR ***', w));
      lines.push('');
    }
    lines.push(`Folio: ${venta.folio}`);
    lines.push(`Fecha: ${new Date(venta.created_at).toLocaleString('es-MX')}`);
    if (config.mostrar_cajero) lines.push(`Cajero: ${this.s(venta.usuario_nombre || 'N/A')}`);
    lines.push('-'.repeat(w));

    // Datos del cliente: mostrar cuando existan y el toggle este prendido,
    // sin importar el tipo de servicio (cubre: para_llevar, self-order, ecommerce/web).
    // `!== false` y no `=== true`: las filas de `ticket_configs` creadas antes de
    // que existiera la columna llegan con NULL y tienen que seguir imprimiendo.
    if (config.mostrar_cliente !== false &&
        (venta.cliente_nombre || venta.cliente_telefono || venta.cliente_direccion)) {
      if (venta.cliente_nombre) lines.push(`Cliente: ${this.s(venta.cliente_nombre)}`);
      if (venta.cliente_telefono) lines.push(`Tel:     ${this.s(venta.cliente_telefono)}`);
      if (venta.cliente_direccion) lines.push(`Dir:     ${this.s(venta.cliente_direccion)}`);
      lines.push('-'.repeat(w));
    }

    if (venta.notas) lines.push(`Nota: ${this.s(venta.notas)}`);

    // Encabezado productos
    lines.push(this.formatLine('Producto', 'Cant', 'Precio', 'Subt', w));
    lines.push('-'.repeat(w));

    venta.detalles?.forEach((d: any) => {
      lines.push(this.formatLine(
        this.s(d.producto_nombre).substring(0, 20),
        d.cantidad.toString(),
        `$${this.money(d.precio_unitario)}`,
        `$${this.money(d.subtotal)}`,
        w,
      ));
      if (d.notas) lines.push(`  > ${this.s(d.notas).substring(0, w - 4)}`);
    });

    lines.push('-'.repeat(w));
    lines.push(this.right(`Subtotal: $${this.money(venta.subtotal)}`, w));
    if (venta.descuento > 0) lines.push(this.right(`Descuento: -$${this.money(venta.descuento)}`, w));
    if (venta.impuestos > 0) lines.push(this.right(`Impuestos: $${this.money(venta.impuestos)}`, w));
    if (venta.propina > 0 && config.propina_en_ticket !== false) {
      lines.push(this.right(`Propina: $${this.money(venta.propina)}`, w));
    }
    lines.push(...this.renderTotal(venta.total, w, moneda));
    lines.push('='.repeat(w));

    if (venta.pago_efectivo) lines.push(`Efectivo: $${this.money(venta.pago_efectivo)}`);
    if (venta.pago_tarjeta) lines.push(`Tarjeta: $${this.money(venta.pago_tarjeta)}`);
    if (venta.cambio > 0) lines.push(`Cambio: $${this.money(venta.cambio)}`);

    lines.push('');
    if (config.pie_linea1) lines.push(this.center(this.s(config.pie_linea1), w));
    if (config.pie_linea2) lines.push(this.center(this.s(config.pie_linea2), w));
    if (config.mostrar_marca_iados) lines.push(this.center('Desarrollado por iaDoS - iados.mx', w));

    return { lines, raw: lines.join('\n') };
  }

  generatePreCuentaData(data: any, config: TicketConfig, moneda?: { activa?: boolean; codigo?: string; tipo_cambio_actual?: number; modo_visualizacion?: string }) {
    const lines: string[] = [];
    const w = config.columnas || 42;

    if (config.encabezado_linea1) lines.push(this.center(this.s(config.encabezado_linea1), w));
    if (config.encabezado_linea2) lines.push(this.center(this.s(config.encabezado_linea2), w));
    if (config.encabezado_linea3) lines.push(this.center(this.s(config.encabezado_linea3), w));
    lines.push('='.repeat(w));
    lines.push(this.center('*** PRE-CUENTA ***', w));
    lines.push('');
    if (data.mesa) lines.push(`Mesa: ${data.mesa}`);
    lines.push(`Fecha: ${new Date().toLocaleString('es-MX')}`);
    if (config.mostrar_cliente !== false && data.cliente_nombre) lines.push(`Cliente: ${this.s(data.cliente_nombre)}`);
    if (data.notas) lines.push(`Nota: ${this.s(data.notas)}`);
    lines.push('-'.repeat(w));

    lines.push(this.formatLine('Producto', 'Cant', 'Precio', 'Subt', w));
    lines.push('-'.repeat(w));

    (data.items || []).forEach((d: any) => {
      lines.push(this.formatLine(
        this.s(d.nombre || d.producto_nombre || '').substring(0, 20),
        String(d.cantidad),
        `$${this.money(d.precio || d.precio_unitario || 0)}`,
        `$${this.money(Number(d.cantidad) * Number(d.precio || d.precio_unitario || 0) - Number(d.descuento || 0))}`,
        w,
      ));
      if (d.notas) lines.push(`  > ${this.s(d.notas).substring(0, w - 4)}`);
    });

    lines.push('-'.repeat(w));
    lines.push(this.right(`Subtotal: $${this.money(data.subtotal || 0)}`, w));
    if (Number(data.descuento) > 0) lines.push(this.right(`Descuento: -$${this.money(data.descuento)}`, w));
    if (Number(data.impuestos) > 0) lines.push(this.right(`Impuestos: $${this.money(data.impuestos)}`, w));
    lines.push(...this.renderTotal(data.total || 0, w, moneda));
    lines.push('='.repeat(w));
    lines.push('');
    lines.push(this.center('** Precio sujeto a cambio **', w));
    lines.push('');
    if (config.pie_linea1) lines.push(this.center(this.s(config.pie_linea1), w));
    if (config.pie_linea2) lines.push(this.center(this.s(config.pie_linea2), w));

    return { lines, raw: lines.join('\n') };
  }

  private center(text: string, w: number): string {
    const pad = Math.max(0, Math.floor((w - text.length) / 2));
    return ' '.repeat(pad) + text;
  }

  private right(text: string, w: number): string {
    return text.padStart(w);
  }

  // Formato de dinero con separador de miles (es-MX): 60000 -> "60,000.00"
  private money(n: any): string {
    return Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private formatLine(col1: string, col2: string, col3: string, col4: string, w: number): string {
    const c1 = 20, c2 = 4, c3 = 8, c4 = 10;
    return col1.padEnd(c1) + col2.padStart(c2) + col3.padStart(c3) + col4.padStart(c4);
  }
}
