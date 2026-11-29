import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Globe, Link2, PackageCheck, RefreshCw, Copy, Search, X, ShoppingBag, Plug, Check, Eye, EyeOff } from 'lucide-react';
import { woocommerceApi, productosApi } from '../../api/endpoints';
import { usePageHeader } from '../../store/pageHeader.store';
import { useAuthStore } from '../../store/auth.store';
import { useServiciosStore } from '../../store/servicios.store';
import { money } from '../../utils/money';
import { Aviso, Ayuda, Boton, Cifra, Insignia, Interruptor, Modal, Tarjeta, Vacio } from '../../components/ui/kit';

// Conexión con WooCommerce en 3 pasos: conectar → emparejar productos → avisos y pedidos.

const errorDe = (e: any, porOmision: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || (e?.response ? porOmision : 'Sin conexión: intenta cuando vuelva la red');
};
const fecha = (f?: string | null) => (f ? new Date(f).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** Semáforo de la conexión. */
function Luz({ estado }: { estado?: string | null }) {
  const [color, texto] = estado === 'ok' ? ['bg-emerald-500', 'Conectada']
    : estado === 'error' ? ['bg-red-500', 'Con error'] : ['bg-amber-400', 'Sin probar'];
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold text-iados-text">
      <span className={`w-3 h-3 rounded-full ${color} ring-4 ring-current/10`} aria-hidden /> {texto}
    </span>
  );
}

