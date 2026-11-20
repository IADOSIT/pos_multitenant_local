import { Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { Sparkles, X, Send, Mic, Square, Volume2, VolumeX, Trash2, Loader2, AlertTriangle, Database } from 'lucide-react';
import { useAsistenteIaStore, MensajeAsistente } from '../../store/asistenteIa.store';
import { crearDictado, soportaDictado, soportaLectura } from './voz';

const SUGERENCIAS = [
  '¿Cuánto vendí hoy?',
  'Compara las ventas de hoy contra ayer',
  '¿Cuáles son los 10 productos más vendidos de esta semana?',
  '¿Qué productos están por agotarse?',
  '¿Cómo va la caja?',
  '¿Cuáles son mis horas pico este mes?',
  '¿Cuánto vendió cada cajero hoy?',
  '¿Qué pedidos siguen abiertos?',
];

// Formato ligero: **negritas**, listas con guion y títulos con #. Sin HTML crudo.
function enLinea(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4
      ? <strong key={i} className="text-white">{p.slice(2, -2)}</strong>
      : <Fragment key={i}>{p}</Fragment>,
  );
}

function Formato({ texto }: { texto: string }) {
  const bloques: ReactNode[] = [];
  let lista: string[] = [];
  const cerrarLista = () => {
    if (!lista.length) return;
    const items = lista;
    lista = [];
    bloques.push(
      <ul key={`l${bloques.length}`} className="list-disc pl-5 space-y-0.5">
        {items.map((it, i) => <li key={i}>{enLinea(it)}</li>)}
      </ul>,
    );
  };
  // Tablas con barras: la primera fila es el encabezado y la fila de guiones se omite.
  let filas: string[][] = [];
  const cerrarTabla = () => {
    if (!filas.length) return;
    const [enc, ...cuerpo] = filas;
    filas = [];
    bloques.push(
      <div key={`g${bloques.length}`} className="overflow-x-auto">
        <table className="text-xs border-collapse">
          <thead>
            <tr>{enc.map((c, i) => <th key={i} className="text-left font-semibold text-white px-2 py-1 border-b border-slate-600">{enLinea(c)}</th>)}</tr>
          </thead>
          <tbody>
            {cuerpo.map((f, i) => (
              <tr key={i}>{f.map((c, j) => <td key={j} className="px-2 py-1 border-b border-slate-700/60 tabular-nums">{enLinea(c)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
  };
  texto.split('\n').forEach((linea) => {
    const l = linea.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(l)) {
      cerrarLista();
      const celdas = l.trim().slice(1, -1).split('|').map((c) => c.trim());
      if (!celdas.every((c) => /^:?-{2,}:?$/.test(c))) filas.push(celdas);
      return;
    }
    cerrarTabla();
    const item = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (item) { lista.push(item[1]); return; }
    cerrarLista();
    if (!l.trim()) return;
    const titulo = l.match(/^#{1,6}\s+(.*)$/);
    if (titulo) { bloques.push(<p key={`t${bloques.length}`} className="font-semibold text-white">{enLinea(titulo[1])}</p>); return; }
    bloques.push(<p key={`p${bloques.length}`}>{enLinea(l)}</p>);
  });
  cerrarLista();
  cerrarTabla();
  return <div className="space-y-1.5">{bloques}</div>;
}

function Burbuja({ m }: { m: MensajeAsistente }) {
  const voz = useAsistenteIaStore((s) => s.voz);
  const hablando = useAsistenteIaStore((s) => s.hablando);
  const leer = useAsistenteIaStore((s) => s.leer);
  const detenerVoz = useAsistenteIaStore((s) => s.detenerVoz);

  if (m.rol === 'usuario') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-iados-primary text-white px-3.5 py-2 text-sm whitespace-pre-wrap break-words">{m.texto}</div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className={`max-w-[92%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm leading-relaxed break-words border ${
        m.error ? 'bg-red-950/40 border-red-800/60 text-red-200' : 'bg-iados-card border-slate-700 text-slate-200'
      }`}>
        {m.error && <AlertTriangle size={14} className="inline mr-1.5 -mt-0.5" />}
        <Formato texto={m.texto} />
        {!m.error && (
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            {!!m.consultas?.length && (
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <Database size={11} /> {m.consultas.join(' · ')}
              </span>
            )}
            {voz && soportaLectura() && (
              <button
                type="button"
                onClick={() => (hablando === m.id ? detenerVoz() : leer(m))}
                className="ml-auto text-[11px] text-slate-400 hover:text-iados-secondary flex items-center gap-1"
              >
                {hablando === m.id ? <><Square size={11} /> Detener</> : <><Volume2 size={12} /> Escuchar</>}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function PanelAsistente() {
  const listo = useAsistenteIaStore((s) => s.listo);
  const motivo = useAsistenteIaStore((s) => s.motivo);
  const voz = useAsistenteIaStore((s) => s.voz);
  const mensajes = useAsistenteIaStore((s) => s.mensajes);
  const enviando = useAsistenteIaStore((s) => s.enviando);
  const leerSiempre = useAsistenteIaStore((s) => s.leerSiempre);
  const enviar = useAsistenteIaStore((s) => s.enviar);
  const cerrar = useAsistenteIaStore((s) => s.cerrar);
  const limpiar = useAsistenteIaStore((s) => s.limpiar);
  const setLeerSiempre = useAsistenteIaStore((s) => s.setLeerSiempre);

  const [texto, setTexto] = useState('');
  const [escuchando, setEscuchando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const finRef = useRef<HTMLDivElement>(null);
  const entradaRef = useRef<HTMLTextAreaElement>(null);
  const dictadoRef = useRef<any>(null);
  const dictadoTexto = useRef('');

  const puedeDictar = voz && soportaDictado();
  const puedeLeer = voz && soportaLectura();

  useEffect(() => { finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [mensajes.length, enviando]);
  useEffect(() => { entradaRef.current?.focus(); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      try { dictadoRef.current?.abort(); } catch {}
    };
  }, [cerrar]);

  const mandar = (t: string, porVoz = false) => {
    if (!t.trim() || enviando || !listo) return;
    setTexto('');
    setAviso(null);
    enviar(t, porVoz);
  };

  const alternarDictado = () => {
    if (escuchando) { try { dictadoRef.current?.stop(); } catch {} return; }
    const rec = crearDictado();
    if (!rec) return;
    dictadoRef.current = rec;
    dictadoTexto.current = '';
    setAviso(null);
    rec.onresult = (e: any) => {
      let final = '';
      let parcial = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript; else parcial += r[0].transcript;
      }
      dictadoTexto.current = final;
      setTexto((final + parcial).trim());
    };
    rec.onerror = (e: any) => {
      const err = e?.error;
      if (err === 'not-allowed' || err === 'service-not-allowed') setAviso('Permite el uso del micrófono en el navegador para dictar.');
      else if (err === 'no-speech') setAviso('No escuché nada. Toca el micrófono e intenta de nuevo.');
      else if (err === 'network') setAviso('El dictado necesita internet.');
      else if (err !== 'aborted') setAviso('No se pudo usar el micrófono.');
    };
    rec.onend = () => {
      setEscuchando(false);
      const dicho = dictadoTexto.current.trim();
      if (dicho) mandar(dicho, true);
    };
    try { rec.start(); setEscuchando(true); } catch { setAviso('No se pudo usar el micrófono.'); }
  };

  return (
    <aside
      role="dialog"
      aria-label="Asistente del negocio"
      className="fixed z-[60] inset-0 md:inset-auto md:top-0 md:right-0 md:bottom-0 md:w-[420px] flex flex-col bg-iados-surface md:border-l border-slate-700 shadow-2xl"
    >
      <header className="h-14 md:h-16 shrink-0 px-4 flex items-center gap-2 border-b border-slate-700">
        <div className="w-8 h-8 rounded-xl bg-iados-primary/15 text-iados-secondary flex items-center justify-center shrink-0">
          <Sparkles size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-white leading-tight">Asistente</h2>
          <p className="text-[11px] text-slate-400 leading-tight truncate">Pregunta por ventas, productos, inventario o caja</p>
        </div>
        {puedeLeer && (
          <button
            type="button"
            onClick={() => setLeerSiempre(!leerSiempre)}
            title={leerSiempre ? 'Dejar de leer las respuestas en voz alta' : 'Leer siempre las respuestas en voz alta'}
            aria-pressed={leerSiempre}
            className={`p-2 rounded-lg ${leerSiempre ? 'text-iados-secondary bg-iados-primary/15' : 'text-slate-400 hover:text-white'}`}
          >
            {leerSiempre ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        )}
        {mensajes.length > 0 && (
          <button type="button" onClick={limpiar} title="Nueva conversación" className="p-2 rounded-lg text-slate-400 hover:text-white">
            <Trash2 size={18} />
          </button>
        )}
        <button type="button" onClick={cerrar} title="Cerrar (Esc)" className="p-2 rounded-lg text-slate-400 hover:text-white">
          <X size={20} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {!listo && (
          <div className="rounded-xl border border-amber-700/50 bg-amber-900/20 px-3 py-2.5 text-xs text-amber-200 flex gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{motivo || 'El asistente aún no está listo.'} Avisa al administrador del sistema.</span>
          </div>
        )}
        {listo && mensajes.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">
              Consulta los números de tu negocio en lenguaje natural{puedeDictar ? ', escribiendo o con el micrófono' : ''}.
            </p>
            <div className="flex flex-col gap-2">
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => mandar(s)}
                  className="text-left text-sm px-3 py-2 rounded-xl border border-slate-700 bg-iados-card/60 text-slate-200 hover:border-iados-primary/60 hover:bg-iados-primary/10 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {mensajes.map((m) => <Burbuja key={m.id} m={m} />)}
        {enviando && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 size={14} className="animate-spin" /> Consultando tu negocio…
          </div>
        )}
        <div ref={finRef} />
      </div>

      <div className="shrink-0 border-t border-slate-700 p-3 space-y-2">
        {aviso && <p className="text-xs text-amber-300">{aviso}</p>}
        {escuchando && <p className="text-xs text-iados-secondary animate-pulse">Escuchando… habla y toca el botón rojo para terminar.</p>}
        <form onSubmit={(e) => { e.preventDefault(); mandar(texto); }} className="flex items-end gap-2">
          <textarea
            ref={entradaRef}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar(texto); }
            }}
            rows={1}
            maxLength={2000}
            disabled={!listo}
            placeholder={listo ? 'Escribe tu pregunta…' : 'No disponible'}
            className="flex-1 resize-none max-h-32 min-h-[44px] rounded-xl bg-iados-card border border-slate-700 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-iados-primary/60 disabled:opacity-50"
          />
          {puedeDictar && (
            <button
              type="button"
              onClick={alternarDictado}
              disabled={!listo || enviando}
              title={escuchando ? 'Terminar de dictar' : 'Dictar pregunta'}
              className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center border transition-colors disabled:opacity-40 ${
                escuchando ? 'bg-red-600 border-red-500 text-white animate-pulse' : 'bg-iados-card border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {escuchando ? <Square size={16} /> : <Mic size={18} />}
            </button>
          )}
          <button
            type="submit"
            disabled={!listo || enviando || !texto.trim()}
            title="Enviar"
            className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center bg-iados-primary text-white disabled:opacity-40"
          >
            {enviando ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
        <p className="text-[10px] text-slate-500 text-center">Solo consulta información; no modifica nada del sistema.</p>
      </div>
    </aside>
  );
}
