import { ReactNode, useEffect, useRef, useState, ButtonHTMLAttributes } from 'react';
import { X, HelpCircle, Loader2 } from 'lucide-react';

// Kit visual comun. Todo lo nuevo se arma con estas piezas y SOLO con colores semanticos
// (iados-text / iados-sub / iados-border / iados-card / iados-surface / iados-primary / iados-accent)
// y las clases .card / .btn-* / .input-touch, que ya cambian con el tema (oscuro, claro,
// moderno, elegante...) y con la paleta. Cambiar de plantilla = cambiar estas piezas, no cada pantalla.

const unir = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ── Boton ────────────────────────────────────────────────────────────
type Variante = 'primario' | 'secundario' | 'acento' | 'peligro' | 'exito' | 'fantasma';
const CLASE_VARIANTE: Record<Variante, string> = {
  primario: 'btn-primary',
  secundario: 'btn-secondary',
  acento: 'btn-accent',
  peligro: 'btn-danger',
  exito: 'btn-success',
  fantasma: 'btn-touch text-iados-sub hover:text-iados-text hover:bg-iados-card',
};

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  icono?: ReactNode;
  cargando?: boolean;
  chico?: boolean;
}

export function Boton({ variante = 'primario', icono, cargando, chico, className, children, disabled, ...resto }: BotonProps) {
  return (
    <button
      type="button"
      {...resto}
      disabled={disabled || cargando}
      className={unir(
        CLASE_VARIANTE[variante], 'gap-2 disabled:opacity-50 disabled:pointer-events-none',
        chico && '!min-h-[36px] !px-3 !py-1.5 !text-sm',
        className,
      )}
    >
      {cargando ? <Loader2 size={18} className="animate-spin" /> : icono}
      {children}
    </button>
  );
}

// ── Insignia (estado de un vistazo) ──────────────────────────────────
type Tono = 'neutro' | 'exito' | 'aviso' | 'peligro' | 'info';
const CLASE_TONO: Record<Tono, string> = {
  neutro: 'bg-iados-card text-iados-sub border-iados-border/50',
  exito: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  aviso: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  peligro: 'bg-red-500/15 text-red-500 border-red-500/30',
  info: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
};

export function Insignia({ tono = 'neutro', children, className }: { tono?: Tono; children: ReactNode; className?: string }) {
  return (
    <span className={unir('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold whitespace-nowrap', CLASE_TONO[tono], className)}>
      {children}
    </span>
  );
}

// ── Interruptor (toggle) ─────────────────────────────────────────────
export function Interruptor({
  activo, onCambio, etiqueta, descripcion, deshabilitado,
}: { activo: boolean; onCambio: (v: boolean) => void; etiqueta: ReactNode; descripcion?: ReactNode; deshabilitado?: boolean }) {
  return (
    <label className={unir('flex items-start gap-3 py-2 select-none', deshabilitado ? 'opacity-50' : 'cursor-pointer')}>
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        disabled={deshabilitado}
        onClick={() => onCambio(!activo)}
        className={unir(
          'relative mt-0.5 w-11 h-6 rounded-full shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-iados-secondary',
          activo ? 'bg-iados-primary' : 'bg-iados-border',
        )}
      >
        <span className={unir('absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform', activo && 'translate-x-5')} />
      </button>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-iados-text">{etiqueta}</span>
        {descripcion && <span className="block text-xs text-iados-sub mt-0.5">{descripcion}</span>}
      </span>
    </label>
  );
}

// ── Avatar (foto o iniciales) ────────────────────────────────────────
export function Avatar({ nombre, foto, tam = 56, className }: { nombre: string; foto?: string | null; tam?: number; className?: string }) {
  const [fallo, setFallo] = useState(false);
  const iniciales = String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const estilo = { width: tam, height: tam, fontSize: Math.round(tam * 0.36) };
  if (foto && !fallo) {
    return <img src={foto} alt={nombre} onError={() => setFallo(true)} style={estilo} className={unir('rounded-full object-cover shrink-0 bg-iados-card', className)} />;
  }
  return (
    <span style={estilo} className={unir('rounded-full shrink-0 flex items-center justify-center font-bold bg-iados-primary/20 text-iados-primary', className)}>
      {iniciales || '?'}
    </span>
  );
}

// ── Modal ────────────────────────────────────────────────────────────
const ANCHO = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export function Modal({
  titulo, subtitulo, icono, onCerrar, children, pie, ancho = 'md', cerrarConEsc = true,
}: {
  titulo: ReactNode; subtitulo?: ReactNode; icono?: ReactNode; onCerrar: () => void;
  children: ReactNode; pie?: ReactNode; ancho?: keyof typeof ANCHO; cerrarConEsc?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[150] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
      // Lo que se teclee aqui no debe disparar los atajos del POS.
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && cerrarConEsc) { e.preventDefault(); onCerrar(); } }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
    >
      <div role="dialog" aria-modal="true" className={unir('card w-full rounded-b-none sm:rounded-2xl max-h-[92vh] flex flex-col', ANCHO[ancho])}>
        <div className="flex items-start gap-3 pb-3">
          {icono && <div className="w-11 h-11 rounded-xl bg-iados-primary/15 text-iados-primary flex items-center justify-center shrink-0">{icono}</div>}
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold leading-tight text-iados-text">{titulo}</h2>
            {subtitulo && <p className="text-sm text-iados-sub mt-0.5">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="p-2 -m-1 rounded-lg text-iados-sub hover:text-iados-text hover:bg-iados-card">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0">{children}</div>
        {pie && <div className="flex gap-2 pt-4">{pie}</div>}
      </div>
    </div>
  );
}