export default function WooCommercePage() {
  usePageHeader({ title: 'WooCommerce', subtitle: 'Existencias y pedidos con tu tienda WooCommerce' });
  const habilitada = useServiciosStore((s) => !!s.banderas.woocommerce_enabled);
  const { user } = useAuthStore();
  const esAdmin = ['superadmin', 'admin'].includes(user?.rol || '');
  const [estado, setEstado] = useState<any | null>(null);
  const [paso, setPaso] = useState<1 | 2 | 3>(1);

  const cargar = () => woocommerceApi.estado().then(({ data }) => {
    setEstado(data);
    return data;
  }).catch((e) => { toast.error(errorDe(e, 'No se pudo cargar')); return null; });
  useEffect(() => {
    if (!habilitada) return;
    cargar().then((d) => { if (d?.configurado) setPaso(d.config.estado === 'ok' ? (d.emparejados ? 3 : 2) : 1); });
  }, [habilitada]);

  if (!habilitada) {
    return <div className="card"><Vacio icono={<Globe size={28} />} titulo="WooCommerce no está disponible" texto="Pide a tu proveedor que la encienda para esta empresa." /></div>;
  }
  if (!estado) return <p className="text-sm text-iados-sub">Cargando…</p>;

  const conectada = estado.configurado && estado.config.estado === 'ok';
  const PASOS: [1 | 2 | 3, string, any, boolean][] = [
    [1, 'Conectar', Plug, true],
    [2, 'Emparejar productos', Link2, conectada],
    [3, 'Pedidos y avisos', ShoppingBag, conectada],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {PASOS.map(([n, texto, Icono, listo]) => (
          <button key={n} type="button" disabled={!listo} onClick={() => setPaso(n)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 ${paso === n ? 'bg-iados-primary text-white' : 'bg-iados-card text-iados-sub hover:text-iados-text'}`}>
            <span className={`w-6 h-6 rounded-full grid place-items-center text-xs ${paso === n ? 'bg-white/20' : 'bg-iados-bg'}`}>{n}</span>
            <Icono size={16} /> {texto}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-3">
          {estado.configurado && <Luz estado={estado.config.estado} />}
          <Ayuda titulo="¿Cómo funciona?">
            <p><strong>1. Conectar:</strong> en WooCommerce ve a Ajustes → Avanzado → API REST, crea una clave de lectura/escritura y pégala aquí.</p>
            <p><strong>2. Emparejar:</strong> se unen por SKU los productos que tienen el mismo código en ambos lados. Los demás los unes a mano.</p>
            <p><strong>3. Pedidos:</strong> las existencias se publican solas al vender; los pedidos en línea entran como venta en la sucursal elegida.</p>
          </Ayuda>
        </div>
      </div>
      {paso === 1 && <Conectar estado={estado} esAdmin={esAdmin} onCambio={(d) => { setEstado(d); }} onListo={() => setPaso(2)} />}
      {paso === 2 && conectada && <Emparejar onListo={() => { cargar(); setPaso(3); }} />}
      {paso === 3 && conectada && <Pedidos estado={estado} esAdmin={esAdmin} onRecargar={cargar} />}
    </div>
  );
}

// ════════════════════════ Paso 1 ════════════════════════
function Conectar({ estado, esAdmin, onCambio, onListo }: { estado: any; esAdmin: boolean; onCambio: (d: any) => void; onListo: () => void }) {
  const c = estado.config || {};
  const [f, setF] = useState({
    url: c.url || '', consumer_key: '', consumer_secret: '', tienda_id: c.tienda_id || estado.tiendas?.[0]?.id || '',
    sync_stock: estado.configurado ? !!c.sync_stock : true, sync_precio: !!c.sync_precio,
    importar_pedidos: estado.configurado ? !!c.importar_pedidos : true, activo: estado.configurado ? !!c.activo : true,
  });
  const [ocupado, setOcupado] = useState<'guardar' | 'probar' | null>(null);
  const [prueba, setPrueba] = useState<any | null>(null);

  const guardarYProbar = async () => {
    setOcupado('guardar');
    try {
      const datos: any = { ...f, tienda_id: Number(f.tienda_id) };
      if (!datos.consumer_key) { delete datos.consumer_key; delete datos.consumer_secret; }
      const { data } = await woocommerceApi.guardarConfig(datos);
      onCambio(data);
      setOcupado('probar');
      const r = await woocommerceApi.probar();
      setPrueba(r.data);
      const { data: d2 } = await woocommerceApi.estado();
      onCambio(d2);
      setF((x) => ({ ...x, consumer_key: '', consumer_secret: '' }));
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')); }
    finally { setOcupado(null); }
  };

  return (
    <Tarjeta titulo="Conecta tu tienda WooCommerce" subtitulo="Solo un administrador cambia las claves.">
      <div className="space-y-4 max-w-2xl">
        <label className="block text-sm text-iados-text">Dirección de la tienda
          <input value={f.url} disabled={!esAdmin} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://mitienda.com" className="input-touch w-full mt-1" />
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm text-iados-text">Clave (ck_…)
            <input value={f.consumer_key} disabled={!esAdmin} onChange={(e) => setF({ ...f, consumer_key: e.target.value.trim() })}
              placeholder={c.clave || 'ck_…'} className="input-touch w-full mt-1 font-mono" autoComplete="off" spellCheck={false} />
          </label>
          <label className="block text-sm text-iados-text">Secreto (cs_…)
            <input type="password" value={f.consumer_secret} disabled={!esAdmin} onChange={(e) => setF({ ...f, consumer_secret: e.target.value.trim() })}
              placeholder={c.clave ? 'Guardado — escribe solo para cambiarlo' : 'cs_…'} className="input-touch w-full mt-1 font-mono" autoComplete="new-password" spellCheck={false} />
          </label>
        </div>
        <label className="block text-sm text-iados-text">Sucursal que surte los pedidos en línea
          <select value={f.tienda_id} disabled={!esAdmin} onChange={(e) => setF({ ...f, tienda_id: e.target.value })} className="input-touch w-full mt-1">
            {(estado.tiendas || []).map((t: any) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </label>
        <div className="grid sm:grid-cols-2 gap-x-6">
          <Interruptor activo={f.sync_stock} deshabilitado={!esAdmin} onCambio={(v) => setF({ ...f, sync_stock: v })} etiqueta="Publicar existencias" descripcion="La tienda en línea muestra lo que hay en la sucursal." />
          <Interruptor activo={f.sync_precio} deshabilitado={!esAdmin} onCambio={(v) => setF({ ...f, sync_precio: v })} etiqueta="Publicar precios" descripcion="El precio del POS manda en la tienda en línea." />
          <Interruptor activo={f.importar_pedidos} deshabilitado={!esAdmin} onCambio={(v) => setF({ ...f, importar_pedidos: v })} etiqueta="Traer pedidos" descripcion="Cada pedido pagado entra como venta y descuenta existencias." />
          <Interruptor activo={f.activo} deshabilitado={!esAdmin} onCambio={(v) => setF({ ...f, activo: v })} etiqueta="Conexión activa" descripcion="Apagada, nada se envía ni se recibe." />
        </div>
        {prueba && (
          <Aviso tono={prueba.ok ? 'exito' : 'peligro'} titulo={prueba.ok ? 'Conectada' : 'No se pudo conectar'}>{prueba.mensaje}</Aviso>
        )}
        {!prueba && estado.configurado && c.estado === 'error' && c.ultimo_error && <Aviso tono="peligro" titulo="Último error">{c.ultimo_error}</Aviso>}
        <div className="flex flex-wrap gap-2">
          {esAdmin && <Boton icono={<Plug size={18} />} cargando={ocupado != null} onClick={guardarYProbar}>{ocupado === 'probar' ? 'Probando…' : 'Guardar y probar'}</Boton>}
          {!esAdmin && estado.configurado && (
            <Boton variante="secundario" cargando={ocupado === 'probar'} onClick={async () => {
              setOcupado('probar');
              try { setPrueba((await woocommerceApi.probar()).data); onCambio((await woocommerceApi.estado()).data); }
              catch (e) { toast.error(errorDe(e, 'No se pudo probar')); } finally { setOcupado(null); }
            }}>Probar conexión</Boton>
          )}
          {estado.configurado && c.estado === 'ok' && <Boton variante="exito" icono={<Check size={18} />} onClick={onListo}>Siguiente: emparejar</Boton>}
        </div>
      </div>
    </Tarjeta>
  );
}

// ════════════════════════ Paso 2 ════════════════════════
function Emparejar({ onListo }: { onListo: () => void }) {
  const [parejas, setParejas] = useState<any[]>([]);
  const [res, setRes] = useState<any | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [unir, setUnir] = useState<{ producto_id?: number; nombre?: string } | null>(null);
  const [filtro, setFiltro] = useState('');

  const cargar = () => woocommerceApi.parejas().then(({ data }) => setParejas(Array.isArray(data) ? data : [])).catch(() => undefined);
  useEffect(() => { cargar(); }, []);

  const automatico = async () => {
    setOcupado(true);
    try { const { data } = await woocommerceApi.emparejar(); setRes(data); cargar(); toast.success(`${data.nuevos} nuevos por SKU`); }
    catch (e) { toast.error(errorDe(e, 'No se pudo emparejar')); }
    finally { setOcupado(false); }
  };
  const quitar = async (id: number) => {
    try { const { data } = await woocommerceApi.quitarPareja(id); setParejas(data); }
    catch (e) { toast.error(errorDe(e, 'No se pudo quitar')); }
  };

  const visibles = parejas.filter((p) => !filtro || `${p.nombre} ${p.sku} ${p.woo_nombre}`.toLowerCase().includes(filtro.toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px]">
          <p className="font-semibold text-iados-text">Une los productos por su SKU</p>
          <p className="text-xs text-iados-sub">Se emparejan solos los que tienen el mismo código en el POS y en la tienda. Nada se borra.</p>
        </div>
        <Boton icono={<RefreshCw size={18} />} cargando={ocupado} onClick={automatico}>Emparejar por SKU</Boton>
        <Boton variante="secundario" icono={<Link2 size={18} />} onClick={() => setUnir({})}>Unir a mano</Boton>
        {parejas.length > 0 && <Boton variante="exito" icono={<Check size={18} />} onClick={onListo}>Siguiente</Boton>}
      </div>
      {res && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Cifra etiqueta="En la tienda" valor={res.productos_tienda} />
          <Cifra etiqueta="Emparejados" valor={res.emparejados} tono="exito" />
          <Cifra etiqueta="Sin pareja en tienda" valor={res.total_sin_pareja_tienda} tono={res.total_sin_pareja_tienda ? 'aviso' : 'neutro'} />
          <Cifra etiqueta="Sin pareja en POS" valor={res.total_sin_pareja_pos} tono={res.total_sin_pareja_pos ? 'aviso' : 'neutro'} />
        </div>
      )}
      {res?.sin_pareja_pos?.length > 0 && (
        <Tarjeta titulo="Productos del POS sin pareja" subtitulo="Toca uno para buscarlo en la tienda.">
          <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
            {res.sin_pareja_pos.map((p: any) => (
              <button key={p.id} type="button" onClick={() => setUnir({ producto_id: p.id, nombre: p.nombre })}
                className="px-3 py-1.5 rounded-lg border border-iados-border/60 text-sm text-iados-text hover:border-iados-primary">
                {p.nombre} <span className="text-iados-sub font-mono text-xs">{p.sku}</span>
              </button>
            ))}
          </div>
        </Tarjeta>
      )}
      <Tarjeta titulo={`Emparejados (${parejas.length})`} acciones={
        <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar…" className="input-touch w-44" aria-label="Buscar pareja" />
      }>
        {visibles.length ? (
          <div className="divide-y divide-iados-border/40 max-h-[50vh] overflow-y-auto">
            {visibles.map((p) => (
              <div key={p.producto_id} className="flex items-center gap-3 py-2 text-sm">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${p.ultima_sync ? 'bg-emerald-500' : 'bg-amber-400'}`} title={p.ultima_sync ? `Publicado ${fecha(p.ultima_sync)}` : 'Aún no se publica'} />
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-iados-text font-semibold">{p.nombre}</span>
                  <span className="block truncate text-xs text-iados-sub">En tienda: {p.woo_nombre || `#${p.woo_product_id}`} {p.woo_sku && `· ${p.woo_sku}`}</span>
                </span>
                {p.ultimo_stock != null && <Insignia>{p.ultimo_stock} pzas</Insignia>}
                <button type="button" onClick={() => quitar(p.producto_id)} className="p-2 text-iados-sub hover:text-red-500" aria-label={`Quitar pareja de ${p.nombre}`}><X size={16} /></button>
              </div>
            ))}
          </div>
        ) : <Vacio icono={<PackageCheck size={28} />} titulo="Sin parejas todavía" texto="Toca «Emparejar por SKU» para empezar." />}
      </Tarjeta>
      {unir && <UnirAMano inicial={unir} onCerrar={() => setUnir(null)} onUnido={(d) => { setParejas(d); setUnir(null); toast.success('Emparejado'); }} />}
    </div>
  );
}

