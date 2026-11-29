import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Percent, Plus, Pencil, Trash2, Calculator, TrendingUp, FileText, Lock, Unlock, Banknote, Sparkles, Users, Bike,
  ChevronLeft, ChevronRight, CalendarDays,
} from 'lucide-react';
import { comisionesApi, empleadosApi, serviciosApi, repartidoresCtlApi, productosApi, categoriasApi } from '../../api/endpoints';
import { usePageHeader } from '../../store/pageHeader.store';
import { useAuthStore } from '../../store/auth.store';
import { useServiciosStore } from '../../store/servicios.store';
import { money } from '../../utils/money';
import {
  Avatar, Aviso, Ayuda, Barra, Boton, Cifra, Insignia, Interruptor, Modal, Tarjeta, Vacio,
} from '../../components/ui/kit';

// Comisiones: reglas escritas como frase, simulador sobre un mes real, avance de cada
// persona y liquidaciones por periodo (diario, semanal, quincenal o mensual, lo elige el
// administrador): borrador → cerrada → pagada.

type Tab = 'reglas' | 'avance' | 'liquidaciones';
type Escalon = { desde: number; valor: number };
interface Regla {
  id?: number; nombre?: string; activo?: boolean;
  beneficiario_tipo: 'empleado' | 'repartidor'; beneficiario_id: number | null; beneficiario_nombre?: string | null;
  aplica_a: 'todo' | 'producto' | 'categoria'; producto_id: number | null; producto_nombre?: string | null;
  categoria_id: number | null; categoria_nombre?: string | null;
  tipo: 'porcentaje' | 'fijo'; valor: number; escalones: Escalon[]; paquetes: 'por_sesion' | 'por_venta'; prioridad?: number;
}
interface Persona { id: number; nombre: string; foto?: string | null }

const GESTION = ['superadmin', 'admin', 'manager'];
const errorDe = (e: any, porOmision: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || (e?.response ? porOmision : 'Sin conexión: intenta cuando vuelva la red');
};
const mesActual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const nombreMes = (p: string) => {
  const [y, m] = p.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
};
const FRECUENCIAS: [string, string][] = [['diario', 'Diario'], ['semanal', 'Semanal'], ['quincenal', 'Quincenal'], ['mensual', 'Mensual']];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const cantidad = (r: Pick<Regla, 'tipo'>, v: number) => (r.tipo === 'fijo' ? `$${money(v)}` : `${v} %`);

/** La regla dicha como la diría el dueño: "Cada empleada gana el 10 % de sus servicios". */
export function fraseRegla(r: Regla): string {
  const rep = r.beneficiario_tipo === 'repartidor';
  const quien = r.beneficiario_id ? (r.beneficiario_nombre || 'Esta persona') : rep ? 'Cada repartidor' : 'Cada empleada';
  const objeto = r.aplica_a === 'producto' ? `«${r.producto_nombre || 'ese servicio'}»`
    : r.aplica_a === 'categoria' ? `la categoría «${r.categoria_nombre || '…'}»`
    : rep ? 'sus entregas' : 'lo que atiende';
  let s = r.tipo === 'fijo'
    ? `${quien} gana $${money(r.valor)} por cada ${r.aplica_a === 'todo' ? (rep ? 'entrega' : 'servicio') : `venta de ${objeto}`}`
    : `${quien} gana el ${r.valor} % de ${objeto}`;
  if (r.escalones?.length) {
    s += '; ' + r.escalones.map((e) => `desde ${r.tipo === 'fijo' ? `${e.desde} en el periodo` : `$${money(e.desde)} en el periodo`}, ${cantidad(r, e.valor)}`).join('; ');
  }
  if (r.paquetes === 'por_venta' && !rep) s += ' (los paquetes cuentan al venderse)';
  return s + '.';
}

