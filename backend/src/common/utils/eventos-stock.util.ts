import { EventEmitter } from 'events';

/**
 * Aviso interno de "cambió el stock de estos productos". Lo emite la venta (u otro
 * proceso) y lo escucha la conexión con la tienda en línea para mandar el stock nuevo
 * sin esperar a la conciliación periódica. Si nadie escucha, no pasa nada.
 */
export interface CambioStock {
  empresa_id: number;
  tienda_id?: number | null;
  producto_ids: number[];
}

export const eventosStock = new EventEmitter();
eventosStock.setMaxListeners(20);

export function emitirCambioStock(c: CambioStock): void {
  if (!c?.empresa_id || !c.producto_ids?.length) return;
  // setImmediate: nunca retrasa ni rompe la respuesta de la venta.
  setImmediate(() => {
    try { eventosStock.emit('cambio', c); } catch { /* sin efecto en la venta */ }
  });
}
