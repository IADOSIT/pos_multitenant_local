import { Minus, Plus } from 'lucide-react';
import { money } from '../../utils/money';

// Mismas denominaciones que valida el servidor (repartidores-control.service.ts → DENOMINACIONES).
export const DENOMINACIONES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5];
const BILLETES = DENOMINACIONES.filter((d) => d >= 20);
const MONEDAS = DENOMINACIONES.filter((d) => d < 20);

export type Conteo = Record<string, number>;

export function totalDeConteo(c: Conteo): number {
  return Math.round(Object.entries(c).reduce((s, [d, n]) => s + Number(d) * (Number(n) || 0), 0) * 100) / 100;
}

/** Conteo limpio para el servidor: solo cantidades mayores a cero. */
export function conteoParaEnviar(c: Conteo): Conteo {
  return Object.fromEntries(Object.entries(c).filter(([, n]) => Number(n) > 0).map(([d, n]) => [d, Math.floor(Number(n))]));
}

const etiqueta = (d: number) => (d < 1 ? '50¢' : `$${d.toLocaleString('es-MX')}`);

function Fila({ d, n, onCambio }: { d: number; n: number; onCambio: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-iados-border/50 bg-iados-card/40 p-2">
      <span className="w-16 font-bold tabular-nums text-iados-text">{etiqueta(d)}</span>
      <button type="button" onClick={() => onCambio(Math.max(0, n - 1))} className="p-2 rounded-lg hover:bg-iados-card text-iados-sub" aria-label={`Quitar uno de ${etiqueta(d)}`}>
        <Minus size={16} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        value={n || ''}
        placeholder="0"
        onChange={(e) => onCambio(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        onFocus={(e) => e.target.select()}
        aria-label={`Cantidad de ${etiqueta(d)}`}
        className="input-touch w-16 text-center tabular-nums !px-1"
      />
      <button type="button" onClick={() => onCambio(n + 1)} className="p-2 rounded-lg hover:bg-iados-card text-iados-text" aria-label={`Agregar uno de ${etiqueta(d)}`}>
        <Plus size={16} />
      </button>
      <span className="ml-auto text-sm tabular-nums text-iados-sub">{n ? `$${money(d * n)}` : ''}</span>
    </div>
  );
}

export default function ConteoBilletes({ conteo, onCambio }: { conteo: Conteo; onCambio: (c: Conteo) => void }) {
  const poner = (d: number, v: number) => onCambio({ ...conteo, [String(d)]: v });
  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs uppercase tracking-wide text-iados-sub mb-1.5">Billetes</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {BILLETES.map((d) => <Fila key={d} d={d} n={Number(conteo[String(d)] || 0)} onCambio={(v) => poner(d, v)} />)}
        </div>
      </div>
      <div>
        <p className="text-xs uppercase tracking-wide text-iados-sub mb-1.5">Monedas</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {MONEDAS.map((d) => <Fila key={d} d={d} n={Number(conteo[String(d)] || 0)} onCambio={(v) => poner(d, v)} />)}
        </div>
      </div>
    </div>
  );
}