export default function ComisionesPage() {
  usePageHeader({ title: 'Comisiones', subtitle: 'Reglas claras, avance y pago por periodo' });
  const { user } = useAuthStore();
  const gestion = GESTION.includes(user?.rol || '');
  const b = useServiciosStore((s) => s.banderas);
  const avanceVisible = gestion || !!b.comisiones_avance_visible;
  const tabs = ([
    ...(gestion ? [['reglas', 'Reglas', Percent]] : []),
    ...(avanceVisible ? [['avance', 'Avance', TrendingUp]] : []),
    ...(gestion ? [['liquidaciones', 'Pago', FileText]] : []),
  ] as [Tab, string, any][]);
  const [tab, setTab] = useState<Tab | null>(null);
  const actual = tab && tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0] || null;

  if (!b.comisiones_enabled || !actual) {
    return (
      <div className="card">
        <Vacio icono={<Percent size={28} />} titulo="Comisiones no está disponible"
          texto={b.comisiones_enabled ? 'Tu encargado puede mostrarte tu avance cuando lo active.' : 'Pide a tu proveedor que lo encienda para esta empresa.'} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 flex-wrap" role="tablist">
          {tabs.map(([k, label, Icono]) => (
            <button key={k} role="tab" aria-selected={actual === k} onClick={() => setTab(k)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${actual === k ? 'bg-iados-primary text-white' : 'bg-iados-card text-iados-sub hover:text-iados-text'}`}>
              <Icono size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          <Ayuda titulo="¿Cómo funciona?">
            <p><strong>Reglas:</strong> escribe cada comisión como frase. Antes de guardarla, «Probar» te dice cuánto habría ganado cada quien en un mes real.</p>
            <p><strong>Avance:</strong> lo que lleva ganado cada persona en el periodo actual y cuánto le falta para subir de escalón.</p>
            <p><strong>Pago:</strong> elige cada cuánto se paga (diario, semanal, quincenal o mensual). «Calcular» arma la cuenta de cada quien; ciérrala y márcala como pagada.</p>
          </Ayuda>
        </div>
      </div>
      {actual === 'reglas' && <Reglas />}
      {actual === 'avance' && <Avance />}
      {actual === 'liquidaciones' && <Liquidaciones />}
    </div>
  );
}

// ── Personas y catálogos (se cargan una vez por pantalla) ─────────────
function usePersonas() {
  const [empleadas, setEmpleadas] = useState<Persona[]>([]);
  const [repartidores, setRepartidores] = useState<Persona[]>([]);
  useEffect(() => {
    empleadosApi.list()
      .then(({ data }) => setEmpleadas((Array.isArray(data) ? data : []).filter((e: any) => e.activo !== false)
        .map((e: any) => ({ id: Number(e.id), nombre: [e.nombre, e.apellido].filter(Boolean).join(' '), foto: e.imagen_url || null }))))
      .catch(() => serviciosApi.empleadas()
        .then(({ data }) => setEmpleadas((Array.isArray(data) ? data : []).map((e: any) => ({ id: e.id, nombre: e.nombre, foto: e.imagen_url }))))
        .catch(() => setEmpleadas([])));
    repartidoresCtlApi.repartidores()
      .then(({ data }) => setRepartidores((Array.isArray(data) ? data : []).map((r: any) => ({ id: Number(r.id), nombre: r.nombre }))))
      .catch(() => setRepartidores([]));
  }, []);
  return { empleadas, repartidores };
}

// ════════════════════════ Reglas ════════════════════════
function Reglas() {
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [cargando, setCargando] = useState(true);
  const [editar, setEditar] = useState<Regla | null>(null);
  const [borrar, setBorrar] = useState<number | null>(null);
  const personas = usePersonas();

  const cargar = () => comisionesApi.reglas()
    .then(({ data }) => setReglas(Array.isArray(data) ? data : []))
    .catch((e) => toast.error(errorDe(e, 'No se pudieron cargar las reglas')))
    .finally(() => setCargando(false));
  useEffect(() => { cargar(); }, []);

  const nueva = (tipo: 'empleado' | 'repartidor'): Regla => ({
    beneficiario_tipo: tipo, beneficiario_id: null, aplica_a: 'todo', producto_id: null, categoria_id: null,
    tipo: tipo === 'repartidor' ? 'fijo' : 'porcentaje', valor: tipo === 'repartidor' ? 20 : 10, escalones: [], paquetes: 'por_sesion',
  });

  const alternar = async (r: Regla) => {
    try { await comisionesApi.actualizarRegla(r.id!, { ...r, activo: !r.activo }); cargar(); }
    catch (e) { toast.error(errorDe(e, 'No se pudo cambiar')); }
  };
  const eliminar = async (id: number) => {
    try { await comisionesApi.eliminarRegla(id); setBorrar(null); toast.success('Regla eliminada'); cargar(); }
    catch (e) { toast.error(errorDe(e, 'No se pudo eliminar')); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Boton icono={<Plus size={18} />} onClick={() => setEditar(nueva('empleado'))}>Regla para empleadas</Boton>
        {personas.repartidores.length > 0 && (
          <Boton variante="secundario" icono={<Bike size={18} />} onClick={() => setEditar(nueva('repartidor'))}>Regla para repartidores</Boton>
        )}
      </div>
      {cargando ? <p className="text-sm text-iados-sub">Cargando…</p> : reglas.length ? (
        <div className="space-y-2">
          {reglas.map((r) => (
            <div key={r.id} className={`card flex flex-wrap items-center gap-3 ${r.activo ? '' : 'opacity-60'}`}>
              {r.beneficiario_tipo === 'repartidor' ? <Bike size={20} className="text-iados-primary shrink-0" /> : <Users size={20} className="text-iados-primary shrink-0" />}
              <p className="flex-1 min-w-[220px] text-iados-text">{fraseRegla(r)}</p>
              {!r.activo && <Insignia>Pausada</Insignia>}
              <div className="flex items-center gap-1">
                <Boton chico variante="fantasma" onClick={() => alternar(r)}>{r.activo ? 'Pausar' : 'Activar'}</Boton>
                <button type="button" onClick={() => setEditar(r)} className="p-2 rounded-lg text-iados-sub hover:text-iados-text" aria-label="Editar regla"><Pencil size={16} /></button>
                {borrar === r.id ? (
                  <>
                    <Boton chico variante="peligro" onClick={() => eliminar(r.id!)}>Sí, borrar</Boton>
                    <Boton chico variante="fantasma" onClick={() => setBorrar(null)}>No</Boton>
                  </>
                ) : (
                  <button type="button" onClick={() => setBorrar(r.id!)} className="p-2 rounded-lg text-iados-sub hover:text-red-500" aria-label="Borrar regla"><Trash2 size={16} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card">
          <Vacio icono={<Sparkles size={28} />} titulo="Aún no hay reglas"
            texto="Ejemplo: «Cada empleada gana el 10 % de lo que atiende». Créala y pruébala con un mes real antes de guardarla." />
        </div>
      )}
      {editar && <EditorRegla inicial={editar} personas={personas} onCerrar={() => setEditar(null)} onGuardada={() => { setEditar(null); cargar(); }} />}
    </div>
  );
}

function EditorRegla({ inicial, personas, onCerrar, onGuardada }: {
  inicial: Regla; personas: { empleadas: Persona[]; repartidores: Persona[] }; onCerrar: () => void; onGuardada: () => void;
}) {
  const [r, setR] = useState<Regla>({ ...inicial, escalones: [...(inicial.escalones || [])] });
  const [productos, setProductos] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [sim, setSim] = useState<any | null>(null);
  const [mesSim, setMesSim] = useState(mesActual());
  const [simulando, setSimulando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const rep = r.beneficiario_tipo === 'repartidor';
  const lista = rep ? personas.repartidores : personas.empleadas;

  useEffect(() => {
    if (rep) return;
    productosApi.list().then(({ data }) => setProductos((Array.isArray(data) ? data : data?.data || []).filter((p: any) => p.activo !== false))).catch(() => undefined);
    categoriasApi.list().then(({ data }) => setCategorias(Array.isArray(data) ? data : [])).catch(() => undefined);
  }, [rep]);

  const poner = (cambio: Partial<Regla>) => { setR((x) => ({ ...x, ...cambio })); setSim(null); };
  // Para mostrar la frase con nombres mientras se edita.
  const vista: Regla = {
    ...r,
    beneficiario_nombre: lista.find((p) => p.id === r.beneficiario_id)?.nombre || r.beneficiario_nombre,
    producto_nombre: productos.find((p) => p.id === r.producto_id)?.nombre || r.producto_nombre,
    categoria_nombre: categorias.find((c) => c.id === r.categoria_id)?.nombre || r.categoria_nombre,
  };
  const valido = r.valor >= 0 && (r.tipo === 'fijo' || r.valor <= 100)
    && (r.aplica_a !== 'producto' || !!r.producto_id) && (r.aplica_a !== 'categoria' || !!r.categoria_id)
    && r.escalones.every((e) => e.desde > 0 && e.valor >= 0);
  const datos = () => ({ ...r, nombre: undefined });

  const probar = async () => {
    setSimulando(true);
    try { const { data } = await comisionesApi.simular({ periodo: mesSim, regla: datos() }); setSim(data); }
    catch (e) { toast.error(errorDe(e, 'No se pudo probar')); }
    finally { setSimulando(false); }
  };
  const guardar = async () => {
    setGuardando(true);
    try {
      if (r.id) await comisionesApi.actualizarRegla(r.id, { ...datos(), activo: r.activo !== false });
      else await comisionesApi.crearRegla(datos());
      toast.success('Regla guardada');
      onGuardada();
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')); }
    finally { setGuardando(false); }
  };

  const chip = (activo: boolean) => `px-3 py-2 rounded-xl text-sm font-semibold border ${activo ? 'bg-iados-primary text-white border-iados-primary' : 'border-iados-border text-iados-text'}`;

  return (
    <Modal titulo={r.id ? 'Editar regla' : 'Nueva regla'} icono={<Percent size={22} />} onCerrar={onCerrar} ancho="lg"
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton cargando={guardando} disabled={!valido} onClick={guardar}>Guardar regla</Boton></>}>
      <div className="space-y-4">
        <Aviso tono="info" icono={<Sparkles size={20} />} titulo="Así se lee">{fraseRegla(vista)}</Aviso>

        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-iados-text">¿Quién gana?</p>
          <select value={r.beneficiario_id ?? ''} onChange={(e) => poner({ beneficiario_id: e.target.value ? Number(e.target.value) : null })} className="input-touch w-full">
            <option value="">{rep ? 'Todos los repartidores' : 'Todas las empleadas'}</option>
            {lista.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-iados-text">¿Cuánto?</p>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className={chip(r.tipo === 'porcentaje')} onClick={() => poner({ tipo: 'porcentaje' })}>Porcentaje</button>
            <button type="button" className={chip(r.tipo === 'fijo')} onClick={() => poner({ tipo: 'fijo' })}>Monto fijo</button>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-iados-sub">{r.tipo === 'fijo' ? '$' : '%'}</span>
              <input type="number" min={0} max={r.tipo === 'porcentaje' ? 100 : undefined} step="any" inputMode="decimal" value={r.valor}
                onChange={(e) => poner({ valor: Number(e.target.value) })} className="input-touch w-32 pl-8 tabular-nums" aria-label="Valor" />
            </div>
          </div>
        </div>

        {!rep && (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-iados-text">¿De qué?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(r.aplica_a === 'todo')} onClick={() => poner({ aplica_a: 'todo' })}>Todo lo que atiende</button>
              <button type="button" className={chip(r.aplica_a === 'producto')} onClick={() => poner({ aplica_a: 'producto' })}>Un servicio</button>
              <button type="button" className={chip(r.aplica_a === 'categoria')} onClick={() => poner({ aplica_a: 'categoria' })}>Una categoría</button>
            </div>
            {r.aplica_a === 'producto' && (
              <select value={r.producto_id ?? ''} onChange={(e) => poner({ producto_id: Number(e.target.value) || null })} className="input-touch w-full">
                <option value="">Elige el servicio…</option>
                {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            )}
            {r.aplica_a === 'categoria' && (
              <select value={r.categoria_id ?? ''} onChange={(e) => poner({ categoria_id: Number(e.target.value) || null })} className="input-touch w-full">
                <option value="">Elige la categoría…</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-semibold text-iados-text">Escalones (opcional)</p>
          <p className="text-xs text-iados-sub">Premia a quien vende más: al pasar cierta cifra en el periodo de pago, gana más.</p>
          {r.escalones.map((e, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 text-sm text-iados-text">
              <span>Desde</span>
              <input type="number" min={0} step="any" value={e.desde} aria-label="Desde"
                onChange={(ev) => poner({ escalones: r.escalones.map((x, j) => (j === i ? { ...x, desde: Number(ev.target.value) } : x)) })}
                className="input-touch w-28 tabular-nums" />
              <span>{r.tipo === 'fijo' ? (rep ? 'entregas' : 'servicios') : 'pesos'} en el periodo, gana</span>
              <input type="number" min={0} step="any" value={e.valor} aria-label="Valor del escalón"
                onChange={(ev) => poner({ escalones: r.escalones.map((x, j) => (j === i ? { ...x, valor: Number(ev.target.value) } : x)) })}
                className="input-touch w-24 tabular-nums" />
              <span>{r.tipo === 'fijo' ? 'pesos c/u' : '%'}</span>
              <button type="button" onClick={() => poner({ escalones: r.escalones.filter((_, j) => j !== i) })} className="p-2 text-iados-sub hover:text-red-500" aria-label="Quitar escalón"><Trash2 size={16} /></button>
            </div>
          ))}
          {r.escalones.length < 10 && (
            <Boton chico variante="fantasma" icono={<Plus size={16} />}
              onClick={() => poner({ escalones: [...r.escalones, { desde: r.tipo === 'fijo' ? 50 : 10000, valor: r.valor + (r.tipo === 'fijo' ? 5 : 2) }] })}>
              Agregar escalón
            </Boton>
          )}
        </div>

        {!rep && (
          <Interruptor activo={r.paquetes === 'por_venta'} onCambio={(v) => poner({ paquetes: v ? 'por_venta' : 'por_sesion' })}
            etiqueta="Paquetes: comisión al venderlos"
            descripcion="Apagado, cada sesión cuenta cuando se atiende (recomendado)." />
        )}

        <div className="rounded-xl border border-iados-border/60 p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator size={18} className="text-iados-primary" />
            <span className="text-sm font-semibold text-iados-text">Probar con un mes real</span>
            <input type="month" value={mesSim} max={mesActual()} onChange={(e) => { setMesSim(e.target.value); setSim(null); }} className="input-touch ml-auto" aria-label="Mes" />
            <Boton chico variante="secundario" cargando={simulando} disabled={!valido} onClick={probar}>Probar</Boton>
          </div>
          {sim && (sim.personas?.length ? (
            <div className="space-y-1.5">
              {sim.personas.map((p: any) => (
                <div key={`${p.beneficiario_tipo}-${p.beneficiario_id}`} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate text-iados-text">{p.beneficiario_nombre}</span>
                  <span className="text-iados-sub tabular-nums">{p.movimientos} mov. · ${money(p.base)}</span>
                  <span className="font-bold tabular-nums text-iados-text w-24 text-right">${money(p.comision)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-iados-border/50 pt-1.5 text-sm font-bold text-iados-text">
                <span>Total de {sim.etiqueta || nombreMes(sim.periodo)}</span><span className="tabular-nums">${money(sim.total)}</span>
              </div>
            </div>
          ) : <p className="text-sm text-iados-sub">En {sim.etiqueta || nombreMes(sim.periodo)} nadie habría ganado con esta regla.</p>)}
        </div>
      </div>
    </Modal>
  );
}

// ════════════════════════ Avance ════════════════════════
function Avance() {
  const personas = usePersonas();
  const [sel, setSel] = useState<{ tipo: 'empleado' | 'repartidor'; id: number } | null>(null);
  const [datos, setDatos] = useState<any | null>(null);
  const todas = useMemo(() => [
    ...personas.empleadas.map((p) => ({ ...p, tipo: 'empleado' as const })),
    ...personas.repartidores.map((p) => ({ ...p, tipo: 'repartidor' as const })),
  ], [personas]);

  useEffect(() => {
    if (!sel) { setDatos(null); return; }
    comisionesApi.avance(sel.tipo, sel.id).then(({ data }) => setDatos(data))
      .catch((e) => { setDatos(null); toast.error(errorDe(e, 'No se pudo cargar el avance')); });
  }, [sel]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,300px)_1fr]">
      <div className="card space-y-1.5 max-h-[70vh] overflow-y-auto">
        {todas.length ? todas.map((p) => (
          <button key={`${p.tipo}-${p.id}`} type="button" onClick={() => setSel({ tipo: p.tipo, id: p.id })}
            className={`w-full flex items-center gap-3 p-2 rounded-xl text-left ${sel?.tipo === p.tipo && sel.id === p.id ? 'bg-iados-primary/15' : 'hover:bg-iados-card'}`}>
            <Avatar nombre={p.nombre} foto={p.foto} tam={40} />
            <span className="flex-1 min-w-0 truncate font-semibold text-iados-text">{p.nombre}</span>
            {p.tipo === 'repartidor' && <Bike size={16} className="text-iados-sub" />}
          </button>
        )) : <p className="text-sm text-iados-sub p-2">No hay personal registrado.</p>}
      </div>
      {!datos ? (
        <div className="card"><Vacio icono={<TrendingUp size={28} />} titulo="Elige a una persona" texto="Verás lo que lleva ganado en el periodo actual." /></div>
      ) : (
        <div className="space-y-4">
          <Tarjeta>
            <p className="text-xs uppercase tracking-wide text-iados-sub">{datos.etiqueta}</p>
            <p className="text-2xl font-bold text-iados-text">{datos.nombre}</p>
            <div className="grid grid-cols-3 gap-3 mt-3">
              <Cifra etiqueta="Lleva ganado" valor={`$${money(datos.comision)}`} tono="exito" />
              <Cifra etiqueta={datos.beneficiario_tipo === 'repartidor' ? 'Entregas' : 'Atenciones'} valor={datos.movimientos} />
              <Cifra etiqueta="Vendido" valor={`$${money(datos.base)}`} />
            </div>
          </Tarjeta>
          {datos.por_regla.map((pr: any) => (
            <Tarjeta key={pr.regla_id} titulo={pr.regla_nombre} subtitulo={`Hoy gana ${cantidad(pr, pr.valor_aplicado)} · lleva $${money(pr.comision)}`}>
              {pr.siguiente ? (
                <div className="space-y-1.5">
                  <Barra valor={pr.acumulado} max={pr.siguiente.desde} />
                  <p className="text-sm text-iados-text">
                    Le faltan <strong className="tabular-nums">{pr.tipo === 'fijo' ? pr.siguiente.falta : `$${money(pr.siguiente.falta)}`}</strong>
                    {pr.tipo === 'fijo' ? ' más' : ''} para ganar <strong>{cantidad(pr, pr.siguiente.valor)}</strong>.
                  </p>
                </div>
              ) : <p className="text-sm text-iados-sub">Ya está en el escalón más alto de esta regla.</p>}
            </Tarjeta>
          ))}
          {!datos.por_regla.length && <Aviso tono="aviso">Ninguna regla activa le aplica todavía.</Aviso>}
        </div>
      )}
    </div>
  );
}

// ════════════════════════ Pago por periodo ════════════════════════
const ESTADO: Record<string, { texto: string; tono: 'neutro' | 'aviso' | 'exito' }> = {
  borrador: { texto: 'Por revisar', tono: 'aviso' },
  cerrada: { texto: 'Lista para pagar', tono: 'neutro' },
  pagada: { texto: 'Pagada', tono: 'exito' },
};

function Liquidaciones() {
  const { user } = useAuthStore();
  const esAdmin = ['superadmin', 'admin'].includes(user?.rol || '');
  const [periodo, setPeriodo] = useState<string | null>(null); // null = el periodo en curso
  const [datos, setDatos] = useState<any | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [guardandoCfg, setGuardandoCfg] = useState(false);
  const [abierta, setAbierta] = useState<number | null>(null);

  const cargar = () => comisionesApi.liquidaciones(periodo || undefined).then(({ data }) => setDatos(data))
    .catch((e) => toast.error(errorDe(e, 'No se pudo cargar')));
  useEffect(() => { cargar(); }, [periodo]);

  const calcular = async () => {
    if (!datos) return;
    setCalculando(true);
    try { const { data } = await comisionesApi.calcular({ periodo: datos.periodo }); setDatos(data); toast.success('Comisiones calculadas'); }
    catch (e) { toast.error(errorDe(e, 'No se pudo calcular')); }
    finally { setCalculando(false); }
  };

  const guardarCfg = async (cambio: { frecuencia?: string; semana_inicio?: number }) => {
    setGuardandoCfg(true);
    try {
      await comisionesApi.guardarConfig(cambio);
      toast.success('Listo: así se pagará de ahora en adelante');
      if (periodo === null) cargar(); else setPeriodo(null);
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')); }
    finally { setGuardandoCfg(false); }
  };

  const liqs: any[] = datos?.liquidaciones || [];
  return (
    <div className="space-y-4">
      {datos && (
        <div className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays size={18} className="text-iados-primary" />
            <span className="text-sm font-semibold text-iados-text">Se paga</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cada cuánto se paga">
              {FRECUENCIAS.map(([k, t]) => (
                <button key={k} type="button" role="radio" aria-checked={datos.frecuencia === k} disabled={!esAdmin || guardandoCfg}
                  onClick={() => datos.frecuencia !== k && guardarCfg({ frecuencia: k })}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold border disabled:opacity-60 ${datos.frecuencia === k ? 'bg-iados-primary text-white border-iados-primary' : 'border-iados-border text-iados-text'}`}>
                  {t}
                </button>
              ))}
            </div>
            {datos.frecuencia === 'semanal' && (
              <label className="text-sm text-iados-text flex items-center gap-2">la semana empieza en
                <select value={datos.semana_inicio} disabled={!esAdmin || guardandoCfg} onChange={(e) => guardarCfg({ semana_inicio: Number(e.target.value) })} className="input-touch">
                  {DIAS.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </select>
              </label>
            )}
          </div>
          {!esAdmin && <p className="text-xs text-iados-sub">Solo el administrador cambia cada cuánto se paga.</p>}
          <div className="flex flex-wrap items-center gap-2 border-t border-iados-border/50 pt-3">
            <button type="button" onClick={() => setPeriodo(datos.anterior)} className="p-2 rounded-xl border border-iados-border text-iados-text hover:bg-iados-card" aria-label="Periodo anterior"><ChevronLeft size={18} /></button>
            <span className="min-w-0 px-2 text-base font-bold text-iados-text first-letter:uppercase">{datos.etiqueta}</span>
            <button type="button" disabled={!datos.siguiente} onClick={() => datos.siguiente && setPeriodo(datos.siguiente)} className="p-2 rounded-xl border border-iados-border text-iados-text hover:bg-iados-card disabled:opacity-40" aria-label="Periodo siguiente"><ChevronRight size={18} /></button>
            <Boton icono={<Calculator size={18} />} cargando={calculando} onClick={calcular} className="ml-auto">Calcular</Boton>
          </div>
          <p className="text-xs text-iados-sub">Calcular de nuevo actualiza solo las cuentas «Por revisar»; las cerradas y pagadas no cambian. Lo que ya se pagó en otro periodo no se vuelve a contar.</p>
        </div>
      )}
      {datos && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Cifra etiqueta="Comisiones" valor={`$${money(datos.totales.comision)}`} />
          <Cifra etiqueta="Bonos y descuentos" valor={`$${money(datos.totales.ajustes)}`} />
          <Cifra etiqueta="Total" valor={`$${money(datos.totales.total)}`} tono="info" />
          <Cifra etiqueta="Ya pagado" valor={`$${money(datos.totales.pagado)}`} tono="exito" />
        </div>
      )}
      {liqs.length ? (
        <div className="card divide-y divide-iados-border/40">
          {liqs.map((l) => (
            <button key={l.id} type="button" onClick={() => setAbierta(l.id)} className="w-full py-3 flex items-center gap-3 text-left hover:bg-iados-card/50 rounded-lg px-2">
              <Avatar nombre={l.beneficiario_nombre} tam={40} />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-iados-text truncate">{l.beneficiario_nombre}</span>
                <span className="block text-xs text-iados-sub">{l.movimientos} mov. · vendió ${money(l.base_total)}</span>
              </span>
              <Insignia tono={ESTADO[l.estado]?.tono || 'neutro'}>{ESTADO[l.estado]?.texto || l.estado}</Insignia>
              <span className="tabular-nums font-bold text-iados-text w-24 text-right">${money(l.total)}</span>
            </button>
          ))}
        </div>
      ) : datos && (
        <div className="card"><Vacio icono={<FileText size={28} />} titulo={`Sin cuentas de ${datos.etiqueta}`} texto="Toca «Calcular» para armarlas con las reglas activas." /></div>
      )}
      {abierta != null && (
        <DetalleLiquidacion id={abierta} puedeReabrir={['superadmin', 'admin'].includes(user?.rol || '')}
          onCerrar={() => setAbierta(null)} onCambio={cargar} />
      )}
    </div>
  );
}

