import { useState, useEffect, lazy, Suspense } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { useAdminContextStore } from '../../store/adminContext.store';
import { useDeployStore } from '../../store/deploy.store';
import { useNotificaciones } from '../../hooks/useNotificaciones';
import { usePresencia } from '../../hooks/usePresencia';
import { presenciaDisponible } from '../../api/presencia';
import { pedidosApi } from '../../api/endpoints';
import { resolveUploadUrl } from '../../api/client';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import {
  Package, LogOut, Menu, X, Database, Lock, Truck, Scale, Store, PanelLeftClose, PanelLeftOpen, Keyboard, Bike, Scissors, Percent, Globe, Receipt
} from 'lucide-react';
import { logisticaApi, basculaApi, empresasApi, mesasApi } from '../../api/endpoints';
import StockAlertBanner from '../ui/StockAlertBanner';
import LicenciaBanner from './LicenciaBanner';
import AvisoSincronizar from './AvisoSincronizar';
import ViewAsBanner from './ViewAsBanner';
import LockScreen from '../ui/LockScreen';
import TecladoPantalla from '../ui/TecladoPantalla';
import { iniciarSincronizacion } from '../../store/sync.store';
import { iniciarVigilanciaConexion } from '../../api/conexion';
import { useTecladoStore, tecladoHabilitado } from '../../store/teclado.store';
import PageHeader from './PageHeader';
import { navItems } from './navItems';
import AsignarRepartidorModal from '../pos/AsignarRepartidorModal';
import { useRepartidoresCtlStore } from '../../store/repartidoresCtl.store';
import { useThemeStore } from '../../store/theme.store';
import { useServiciosStore } from '../../store/servicios.store';
import AccionesHeader from './AccionesHeader';
import { useAsistenteIaStore } from '../../store/asistenteIa.store';

// El panel del asistente se descarga solo si la empresa/tienda lo tiene encendido y se abre.
const PanelAsistente = lazy(() => import('../asistente/PanelAsistente'));

// Título de respaldo por ruta para el header estandarizado (cuando la pantalla no fija el suyo).
const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/pedidos': 'Pedidos',
  '/caja': 'Caja',
  '/reportes': 'Reportes',
  '/inventario': 'Inventario',
  '/inventario-dual': 'Inventario',
  '/catalogos': 'Catálogos',
  '/logistica': 'Logística',
  '/admin/mesas': 'Mesas',
  '/admin/usuarios': 'Usuarios',
  '/admin/tienda-en-linea': 'Tienda en Línea',
  '/admin/menu-qr': 'Menú Digital QR',
  '/admin/configuracion': 'Configuración',
  '/admin/tenants': 'Tenants',
  '/admin/materia-prima': 'Materia Prima',
  '/admin/productos': 'Productos',
  '/admin/categorias': 'Categorías',
  '/admin/self-order': 'Autoservicio',
  '/admin/mantenimiento': 'Mantenimiento',
  '/admin/licencias': 'Licencias',
  '/admin/perfil-negocio': 'Perfil del Negocio',
  '/ayuda': 'Ayuda',
  '/repartidores': 'Repartidores',
  '/servicios': 'Servicios y clientes',
  '/comisiones': 'Comisiones',
  '/woocommerce': 'WooCommerce',
  '/superadmin/cobro': 'Cobro y facturación',
  '/plan': 'Plan y facturación',
};

// Rutas cuyo contenido depende de UNA tienda concreta. Para un superadmin que NO ha
// elegido tienda (selector inferior "ver como"), estas pantallas no deben mostrar datos
// de la cuenta del superadmin (era un bug: caían al tenant propio, p.ej. Cafe Aroma).
// Config/Usuarios/Tenants/Licencias/Mantenimiento son globales y sí quedan accesibles
// (Config es justo donde se administran/eligen las tiendas).
const RUTAS_POR_TIENDA = new Set([
  '/pos', '/dashboard', '/pedidos', '/caja', '/reportes', '/inventario', '/inventario-dual',
  '/catalogos', '/logistica', '/admin/mesas', '/admin/tienda-en-linea', '/admin/menu-qr',
  '/admin/materia-prima', '/repartidores',
  '/admin/productos', '/admin/categorias', '/admin/self-order', '/admin/perfil-negocio',
]);