// ── Tarjeta ──────────────────────────────────────────────────────────
export function Tarjeta({
  titulo, subtitulo, acciones, children, className,
}: { titulo?: ReactNode; subtitulo?: ReactNode; acciones?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={unir('card', className)}>
      {(titulo || acciones) && (
        <header className="flex items-start gap-3 mb-3">
          <div className="flex-1 min-w-0">
            {titulo && <h3 className="font-bold text-iados-text">{titulo}</h3>}
            {subtitulo && <p className="text-sm text-iados-sub mt-0.5">{subtitulo}</p>}
          </div>
          {acciones && <div className="flex gap-2 shrink-0">{acciones}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

// ── Vacio (sin datos todavia) ────────────────────────────────────────
export function Vacio({ icono, titulo, texto, accion }: { icono?: ReactNode; titulo: ReactNode; texto?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 py-10 px-4">
      {icono && <div className="w-14 h-14 rounded-2xl bg-iados-card text-iados-sub flex items-center justify-center mb-1">{icono}</div>}
      <p className="font-semibold text-iados-text">{titulo}</p>
      {texto && <p className="text-sm text-iados-sub max-w-sm">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

// ── Ayuda (el "?" de cada pantalla) ──────────────────────────────────
export function Ayuda({ titulo, children, alinear = 'derecha' }: { titulo: ReactNode; children: ReactNode; alinear?: 'izquierda' | 'derecha' }) {
  const [abierta, setAbierta] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierta(false); };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierta]);
  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        aria-label="¿Cómo funciona?"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-iados-sub hover:text-iados-text hover:bg-iados-card"
      >
        <HelpCircle size={16} /> <span className="hidden sm:inline">¿Cómo funciona?</span>
      </button>
      {abierta && (
        <div
          className={unir('absolute top-full mt-2 z-[160] w-80 max-w-[85vw] card shadow-2xl text-left', alinear === 'derecha' ? 'right-0' : 'left-0')}
          onKeyDown={(e) => { if (e.key === 'Escape') setAbierta(false); }}
        >
          <p className="font-bold text-iados-text mb-2">{titulo}</p>
          <div className="text-sm text-iados-sub space-y-2 leading-relaxed">{children}</div>
        </div>
      )}
    </div>
  );
}

// ── Aviso (mensaje con color e icono; el color nunca va solo) ────────
const CLASE_AVISO: Record<Tono, string> = {
  neutro: 'bg-iados-card border-iados-border/60 text-iados-text',
  exito: 'bg-emerald-500/10 border-emerald-500/40 text-iados-text',
  aviso: 'bg-amber-500/10 border-amber-500/40 text-iados-text',
  peligro: 'bg-red-500/10 border-red-500/40 text-iados-text',
  info: 'bg-sky-500/10 border-sky-500/40 text-iados-text',
};
const CLASE_ICONO_TONO: Record<Tono, string> = {
  neutro: 'text-iados-sub', exito: 'text-emerald-500', aviso: 'text-amber-500', peligro: 'text-red-500', info: 'text-sky-500',
};

export function Aviso({ tono = 'info', icono, titulo, children, className }: {
  tono?: Tono; icono?: ReactNode; titulo?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <div role={tono === 'peligro' ? 'alert' : 'status'} className={unir('flex items-start gap-3 rounded-xl border p-3', CLASE_AVISO[tono], className)}>
      {icono && <span className={unir('shrink-0 mt-0.5', CLASE_ICONO_TONO[tono])}>{icono}</span>}
      <div className="min-w-0 flex-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className={unir('text-sm', titulo ? 'text-iados-sub mt-0.5' : '')}>{children}</div>}
      </div>
    </div>
  );
}

// ── Cifra (numero grande con su etiqueta) ────────────────────────────
export function Cifra({ etiqueta, valor, nota, tono = 'neutro', className }: {
  etiqueta: ReactNode; valor: ReactNode; nota?: ReactNode; tono?: Tono; className?: string;
}) {
  return (
    <div className={unir('rounded-xl bg-iados-card/60 border border-iados-border/40 p-3 min-w-0', className)}>
      <p className="text-xs uppercase tracking-wide text-iados-sub">{etiqueta}</p>
      <p className={unir('text-2xl font-bold tabular-nums leading-tight mt-0.5', tono === 'neutro' ? 'text-iados-text' : CLASE_ICONO_TONO[tono])}>{valor}</p>
      {nota && <p className="text-xs text-iados-sub mt-0.5">{nota}</p>}
    </div>
  );
}

// ── Barra de avance ──────────────────────────────────────────────────
export function Barra({ valor, max, className }: { valor: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (valor / max) * 100)) : 0;
  return (
    <div className={unir('h-2.5 rounded-full bg-iados-border/50 overflow-hidden', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-iados-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