function DetalleLiquidacion({ id, puedeReabrir, onCerrar, onCambio }: { id: number; puedeReabrir: boolean; onCerrar: () => void; onCambio: () => void }) {
  const [d, setD] = useState<any | null>(null);
  const [ajuste, setAjuste] = useState({ monto: '', motivo: '' });
  const [pago, setPago] = useState({ metodo_pago: 'efectivo', desde_caja: true });
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { comisionesApi.liquidacion(id).then(({ data }) => setD(data)).catch((e) => toast.error(errorDe(e, 'No se pudo abrir'))); }, [id]);

  const accion = async (fn: () => Promise<any>, ok: string) => {
    setOcupado(true);
    try { const { data } = await fn(); setD(data); onCambio(); toast.success(ok); }
    catch (e) { toast.error(errorDe(e, 'No se pudo completar')); }
    finally { setOcupado(false); }
  };

  const l = d?.liquidacion;
  return (
    <Modal titulo={l ? l.beneficiario_nombre : 'Cuenta'} subtitulo={l ? `${l.periodo_etiqueta || l.periodo} · ${ESTADO[l.estado]?.texto || l.estado}` : undefined}
      icono={<Banknote size={22} />} onCerrar={onCerrar} ancho="lg"
      pie={l && (
        <>
          {l.estado === 'borrador' && <Boton icono={<Lock size={18} />} cargando={ocupado} onClick={() => accion(() => comisionesApi.cerrar(id), 'Cuenta cerrada')}>Cerrar cuenta</Boton>}
          {l.estado === 'cerrada' && puedeReabrir && <Boton variante="fantasma" icono={<Unlock size={18} />} cargando={ocupado} onClick={() => accion(() => comisionesApi.reabrir(id), 'Cuenta reabierta')}>Reabrir</Boton>}
          {l.estado === 'cerrada' && <Boton variante="exito" icono={<Banknote size={18} />} cargando={ocupado} onClick={() => accion(() => comisionesApi.pagar(id, { metodo_pago: pago.metodo_pago, desde_caja: pago.metodo_pago === 'efectivo' && pago.desde_caja }), 'Marcada como pagada')}>Marcar pagada</Boton>}
        </>
      )}>
      {!d ? <p className="text-sm text-iados-sub">Cargando…</p> : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Cifra etiqueta="Comisión" valor={`$${money(l.comision)}`} />
            <Cifra etiqueta="Bonos/desc." valor={`$${money(l.ajustes)}`} />
            <Cifra etiqueta="A pagar" valor={`$${money(l.total)}`} tono="exito" />
          </div>
          {l.estado === 'pagada' && <Aviso tono="exito" titulo="Pagada">{l.pagada_por ? `Por ${l.pagada_por}` : ''}{l.metodo_pago ? ` · ${l.metodo_pago}` : ''}</Aviso>}

          {l.estado === 'cerrada' && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-iados-text">¿Cómo se le paga?</p>
              <div className="grid grid-cols-3 gap-2">
                {[['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta']].map(([k, t]) => (
                  <button key={k} type="button" onClick={() => setPago({ ...pago, metodo_pago: k })}
                    className={`py-2.5 rounded-xl text-sm font-semibold border ${pago.metodo_pago === k ? 'bg-iados-primary text-white border-iados-primary' : 'border-iados-border text-iados-text'}`}>{t}</button>
                ))}
              </div>
              {pago.metodo_pago === 'efectivo' && (
                <Interruptor activo={pago.desde_caja} onCambio={(v) => setPago({ ...pago, desde_caja: v })} etiqueta="Sale del cajón de la caja abierta"
                  descripcion="Queda como «Salida» para que el corte cuadre." />
              )}
            </div>
          )}

          {l.estado === 'borrador' && (
            <div className="rounded-xl border border-iados-border/60 p-3 space-y-2">
              <p className="text-sm font-semibold text-iados-text">Bono o descuento</p>
              <div className="flex flex-wrap gap-2">
                <input type="number" step="any" value={ajuste.monto} onChange={(e) => setAjuste({ ...ajuste, monto: e.target.value })}
                  placeholder="Monto (− para descontar)" className="input-touch w-44 tabular-nums" />
                <input value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} placeholder="Motivo" className="input-touch flex-1 min-w-[160px]" maxLength={255} />
                <Boton variante="secundario" disabled={!Number(ajuste.monto) || ajuste.motivo.trim().length < 3} cargando={ocupado}
                  onClick={() => accion(() => comisionesApi.ajuste(id, { monto: Number(ajuste.monto), motivo: ajuste.motivo.trim() }), 'Ajuste agregado').then(() => setAjuste({ monto: '', motivo: '' }))}>
                  Agregar
                </Boton>
              </div>
            </div>
          )}

          {d.ajustes.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-iados-text mb-1">Bonos y descuentos</p>
              {d.ajustes.map((a: any) => (
                <div key={a.id} className="flex justify-between text-sm py-1">
                  <span className="text-iados-text">{a.motivo}</span>
                  <span className={`tabular-nums font-semibold ${a.monto < 0 ? 'text-red-500' : 'text-emerald-500'}`}>{a.monto < 0 ? '−' : '+'}${money(Math.abs(a.monto))}</span>
                </div>
              ))}
            </div>
          )}

          <div>
            <p className="text-sm font-semibold text-iados-text mb-1">Detalle ({d.detalle.length})</p>
            <div className="max-h-64 overflow-y-auto divide-y divide-iados-border/40">
              {d.detalle.map((x: any) => (
                <div key={x.id} className="flex items-center gap-2 py-1.5 text-sm">
                  <span className="flex-1 min-w-0 truncate text-iados-text">{x.concepto}</span>
                  <span className="text-xs text-iados-sub">{x.folio}</span>
                  <span className="tabular-nums text-iados-sub w-20 text-right">${money(x.base)}</span>
                  <span className="tabular-nums font-semibold text-iados-text w-20 text-right">${money(x.comision)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