function UnirAMano({ inicial, onCerrar, onUnido }: { inicial: { producto_id?: number; nombre?: string }; onCerrar: () => void; onUnido: (d: any[]) => void }) {
  const [producto, setProducto] = useState<{ id: number; nombre: string } | null>(inicial.producto_id ? { id: inicial.producto_id, nombre: inicial.nombre || '' } : null);
  const [productos, setProductos] = useState<any[]>([]);
  const [qPos, setQPos] = useState('');
  const [q, setQ] = useState(inicial.nombre || '');
  const [encontrados, setEncontrados] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    if (producto) return;
    productosApi.list().then(({ data }) => setProductos((Array.isArray(data) ? data : data?.data || []).filter((p: any) => p.activo !== false))).catch(() => undefined);
  }, [producto]);
  const buscar = async () => {
    if (q.trim().length < 2) return;
    setBuscando(true);
    try { const { data } = await woocommerceApi.buscar(q.trim()); setEncontrados(Array.isArray(data) ? data : []); }
    catch (e) { toast.error(errorDe(e, 'No se pudo buscar')); }
    finally { setBuscando(false); }
  };
  const elegir = async (w: any) => {
    try {
      const { data } = await woocommerceApi.emparejarManual({ producto_id: producto!.id, woo_product_id: w.woo_product_id, woo_variation_id: w.woo_variation_id, woo_sku: w.sku, woo_nombre: w.nombre });
      onUnido(data);
    } catch (e) { toast.error(errorDe(e, 'No se pudo unir')); }
  };

  const lista = productos.filter((p) => qPos.trim().length >= 2 && `${p.nombre} ${p.sku || ''}`.toLowerCase().includes(qPos.toLowerCase())).slice(0, 20);
  return (
    <Modal titulo="Unir a mano" subtitulo={producto ? `POS: ${producto.nombre}` : 'Primero elige el producto del POS'} icono={<Link2 size={22} />} onCerrar={onCerrar} ancho="md">
      {!producto ? (
        <div className="space-y-2">
          <input autoFocus value={qPos} onChange={(e) => setQPos(e.target.value)} placeholder="Nombre o SKU del POS…" className="input-touch w-full" />
          {lista.map((p) => (
            <button key={p.id} type="button" onClick={() => { setProducto({ id: p.id, nombre: p.nombre }); setQ(p.nombre); }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-iados-card text-sm text-iados-text">{p.nombre} <span className="text-iados-sub font-mono text-xs">{p.sku}</span></button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <form onSubmit={(e) => { e.preventDefault(); buscar(); }} className="flex gap-2">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en la tienda en línea…" className="input-touch flex-1" />
            <Boton type="submit" icono={<Search size={18} />} cargando={buscando}>Buscar</Boton>
          </form>
          {encontrados.map((w) => (
            <button key={`${w.woo_product_id}-${w.woo_variation_id}`} type="button" onClick={() => elegir(w)}
              className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg border border-iados-border/50 hover:border-iados-primary text-sm">
              <span className="flex-1 text-iados-text">{w.nombre}</span>
              {w.sku && <span className="font-mono text-xs text-iados-sub">{w.sku}</span>}
              {w.tipo === 'variable' && <Insignia tono="aviso">Con variantes</Insignia>}
            </button>
          ))}
          {!buscando && encontrados.length === 0 && <p className="text-xs text-iados-sub">Escribe al menos 2 letras y toca Buscar.</p>}
        </div>
      )}
    </Modal>
  );
}

// ════════════════════════ Paso 3 ════════════════════════
const ESTADO_PEDIDO: Record<string, { texto: string; tono: 'neutro' | 'exito' | 'aviso' | 'peligro' }> = {
  nuevo: { texto: 'Recibido', tono: 'neutro' },
  importado: { texto: 'Venta creada', tono: 'exito' },
  cancelado: { texto: 'Cancelado', tono: 'aviso' },
  error: { texto: 'Con error', tono: 'peligro' },
};

function Pedidos({ estado, esAdmin, onRecargar }: { estado: any; esAdmin: boolean; onRecargar: () => Promise<any> }) {
  const c = estado.config;
  const [secreto, setSecreto] = useState<string | null>(null);
  const [verSecreto, setVerSecreto] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const direccion = `${window.location.origin}${c.webhook_ruta}`;

  const copiar = (t: string) => navigator.clipboard?.writeText(t).then(() => toast.success('Copiado')).catch(() => toast.error('No se pudo copiar'));
  const accion = async (clave: string, fn: () => Promise<any>, ok: (d: any) => string) => {
    setOcupado(clave);
    try { const { data } = await fn(); toast.success(ok(data)); await onRecargar(); }
    catch (e) { toast.error(errorDe(e, 'No se pudo completar')); }
    finally { setOcupado(null); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Cifra etiqueta="Productos emparejados" valor={estado.emparejados} />
        <Cifra etiqueta="Última publicación" valor={fecha(c.ultima_sync)} />
        <Cifra etiqueta="Último pedido" valor={fecha(c.ultimo_pedido_at)} />
        <Cifra etiqueta="Pedidos con error" valor={estado.pedidos.filter((p: any) => p.estado === 'error').length} tono={estado.pedidos.some((p: any) => p.estado === 'error') ? 'peligro' : 'neutro'} />
      </div>
      <div className="card flex flex-wrap gap-2">
        <Boton icono={<RefreshCw size={18} />} cargando={ocupado === 'sync'} onClick={() => accion('sync', () => woocommerceApi.sincronizar(true), (d) => (d.en_curso ? 'Ya se está publicando' : `${d.enviados} publicados${d.errores ? `, ${d.errores} con error` : ''}`))}>Publicar existencias ahora</Boton>
        <Boton variante="secundario" icono={<ShoppingBag size={18} />} cargando={ocupado === 'traer'} onClick={() => accion('traer', () => woocommerceApi.traerPedidos(), (d) => `${d.revisados} pedidos revisados`)}>Traer pedidos ahora</Boton>
      </div>

      {esAdmin && (
        <Tarjeta titulo="Aviso instantáneo de pedidos (opcional)" subtitulo="En WooCommerce: Ajustes → Avanzado → Webhooks → Agregar. Tema «Pedido creado» y otro «Pedido actualizado».">
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="w-28 text-iados-sub shrink-0">Dirección</span>
              <code className="flex-1 min-w-0 truncate bg-iados-bg/60 rounded px-2 py-1 text-iados-text">{direccion}</code>
              <button type="button" onClick={() => copiar(direccion)} className="p-2 text-iados-sub hover:text-iados-text" aria-label="Copiar dirección"><Copy size={16} /></button>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-28 text-iados-sub shrink-0">Secreto</span>
              {secreto ? (
                <>
                  <code className="flex-1 min-w-0 truncate bg-iados-bg/60 rounded px-2 py-1 text-iados-text">{verSecreto ? secreto : '•'.repeat(24)}</code>
                  <button type="button" onClick={() => setVerSecreto(!verSecreto)} className="p-2 text-iados-sub hover:text-iados-text" aria-label={verSecreto ? 'Ocultar secreto' : 'Ver secreto'}>{verSecreto ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button type="button" onClick={() => copiar(secreto)} className="p-2 text-iados-sub hover:text-iados-text" aria-label="Copiar secreto"><Copy size={16} /></button>
                </>
              ) : (
                <Boton chico variante="fantasma" onClick={() => woocommerceApi.secretoWebhook().then(({ data }) => setSecreto(data.secreto)).catch((e) => toast.error(errorDe(e, 'No se pudo mostrar')))}>Mostrar secreto</Boton>
              )}
            </div>
            <p className="text-xs text-iados-sub">Sin aviso también funciona: el sistema revisa pedidos nuevos cada 10 minutos.</p>
          </div>
        </Tarjeta>
      )}

      <Tarjeta titulo="Pedidos recientes">
        {estado.pedidos.length ? (
          <div className="divide-y divide-iados-border/40">
            {estado.pedidos.map((p: any) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="font-mono text-iados-text">#{p.woo_numero || p.woo_order_id}</span>
                <span className="flex-1 min-w-[140px] truncate text-iados-text">{p.cliente || '—'}{p.mensaje && <span className="block text-xs text-iados-sub truncate">{p.mensaje}</span>}</span>
                {p.folio && <span className="text-xs text-iados-sub">Venta {p.folio}</span>}
                <Insignia tono={ESTADO_PEDIDO[p.estado]?.tono || 'neutro'}>{ESTADO_PEDIDO[p.estado]?.texto || p.estado}</Insignia>
                <span className="tabular-nums font-semibold text-iados-text w-24 text-right">${money(p.total)}</span>
                {p.estado === 'error' && (
                  <Boton chico variante="secundario" cargando={ocupado === `r${p.id}`}
                    onClick={() => accion(`r${p.id}`, () => woocommerceApi.reintentar(p.id), () => 'Reintentado')}>Reintentar</Boton>
                )}
              </div>
            ))}
          </div>
        ) : <Vacio icono={<ShoppingBag size={28} />} titulo="Aún no llegan pedidos" texto="Cuando alguien compre en la tienda en línea aparecerá aquí." />}
      </Tarjeta>

      {estado.bitacora?.length > 0 && (
        <Tarjeta titulo="Últimos movimientos">
          <div className="max-h-56 overflow-y-auto space-y-1 text-xs">
            {estado.bitacora.map((b: any) => (
              <div key={b.id} className="flex gap-2">
                <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${b.ok ? 'bg-emerald-500' : 'bg-red-500'}`} />
                <span className="text-iados-sub w-28 shrink-0">{fecha(b.created_at)}</span>
                <span className="text-iados-text">{b.resumen}</span>
              </div>
            ))}
          </div>
        </Tarjeta>
      )}
    </div>
  );
}
