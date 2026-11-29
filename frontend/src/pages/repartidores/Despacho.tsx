import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Bike, ScanLine, CheckCircle2, AlertTriangle, Printer, Wallet, Flag, Info, MapPin, Phone } from 'lucide-react';
import { repartidoresCtlApi } from '../../api/endpoints';
import { printTicket } from '../../utils/printTicket';
import { configTicketCache } from '../../utils/ticketOffline';
import { money } from '../../utils/money';
import { sonar } from '../../utils/sonido';
import { Avatar, Aviso, Ayuda, Boton, Cifra, Insignia, Tarjeta, Vacio } from '../../components/ui/kit';

// Modo Despacho: la cajera solo cobró. Aquí se escanea el gafete del repartidor y luego
// cada ticket que se lleva; cada pedido se le carga en el momento.
// El mismo lector sirve para liquidar: en "Liquidar", escanear el gafete abre su cuenta.

interface Rep { id: number; nombre: string; codigo: string; activo: boolean; telefono?: string | null }
interface Pedido {
  id: number; folio: string; cliente_nombre?: string | null; cliente_direccion?: string | null;
  cliente_telefono?: string | null; total: number; efectivo: number; metodo_pago?: string | null;
}
type Mensaje = { tono: 'exito' | 'aviso' | 'peligro' | 'info'; titulo: string; texto?: string };

const soloAlfa = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** El lector a veces cambia o quita los guiones; los folios sin internet se rearman (OFF-XXXX-YYYY). */
function leerTicket(crudo: string): { folio?: string; folio_offline?: string } {
  const s = soloAlfa(crudo);
  if (/^OFF[A-Z0-9]{5,}$/.test(s)) return { folio_offline: `OFF-${s.slice(3, -4)}-${s.slice(-4)}` };
  return { folio: s };
}

function imprimirHojaRuta(rep: Rep, pedidos: Pedido[]) {
  const cfg = configTicketCache() || {};
  const w = cfg.columnas || (Number(cfg.ancho_papel) === 58 ? 32 : 42);
  const lr = (a: string, b: string) => a + ' '.repeat(Math.max(1, w - a.length - b.length)) + b;
  const centro = (t: string) => ' '.repeat(Math.max(0, Math.floor((w - t.length) / 2))) + t;
  const raya = '-'.repeat(w);
  const cortar = (t: string) => {
    const out: string[] = [];
    let s = String(t || '').trim();
    while (s.length > w) { out.push(s.slice(0, w)); s = s.slice(w); }
    if (s) out.push(s);
    return out;
  };
  const l: string[] = [centro('HOJA DE RUTA'), raya];
  l.push(`Repartidor: ${rep.nombre}`.slice(0, w));
  l.push(`Salida: ${new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}`);
  l.push(raya);
  pedidos.forEach((p, i) => {
    const cobrar = Number(p.efectivo) > 0 ? `COBRAR $${money(p.efectivo)}` : 'PAGADO';
    l.push(lr(`${i + 1}. ${p.folio}`.slice(0, w - cobrar.length - 1), cobrar));
    if (p.cliente_nombre) l.push(...cortar(`   ${p.cliente_nombre}`));
    if (p.cliente_direccion) l.push(...cortar(`   ${p.cliente_direccion}`));
    if (p.cliente_telefono) l.push(`   Tel: ${p.cliente_telefono}`.slice(0, w));
    l.push('');
  });
  l.push(raya);
  l.push(lr('Pedidos:', String(pedidos.length)));
  l.push(lr('Total a cobrar:', `$${money(pedidos.reduce((s, p) => s + Number(p.efectivo || 0), 0))}`));
  l.push('', 'Firma repartidor: ____________', '');
  printTicket(l.join('\n'), cfg.ancho_papel, cfg.fuente_familia, cfg.fuente_tamano, null, cfg.logo_posicion, 1, cfg.modo_impresion);
}

