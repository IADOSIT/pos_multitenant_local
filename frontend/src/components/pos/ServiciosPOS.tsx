import { useEffect, useRef, useState, ReactNode } from 'react';
import toast from 'react-hot-toast';
import { Scissors, UserRound, Search, UserPlus, Ticket, Wallet, X, CheckCircle2 } from 'lucide-react';
import { Modal, Avatar, Boton, Insignia, Vacio } from '../ui/kit';
import { serviciosApi, productosApi } from '../../api/endpoints';
import { resolveUploadUrl } from '../../api/client';
import { usePOSStore } from '../../store/pos.store';
import {
  useServiciosStore, pideEmpleada, esPaquete, configDe, Empleada, PaqueteCliente,
} from '../../store/servicios.store';
import { money } from '../../utils/money';
import type { CartItem, Producto } from '../../types';

// Piezas del POS para negocios de servicios. Ninguna se dibuja si la empresa no tiene
// encendido el modulo: el POS de los demas clientes queda exactamente igual.

const mensajeError = (e: any, porOmision: string) =>
  e?.response?.data?.message || (e?.response ? porOmision : 'Sin conexión: inténtalo cuando vuelva la red');

// ── ¿Quién atendió? ───────────────────────────────────────────────────
export function ElegirEmpleadaModal({
  servicio, requerida, onElegir, onCerrar,
}: { servicio: string; requerida: boolean; onElegir: (e: Empleada | null) => void; onCerrar: () => void }) {
  const empleadas = useServiciosStore((s) => s.empleadas);
  const [filtro, setFiltro] = useState('');
  const lista = filtro.trim()
    ? empleadas.filter((e) => e.nombre.toLowerCase().includes(filtro.trim().toLowerCase()))
    : empleadas;

  return (
    <Modal
      titulo="¿Quién atiende?"
      subtitulo={servicio}
      icono={<Scissors size={22} />}
      onCerrar={onCerrar}
      ancho="lg"
      pie={!requerida && <Boton variante="secundario" className="flex-1" onClick={() => onElegir(null)}>Sin asignar</Boton>}
    >
      {empleadas.length > 8 && (
        <div className="relative mb-3">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-iados-sub pointer-events-none" />
          <input
            autoFocus
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Buscar por nombre"
            className="input-touch w-full pl-10"
          />
        </div>
      )}
      {lista.length === 0 ? (
        <Vacio icono={<UserRound size={26} />} titulo="Nadie con ese nombre" texto="Las personas se dan de alta en Empleados." />
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {lista.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onElegir(e)}
              className="relative flex flex-col items-center gap-2 p-3 rounded-2xl bg-iados-card border border-iados-border/40 hover:border-iados-primary active:scale-95 transition"
            >
              <Avatar nombre={e.nombre} foto={e.imagen_url ? resolveUploadUrl(e.imagen_url) : null} tam={64} />
              <span className="text-sm font-semibold text-iados-text text-center leading-tight line-clamp-2">{e.nombre}</span>
              {e.checo_hoy && (
                <span className="absolute top-2 right-2 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-iados-card" title="Checó hoy" />
              )}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-iados-sub mt-3 flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Checó entrada hoy
      </p>
    </Modal>
  );
}

// ── Buscar o dar de alta al cliente ──────────────────────────────────
export function BuscarClienteModal({ onCerrar, motivo }: { onCerrar: () => void; motivo?: string }) {
  const elegirCliente = useServiciosStore((s) => s.elegirCliente);
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [alta, setAlta] = useState(false);
  const [nuevo, setNuevo] = useState({ nombre: '', telefono: '' });
  const [guardando, setGuardando] = useState(false);
  const turno = useRef(0);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setResultados([]); return; }
    const mio = ++turno.current;
    setBuscando(true);
    const h = setTimeout(() => {
      serviciosApi.buscarClientes(t)
        .then(({ data }) => { if (mio === turno.current) setResultados(Array.isArray(data) ? data : []); })
        .catch((e) => { if (mio === turno.current) { setResultados([]); toast.error(mensajeError(e, 'No se pudo buscar')); } })
        .finally(() => { if (mio === turno.current) setBuscando(false); });
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const elegir = async (id: number) => {
    try { await elegirCliente(id); onCerrar(); } catch (e) { toast.error(mensajeError(e, 'No se pudo abrir la ficha')); }
  };

  const guardar = async () => {
    if (!nuevo.nombre.trim()) return;
    setGuardando(true);
    try {
      const { data } = await serviciosApi.crearCliente(nuevo);
      await elegirCliente(Number(data?.cliente?.id));
      toast.success('Cliente registrado');
      onCerrar();
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo registrar'));
    } finally {
      setGuardando(false);
    }
  };

  const abrirAlta = () => {
    const soloNumeros = /^\d{7,}$/.test(q.replace(/\D/g, '')) && !/[a-z]/i.test(q);
    setNuevo(soloNumeros ? { nombre: '', telefono: q.replace(/\D/g, '') } : { nombre: q.trim(), telefono: '' });
    setAlta(true);
  };

  return (
    <Modal titulo={alta ? 'Cliente nuevo' : 'Cliente'} subtitulo={motivo} icono={<UserRound size={22} />} onCerrar={onCerrar}>
      {alta ? (
        <div className="space-y-3">
          <input autoFocus value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
            placeholder="Nombre" className="input-touch w-full" maxLength={150} />
          <input value={nuevo.telefono} onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value.replace(/\D/g, '') })}
            placeholder="Teléfono (opcional)" inputMode="numeric" className="input-touch w-full" maxLength={15}
            onKeyDown={(e) => { if (e.key === 'Enter') guardar(); }} />
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={() => setAlta(false)}>Regresar</Boton>
            <Boton className="flex-1" cargando={guardando} disabled={!nuevo.nombre.trim()} onClick={guardar}>Registrar</Boton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-iados-sub pointer-events-none" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Nombre o teléfono" className="input-touch w-full pl-10" />
          </div>
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {resultados.map((c) => (
              <button key={c.id} type="button" onClick={() => elegir(c.id)}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-iados-card hover:bg-iados-primary/15 text-left">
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
            {q.trim().length >= 2 && !buscando && resultados.length === 0 && (
              <p className="text-sm text-iados-sub text-center py-3">No está registrado todavía.</p>
            )}
          </div>
          <Boton variante="secundario" className="w-full" icono={<UserPlus size={18} />} onClick={abrirAlta}>
            Registrar cliente nuevo
          </Boton>
        </div>
      )}
    </Modal>
  );
}

// ── Agregar productos de servicio (lo usan POS y POS Retail) ──────────
type Pendiente =
  | { tipo: 'empleada'; producto: Producto; paqueteId?: number; requerida: boolean }
  | { tipo: 'cliente'; motivo: string };

export function useAgregarServicio() {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);

  const pedirClienteSiFalta = (producto: Producto) => {
    if (esPaquete(producto.id) && !useServiciosStore.getState().cliente) {
      setPendiente({ tipo: 'cliente', motivo: `${producto.nombre} es un paquete: ¿a nombre de quién?` });
    }
  };

  /** true si el producto lo maneja este flujo (la pagina ya no debe agregarlo). */
  const interceptar = (producto: Producto): boolean => {
    if (pideEmpleada(producto.id)) {
      setPendiente({ tipo: 'empleada', producto, requerida: !!configDe(producto.id)?.requiere_empleado });
      return true;
    }
    if (esPaquete(producto.id)) {
      usePOSStore.getState().addToCart(producto, 1);
      pedirClienteSiFalta(producto);
      return true;
    }
    return false;
  };

  /** Usar una sesion de un paquete ya pagado: renglon en $0. */
  const usarSesion = async (p: PaqueteCliente) => {
    let producto: Producto;
    try {
      const { data } = await productosApi.get(p.producto_id);
      producto = data;
    } catch {
      producto = { id: p.producto_id, sku: '', nombre: p.producto_nombre, precio: 0 } as unknown as Producto;
    }
    producto = { ...producto, nombre: `${p.producto_nombre} · sesión` };
    if (pideEmpleada(p.producto_id)) {
      setPendiente({ tipo: 'empleada', producto, paqueteId: p.id, requerida: !!configDe(p.producto_id)?.requiere_empleado });
    } else {
      usePOSStore.getState().addLineaServicio(producto, { paquete_id: p.id, precio: 0 });
      toast.success('Sesión agregada');
    }
  };

  let modales: ReactNode = null;
  if (pendiente?.tipo === 'empleada') {
    const { producto, paqueteId, requerida } = pendiente;
    modales = (
      <ElegirEmpleadaModal
        servicio={producto.nombre}
        requerida={requerida}
        onCerrar={() => setPendiente(null)}
        onElegir={(e) => {
          usePOSStore.getState().addLineaServicio(producto, {
            ...(e ? { empleado_id: e.id, empleado_nombre: e.nombre } : {}),
            ...(paqueteId ? { paquete_id: paqueteId, precio: 0 } : {}),
          });
          setPendiente(null);
          if (!paqueteId) pedirClienteSiFalta(producto);
        }}
      />
    );
  } else if (pendiente?.tipo === 'cliente') {
    modales = <BuscarClienteModal motivo={pendiente.motivo} onCerrar={() => setPendiente(null)} />;
  }

  const activo = useServiciosStore((s) => s.servicios || s.sesiones);
  return { interceptar, usarSesion, modales, activo };
}

// ── Chip del cliente (carrito y cobro) ────────────────────────────────
export function ClienteServicioChip({ conSesiones = true }: { conSesiones?: boolean }) {
  const { sesiones, saldos, servicios, cliente, cargandoCliente, quitarCliente } = useServiciosStore();
  const cart = usePOSStore((s) => s.cart);
  const [buscar, setBuscar] = useState(false);
  const { usarSesion, modales } = useAgregarServicio();
  if (!sesiones && !saldos && !servicios) return null;

  if (!cliente) {
    return (
      <>
        <button type="button" onClick={() => setBuscar(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-iados-border text-sm text-iados-sub hover:text-iados-text hover:border-iados-primary">
          <UserRound size={16} /> {cargandoCliente ? 'Abriendo ficha…' : 'Agregar cliente'}
        </button>
        {buscar && <BuscarClienteModal onCerrar={() => setBuscar(false)} />}
      </>
    );
  }

  const enCarrito = (id: number) => cart.filter((i) => i.paquete_id === id).reduce((s, i) => s + i.cantidad, 0);
  const paquetes = conSesiones && sesiones ? cliente.paquetes.filter((p) => p.restantes - enCarrito(p.id) > 0) : [];

  return (
    <div className="rounded-xl bg-iados-card border border-iados-border/40 p-2.5 space-y-2">
      <div className="flex items-center gap-2">
        <Avatar nombre={cliente.nombre} tam={32} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-iados-text truncate">{cliente.nombre}</p>
          {saldos && (
            <p className="text-xs text-iados-sub flex items-center gap-1">
              <Wallet size={12} /> Saldo ${money(cliente.saldo)}
            </p>
          )}
        </div>
        <button type="button" onClick={quitarCliente} aria-label="Quitar cliente"
          className="p-1.5 rounded-lg text-iados-sub hover:text-iados-text hover:bg-iados-surface">
          <X size={16} />
        </button>
      </div>
      {paquetes.map((p) => {
        const quedan = p.restantes - enCarrito(p.id);
        return (
          <div key={p.id} className="flex items-center gap-2 pl-1">
            <Ticket size={15} className="text-iados-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-iados-text truncate">{p.producto_nombre}</p>
              <Sellos total={p.sesiones_total} usadas={p.sesiones_total - quedan} />
            </div>
            <Boton chico variante="secundario" onClick={() => usarSesion(p)}>Usar sesión</Boton>
          </div>
        );
      })}
      {modales}
    </div>
  );
}

// Tarjeta de sellos: un punto por sesion (llenos = usadas).
export function Sellos({ total, usadas }: { total: number; usadas: number }) {
  if (total > 20) return <span className="text-xs text-iados-sub tabular-nums">{usadas} de {total} sesiones</span>;
  return (
    <span className="flex flex-wrap gap-1 mt-0.5" aria-label={`${usadas} de ${total} sesiones usadas`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`w-2.5 h-2.5 rounded-full ${i < usadas ? 'bg-iados-primary' : 'border border-iados-border'}`} />
      ))}
    </span>
  );
}

// ── Etiqueta del renglon: quien atiende / sesion de paquete ───────────
export function EtiquetaServicio({ item }: { item: CartItem }) {
  const servicios = useServiciosStore((s) => s.servicios);
  const [cambiar, setCambiar] = useState(false);
  if (!servicios && !item.empleado_id && !item.paquete_id) return null;
  if (!item.empleado_id && !item.paquete_id && !pideEmpleada(item.producto_id)) return null;

  const asignar = (e: Empleada | null) => {
    usePOSStore.setState((s) => ({
      cart: s.cart.map((i) => (i.id === item.id
        ? { ...i, empleado_id: e?.id, empleado_nombre: e?.nombre }
        : i)),
    }));
    setCambiar(false);
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {item.paquete_id && <Insignia tono="info"><Ticket size={11} /> Sesión de paquete</Insignia>}
      {pideEmpleada(item.producto_id) || item.empleado_id ? (
        <button type="button" onClick={() => setCambiar(true)}
          className="inline-flex items-center gap-1 text-xs font-medium text-iados-primary hover:underline">
          {item.empleado_id ? <><CheckCircle2 size={12} /> {item.empleado_nombre}</> : <><UserRound size={12} /> ¿Quién atiende?</>}
        </button>
      ) : null}
      {cambiar && (
        <ElegirEmpleadaModal
          servicio={item.nombre}
          requerida={!!configDe(item.producto_id)?.requiere_empleado}
          onElegir={asignar}
          onCerrar={() => setCambiar(false)}
        />
      )}
    </span>
  );
}
