"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.moverStock = moverStock;
exports.stockDisponible = stockDisponible;
async function moverStock(manager, p) {
    const cantidad = Number(p.cantidad);
    if (!p.producto_id || !Number.isFinite(cantidad) || cantidad === 0)
        return;
    const [prod] = await manager.query('SELECT id, controla_stock, stock_actual, nombre, sku FROM productos WHERE id = ? AND tenant_id = ? FOR UPDATE', [p.producto_id, p.tenant_id]);
    if (!prod?.controla_stock)
        return;
    let stockAnterior;
    let stockNuevo;
    if (p.inventario_compartido) {
        const [pt] = await manager.query('SELECT id, stock FROM producto_tienda WHERE producto_id = ? AND tienda_id = ? FOR UPDATE', [prod.id, p.tienda_id]);
        stockAnterior = Number(pt?.stock || 0);
        stockNuevo = stockAnterior + cantidad;
        if (pt) {
            await manager.query('UPDATE producto_tienda SET stock = ? WHERE id = ?', [stockNuevo, pt.id]);
        }
        else {
            await manager.query('INSERT INTO producto_tienda (tenant_id, tienda_id, producto_id, stock, disponible) VALUES (?, ?, ?, ?, 1)', [p.tenant_id, p.tienda_id, prod.id, stockNuevo]);
        }
    }
    else {
        stockAnterior = Number(prod.stock_actual || 0);
        stockNuevo = stockAnterior + cantidad;
        await manager.query('UPDATE productos SET stock_actual = ? WHERE id = ?', [stockNuevo, prod.id]);
    }
    await manager.query(`INSERT INTO movimientos_inventario
      (tenant_id, empresa_id, tienda_id, producto_id, producto_nombre, producto_sku,
       tipo, cantidad, stock_anterior, stock_nuevo, concepto, usuario_id, usuario_nombre)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        p.tenant_id, p.empresa_id, p.tienda_id,
        prod.id, prod.nombre, prod.sku || '',
        p.tipo || (cantidad > 0 ? 'entrada' : 'salida'),
        Math.abs(cantidad), stockAnterior, stockNuevo,
        String(p.concepto || '').slice(0, 500),
        p.usuario_id ?? 0,
        p.usuario_nombre || 'Sistema',
    ]);
}
async function stockDisponible(db, p) {
    const [prod] = p.inventario_compartido
        ? await db.query(`SELECT p.controla_stock, p.nombre, COALESCE(pt.stock, 0) AS stock
           FROM productos p
           LEFT JOIN producto_tienda pt ON pt.producto_id = p.id AND pt.tienda_id = ?
          WHERE p.id = ? AND p.tenant_id = ?`, [p.tienda_id, p.producto_id, p.tenant_id])
        : await db.query('SELECT controla_stock, nombre, stock_actual AS stock FROM productos WHERE id = ? AND tenant_id = ?', [p.producto_id, p.tenant_id]);
    if (!prod)
        return null;
    return { controla_stock: !!prod.controla_stock, stock: Number(prod.stock || 0), nombre: prod.nombre };
}
//# sourceMappingURL=stock.util.js.map