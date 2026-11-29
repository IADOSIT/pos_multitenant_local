/**
 * Mueve el stock de un producto con la misma regla que usa una venta normal:
 * - con `inventario_compartido`, el stock que manda es el de la tienda (producto_tienda);
 * - sin él, el de la empresa (productos.stock_actual).
 * Deja su renglón en movimientos_inventario. Si el producto no controla stock, no hace nada.
 *
 * Debe llamarse dentro de una transacción (`manager`), porque bloquea las filas con FOR UPDATE.
 * `cantidad` > 0 es entrada; < 0 es salida.
 */
export async function moverStock(
  manager: { query: (...a: any[]) => Promise<any> },
  p: {
    tenant_id: number;
    empresa_id: number;
    tienda_id: number;
    producto_id: number;
    cantidad: number;
    concepto: string;
    usuario_id?: number | null;
    usuario_nombre?: string | null;
    inventario_compartido: boolean;
    tipo?: 'entrada' | 'salida' | 'devolucion' | 'ajuste';
  },
): Promise<void> {
  const cantidad = Number(p.cantidad);
  if (!p.producto_id || !Number.isFinite(cantidad) || cantidad === 0) return;
  const [prod] = await manager.query(
    'SELECT id, controla_stock, stock_actual, nombre, sku FROM productos WHERE id = ? AND tenant_id = ? FOR UPDATE',
    [p.producto_id, p.tenant_id],
  );
  if (!prod?.controla_stock) return;

  let stockAnterior: number;
  let stockNuevo: number;
  if (p.inventario_compartido) {
    const [pt] = await manager.query(
      'SELECT id, stock FROM producto_tienda WHERE producto_id = ? AND tienda_id = ? FOR UPDATE',
      [prod.id, p.tienda_id],
    );
    stockAnterior = Number(pt?.stock || 0);
    stockNuevo = stockAnterior + cantidad;
    if (pt) {
      await manager.query('UPDATE producto_tienda SET stock = ? WHERE id = ?', [stockNuevo, pt.id]);
    } else {
      await manager.query(
        'INSERT INTO producto_tienda (tenant_id, tienda_id, producto_id, stock, disponible) VALUES (?, ?, ?, ?, 1)',
        [p.tenant_id, p.tienda_id, prod.id, stockNuevo],
      );
    }
  } else {
    stockAnterior = Number(prod.stock_actual || 0);
    stockNuevo = stockAnterior + cantidad;
    await manager.query('UPDATE productos SET stock_actual = ? WHERE id = ?', [stockNuevo, prod.id]);
  }

  await manager.query(
    `INSERT INTO movimientos_inventario
      (tenant_id, empresa_id, tienda_id, producto_id, producto_nombre, producto_sku,
       tipo, cantidad, stock_anterior, stock_nuevo, concepto, usuario_id, usuario_nombre)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      p.tenant_id, p.empresa_id, p.tienda_id,
      prod.id, prod.nombre, prod.sku || '',
      p.tipo || (cantidad > 0 ? 'entrada' : 'salida'),
      Math.abs(cantidad), stockAnterior, stockNuevo,
      String(p.concepto || '').slice(0, 500),
      p.usuario_id ?? 0,
      p.usuario_nombre || 'Sistema',
    ],
  );
}

/** Stock disponible de un producto en la tienda (o en la empresa sin inventario compartido). */
export async function stockDisponible(
  db: { query: (...a: any[]) => Promise<any> },
  p: { tenant_id: number; tienda_id: number; producto_id: number; inventario_compartido: boolean },
): Promise<{ controla_stock: boolean; stock: number; nombre: string } | null> {
  const [prod] = p.inventario_compartido
    ? await db.query(
        `SELECT p.controla_stock, p.nombre, COALESCE(pt.stock, 0) AS stock
           FROM productos p
           LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
          WHERE p.id = ? AND p.tenant_id = ?`,
        [p.tienda_id, p.producto_id, p.tenant_id],
      )
    : await db.query(
        'SELECT controla_stock, nombre, stock_actual AS stock FROM productos WHERE id = ? AND tenant_id = ?',
        [p.producto_id, p.tenant_id],
      );
  if (!prod) return null;
  return { controla_stock: !!prod.controla_stock, stock: Number(prod.stock || 0), nombre: prod.nombre };
}