export default function Despacho({ hojaRuta, onLiquidar }: { hojaRuta: boolean; onLiquidar: (repartidorId: number) => void }) {
  const [modo, setModo] = useState<'despachar' | 'liquidar'>('despachar');
  const [reps, setReps] = useState<Rep[]>([]);
  const [rep, setRep] = useState<Rep | null>(null);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [resumen, setResumen] = useState<{ pedidos: number; efectivo: number } | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const ultimo = useRef<{ codigo: string; t: number }>({ codigo: '', t: 0 });
  // Lo que se lee en cada escaneo usa el estado más reciente, aunque lleguen varios seguidos.
  const estado = useRef({ rep, pedidos, modo, reps });
  estado.current = { rep, pedidos, modo, reps };

  useEffect(() => {
    repartidoresCtlApi.repartidores()
      .then(({ data }) => setReps(Array.isArray(data) ? data : []))
      .catch(() => toast.error('No se pudo cargar la lista de repartidores'));
  }, []);

  const enfocar = useCallback(() => { setTimeout(() => entrada.current?.focus(), 0); }, []);
  useEffect(() => { enfocar(); }, [modo, enfocar]);

  const terminar = useCallback((imprimir: boolean) => {
    const { rep: r, pedidos: ps } = estado.current;
    if (r && ps.length && imprimir) {
      try { imprimirHojaRuta(r, ps); } catch { toast.error('No se pudo imprimir la hoja de ruta'); }
    }
    setRep(null); setPedidos([]); setResumen(null);
    setMensaje(r && ps.length ? { tono: 'exito', titulo: `Listo: ${r.nombre} salió con ${ps.length} pedido(s)` } : null);
    enfocar();
  }, [enfocar]);

  const procesar = useCallback(async (crudo: string) => {
    const codigo = soloAlfa(crudo);
    if (!codigo) return;
    const ahora = Date.now();
    if (ultimo.current.codigo === codigo && ahora - ultimo.current.t < 1200) return; // doble lectura de la pistola
    ultimo.current = { codigo, t: ahora };

    const { rep: actual, pedidos: ps, modo: m, reps: lista } = estado.current;
    const gafete = lista.find((r) => soloAlfa(r.codigo) === codigo);

    if (gafete) {
      if (!gafete.activo) {
        sonar('error');
        setMensaje({ tono: 'peligro', titulo: `${gafete.nombre} está dado de baja`, texto: 'Actívalo en "Repartidores y QR".' });
        return;
      }
      if (m === 'liquidar') { sonar('ok'); onLiquidar(gafete.id); return; }
      if (actual && actual.id === gafete.id) { sonar('aviso'); setMensaje({ tono: 'info', titulo: `Sigue el despacho de ${gafete.nombre}`, texto: 'Escanea sus tickets.' }); return; }
      if (actual && ps.length) terminar(hojaRuta); // cambió de repartidor: se cierra el anterior
      setRep(gafete); setPedidos([]); setResumen(null);
      sonar('ok');
      setMensaje({ tono: 'info', titulo: `Repartidor: ${gafete.nombre}`, texto: 'Ahora escanea cada ticket que se lleva.' });
      return;
    }

    if (m === 'liquidar') {
      sonar('error');
      setMensaje({ tono: 'peligro', titulo: 'Eso no es un gafete', texto: 'Para liquidar, escanea el gafete del repartidor.' });
      return;
    }
    if (!actual) {
      sonar('error');
      setMensaje({ tono: 'peligro', titulo: 'Primero el gafete', texto: 'Escanea el gafete del repartidor y luego sus tickets.' });
      return;
    }

    const ticket = leerTicket(crudo);
    setOcupado(true);
    try {
      const { data } = await repartidoresCtlApi.asignar({ repartidor_id: actual.id, ...ticket, origen: 'despacho' });
      const a = data.asignacion || {};
      const p: Pedido = {
        id: Number(a.id), folio: a.folio, cliente_nombre: a.cliente_nombre, cliente_direccion: a.cliente_direccion,
        cliente_telefono: data.cliente_telefono || null, total: Number(a.total || 0), efectivo: Number(a.efectivo || 0), metodo_pago: a.metodo_pago,
      };
      if (estado.current.rep?.id !== actual.id) return; // cambiaron de repartidor mientras respondía
      setPedidos((prev) => (prev.some((x) => x.id === p.id) ? prev : [p, ...prev]));
      setResumen(data.resumen || null);
      if (data.ya_estaba) {
        sonar('aviso');
        setMensaje({ tono: 'aviso', titulo: `El ${p.folio} ya estaba con ${actual.nombre}`, texto: 'No se cargó dos veces.' });
      } else {
        sonar('ok');
        setMensaje({ tono: 'exito', titulo: `${p.folio} cargado a ${actual.nombre}`, texto: Number(p.efectivo) > 0 ? `Cobrar $${money(p.efectivo)}` : 'Ya pagado' });
      }
    } catch (e: any) {
      sonar('error');
      const st = e?.response?.status;
      let texto = e?.response?.data?.message || 'Revisa la conexión e intenta de nuevo.';
      if (st === 404 && ticket.folio_offline) texto = 'Ese ticket se cobró sin internet y aún no sube al servidor. Intenta en un momento.';
      else if (st === 404) texto = 'No encontré ese ticket en esta sucursal; revisa que se haya cobrado.';
      setMensaje({ tono: 'peligro', titulo: st === 409 ? 'Ese pedido ya lo lleva otro repartidor' : 'No se pudo cargar el ticket', texto: Array.isArray(texto) ? texto.join(', ') : texto });
    } finally {
      setOcupado(false);
    }
  }, [hojaRuta, onLiquidar, terminar]);

  const enviar = () => {
    const v = texto;
    setTexto('');
    if (!v.trim()) return;
    cola.current = cola.current.then(() => procesar(v)).catch(() => undefined);
  };

  const porCobrar = pedidos.reduce((s, p) => s + Number(p.efectivo || 0), 0);

  return (
    <div className="space-y-4" onClick={(e) => { if ((e.target as HTMLElement).closest('button,input,a,label')) return; enfocar(); }}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-iados-border/60 p-1 bg-iados-surface" role="tablist" aria-label="Qué vas a hacer">
          {([['despachar', 'Despachar', Bike], ['liquidar', 'Liquidar', Wallet]] as const).map(([k, label, Icono]) => (
            <button
              key={k}
              role="tab"
              aria-selected={modo === k}
              onClick={() => { if (k !== modo) { if (k === 'liquidar' && pedidos.length) terminar(hojaRuta); setModo(k); setMensaje(null); } }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold ${modo === k ? 'bg-iados-primary text-white' : 'text-iados-sub hover:text-iados-text'}`}
            >
              <Icono size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          <Ayuda titulo="¿Cómo se despacha?">
            <p><strong>1.</strong> Escanea el gafete del repartidor: aparece su nombre en grande.</p>
            <p><strong>2.</strong> Escanea cada ticket que se lleva. Suena un tono de OK y el pedido queda a su nombre.</p>
            <p><strong>3.</strong> Toca <strong>Terminar</strong>{hojaRuta ? ': se imprime su hoja de ruta con direcciones y lo que debe cobrar.' : '.'}</p>
            <p>Para liquidar, cambia a <strong>Liquidar</strong> y escanea su gafete cuando regrese.</p>
          </Ayuda>
        </div>
      </div>

      <div className="card">
        <label htmlFor="despacho-scan" className="flex items-center gap-2 text-sm font-semibold text-iados-text mb-2">
          <ScanLine size={18} className="text-iados-primary" />
          {modo === 'liquidar'
            ? 'Escanea el gafete del repartidor que regresó'
            : rep ? `Escanea los tickets de ${rep.nombre}` : 'Escanea el gafete del repartidor'}
        </label>
        <input
          id="despacho-scan"
          ref={entrada}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } }}
          autoComplete="off"
          spellCheck={false}
          placeholder="Pasa la pistola o escribe el folio y presiona Enter"
          className="input-touch w-full text-xl font-mono tracking-wide"
        />
        {mensaje && (
          <Aviso
            className="mt-3"
            tono={mensaje.tono}
            titulo={mensaje.titulo}
            icono={mensaje.tono === 'exito' ? <CheckCircle2 size={22} /> : mensaje.tono === 'info' ? <Info size={22} /> : <AlertTriangle size={22} />}
          >
            {mensaje.texto}
          </Aviso>
        )}
      </div>

      {modo === 'despachar' && (rep ? (
        <Tarjeta>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar nombre={rep.nombre} tam={72} />
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-iados-sub">Despachando a</p>
              <p className="text-3xl font-bold text-iados-text truncate">{rep.nombre}</p>
              {resumen && resumen.pedidos > pedidos.length && (
                <p className="text-sm text-iados-sub">En total lleva {resumen.pedidos} pedido(s) sin liquidar · ${money(resumen.efectivo)} por entregar</p>
              )}
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              {hojaRuta || !pedidos.length ? null : (
                <Boton variante="secundario" icono={<Printer size={18} />} onClick={() => imprimirHojaRuta(rep, pedidos)}>Hoja de ruta</Boton>
              )}
              <Boton variante="exito" icono={<Flag size={18} />} onClick={() => terminar(hojaRuta)} className="flex-1 sm:flex-none">
                Terminar{hojaRuta && pedidos.length ? ' e imprimir' : ''}
              </Boton>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <Cifra etiqueta="Pedidos en esta salida" valor={pedidos.length} />
            <Cifra etiqueta="Por cobrar en efectivo" valor={`$${money(porCobrar)}`} tono="aviso" />
          </div>
          {pedidos.length > 0 ? (
            <ul className="mt-4 divide-y divide-iados-border/40" aria-live="polite">
              {pedidos.map((p) => (
                <li key={p.id} className="py-2.5 flex items-start gap-3">
                  <CheckCircle2 size={18} className="text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold text-iados-text">{p.folio}</p>
                    {p.cliente_nombre && <p className="text-sm text-iados-text truncate">{p.cliente_nombre}</p>}
                    {p.cliente_direccion && <p className="text-xs text-iados-sub flex items-center gap-1 truncate"><MapPin size={12} /> {p.cliente_direccion}</p>}
                    {p.cliente_telefono && <p className="text-xs text-iados-sub flex items-center gap-1"><Phone size={12} /> {p.cliente_telefono}</p>}
                  </div>
                  {Number(p.efectivo) > 0
                    ? <span className="tabular-nums font-bold text-iados-text">${money(p.efectivo)}</span>
                    : <Insignia tono="exito">Pagado</Insignia>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-iados-sub">Todavía no escaneas tickets.</p>
          )}
          {ocupado && <p className="mt-2 text-xs text-iados-sub">Cargando…</p>}
        </Tarjeta>
      ) : (
        <div className="card">
          <Vacio
            icono={<Bike size={28} />}
            titulo="Esperando un repartidor"
            texto="Cuando llegue, escanea su gafete. Después escanea los tickets que se lleva."
          />
        </div>
      ))}

      {modo === 'liquidar' && (
        <div className="card">
          <Vacio
            icono={<Wallet size={28} />}
            titulo="¿Quién regresó?"
            texto="Escanea su gafete y se abre lo que debe entregar, para contarlo."
          />
        </div>
      )}
    </div>
  );
}
