import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Scissors, Search, Package, Users, ClipboardList, Plus, Trash2, Wallet, Ticket, ShoppingCart,
  Phone, CalendarClock, UserRound, Ban, Settings2, Clock,
} from 'lucide-react';
import { serviciosApi, productosApi } from '../../api/endpoints';
import { usePageHeader } from '../../store/pageHeader.store';
import { useAuthStore } from '../../store/auth.store';
import { useServiciosStore } from '../../store/servicios.store';
import { money } from '../../utils/money';
import { Sellos } from '../../components/pos/ServiciosPOS';
import {
  Avatar, Aviso, Ayuda, Boton, Cifra, Insignia, Interruptor, Modal, Tarjeta, Vacio,
} from '../../components/ui/kit';

// Servicios: qué productos son servicios (con quién atiende y paquetes de sesiones),
// sus insumos o componentes, la ficha de cada cliente y quién atendió qué.
// Todo depende de las banderas de la empresa; sin ellas la pantalla solo lo explica.

type Tab = 'clientes' | 'servicios' | 'atenciones';
const GESTION = ['superadmin', 'admin', 'manager'];
const errorDe = (e: any, porOmision: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || (e?.response ? porOmision : 'Sin conexión: intenta cuando vuelva la red');
};
const fecha = (f: any) => (f ? new Date(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function ServiciosPage() {
  usePageHeader({ title: 'Servicios', subtitle: 'Clientes, paquetes y quién atendió' });
  const { user } = useAuthStore();
  const gestion = GESTION.includes(user?.rol || '');
  const b = useServiciosStore((s) => s.banderas);
  const conServicios = !!b.servicios_enabled;
  const conKits = !!b.kits_enabled;
  const conClientes = conServicios || !!b.sesiones_enabled || !!b.saldos_clientes_enabled;

  const tabs = useMemo(() => ([
    ...(conClientes ? [['clientes', 'Clientes', Users]] : []),
    ...(gestion && (conServicios || conKits) ? [['servicios', conServicios ? 'Servicios y paquetes' : 'Kits', Settings2]] : []),
    ...(gestion && conServicios ? [['atenciones', 'Quién atendió', ClipboardList]] : []),
  ] as [Tab, string, any][]), [conClientes, conServicios, conKits, gestion]);
  const [tab, setTab] = useState<Tab | null>(null);
  const actual = tab && tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0] || null;

  if (!tabs.length) {
    return (
      <div className="card">
        <Vacio icono={<Scissors size={28} />} titulo="Servicios no está activado"
          texto="Pide a tu proveedor que lo encienda para esta empresa." />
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
            <p><strong>Clientes:</strong> busca por nombre o teléfono para ver sus paquetes (un punto por sesión), su saldo a favor y sus visitas.</p>
            {gestion && <p><strong>Servicios:</strong> marca qué productos son servicios, si piden a la persona que atiende y si son paquetes de varias sesiones.</p>}
            <p>En caja, la cajera elige de un toque quién atendió; aquí ves cuánto atendió cada quien.</p>
          </Ayuda>
        </div>
      </div>
      {actual === 'clientes' && <Clientes gestion={gestion} conSaldo={!!b.saldos_clientes_enabled} conSesiones={!!b.sesiones_enabled} />}
      {actual === 'servicios' && <Catalogo conServicios={conServicios} conSesiones={!!b.sesiones_enabled} />}
      {actual === 'atenciones' && <Atenciones />}
    </div>
  );
}

// ════════════════════════ Clientes ════════════════════════
function Clientes({ gestion, conSaldo, conSesiones }: { gestion: boolean; conSaldo: boolean; conSesiones: boolean }) {
  const navigate = useNavigate();
  const elegirCliente = useServiciosStore((s) => s.elegirCliente);
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [ficha, setFicha] = useState<any | null>(null);
  const [alta, setAlta] = useState(false);
  const [abono, setAbono] = useState<'abono' | 'ajuste' | null>(null);
  const [cancelarId, setCancelarId] = useState<number | null>(null);
  const turno = useRef(0);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setLista([]); return; }
    const mio = ++turno.current;
    setBuscando(true);
    const h = setTimeout(() => {
      serviciosApi.buscarClientes(t)
        .then(({ data }) => { if (mio === turno.current) setLista(Array.isArray(data) ? data : []); })
        .catch((e) => { if (mio === turno.current) toast.error(errorDe(e, 'No se pudo buscar')); })
        .finally(() => { if (mio === turno.current) setBuscando(false); });
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const abrir = async (id: number) => {
    try { const { data } = await serviciosApi.ficha(id); setFicha(data); setCancelarId(null); }
    catch (e) { toast.error(errorDe(e, 'No se pudo abrir la ficha')); }
  };

  const usarEnCaja = async () => {
    try { await elegirCliente(ficha.cliente.id); navigate('/pos'); }
    catch (e) { toast.error(errorDe(e, 'No se pudo llevar a caja')); }
  };

  const cancelarPaquete = async (id: number) => {
    try { const { data } = await serviciosApi.cancelarPaquete(id); setFicha(data); setCancelarId(null); toast.success('Paquete cancelado'); }
    catch (e) { toast.error(errorDe(e, 'No se pudo cancelar')); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_1fr]">
      <div className="card space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-iados-sub pointer-events-none" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o teléfono"
            className="input-touch w-full pl-10" autoFocus aria-label="Buscar cliente" />
        </div>
        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {lista.map((c) => (
            <button key={c.id} type="button" onClick={() => abrir(c.id)}
              className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left ${ficha?.cliente?.id === c.id ? 'bg-iados-primary/15' : 'bg-iados-card hover:bg-iados-primary/10'}`}>
              <Avatar nombre={c.nombre} tam={38} />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-iados-text truncate">{c.nombre}</span>
                <span className="block text-xs text-iados-sub">{c.telefono || 'Sin teléfono'}</span>
              </span>
              <span className="flex flex-col items-end gap-1">
                {c.saldo > 0 && <Insignia tono="exito">${money(c.saldo)}</Insignia>}
                {c.paquetes_activos > 0 && <Insignia tono="info">{c.paquetes_activos} paquete{c.paquetes_activos > 1 ? 's' : ''}</Insignia>}
              </span>
            </button>
          ))}
          {q.trim().length >= 2 && !buscando && !lista.length && <p className="text-sm text-iados-sub text-center py-3">No está registrado todavía.</p>}
          {q.trim().length < 2 && <p className="text-sm text-iados-sub text-center py-3">Escribe al menos 2 letras o números.</p>}
        </div>
        <Boton variante="secundario" className="w-full" icono={<Plus size={18} />} onClick={() => setAlta(true)}>Registrar cliente</Boton>
      </div>

      {!ficha ? (
        <div className="card">
          <Vacio icono={<UserRound size={28} />} titulo="Elige un cliente" texto="Verás sus paquetes, su saldo y sus últimas visitas." />
        </div>
      ) : (
        <div className="space-y-4">
          <Tarjeta>
            <div className="flex flex-wrap items-center gap-4">
              <Avatar nombre={ficha.cliente.nombre} tam={64} />
              <div className="min-w-0 flex-1">
                <p className="text-2xl font-bold text-iados-text truncate">{ficha.cliente.nombre}</p>
                <p className="text-sm text-iados-sub flex items-center gap-1"><Phone size={14} /> {ficha.cliente.telefono || 'Sin teléfono'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Boton icono={<ShoppingCart size={18} />} onClick={usarEnCaja}>Cobrar en caja</Boton>
                {conSaldo && <Boton variante="secundario" icono={<Wallet size={18} />} onClick={() => setAbono('abono')}>Abonar</Boton>}
                {conSaldo && gestion && <Boton variante="fantasma" onClick={() => setAbono('ajuste')}>Ajustar saldo</Boton>}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
              {conSaldo && <Cifra etiqueta="Saldo a favor" valor={`$${money(ficha.saldo)}`} tono={ficha.saldo > 0 ? 'exito' : 'neutro'} />}
              <Cifra etiqueta="Paquetes activos" valor={ficha.paquetes.filter((p: any) => p.usable).length} />
              <Cifra etiqueta="Visitas recientes" valor={ficha.visitas.length} />
            </div>
          </Tarjeta>

          {conSesiones && (
            <Tarjeta titulo="Paquetes" subtitulo="Un punto por sesión; los llenos ya se usaron">
              {ficha.paquetes.length ? (
                <ul className="divide-y divide-iados-border/40">
                  {ficha.paquetes.map((p: any) => (
                    <li key={p.id} className="py-3 flex flex-wrap items-center gap-3">
                      <Ticket size={20} className="text-iados-primary shrink-0" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-iados-text">{p.producto_nombre}</p>
                        <Sellos total={p.sesiones_total} usadas={p.sesiones_usadas} />
                        <p className="text-xs text-iados-sub mt-1">
                          Le quedan {p.restantes} de {p.sesiones_total}
                          {p.vence_at ? ` · vence ${fecha(p.vence_at)}` : ''}
                          {p.ultima_sesion ? ` · última ${fecha(p.ultima_sesion)}` : ''}
                        </p>
                      </div>
                      {p.usable ? <Insignia tono="exito">Activo</Insignia>
                        : p.estado === 'vencido' ? <Insignia tono="aviso">Vencido</Insignia>
                        : <Insignia>Terminado</Insignia>}
                      {gestion && p.estado !== 'cancelado' && p.restantes > 0 && (
                        cancelarId === p.id ? (
                          <span className="flex gap-1">
                            <Boton chico variante="peligro" onClick={() => cancelarPaquete(p.id)}>Sí, cancelar</Boton>
                            <Boton chico variante="fantasma" onClick={() => setCancelarId(null)}>No</Boton>
                          </span>
                        ) : (
                          <button type="button" onClick={() => setCancelarId(p.id)} className="p-2 rounded-lg text-iados-sub hover:text-red-500" aria-label="Cancelar paquete">
                            <Ban size={16} />
                          </button>
                        )
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-iados-sub">Sin paquetes. Se crean solos al cobrar un servicio de varias sesiones.</p>}
            </Tarjeta>
          )}

          <Tarjeta titulo="Últimas visitas">
            {ficha.visitas.length ? (
              <ul className="divide-y divide-iados-border/40">
                {ficha.visitas.map((v: any, i: number) => (
                  <li key={`${v.venta_id}-${i}`} className="py-2.5 flex items-center gap-3">
                    <CalendarClock size={16} className="text-iados-sub shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-iados-text truncate">{v.servicio}</p>
                      <p className="text-xs text-iados-sub">{fecha(v.fecha)}{v.atendio ? ` · atendió ${v.atendio}` : ''} · {v.folio}</p>
                    </div>
                    {v.con_paquete ? <Insignia tono="info">Sesión</Insignia> : <span className="tabular-nums text-sm text-iados-text">${money(v.importe)}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-iados-sub">Todavía no tiene visitas.</p>}
          </Tarjeta>

          {conSaldo && ficha.movimientos.length > 0 && (
            <Tarjeta titulo="Movimientos de saldo">
              <ul className="divide-y divide-iados-border/40">
                {ficha.movimientos.map((m: any) => (
                  <li key={m.id} className="py-2 flex items-center gap-3 text-sm">
                    <span className="flex-1 min-w-0 truncate text-iados-text">
                      {m.tipo === 'abono' ? 'Abono' : m.tipo === 'cargo' ? 'Usado en compra' : m.tipo === 'devolucion' ? 'Devolución' : m.tipo === 'ajuste' ? 'Ajuste' : m.tipo}
                      {m.nota ? ` · ${m.nota}` : ''}
                    </span>
                    <span className="text-xs text-iados-sub">{fecha(m.fecha)}</span>
                    <span className={`tabular-nums font-semibold ${m.monto < 0 ? 'text-red-500' : 'text-emerald-500'}`}>{m.monto < 0 ? '−' : '+'}${money(Math.abs(m.monto))}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </div>
      )}

      {alta && <AltaCliente onCerrar={() => setAlta(false)} onListo={(f) => { setFicha(f); setAlta(false); }} />}
      {abono && ficha && (
        <AbonoModal tipo={abono} cliente={ficha.cliente} onCerrar={() => setAbono(null)} onListo={(f) => { setFicha(f); setAbono(null); }} />
      )}
    </div>
  );
}

function AltaCliente({ onCerrar, onListo }: { onCerrar: () => void; onListo: (ficha: any) => void }) {
  const [d, setD] = useState({ nombre: '', telefono: '', notas: '' });
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    if (!d.nombre.trim()) return;
    setGuardando(true);
    try { const { data } = await serviciosApi.crearCliente(d); toast.success('Cliente registrado'); onListo(data); }
    catch (e) { toast.error(errorDe(e, 'No se pudo registrar')); }
    finally { setGuardando(false); }
  };
  return (
    <Modal titulo="Cliente nuevo" icono={<UserRound size={22} />} onCerrar={onCerrar}
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton cargando={guardando} disabled={!d.nombre.trim()} onClick={guardar}>Registrar</Boton></>}>
      <div className="space-y-3">
        <input autoFocus value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} placeholder="Nombre" className="input-touch w-full" maxLength={150} />
        <input value={d.telefono} onChange={(e) => setD({ ...d, telefono: e.target.value.replace(/\D/g, '') })} placeholder="Teléfono (opcional)" inputMode="numeric" className="input-touch w-full" maxLength={15} />
        <input value={d.notas} onChange={(e) => setD({ ...d, notas: e.target.value })} placeholder="Notas (alergias, preferencias…)" className="input-touch w-full" maxLength={500} />
      </div>
    </Modal>
  );
}

function AbonoModal({ tipo, cliente, onCerrar, onListo }: { tipo: 'abono' | 'ajuste'; cliente: any; onCerrar: () => void; onListo: (f: any) => void }) {
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('efectivo');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const valor = Number(monto);
  const valido = tipo === 'abono' ? valor > 0 : valor !== 0 && Number.isFinite(valor) && nota.trim().length >= 3;
  const guardar = async () => {
    if (!valido) return;
    setGuardando(true);
    try {
      const { data } = tipo === 'abono'
        ? await serviciosApi.abonar(cliente.id, { monto: valor, metodo_pago: metodo, nota: nota.trim() || undefined })
        : await serviciosApi.ajustarSaldo(cliente.id, { monto: valor, nota: nota.trim() });
      toast.success(tipo === 'abono' ? 'Abono registrado' : 'Saldo ajustado');
      onListo(data);
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')); }
    finally { setGuardando(false); }
  };
  return (
    <Modal titulo={tipo === 'abono' ? 'Abonar a su saldo' : 'Ajustar saldo'} subtitulo={cliente.nombre} icono={<Wallet size={22} />} onCerrar={onCerrar}
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton cargando={guardando} disabled={!valido} onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-3">
        <input autoFocus type="number" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)}
          placeholder={tipo === 'abono' ? 'Monto' : 'Monto (negativo para restar)'} className="input-touch w-full text-2xl tabular-nums" />
        {tipo === 'abono' && (
          <div className="grid grid-cols-3 gap-2">
            {[['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setMetodo(k)}
                className={`py-3 rounded-xl text-sm font-semibold border ${metodo === k ? 'bg-iados-primary text-white border-iados-primary' : 'border-iados-border text-iados-text'}`}>{l}</button>
            ))}
          </div>
        )}
        {tipo === 'abono' && metodo === 'efectivo' && <p className="text-xs text-iados-sub">El efectivo entra a la caja abierta como «Entrada».</p>}
        <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder={tipo === 'abono' ? 'Nota (opcional)' : 'Motivo del ajuste'} className="input-touch w-full" maxLength={200} />
      </div>
    </Modal>
  );
}

// ════════════════════════ Catálogo de servicios ════════════════════════
function Catalogo({ conServicios, conSesiones }: { conServicios: boolean; conSesiones: boolean }) {
  const [productos, setProductos] = useState<any[]>([]);
  const [cat, setCat] = useState<{ servicios: any[]; componentes: any[] }>({ servicios: [], componentes: [] });
  const [q, setQ] = useState('');
  const [soloServ, setSoloServ] = useState(false);
  const [editar, setEditar] = useState<any | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = async () => {
    try {
      const [p, c] = await Promise.all([productosApi.list(), serviciosApi.catalogo()]);
      setProductos(Array.isArray(p.data) ? p.data : p.data?.data || []);
      setCat({ servicios: c.data?.servicios || [], componentes: c.data?.componentes || [] });
    } catch (e) { toast.error(errorDe(e, 'No se pudo cargar el catálogo')); }
    finally { setCargando(false); }
  };
  useEffect(() => { cargar(); }, []);

  const cfg = useMemo(() => new Map(cat.servicios.map((s) => [s.producto_id, s])), [cat]);
  const comps = useMemo(() => {
    const m = new Map<number, number>();
    cat.componentes.forEach((c) => m.set(c.producto_id, (m.get(c.producto_id) || 0) + 1));
    return m;
  }, [cat]);
  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return productos
      .filter((p) => p.activo !== false)
      .filter((p) => !soloServ || cfg.has(p.id) || comps.has(p.id))
      .filter((p) => !t || String(p.nombre).toLowerCase().includes(t) || String(p.sku || '').toLowerCase().includes(t))
      .slice(0, 200);
  }, [productos, q, soloServ, cfg, comps]);
  const totalServ = cat.servicios.filter((s) => s.es_servicio).length;
  const totalPaq = cat.servicios.filter((s) => s.sesiones).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {conServicios && <Cifra etiqueta="Servicios" valor={totalServ} />}
        {conSesiones && <Cifra etiqueta="Paquetes de sesiones" valor={totalPaq} />}
        <Cifra etiqueta="Con insumos o componentes" valor={comps.size} />
      </div>
      {conServicios && totalServ === 0 && !cargando && (
        <Aviso tono="info" titulo="Empieza aquí">Toca un producto de la lista y marca «Es un servicio». Si es un paquete (ej. 5 lavados), pon cuántas sesiones incluye.</Aviso>
      )}
      <div className="card space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-iados-sub pointer-events-none" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto o servicio" className="input-touch w-full pl-10" />
          </div>
          <button type="button" onClick={() => setSoloServ(!soloServ)} aria-pressed={soloServ}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold border ${soloServ ? 'bg-iados-primary text-white border-iados-primary' : 'border-iados-border text-iados-sub'}`}>
            Solo configurados
          </button>
        </div>
        {cargando ? <p className="text-sm text-iados-sub py-4 text-center">Cargando…</p> : filtrados.length ? (
          <ul className="divide-y divide-iados-border/40">
            {filtrados.map((p) => {
              const c = cfg.get(p.id);
              const nc = comps.get(p.id) || 0;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setEditar(p)} className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-iados-card/50 rounded-lg px-2">
                    {c?.es_servicio ? <Scissors size={18} className="text-iados-primary shrink-0" /> : <Package size={18} className="text-iados-sub shrink-0" />}
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-iados-text truncate">{p.nombre}</span>
                      <span className="flex flex-wrap gap-1 mt-0.5">
                        {c?.es_servicio && <Insignia tono="info">Servicio</Insignia>}
                        {c?.es_servicio && c.requiere_empleado && <Insignia>Pide quién atiende</Insignia>}
                        {c?.sesiones && <Insignia tono="exito">{c.sesiones} sesiones</Insignia>}
                        {c?.duracion_min && <Insignia><Clock size={11} /> {c.duracion_min} min</Insignia>}
                        {nc > 0 && <Insignia tono="aviso">{nc} insumo{nc > 1 ? 's' : ''}</Insignia>}
                      </span>
                    </span>
                    <span className="tabular-nums text-iados-text">${money(p.precio)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Vacio icono={<Package size={28} />} titulo="Nada que mostrar" texto={soloServ ? 'Todavía no configuras ningún servicio.' : 'No hay productos con ese nombre.'} />}
      </div>
      {editar && (
        <EditorServicio producto={editar} productos={productos} conServicios={conServicios} conSesiones={conSesiones}
          onCerrar={() => setEditar(null)} onGuardado={() => { setEditar(null); cargar(); }} />
      )}
    </div>
  );
}

function EditorServicio({ producto, productos, conServicios, conSesiones, onCerrar, onGuardado }: {
  producto: any; productos: any[]; conServicios: boolean; conSesiones: boolean; onCerrar: () => void; onGuardado: () => void;
}) {
  const [cargando, setCargando] = useState(true);
  const [esServicio, setEsServicio] = useState(false);
  const [pideEmpleada, setPideEmpleada] = useState(true);
  const [sesiones, setSesiones] = useState('');
  const [vigencia, setVigencia] = useState('');
  const [duracion, setDuracion] = useState('');
  const [lista, setLista] = useState<{ componente_producto_id: number; nombre: string; cantidad: number }[]>([]);
  const [original, setOriginal] = useState('');
  const [buscar, setBuscar] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    serviciosApi.producto(producto.id).then(({ data }) => {
      const c = data?.config;
      setEsServicio(!!c?.es_servicio);
      setPideEmpleada(c ? c.requiere_empleado : true);
      setSesiones(c?.sesiones ? String(c.sesiones) : '');
      setVigencia(c?.vigencia_dias ? String(c.vigencia_dias) : '');
      setDuracion(c?.duracion_min ? String(c.duracion_min) : '');
      const l = (data?.componentes || []).map((x: any) => ({ componente_producto_id: x.componente_producto_id, nombre: x.nombre, cantidad: x.cantidad }));
      setLista(l);
      setOriginal(JSON.stringify(l));
    }).catch((e) => toast.error(errorDe(e, 'No se pudo abrir'))).finally(() => setCargando(false));
  }, [producto.id]);

  const sugerencias = useMemo(() => {
    const t = buscar.trim().toLowerCase();
    if (t.length < 2) return [];
    const usados = new Set(lista.map((l) => l.componente_producto_id));
    return productos.filter((p) => p.id !== producto.id && !usados.has(p.id) && String(p.nombre).toLowerCase().includes(t)).slice(0, 8);
  }, [buscar, productos, lista, producto.id]);

  const guardar = async () => {
    setGuardando(true);
    try {
      if (conServicios) {
        await serviciosApi.guardarProducto(producto.id, {
          es_servicio: esServicio,
          requiere_empleado: pideEmpleada,
          sesiones: conSesiones && sesiones ? Number(sesiones) : null,
          vigencia_dias: vigencia ? Number(vigencia) : null,
          duracion_min: duracion ? Number(duracion) : null,
        });
      }
      if (JSON.stringify(lista) !== original) {
        await serviciosApi.guardarComponentes(producto.id, lista.map(({ componente_producto_id, cantidad }) => ({ componente_producto_id, cantidad })));
      }
      toast.success('Guardado');
      onGuardado();
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')); }
    finally { setGuardando(false); }
  };

  return (
    <Modal titulo={producto.nombre} subtitulo={`$${money(producto.precio)}`} icono={<Scissors size={22} />} onCerrar={onCerrar} ancho="lg"
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton cargando={guardando} disabled={cargando} onClick={guardar}>Guardar</Boton></>}>
      {cargando ? <p className="text-sm text-iados-sub">Cargando…</p> : (
        <div className="space-y-5">
          {conServicios && (
            <div className="space-y-3">
              <Interruptor activo={esServicio} onCambio={setEsServicio} etiqueta="Es un servicio"
                descripcion="No descuenta inventario de sí mismo; puede llevar insumos." />
              {esServicio && (
                <Interruptor activo={pideEmpleada} onCambio={setPideEmpleada} etiqueta="Pedir quién atendió"
                  descripcion="Al cobrar, la cajera elige a la persona con un toque (cuenta para su comisión)." />
              )}
              {esServicio && conSesiones && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm text-iados-text">Sesiones del paquete
                    <input type="number" min={1} max={365} inputMode="numeric" value={sesiones} onChange={(e) => setSesiones(e.target.value)}
                      placeholder="1 = servicio suelto" className="input-touch w-full mt-1" />
                  </label>
                  <label className="text-sm text-iados-text">Vence en (días)
                    <input type="number" min={1} inputMode="numeric" value={vigencia} onChange={(e) => setVigencia(e.target.value)}
                      placeholder="Sin vencimiento" disabled={!sesiones || Number(sesiones) <= 1} className="input-touch w-full mt-1" />
                  </label>
                </div>
              )}
              {esServicio && (
                <label className="block text-sm text-iados-text">Duración aproximada (minutos)
                  <input type="number" min={1} inputMode="numeric" value={duracion} onChange={(e) => setDuracion(e.target.value)}
                    placeholder="Opcional" className="input-touch w-full mt-1" />
                </label>
              )}
              {esServicio && Number(sesiones) > 1 && (
                <Aviso tono="info">El cliente paga una vez y se le crea su tarjeta de {sesiones} sellos; en cada visita se usa una sesión sin cobrar.</Aviso>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="font-semibold text-iados-text">{esServicio ? 'Insumos que gasta' : 'Componentes del kit'}</p>
            <p className="text-xs text-iados-sub">Al venderlo se descuentan del inventario. Un solo nivel: un componente no puede ser otro kit.</p>
            {lista.map((l, i) => (
              <div key={l.componente_producto_id} className="flex items-center gap-2">
                <span className="flex-1 min-w-0 truncate text-sm text-iados-text">{l.nombre}</span>
                <input type="number" min={0.001} step="any" value={l.cantidad} aria-label={`Cantidad de ${l.nombre}`}
                  onChange={(e) => setLista(lista.map((x, j) => (j === i ? { ...x, cantidad: Number(e.target.value) } : x)))}
                  className="input-touch w-24 text-center tabular-nums" />
                <button type="button" onClick={() => setLista(lista.filter((_, j) => j !== i))} className="p-2 text-iados-sub hover:text-red-500" aria-label={`Quitar ${l.nombre}`}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <div className="relative">
              <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Agregar insumo o componente…" className="input-touch w-full" />
              {sugerencias.length > 0 && (
                <div className="absolute z-10 left-0 right-0 mt-1 rounded-xl border border-iados-border bg-iados-surface shadow-lg max-h-56 overflow-y-auto">
                  {sugerencias.map((p) => (
                    <button key={p.id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-iados-card text-iados-text"
                      onClick={() => { setLista([...lista, { componente_producto_id: p.id, nombre: p.nombre, cantidad: 1 }]); setBuscar(''); }}>
                      {p.nombre}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ════════════════════════ Quién atendió ════════════════════════
function Atenciones() {
  const hoy = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [desde, setDesde] = useState(iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  const [hasta, setHasta] = useState(iso(hoy));
  const [datos, setDatos] = useState<any | null>(null);

  useEffect(() => {
    serviciosApi.atenciones({ desde, hasta })
      .then(({ data }) => setDatos(data))
      .catch((e) => toast.error(errorDe(e, 'No se pudo cargar el reporte')));
  }, [desde, hasta]);

  const max = Math.max(1, ...(datos?.por_empleada || []).map((r: any) => r.importe));
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-3 items-end">
        <label className="text-sm text-iados-text">Desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="input-touch block mt-1" /></label>
        <label className="text-sm text-iados-text">Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="input-touch block mt-1" /></label>
      </div>
      <Tarjeta titulo="Por persona" subtitulo="Servicios atendidos y su importe">
        {datos?.por_empleada?.length ? (
          <ul className="space-y-3">
            {datos.por_empleada.map((r: any) => (
              <li key={r.empleado_id} className="flex items-center gap-3">
                <Avatar nombre={r.empleado_nombre || '?'} tam={40} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-iados-text truncate">{r.empleado_nombre}</span>
                    <span className="tabular-nums font-bold text-iados-text">${money(r.importe)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-iados-card mt-1 overflow-hidden">
                    <div className="h-full bg-iados-primary rounded-full" style={{ width: `${(r.importe / max) * 100}%` }} />
                  </div>
                  <p className="text-xs text-iados-sub mt-0.5">{r.servicios} servicio(s){r.con_paquete ? ` · ${r.con_paquete} con paquete` : ''}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : <Vacio icono={<ClipboardList size={28} />} titulo="Sin atenciones en estas fechas" />}
      </Tarjeta>
    </div>
  );
}

