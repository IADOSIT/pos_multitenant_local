import { EventEmitter } from 'events';
export interface CambioStock {
    empresa_id: number;
    tienda_id?: number | null;
    producto_ids: number[];
}
export declare const eventosStock: EventEmitter<[never]>;
export declare function emitirCambioStock(c: CambioStock): void;
