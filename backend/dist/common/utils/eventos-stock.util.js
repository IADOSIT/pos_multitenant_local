"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventosStock = void 0;
exports.emitirCambioStock = emitirCambioStock;
const events_1 = require("events");
exports.eventosStock = new events_1.EventEmitter();
exports.eventosStock.setMaxListeners(20);
function emitirCambioStock(c) {
    if (!c?.empresa_id || !c.producto_ids?.length)
        return;
    setImmediate(() => {
        try {
            exports.eventosStock.emit('cambio', c);
        }
        catch { }
    });
}
//# sourceMappingURL=eventos-stock.util.js.map