// Connection info from env
const apiUrl = import.meta.env.VITE_API_URL || '/api';
const isExterno = !apiUrl.includes('localhost') && !apiUrl.includes('127.0.0.1');
const modoConexion = isExterno ? 'EXTERNO' : 'LOCAL';
const backendHost = (() => {
  try { return new URL(apiUrl).host; } catch { return 'localhost:3000'; }
})();

export default function MainLayout() {
  const { user, logout, lock, isLocked } = useAuthStore();
  const { viewAs } = useAdminContextStore();
  const deployVersion = useDeployStore((s) => s.version);
  const deployEstado = useDeployStore((s) => s.estado);
  const buildId = useDeployStore((s) => s.buildId);
  const navigate = useNavigate();
  const location = useLocation();
  // Superadmin sin tienda elegida: las pantallas por-tienda piden elegir una primero.
  const necesitaTienda = user?.rol === 'superadmin' && !viewAs && RUTAS_POR_TIENDA.has(location.pathname);
  // Presencia para el monitor del superadmin. Opcional: si falla, no afecta nada.
  usePresencia();
  // Tienda de contexto: si el superadmin está "viendo como" una tienda, TODO (flags de
  // config, báscula, branding) debe usar ESA tienda/empresa, no la de su propia cuenta.
  const tiendaCtxId = viewAs?.tienda_id ?? user?.tienda_id;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Colapso del sidebar en desktop: en el POS se colapsa para dar más espacio a
  // los productos; en el resto de vistas se muestra. En el POS se recuerda la
  // preferencia manual del usuario (localStorage).
  const enPos = location.pathname === '/pos';
  const [deskCollapsed, setDeskCollapsed] = useState(false);
  useEffect(() => {
    if (enPos) {
      const saved = localStorage.getItem('pos_sidebar_collapsed');
      setDeskCollapsed(saved === null ? true : saved === '1'); // default colapsado
    } else {
      setDeskCollapsed(false); // otras vistas: siempre visible
    }
  }, [enPos]);
  function toggleDesk() {
    setDeskCollapsed((v) => {
      const next = !v;
      if (enPos) localStorage.setItem('pos_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  }
  const [dbHost, setDbHost] = useState('...');
  const [appVersion, setAppVersion] = useState('');
  const [cajeroDashboard, setCajeroDashboard] = useState(false);
  const [sidebarPermisos, setSidebarPermisos] = useState<Record<string, string[]>>({});
  const [logisticaEnabled, setLogisticaEnabled] = useState(false);
  const [basculaEnabled, setBasculaEnabled] = useState(false);
  const [mesasMenuEnabled, setMesasMenuEnabled] = useState(true);
  // Mesas solo aparece en el menu si la tienda de verdad las usa (tiene mesas dadas de alta).
  const [tieneMesas, setTieneMesas] = useState(false);

  // Ventas hechas sin internet: la cola se drena sola en cuanto vuelve la red.
  useEffect(() => { iniciarVigilanciaConexion(); iniciarSincronizacion(); }, []);

  // Fetch DB host from backend health endpoint
  useEffect(() => {
    apiClient.get('/health').then(({ data }) => {
      if (data.db_host) setDbHost(data.db_host);
      if (data.version) setAppVersion(data.version);
    }).catch(() => setDbHost('?'));
  }, []);

  // Load config_pos flags (de la tienda de contexto: propia o la que ve el superadmin)
  const repartidoresCtl = useRepartidoresCtlStore((s) => s.habilitado);
  const menuGiro = useServiciosStore((s) => s.menuGiro);
  const banderasServ = useServiciosStore((s) => s.banderas);
  useEffect(() => {
    // Control de Repartidores: apagado hasta confirmar que ESTA tienda lo tiene encendido.
    useRepartidoresCtlStore.getState().apagar();
    // Modo claro/oscuro de la tienda: primero el ultimo conocido (sirve sin red), luego el del servidor.
    const claveModo = `pos_modo_visual_${tiendaCtxId || 0}`;
    let modoGuardado: string | null = null;
    try { modoGuardado = localStorage.getItem(claveModo); } catch { /* sin almacenamiento */ }
    useThemeStore.getState().setModoTienda(modoGuardado);
    // Servicios (empleada por linea, paquetes, saldo): solo si la empresa los tiene encendidos.
    useServiciosStore.getState().cargar(`${tiendaCtxId || 0}`);
    const claveMesas = `pos_tiene_mesas_${tiendaCtxId || 0}`;
    try { setTieneMesas(localStorage.getItem(claveMesas) === '1'); } catch { setTieneMesas(false); }
    mesasApi.list().then(({ data }) => {
      const hay = Array.isArray(data) && data.length > 0;
      setTieneMesas(hay);
      try { localStorage.setItem(claveMesas, hay ? '1' : '0'); } catch { /* sin almacenamiento */ }
    }).catch(() => { /* sin red: se queda lo ultimo conocido */ });
    if (!tiendaCtxId) return;
    const cargarCfgTienda = () => {
      import('../../api/endpoints').then(({ tiendasApi }) => {
        tiendasApi.get(tiendaCtxId).then(({ data }) => {
          const cp = data?.config_pos || {};
          const modo = cp.modo_visual === 'claro' ? 'claro' : 'oscuro';
          useThemeStore.getState().setModoTienda(modo);
          try { localStorage.setItem(claveModo, modo); } catch { /* sin almacenamiento */ }
          setCajeroDashboard(cp.cajero_dashboard_enabled || false);
          setSidebarPermisos(cp.sidebar_permisos || {});
          setMesasMenuEnabled(cp.mesas_menu_enabled !== false);
          useRepartidoresCtlStore.getState().setDesdeConfig(cp);
        }).catch(() => {});
      });
    };
    cargarCfgTienda();
    // Al guardar la configuración de la tienda, el menú lateral se actualiza sin recargar.
    window.addEventListener('tienda-config:cambio', cargarCfgTienda);
    return () => window.removeEventListener('tienda-config:cambio', cargarCfgTienda);
  }, [tiendaCtxId]);

  // Asistente del negocio: apagado hasta que el servidor confirme que esta empresa/tienda
  // lo tiene habilitado. Se vuelve a consultar al cambiar de tienda o al guardar su configuración.
  const asistenteHabilitado = useAsistenteIaStore((s) => s.habilitado);
  const asistenteAbierto = useAsistenteIaStore((s) => s.abierto);
  useEffect(() => {
    if (!user?.id) return;
    const contexto = `${user.id}|${viewAs?.tienda_id || ''}|${tiendaCtxId || ''}`;
    const cargar = () => { useAsistenteIaStore.getState().cargarEstado(contexto); };
    cargar();
    window.addEventListener('asistente-ia:cambio', cargar);
    return () => window.removeEventListener('asistente-ia:cambio', cargar);
  }, [user?.id, viewAs?.tienda_id, tiendaCtxId]);

  // Branding del sidebar: al "ver como" tienda, mostrar el nombre/logo de ESA empresa,
  // no los de la cuenta del superadmin (era confuso ver "Cafetería Aroma" viendo otra).
  const [ctxEmpresa, setCtxEmpresa] = useState<{ nombre: string; logo_url: string | null } | null>(null);
  useEffect(() => {
    if (viewAs?.empresa_id) {
      empresasApi.get(viewAs.empresa_id)
        .then(({ data }) => setCtxEmpresa({ nombre: data?.nombre || viewAs.nombre, logo_url: data?.logo_url || null }))
        .catch(() => setCtxEmpresa(null));
    } else {
      setCtxEmpresa(null);
    }
  }, [viewAs?.empresa_id]);
  const brandNombre = viewAs ? (ctxEmpresa?.nombre || viewAs.nombre) : (user?.empresa_nombre || 'POS-iaDoS');
  const brandLogo = viewAs ? (ctxEmpresa?.logo_url || null) : (user?.empresa_logo || null);

  // Load logistica enabled flag
  useEffect(() => {
    if (['admin', 'superadmin', 'manager', 'cajero'].includes(user?.rol || '')) {
      logisticaApi.getConfig().then(({ data }) => {
        setLogisticaEnabled(data?.modulo_habilitado || false);
      }).catch(() => {});
    }
  }, [user?.rol]);

  // Load bascula (autoservicio frutas/verduras) enabled flag — es por tienda, no por empresa
  useEffect(() => {
    if (tiendaCtxId) {
      basculaApi.getConfig(tiendaCtxId).then(({ data }) => {
        setBasculaEnabled(data?.activo || false);
      }).catch(() => {});
    }
  }, [tiendaCtxId]);

  const isDbExterno = dbHost !== 'localhost' && dbHost !== '127.0.0.1' && dbHost !== '...';

  const isCajeroLike = ['cajero', 'admin', 'manager', 'superadmin'].includes(user?.rol || '');

  const { pedidosPendientes, resetPendientes } = useNotificaciones({
    onNuevoPedido: (data) => {
      toast(`Nuevo pedido Mesa ${data.mesa} - $${Number(data.total).toFixed(2)}`, { icon: '🔔', duration: 5000 });
    },
    enabled: isCajeroLike,
  });

  // Load initial count
  useEffect(() => {
    if (isCajeroLike) {
      pedidosApi.count().then(({ data }) => resetPendientes(data.count)).catch(() => {});
    }
  }, []);

  const handleLogout = () => {
    useAsistenteIaStore.getState().apagar();
    logout();
    navigate('/login');
  };

  const baseFiltered = navItems.filter((n) => {
    if (n.soloArriba) return false;
    if (!user) return false;
    if (!n.roles.includes(user.rol)) return false;
    // Mesas: oculto mientras la tienda no tenga mesas o el superadmin lo apague (Conf. Especial).
    if (n.to === '/admin/mesas' && (!mesasMenuEnabled || !tieneMesas)) return false;
    // On-premise no hay presencia: el Monitor solo podria mostrar "Sin conexion".
    if (n.to === '/superadmin/monitor' && !presenciaDisponible()) return false;

    const permList = sidebarPermisos[user.rol];
    const hasPermList = permList && permList.length > 0 && !['superadmin'].includes(user.rol);

    if (hasPermList) {
      if (n.to === '/dashboard' && user.rol === 'cajero') {
        return permList.includes(n.to) || cajeroDashboard;
      }
      return permList.includes(n.to);
    }

    if (n.to === '/dashboard' && user.rol === 'cajero') return cajeroDashboard;
    return true;
  });

  // Logística: se muestra solo si el módulo está habilitado para la empresa.
  // El toggle para activarlo vive en Configuración > Módulos (siempre accesible para admin/superadmin),
  // así que no hace falta forzar este link a mostrarse antes de activar el módulo.
  const logisticaNavItem = {
    to: '/logistica', icon: Truck, label: 'Logística',
    roles: ['superadmin', 'admin', 'manager', 'cajero'],
    badge: false,
  };
  const conLogistica = logisticaEnabled && user && logisticaNavItem.roles.includes(user.rol)
    ? [...baseFiltered.slice(0, 6), logisticaNavItem, ...baseFiltered.slice(6)]
    : baseFiltered;

  // Repartidores (tablero y liquidaciones): solo en la tienda donde el superadmin lo
  // encendio (Configuracion > Conf. Especial). Va junto a Logistica si esta visible.
  const repartidoresNavItem = {
    to: '/repartidores', icon: Bike, label: 'Repartidores',
    roles: ['superadmin', 'admin', 'manager', 'cajero'],
    badge: false,
  };
  const withLogistica = repartidoresCtl && user && repartidoresNavItem.roles.includes(user.rol)
    ? (() => {
      const iLog = conLogistica.findIndex((n) => n.to === '/logistica');
      const pos = iLog >= 0 ? iLog + 1 : Math.min(6, conLogistica.length);
      return [...conLogistica.slice(0, pos), repartidoresNavItem, ...conLogistica.slice(pos)];
    })()
    : conLogistica;

  // Servicios y Comisiones: solo si el superadmin los encendio para esta empresa.
  const GESTION_NAV = ['superadmin', 'admin', 'manager'];
  const extrasEmpresa = [
    ...((banderasServ.servicios_enabled || banderasServ.kits_enabled || banderasServ.sesiones_enabled || banderasServ.saldos_clientes_enabled)
      && user && ['superadmin', 'admin', 'manager', 'cajero'].includes(user.rol)
      ? [{ to: '/servicios', icon: Scissors, label: 'Servicios', roles: ['superadmin', 'admin', 'manager', 'cajero'], badge: false }] : []),
    ...(banderasServ.comisiones_enabled && user
      && (GESTION_NAV.includes(user.rol) || (user.rol === 'cajero' && banderasServ.comisiones_avance_visible))
      ? [{ to: '/comisiones', icon: Percent, label: 'Comisiones', roles: ['superadmin', 'admin', 'manager', 'cajero'], badge: false }] : []),
    ...(banderasServ.woocommerce_enabled && user && GESTION_NAV.includes(user.rol)
      ? [{ to: '/woocommerce', icon: Globe, label: 'WooCommerce', roles: GESTION_NAV, badge: false }] : []),
    ...(banderasServ.cobro_enabled && user && ['superadmin', 'admin'].includes(user.rol)
      ? [{ to: '/plan', icon: Receipt, label: 'Plan', roles: ['superadmin', 'admin'], badge: false }] : []),
  ];
  // Comisiones vive como pestaña dentro de Repartidores cuando ese modulo esta visible.
  const repartidoresVisible = withLogistica.some((n) => n.to === '/repartidores');
  const extrasMenu = repartidoresVisible ? extrasEmpresa.filter((n) => n.to !== '/comisiones') : extrasEmpresa;
  const conExtras = extrasMenu.length
    ? (() => {
      const pos = Math.min(6, withLogistica.length);
      return [...withLogistica.slice(0, pos), ...extrasMenu, ...withLogistica.slice(pos)];
    })()
    : withLogistica;

  // Bascula: se abre en ventana aparte (popup), no navega dentro del SPA — el cliente
  // se autodespacha ahi sin tocar el resto del sistema.
  const basculaNavItem = {
    to: '/bascula-kiosko', icon: Scale, label: 'Bascula',
    roles: ['superadmin', 'admin', 'manager', 'cajero', 'mesero'],
    badge: false, popup: true,
  };
  // Inventario vive como pestaña dentro de Catalogos para quien ve Catalogos;
  // quien no tiene Catalogos (manager, cajero) lo sigue viendo en el menu.
  const conCatalogos = conExtras.some((n) => n.to === '/catalogos')
    ? conExtras.filter((n) => n.to !== '/inventario')
    : conExtras;
  const sinOrdenGiro = basculaEnabled && user && basculaNavItem.roles.includes(user.rol)
    ? [...conCatalogos, basculaNavItem]
    : conCatalogos;
  // Plantilla del giro: sus opciones suben al inicio, en su orden; el resto queda igual.
  // Solo reordena: nunca muestra ni oculta nada.
  const filtered = menuGiro.length
    ? sinOrdenGiro
      .map((item, i) => ({ item, peso: menuGiro.includes(item.to) ? menuGiro.indexOf(item.to) : menuGiro.length + i }))
      .sort((a, b) => a.peso - b.peso)
      .map((x) => x.item)
    : sinOrdenGiro;

  const abrirBasculaPopup = () => {
    window.open('/bascula-kiosko', 'bascula_kiosko', 'width=1000,height=800,resizable=yes');
  };

  // Teclado en pantalla: el interruptor vive aqui porque aplica a todo el POS.
  const modoTeclado = useTecladoStore((s) => s.modo);
  const tecladoFisico = useTecladoStore((s) => s.fisicoDetectado);
  const toggleTeclado = useTecladoStore((s) => s.toggle);
  const tecladoActivo = tecladoHabilitado(modoTeclado, tecladoFisico);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar - Desktop (colapsable a un rail delgado) */}
      <aside className={`hidden md:flex flex-col bg-iados-surface border-r border-slate-700 shrink-0 transition-all ${deskCollapsed ? 'w-16' : 'w-20 lg:w-56'}`}>
        <div className={`h-16 shrink-0 border-b border-slate-700 flex items-center ${deskCollapsed ? 'justify-center px-2' : 'gap-2 px-3 lg:px-4 justify-center lg:justify-start'}`}>
          {deskCollapsed ? (
            <button
              onClick={toggleDesk}
              title="Mostrar menú"
              aria-label="Mostrar menú"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-300 hover:text-white hover:bg-iados-card"
            >
              <PanelLeftOpen size={22} />
            </button>
          ) : (
            <>
              {brandLogo ? (
                <img src={resolveUploadUrl(brandLogo)} alt="" className="w-10 h-10 rounded-xl object-cover" />
              ) : (
                <div className="w-10 h-10 bg-iados-primary rounded-xl flex items-center justify-center font-bold text-lg">
                  {(brandNombre || 'P').charAt(0)}
                </div>
              )}
              <div className="hidden lg:block leading-tight flex-1 min-w-0">
                <span className="font-bold text-sm block truncate">{brandNombre}</span>
                <span className="text-[10px] text-slate-500">POS-iaDoS</span>
              </div>
              <button
                onClick={toggleDesk}
                title="Ocultar menú"
                aria-label="Ocultar menú"
                className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-iados-card shrink-0"
              >
                <PanelLeftClose size={18} />
              </button>
            </>
          )}
        </div>

        <nav className="flex-1 py-2 overflow-y-auto">
          {filtered.map((item) => (
            'popup' in item && item.popup ? (
              <button
                key={item.to}
                onClick={abrirBasculaPopup}
                title={item.label}
                className={`w-auto flex items-center gap-3 py-3 mx-2 rounded-xl transition-colors text-slate-400 hover:text-white hover:bg-iados-card ${deskCollapsed ? 'justify-center px-2' : 'px-3 lg:px-4'}`}
              >
                <item.icon size={22} className="shrink-0" />
                <span className={`text-sm font-medium ${deskCollapsed ? 'hidden' : 'hidden lg:block'}`}>{item.label}</span>
              </button>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                className={({ isActive }) =>
                  `flex items-center gap-3 py-3 mx-2 rounded-xl transition-colors relative ${deskCollapsed ? 'justify-center px-2' : 'px-3 lg:px-4'} ${
                    isActive ? 'bg-iados-primary text-white' : 'text-slate-400 hover:text-white hover:bg-iados-card'
                  }`
                }
              >
                <item.icon size={22} className="shrink-0" />
                <span className={`text-sm font-medium ${deskCollapsed ? 'hidden' : 'hidden lg:block'}`}>{item.label}</span>
                {'badge' in item && item.badge && pedidosPendientes > 0 && (
                  <span className={`absolute bg-red-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center animate-pulse ${deskCollapsed ? 'top-1 right-1' : 'top-1 left-8 lg:right-2 lg:left-auto'}`}>
                    {pedidosPendientes > 9 ? '9+' : pedidosPendientes}
                  </span>
                )}
              </NavLink>
            )
          ))}
        </nav>

        <div className="p-3 border-t border-slate-700">
          {!deskCollapsed && (
            <div className="hidden lg:block mb-2 px-1">
              {/* Control de versión: versión autoritativa (BD) + sello del build local */}
              <div className="mb-1.5 font-mono text-[9px] leading-tight text-slate-500">
                {deployVersion && <span className="text-slate-400">v{deployVersion}</span>}
                {deployVersion && ' · '}build {buildId}
                {deployEstado === 'en_progreso' && (
                  <span className="ml-1 text-amber-400 animate-pulse">· actualizando…</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mb-1">
                <Database size={12} className={isExterno ? 'text-amber-400' : 'text-green-400'} />
                <span className={`text-[10px] font-bold ${isExterno ? 'text-amber-400' : 'text-green-400'}`}>{modoConexion}</span>
              </div>
              <div className="text-[9px] text-slate-500 leading-relaxed space-y-0.5">
                <div>BD: <span className={isDbExterno ? 'text-amber-400/70' : 'text-green-400/70'}>{dbHost}</span>{appVersion && <span className="ml-1 text-slate-600">v{appVersion}</span>}</div>
                <div>API: {backendHost}</div>
                <div>Front: {window.location.host}</div>
              </div>
            </div>
          )}
          {!deskCollapsed && <div className="hidden lg:block text-xs text-slate-500 mb-2 truncate">{user?.nombre}</div>}
          <button
            onClick={toggleTeclado}
            title={tecladoActivo ? 'Teclado en pantalla activado' : 'Teclado en pantalla desactivado'}
            className={`flex items-center gap-2 w-full py-2 rounded-xl hover:bg-iados-card mb-1 ${
              tecladoActivo ? 'text-blue-400' : 'text-slate-400 hover:text-white'
            } ${deskCollapsed ? 'justify-center px-2' : 'px-3'}`}
          >
            <Keyboard size={18} />
            <span className={`text-sm ${deskCollapsed ? 'hidden' : 'hidden lg:block'}`}>Teclado {tecladoActivo ? 'ON' : 'OFF'}</span>
          </button>
          <button onClick={lock} title="Bloquear" className={`flex items-center gap-2 text-slate-400 hover:text-yellow-400 w-full py-2 rounded-xl hover:bg-iados-card mb-1 ${deskCollapsed ? 'justify-center px-2' : 'px-3'}`}>
            <Lock size={18} /> <span className={`text-sm ${deskCollapsed ? 'hidden' : 'hidden lg:block'}`}>Bloquear</span>
          </button>
          <button onClick={handleLogout} title="Salir" className={`flex items-center gap-2 text-slate-400 hover:text-red-400 w-full py-2 rounded-xl hover:bg-iados-card ${deskCollapsed ? 'justify-center px-2' : 'px-3'}`}>
            <LogOut size={18} /> <span className={`text-sm ${deskCollapsed ? 'hidden' : 'hidden lg:block'}`}>Salir</span>
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-iados-surface border-b border-slate-700 px-4 py-3 flex items-center justify-between">
        <button onClick={() => setSidebarOpen(true)} className="p-1"><Menu size={24} /></button>
        <div className="flex items-center gap-2">
          {brandLogo && <img src={resolveUploadUrl(brandLogo)} alt="" className="w-6 h-6 rounded object-cover" />}
          <span className="font-bold text-sm">{brandNombre}</span>
        </div>
        <div className="flex items-center gap-1">
          <AccionesHeader compacto />
          <button onClick={toggleTeclado} title="Teclado en pantalla" className={`p-1 ${tecladoActivo ? 'text-blue-400' : 'text-slate-400'}`}><Keyboard size={20} /></button>
          <button onClick={lock} className="p-1 text-slate-400 hover:text-yellow-400"><Lock size={20} /></button>
          <button onClick={handleLogout} className="p-1 text-slate-400 hover:text-red-400"><LogOut size={20} /></button>
        </div>
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 bg-iados-surface flex flex-col">
            <div className="p-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {brandLogo && <img src={resolveUploadUrl(brandLogo)} alt="" className="w-8 h-8 rounded-lg object-cover" />}
                <div className="leading-tight">
                  <span className="font-bold text-sm block">{brandNombre}</span>
                  <span className="text-[10px] text-slate-500">POS-iaDoS</span>
                </div>
              </div>
              <button onClick={() => setSidebarOpen(false)}><X size={24} /></button>
            </div>
            <nav className="flex-1 py-2">
              {filtered.map((item) => (
                'popup' in item && item.popup ? (
                  <button
                    key={item.to}
                    onClick={() => { setSidebarOpen(false); abrirBasculaPopup(); }}
                    className="w-full flex items-center gap-3 px-4 py-3 mx-2 rounded-xl transition-colors text-slate-400 hover:text-white hover:bg-iados-card"
                  >
                    <item.icon size={22} />
                    <span className="text-sm font-medium">{item.label}</span>
                  </button>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-4 py-3 mx-2 rounded-xl transition-colors relative ${
                        isActive ? 'bg-iados-primary text-white' : 'text-slate-400 hover:text-white hover:bg-iados-card'
                      }`
                    }
                  >
                    <item.icon size={22} />
                    <span className="text-sm font-medium">{item.label}</span>
                    {'badge' in item && item.badge && pedidosPendientes > 0 && (
                      <span className="ml-auto bg-red-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center animate-pulse">
                        {pedidosPendientes > 9 ? '9+' : pedidosPendientes}
                      </span>
                    )}
                  </NavLink>
                )
              ))}
            </nav>
            <div className="p-4 border-t border-slate-700">
              <div className="flex items-center gap-1.5 mb-1">
                <Database size={12} className={isExterno ? 'text-amber-400' : 'text-green-400'} />
                <span className={`text-[10px] font-bold ${isExterno ? 'text-amber-400' : 'text-green-400'}`}>{modoConexion}</span>
              </div>
              <div className="text-[9px] text-slate-500 leading-relaxed mb-2">
                <div>BD: <span className={isDbExterno ? 'text-amber-400/70' : 'text-green-400/70'}>{dbHost}</span>{appVersion && <span className="ml-1 text-slate-600">v{appVersion}</span>}</div>
                <div>API: {backendHost}</div>
                <div>Front: {window.location.host}</div>
              </div>
              <div className="text-xs text-slate-500 mb-3">
                {user?.nombre} | {user?.rol} <br />
                iaDoS - iados.mx
              </div>
              <button
                onClick={toggleTeclado}
                className={`flex items-center gap-2 w-full px-3 py-2 rounded-xl hover:bg-iados-card mb-1 text-sm ${
                  tecladoActivo ? 'text-blue-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Keyboard size={16} /> Teclado en pantalla: {tecladoActivo ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => { setSidebarOpen(false); lock(); }}
                className="flex items-center gap-2 text-slate-400 hover:text-yellow-400 w-full px-3 py-2 rounded-xl hover:bg-iados-card mb-1 text-sm"
              >
                <Lock size={16} /> Bloquear sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <LicenciaBanner />
        {/* En el POS no se distrae al que cobra; el aviso sale en cualquier otra pantalla. */}
        <AvisoSincronizar oculto={enPos} />
        <StockAlertBanner />
        {/* Header estandarizado (todas las pantallas menos el POS, que trae el suyo) */}
        {!enPos && !necesitaTienda && <PageHeader fallbackTitle={PAGE_TITLES[location.pathname]} />}
        <main className="flex-1 overflow-y-auto md:pt-0 pt-14">
          {necesitaTienda ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
                <Store size={30} className="text-amber-400" />
              </div>
              <div className="max-w-md">
                <h2 className="text-xl font-bold text-slate-100 mb-1">Selecciona una tienda</h2>
                <p className="text-sm text-slate-400">
                  Como superadministrador estás sin tienda activa. Esta pantalla muestra datos de
                  una tienda específica: elige una en el selector <strong>“Elegir tienda…”</strong> de
                  la barra inferior para empezar a operar de forma segura.
                </p>
              </div>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
        {/* Barra de "ver como tienda" (superadmin) al pie, para no robar espacio arriba */}
        <ViewAsBanner />
      </div>

      {/* Teclado en pantalla: unico para todas las pantallas internas del POS
          (con la sesion bloqueada manda el PIN de LockScreen, que trae el suyo) */}
      {!isLocked && <TecladoPantalla />}

      {/* Control de Repartidores: tras cobrar, pregunta quien lleva el pedido (solo si la tienda lo tiene) */}
      {repartidoresCtl && !isLocked && tiendaCtxId && <AsignarRepartidorModal tiendaId={tiendaCtxId} />}

      {/* Asistente del negocio: panel independiente de la pantalla (solo si está habilitado) */}
      {asistenteHabilitado && asistenteAbierto && !isLocked && (
        <Suspense fallback={null}>
          <PanelAsistente />
        </Suspense>
      )}

      {/* Lock screen overlay */}
      {isLocked && <LockScreen />}
    </div>
  );
}
