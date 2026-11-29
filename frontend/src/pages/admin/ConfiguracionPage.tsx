import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { tiendasApi, empresasApi, tenantsApi, menuDigitalApi, pagosGatewayApi, mesasApi, basculaApi, productosApi } from '../../api/endpoints';
import api, { resolveUploadUrl } from '../../api/client';
import { io } from 'socket.io-client';
import { baseSocket } from '../../api/socket';
import { leerOrigen, guardarOrigen, type OrigenBascula } from '../../utils/basculaOrigen';
import { useAuthStore } from '../../store/auth.store';
import TicketsConfig from './TicketsConfig';
import { useThemeStore, ThemeName, PaletteName } from '../../store/theme.store';
import toast from 'react-hot-toast';
import { Settings, Store, Monitor, Printer, Save, Plus, Edit2, Trash2, ChevronDown, ChevronUp, Upload, Download, Building2, Palette, LayoutGrid, Wifi, Copy, Check, QrCode, RefreshCw, Globe, Clock, AlertTriangle, Loader2, ExternalLink, Key, CreditCard, Smartphone, Eye, EyeOff, Layers, TrendingUp, DollarSign, Truck, X, Scale, Search, Sparkles, Banknote, Bike } from 'lucide-react';
import MantenimientoPage from './MantenimientoPage';
import LicenciasAdmin from './LicenciasAdmin';
import PerfilNegocioPage from './PerfilNegocioPage';
import InventarioDualPage from '../inventario/InventarioDualPage';
import { LogisticaConfigSection } from '../logistica/LogisticaPage';
import QRCode from 'qrcode';
import type { CampoFormularioConfig } from '../../types';

const THEMES: { key: ThemeName; name: string; desc: string; previewStyle: React.CSSProperties }[] = [
  { key: 'default', name: 'Default', desc: 'Redondeado clasico', previewStyle: { borderRadius: '1rem', border: '1px solid rgba(100,116,139,0.4)' } },
  { key: 'moderno', name: 'Moderno', desc: 'Cristal, blur, gradientes', previewStyle: { borderRadius: '1.25rem', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(8px)', boxShadow: '0 8px 32px rgba(0,0,0,0.3)' } },
  { key: 'elegante', name: 'Elegante', desc: 'Recto, premium, refinado', previewStyle: { borderRadius: '0.375rem', borderTop: '2px solid rgba(59,130,246,0.5)', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' } },
  { key: 'neon', name: 'Neon', desc: 'Glow, cyberpunk, futurista', previewStyle: { borderRadius: '0.75rem', border: '1px solid rgba(59,130,246,0.4)', boxShadow: '0 0 20px rgba(59,130,246,0.15), 0 0 40px rgba(59,130,246,0.05)' } },
  { key: 'compacto', name: 'Compacto', desc: 'Denso, eficiente, menos espacio', previewStyle: { borderRadius: '0.4rem', padding: '0.3rem', fontSize: '0.75rem', border: '1px solid rgba(100,116,139,0.25)' } },
  { key: 'claro', name: 'Claro', desc: 'Blanco, luminoso, alto contraste', previewStyle: { borderRadius: '1rem', background: 'white', border: '1px solid rgb(203 213 225)', boxShadow: '0 2px 8px rgba(0,0,0,0.10)' } },
];

const PALETTES: { key: PaletteName; name: string; colors: [string, string, string] }[] = [
  { key: 'default', name: 'Azul (Default)', colors: ['#2563eb', '#3b82f6', '#d97706'] },
  { key: 'esmeralda', name: 'Esmeralda', colors: ['#047857', '#10b981', '#d97706'] },
  { key: 'purpura', name: 'Purpura', colors: ['#4f46e5', '#6366f1', '#d97706'] },
  { key: 'rubi', name: 'Rubi', colors: ['#be123c', '#e11d48', '#d97706'] },
  { key: 'oceano', name: 'Oceano', colors: ['#0e7490', '#06b6d4', '#d97706'] },
];

// Medidas de rollo de etiqueta adherible mas comunes. La etiqueta de bascula se
// imprime siempre horizontal (el EAN-13 ocupa el lado largo), asi que el primer
// numero es el lado largo.
const MEDIDAS_ETIQUETA: { w: number; h: number; etiqueta: string }[] = [
  { w: 50, h: 25, etiqueta: '50 x 25 mm (2" x 1") — estandar' },
  { w: 50, h: 30, etiqueta: '50 x 30 mm' },
  { w: 57, h: 32, etiqueta: '57 x 32 mm' },
  { w: 58, h: 40, etiqueta: '58 x 40 mm' },
  { w: 60, h: 40, etiqueta: '60 x 40 mm' },
  { w: 40, h: 30, etiqueta: '40 x 30 mm' },
  { w: 62, h: 29, etiqueta: '62 x 29 mm (Brother DK-1209)' },
  { w: 90, h: 29, etiqueta: '90 x 29 mm (Brother DK-1201)' },
  { w: 62, h: 25, etiqueta: '62 mm continuo, corte a 25 mm (Brother DK-2205)' },
];

type CampoKey = 'nombre' | 'telefono' | 'email' | 'direccion' | 'empresa' | 'notas';
const DEFAULT_CAMPOS: Record<CampoKey, CampoFormularioConfig> = {
  nombre:    { activo: true,  requerido: true,  selforder: true,  ecommerce: true,  label: 'Nombre' },
  telefono:  { activo: false, requerido: false, selforder: true,  ecommerce: true,  label: 'Teléfono' },
  email:     { activo: false, requerido: false, selforder: false, ecommerce: true,  label: 'Correo electrónico' },
  direccion: { activo: false, requerido: false, selforder: false, ecommerce: false, label: 'Dirección' },
  empresa:   { activo: false, requerido: false, selforder: false, ecommerce: false, label: 'Empresa / Razón Social' },
  notas:     { activo: true,  requerido: false, selforder: true,  ecommerce: true,  label: 'Notas / Comentarios' },
};

import { usePageHeader } from '../../store/pageHeader.store';
import TarjetaAsistenteIa from '../../components/asistente/TarjetaAsistenteIa';
import FuncionesEmpresa from '../../components/config/FuncionesEmpresa';
import { Interruptor } from '../../components/ui/kit';

// ── Presets de tipo de negocio (Punto 1 posv2) ──────────────────────────────
// Fijos en frontend (sin tabla nueva): cada preset es un parche sobre config_pos
// de LA TIENDA seleccionada + un recalculo de sidebar_permisos. Nunca toca
// empresa/tenant — solo se aplica al `form` que ya guarda handleSave() vía
// tiendasApi.update(selected.id, ...).
const SIDEBAR_ALL_ROUTES = ['/pos', '/dashboard', '/pedidos', '/caja', '/reportes', '/inventario', '/catalogos', '/admin/mesas', '/admin/usuarios', '/admin/tienda-en-linea', '/admin/configuracion', '/ayuda'];
const SIDEBAR_ROLES = ['cajero', 'mesero', 'manager', 'admin'];

interface BusinessPreset {
  key: string;
  label: string;
  emoji: string;
  desc: string;
  patch: Record<string, any>;
  sidebarHide: string[];
}

const BUSINESS_PRESETS: BusinessPreset[] = [
  {
    key: 'restaurante', emoji: '🍽️', label: 'Restaurante',
    desc: 'Servicio a mesa, cuentas abiertas',
    patch: { modo_servicio: 'mesa', pos_layout: 'restaurante', tipo_cobro_mesa: 'post_pago', notas_por_item: true, habilitar_cuenta_abierta: true, en_sitio_visible: true, para_llevar_visible: true, escaner_habilitado: false, pos_stock_badge_enabled: false, devoluciones_enabled: false },
    sidebarHide: [],
  },
  {
    key: 'cafeteria', emoji: '☕', label: 'Cafetería / Comida rápida',
    desc: 'Mostrador, para llevar y en sitio',
    patch: { modo_servicio: 'autoservicio', pos_layout: 'restaurante', notas_por_item: true, habilitar_cuenta_abierta: false, en_sitio_visible: true, para_llevar_visible: true, escaner_habilitado: false, pos_stock_badge_enabled: false, devoluciones_enabled: false },
    sidebarHide: ['/admin/mesas'],
  },
  {
    key: 'retail', emoji: '🛠️', label: 'Ferretería / Retail',
    desc: 'Venta rápida con escáner de códigos',
    patch: { modo_servicio: 'autoservicio', pos_layout: 'retail', notas_por_item: false, escaner_habilitado: true, pos_stock_badge_enabled: true, devoluciones_enabled: true },
    sidebarHide: ['/admin/mesas'],
  },
  {
    key: 'abarrotes', emoji: '🛒', label: 'Abarrotes / Minisuper',
    desc: 'Escáner, control de stock visible',
    patch: { modo_servicio: 'autoservicio', pos_layout: 'retail', notas_por_item: false, escaner_habilitado: true, pos_stock_badge_enabled: true, devoluciones_enabled: true },
    sidebarHide: ['/admin/mesas'],
  },
  {
    key: 'farmacia', emoji: '💊', label: 'Farmacia',
    desc: 'Escáner, devoluciones y datos de cliente',
    patch: { modo_servicio: 'autoservicio', pos_layout: 'retail', notas_por_item: false, escaner_habilitado: true, pos_stock_badge_enabled: true, devoluciones_enabled: true, cliente_venta_enabled: true },
    sidebarHide: ['/admin/mesas'],
  },
  {
    key: 'servicios', emoji: '🧰', label: 'Servicios',
    desc: 'Sin inventario por escáner, con notas por pedido',
    patch: { modo_servicio: 'autoservicio', pos_layout: 'retail', notas_por_item: false, notas_pedido_enabled: true, cliente_venta_enabled: true, escaner_habilitado: false, pos_stock_badge_enabled: false, devoluciones_enabled: false },
    sidebarHide: ['/admin/mesas'],
  },
];

export default function ConfiguracionPage() {
  const { user } = useAuthStore();
  const { theme, palette, setTheme, setPalette } = useThemeStore();
  const navigate = useNavigate();
  const [tiendas, setTiendas] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingNew, setEditingNew] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<any>(null);
  const [expandedSection, setExpandedSection] = useState<string>('pos');
  const [configTab, setConfigTab] = useState<'tienda' | 'tickets' | 'modulos' | 'especial' | 'mantenimiento' | 'licencias'>('tienda');
  const [empresaLogo, setEmpresaLogo] = useState<string>('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [cfgEspecial, setCfgEspecial] = useState<{
    mostrar_precios: boolean;
    precio_manual: boolean;
    notif_cliente_estados: boolean;
    empleados_enabled: boolean;
    inventario_compartido: boolean;
    transferencias_activo: boolean;
    moneda: {
      activa: boolean;
      codigo: string;
      modo_tipo_cambio: 'manual' | 'automatico';
      tipo_cambio_manual: number;
      tipo_cambio_actual: number;
      tipo_cambio_actualizado_at: string;
      modo_visualizacion: 'ambas' | 'solo_base' | 'solo_secundaria';
    };
  }>({
    mostrar_precios: true, precio_manual: false, notif_cliente_estados: false, empleados_enabled: false,
    inventario_compartido: false,
    transferencias_activo: false,
    moneda: { activa: false, codigo: 'USD', modo_tipo_cambio: 'manual', tipo_cambio_manual: 0, tipo_cambio_actual: 0, tipo_cambio_actualizado_at: '', modo_visualizacion: 'ambas' },
  });
  const [savingCfgEsp, setSavingCfgEsp] = useState(false);
  const [savingMoneda, setSavingMoneda] = useState(false);
  // Generacion de imagenes de producto con IA (Productos > "Generar con IA")
  const [iaImgForm, setIaImgForm] = useState<{ provider: 'pollinations' | 'openai'; openai_api_key: string }>({ provider: 'pollinations', openai_api_key: '' });
  const [savingIaImg, setSavingIaImg] = useState(false);
  const [showIaImgKey, setShowIaImgKey] = useState(false);
  const [campos, setCampos] = useState<Record<CampoKey, CampoFormularioConfig>>(DEFAULT_CAMPOS);
  const [savingCampos, setSavingCampos] = useState(false);

  const logoRef = useRef<HTMLInputElement>(null);
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState<string>('');
  const [meseroQrs, setMeseroQrs] = useState<{ label: string; url: string; qrDataUrl: string; tipo: 'internet' | 'local' | 'hostname' }[]>([]);
  const [loadingQrs, setLoadingQrs] = useState(false);
  // Pagos Gateway
  const [gwConfig, setGwConfig]           = useState<any>(null);
  const [gwForm, setGwForm]               = useState<any>({});
  const [gwSaving, setGwSaving]           = useState(false);
  const [gwShowMpToken, setGwShowMpToken] = useState(false);
  const [gwShowStripeKey, setGwShowStripeKey] = useState(false);
  // Mesas QR
  const [mesaQrSelected, setMesaQrSelected] = useState<string>('');
  const [mesaQrDataUrl, setMesaQrDataUrl] = useState<string>('');
  const [allMesas, setAllMesas] = useState<any[]>([]);

  // Conf. Especial — selector cascada Tenant → Empresa → Tienda
  const [especTenants, setEspecTenants] = useState<any[]>([]);
  const [especEmpresas, setEspecEmpresas] = useState<any[]>([]);
  const [especSelTenantId, setEspecSelTenantId] = useState<number | null>(null);
  const [especSelEmpresaId, setEspecSelEmpresaId] = useState<number | null>(null);
  const [especLoadingSelector, setEspecLoadingSelector] = useState(false);

  // Menu Digital: la pantalla vive en /admin/menu-qr. Aqui solo se lee el worker_url
  // para ofrecerlo como atajo en la URL base de los QR de mesa (Self Order).
  const [mdWorkerUrl, setMdWorkerUrl] = useState<string>('');

  // Bascula de autoservicio (frutas y verduras)
  // De cual bascula lee ESTA computadora. No es configuracion de la tienda: es de la
  // maquina, y por eso vive en localStorage y no viaja al backend (ver basculaOrigen).
  const [bsOrigen, setBsOrigen]       = useState<OrigenBascula>(() => leerOrigen());
  // Basculas prendidas ahora mismo en la tienda. Es una lista en vivo, no un catalogo:
  // el backend la arma con los bridges que tiene conectados en este momento.
  const [bsBasculas, setBsBasculas]   = useState<{ bridge_id: string; estacion: string }[]>([]);
  const [bsConfig, setBsConfig]       = useState<any>(null);
  const [bsForm, setBsForm]           = useState<any>({});
  const [bsProductos, setBsProductos] = useState<any[]>([]);
  const [bsSaving, setBsSaving]       = useState(false);

  // Form state
  const [form, setForm] = useState({
    nombre: '',
    direccion: '',
    telefono: '',
    email: '',
    zona_horaria: 'America/Mexico_City',
    // IVA config
    iva_enabled: false,
    iva_porcentaje: 16,
    iva_incluido: true, // true = precio incluye IVA, false = IVA se suma
    // POS config
    modo_servicio: 'autoservicio' as 'autoservicio' | 'mesa',
    pos_layout: 'restaurante' as 'restaurante' | 'retail',
    tipo_cobro_mesa: 'post_pago' as 'pago_inmediato' | 'post_pago',
    num_mesas: 20,
    self_order_enabled: false,
    self_order_url: '',
    habilitar_cuenta_abierta: false,
    mostrar_so_pendiente_en_pos: false,
    devoluciones_enabled: false,
    devoluciones_rol: 'admin',
    notas_por_item: false,
    notas_rapidas: '',
    notas_pedido_enabled: false,
    datos_envio_enabled: false,
    cliente_venta_enabled: false,
    en_sitio_visible: true,
    para_llevar_visible: true,
    pos_stock_badge_enabled: false,
    escaner_habilitado: false,
    cajero_dashboard_enabled: false,
    precuenta_enabled: false,
    cantidades_rapidas: '10,25,50,100',
    whatsapp_enabled: false,
    whatsapp_phone: '',
    whatsapp_token: '',
    // Impresora config
    impresora_modelo: '',
    impresora_ancho: 80,
    impresora_auto_print: false,
    impresora_copias: 1,
    // Conf. Especial (solo superadmin)
    caja_auto_enabled: false,
    caja_ocultar_ui: false,
    repartidores_control_enabled: false,
    repartidores_activo: true,
    repartidores_preguntar: 'todas',
    repartidores_modo_asignacion: 'al_cobrar',
    repartidores_codigo_ticket: false,
    repartidores_hoja_ruta: false,
    repartidores_conteo_billetes: false,
    dashboard_ventas_enabled: true,
    dashboard_selforder_enabled: true,
    dashboard_categorias_enabled: false,
    dashboard_drill_down_enabled: false,
    dashboard_unidad_enabled: false,
    dashboard_top_productos_enabled: false,
    dashboard_platillos_enabled: false,
    dashboard_top_n: 10,
    dashboard_mostrar_margen: false,
    mesa_numero_oculto: false,
    mesas_menu_enabled: true,
    sidebar_permisos: {} as Record<string, string[]>,
    whatsapp_eventos: { stock_bajo: true, resumen_diario: false } as Record<string, boolean>,
    reportes_tabs_config: [
      { key: 'caja',     label: 'Cierre de Caja', enabled: true },
      { key: 'kpi',      label: 'KPI',            enabled: true },
      { key: 'clientes', label: 'Clientes',        enabled: true },
    ] as { key: string; label: string; enabled: boolean }[],
  });

  useEffect(() => { load(); loadEmpresa(); loadIaImgConfig(); fetchSystemInfo(); }, []);

  const loadIaImgConfig = async () => {
    try {
      const { data } = await productosApi.getIaImagenesConfig();
      setIaImgForm({ provider: data?.provider === 'openai' ? 'openai' : 'pollinations', openai_api_key: data?.openai_api_key || '' });
    } catch {}
  };

  const handleSaveIaImgConfig = async () => {
    setSavingIaImg(true);
    try {
      const { data } = await productosApi.saveIaImagenesConfig(iaImgForm);
      setIaImgForm({ provider: data?.provider === 'openai' ? 'openai' : 'pollinations', openai_api_key: data?.openai_api_key || '' });
      toast.success('Configuración guardada');
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Error al guardar');
    } finally {
      setSavingIaImg(false);
    }
  };

  // Sincronizar selector cascada cuando hay una tienda ya seleccionada
  useEffect(() => {
    if (configTab === 'especial' && selected && especEmpresas.length > 0) {
      const empresa = especEmpresas.find((e) => e.id === selected.empresa_id);
      if (empresa) {
        setEspecSelTenantId(empresa.tenant_id);
        setEspecSelEmpresaId(empresa.id);
      }
    }
  }, [configTab, selected?.id, especEmpresas.length]);

  // Cargar tenants + empresas cuando se entra al tab especial (solo superadmin)
  useEffect(() => {
    if (configTab === 'especial' && user?.rol === 'superadmin' && especTenants.length === 0) {
      setEspecLoadingSelector(true);
      Promise.all([tenantsApi.list(), empresasApi.list()])
        .then(([tRes, eRes]) => {
          setEspecTenants(tRes.data || []);
          setEspecEmpresas(eRes.data || []);
          // Auto-seleccionar el primero si solo hay uno
          if ((tRes.data || []).length === 1) {
            setEspecSelTenantId(tRes.data[0].id);
            const emps = (eRes.data || []).filter((e: any) => e.tenant_id === tRes.data[0].id);
            if (emps.length === 1) setEspecSelEmpresaId(emps[0].id);
          }
        })
        .catch(() => {})
        .finally(() => setEspecLoadingSelector(false));
    }
  }, [configTab]);

  // Worker URL del menu digital (atajo para la URL base de los QR de mesa)
  useEffect(() => {
    if (!selected?.id) { setMdWorkerUrl(''); return; }
    menuDigitalApi.getStatus(selected.id)
      .then(({ data }) => setMdWorkerUrl(data?.config?.worker_url || ''))
      .catch(() => setMdWorkerUrl(''));
  }, [selected?.id]);

  // Load bascula config when a tienda is selected
  useEffect(() => {
    if (selected?.id) loadBascula(selected.id);
  }, [selected?.id]);

  // Load mesas when selected tienda changes
  useEffect(() => {
    if (selected?.id) {
      mesasApi.list().then(r => setAllMesas(r.data || [])).catch(() => {});
    } else {
      setAllMesas([]);
    }
  }, [selected?.id]);

  const loadEmpresa = async () => {
    if (!user?.empresa_id) return;
    try {
      const { data } = await empresasApi.get(user.empresa_id);
      setEmpresaLogo(data?.logo_url || '');
      // Sync apariencia from backend
      if (data?.config_apariencia) {
        setTheme((data.config_apariencia.tema as ThemeName) || 'default');
        setPalette((data.config_apariencia.paleta as PaletteName) || 'default');
      }
      const cfgEsp = data?.config_especial || {};
      const mon = cfgEsp.moneda || {};
      setCfgEspecial({
        mostrar_precios: cfgEsp.mostrar_precios !== false,
        precio_manual: cfgEsp.precio_manual === true,
        notif_cliente_estados: cfgEsp.notif_cliente_estados === true,
        empleados_enabled: cfgEsp.empleados_enabled === true,
        inventario_compartido: cfgEsp.inventario_compartido === true,
        transferencias_activo: cfgEsp.transferencias_activo === true,
        moneda: {
          activa: mon.activa === true,
          codigo: mon.codigo || 'USD',
          modo_tipo_cambio: mon.modo_tipo_cambio || 'manual',
          tipo_cambio_manual: mon.tipo_cambio_manual || 0,
          tipo_cambio_actual: mon.tipo_cambio_actual || 0,
          tipo_cambio_actualizado_at: mon.tipo_cambio_actualizado_at || '',
          modo_visualizacion: mon.modo_visualizacion || 'ambas',
        },
      });
      const savedCampos = cfgEsp.campos_formulario;
      if (savedCampos) {
        const merged = { ...DEFAULT_CAMPOS };
        for (const key of Object.keys(DEFAULT_CAMPOS) as CampoKey[]) {
          if (savedCampos[key]) merged[key] = { ...DEFAULT_CAMPOS[key], ...savedCampos[key] };
        }
        // nombre siempre bloqueado
        merged.nombre = { ...merged.nombre, activo: true, requerido: true, selforder: true };
        setCampos(merged);
      }
    } catch {}
  };

  const handleToggleCfgEspecial = async (campo: 'mostrar_precios' | 'precio_manual' | 'notif_cliente_estados' | 'empleados_enabled' | 'inventario_compartido' | 'transferencias_activo', valor: boolean) => {
    const empId = user?.empresa_id;
    if (!empId) return;
    setSavingCfgEsp(true);
    const nuevaCfg = { ...cfgEspecial, [campo]: valor };
    try {
      await empresasApi.setConfigEspecial(empId, { [campo]: valor });
      setCfgEspecial(nuevaCfg);
      toast.success('Configuración guardada');
    } catch {
      toast.error('Error al guardar configuración');
    } finally {
      setSavingCfgEsp(false);
    }
  };

  const handleUpdateMoneda = async (parcial: Partial<typeof cfgEspecial.moneda>) => {
    const empId = user?.empresa_id;
    if (!empId) return;
    setSavingMoneda(true);
    const nuevaMoneda = { ...cfgEspecial.moneda, ...parcial };
    try {
      const { data } = await empresasApi.setConfigEspecial(empId, { moneda: nuevaMoneda });
      const monedaGuardada = data?.config_especial?.moneda || nuevaMoneda;
      setCfgEspecial((prev) => ({ ...prev, moneda: { ...prev.moneda, ...monedaGuardada } }));
      toast.success('Configuración guardada');
    } catch {
      toast.error('Error al guardar configuración');
    } finally {
      setSavingMoneda(false);
    }
  };

  const handleCampoChange = async (campo: CampoKey, prop: keyof CampoFormularioConfig, valor: boolean | string) => {
    if (campo === 'nombre' && ['activo', 'requerido', 'selforder'].includes(prop as string)) return; // bloqueado
    const empId = user?.empresa_id;
    if (!empId) return;
    const nuevoCampos = {
      ...campos,
      [campo]: { ...campos[campo], [prop]: valor },
    };
    // Si se desactiva, quitar requerido también
    if (prop === 'activo' && valor === false) {
      nuevoCampos[campo] = { ...nuevoCampos[campo], requerido: false };
    }
    setCampos(nuevoCampos);
    setSavingCampos(true);
    try {
      await empresasApi.setConfigEspecial(empId, { campos_formulario: nuevoCampos });
    } catch {
      toast.error('Error al guardar');
    } finally {
      setSavingCampos(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.empresa_id) return;
    setUploadingLogo(true);
    try {
      const { data } = await empresasApi.uploadLogo(user.empresa_id, file);
      setEmpresaLogo(data.logo_url);
      toast.success('Logo actualizado. Reinicia sesion para ver el cambio en el menu.');
    } catch { toast.error('Error al subir logo'); }
    finally { setUploadingLogo(false); if (logoRef.current) logoRef.current.value = ''; }
  };

  const load = async () => {
    try {
      const { data } = await tiendasApi.list();
      setTiendas(data);
      // Auto-select user's tienda
      if (data.length > 0 && !selected) {
        const userTienda = data.find((t: any) => t.id === user?.tienda_id) || data[0];
        selectTienda(userTienda);
      }
    } catch {}
  };

  const selectTienda = (tienda: any) => {
    setSelected(tienda);
    setAppliedPreset(null);
    const cp = tienda.config_pos || {};
    const ci = tienda.config_impresora || {};
    setForm({
      nombre: tienda.nombre || '',
      direccion: tienda.direccion || '',
      telefono: tienda.telefono || '',
      email: tienda.email || '',
      zona_horaria: tienda.zona_horaria || 'America/Mexico_City',
      iva_enabled: cp.iva_enabled || false,
      iva_porcentaje: cp.iva_porcentaje ?? 16,
      iva_incluido: cp.iva_incluido ?? true,
      modo_servicio: cp.modo_servicio || 'autoservicio',
      pos_layout: cp.pos_layout || 'restaurante',
      tipo_cobro_mesa: cp.tipo_cobro_mesa || 'post_pago',
      num_mesas: cp.num_mesas || 20,
      self_order_enabled: cp.self_order_enabled || false,
      self_order_url: cp.self_order_url || '',
      habilitar_cuenta_abierta: cp.habilitar_cuenta_abierta || false,
      mostrar_so_pendiente_en_pos: cp.mostrar_so_pendiente_en_pos || false,
      devoluciones_enabled: cp.devoluciones_enabled || false,
      devoluciones_rol: cp.devoluciones_rol || 'admin',
      notas_por_item: cp.notas_por_item || false,
      notas_rapidas: cp.notas_rapidas || '',
      notas_pedido_enabled: cp.notas_pedido_enabled || false,
      datos_envio_enabled: cp.datos_envio_enabled || false,
      cliente_venta_enabled: cp.cliente_venta_enabled || false,
      en_sitio_visible: cp.en_sitio_visible !== false,
      para_llevar_visible: cp.para_llevar_visible !== false,
      pos_stock_badge_enabled: cp.pos_stock_badge_enabled || false,
      escaner_habilitado: cp.escaner_habilitado || false,
      cajero_dashboard_enabled: cp.cajero_dashboard_enabled || false,
      precuenta_enabled: cp.precuenta_enabled || false,
      cantidades_rapidas: cp.cantidades_rapidas || '10,25,50,100',
      whatsapp_enabled: cp.whatsapp_enabled || false,
      whatsapp_phone: cp.whatsapp_phone || '',
      whatsapp_token: cp.whatsapp_token || '',
      impresora_modelo: ci.modelo || '',
      impresora_ancho: ci.ancho || 80,
      impresora_auto_print: ci.auto_print || false,
      impresora_copias: ci.copias || 1,
      caja_auto_enabled: cp.caja_auto_enabled || false,
      caja_ocultar_ui: cp.caja_ocultar_ui || false,
      repartidores_control_enabled: cp.repartidores_control_enabled === true,
      repartidores_activo: cp.repartidores_activo !== false,
      repartidores_preguntar: cp.repartidores_preguntar === 'para_llevar' ? 'para_llevar' : 'todas',
      repartidores_modo_asignacion: ['despacho', 'ambos'].includes(cp.repartidores_modo_asignacion) ? cp.repartidores_modo_asignacion : 'al_cobrar',
      repartidores_codigo_ticket: cp.repartidores_codigo_ticket === true,
      repartidores_hoja_ruta: cp.repartidores_hoja_ruta === true,
      repartidores_conteo_billetes: cp.repartidores_conteo_billetes === true,
      dashboard_ventas_enabled: cp.dashboard_ventas_enabled !== false,
      dashboard_selforder_enabled: cp.dashboard_selforder_enabled !== false,
      dashboard_categorias_enabled: cp.dashboard_categorias_enabled || false,
      dashboard_drill_down_enabled: cp.dashboard_drill_down_enabled || false,
      dashboard_unidad_enabled: cp.dashboard_unidad_enabled || false,
      dashboard_top_productos_enabled: cp.dashboard_top_productos_enabled || false,
      dashboard_platillos_enabled: cp.dashboard_platillos_enabled || false,
      dashboard_top_n: cp.dashboard_top_n || 10,
      dashboard_mostrar_margen: cp.dashboard_mostrar_margen || false,
      mesa_numero_oculto: cp.mesa_numero_oculto || false,
      mesas_menu_enabled: cp.mesas_menu_enabled !== false,
      sidebar_permisos: cp.sidebar_permisos || {},
      whatsapp_eventos: cp.whatsapp_eventos || { stock_bajo: true, resumen_diario: false },
      reportes_tabs_config: cp.reportes_tabs_config || [
        { key: 'caja',     label: 'Cierre de Caja', enabled: true },
        { key: 'kpi',      label: 'KPI',            enabled: true },
        { key: 'clientes', label: 'Clientes',        enabled: true },
      ],
    });
  };

  // Al cambiar de tienda, siempre traemos su config FRESCA del backend (el objeto de la
  // lista puede quedar viejo tras editar otra tienda) — así nunca se ven datos de la
  // tienda anterior.
  const selectTiendaFresh = async (id: number) => {
    try {
      const { data } = await tiendasApi.get(id);
      selectTienda(data);
    } catch {
      const local = tiendas.find((x) => x.id === id);
      if (local) selectTienda(local);
    }
  };

  const handleSave = async () => {
    if (!selected && !editingNew) return;
    setLoading(true);
    try {
      const payload: any = {
        nombre: form.nombre,
        direccion: form.direccion,
        telefono: form.telefono,
        email: form.email,
        zona_horaria: form.zona_horaria,
        config_pos: {
          modo_servicio: form.modo_servicio,
          pos_layout: form.pos_layout,
          tipo_cobro_mesa: form.tipo_cobro_mesa,
          num_mesas: form.num_mesas,
          self_order_enabled: form.self_order_enabled,
          self_order_url: form.self_order_url || undefined,
          habilitar_cuenta_abierta: form.habilitar_cuenta_abierta,
          mostrar_so_pendiente_en_pos: form.mostrar_so_pendiente_en_pos,
          devoluciones_enabled: form.devoluciones_enabled,
          devoluciones_rol: form.devoluciones_rol,
          notas_por_item: form.notas_por_item,
          notas_rapidas: form.notas_rapidas || '',
          notas_pedido_enabled: form.notas_pedido_enabled,
          datos_envio_enabled: form.datos_envio_enabled,
          cliente_venta_enabled: form.cliente_venta_enabled,
          en_sitio_visible: form.en_sitio_visible,
          para_llevar_visible: form.para_llevar_visible,
          pos_stock_badge_enabled: form.pos_stock_badge_enabled,
          escaner_habilitado: form.escaner_habilitado,
          cajero_dashboard_enabled: form.cajero_dashboard_enabled,
          cantidades_rapidas: form.cantidades_rapidas || '',
          whatsapp_enabled: form.whatsapp_enabled,
          whatsapp_phone: form.whatsapp_phone || '',
          whatsapp_token: form.whatsapp_token || '',
          iva_enabled: form.iva_enabled,
          iva_porcentaje: form.iva_porcentaje,
          iva_incluido: form.iva_incluido,
          caja_auto_enabled: form.caja_auto_enabled,
          caja_ocultar_ui: form.caja_ocultar_ui,
          repartidores_control_enabled: form.repartidores_control_enabled,
          repartidores_activo: form.repartidores_activo,
          repartidores_preguntar: form.repartidores_preguntar,
          repartidores_modo_asignacion: form.repartidores_modo_asignacion,
          repartidores_codigo_ticket: form.repartidores_codigo_ticket,
          repartidores_hoja_ruta: form.repartidores_hoja_ruta,
          repartidores_conteo_billetes: form.repartidores_conteo_billetes,
          dashboard_ventas_enabled: form.dashboard_ventas_enabled,
          dashboard_selforder_enabled: form.dashboard_selforder_enabled,
          dashboard_categorias_enabled: form.dashboard_categorias_enabled,
          dashboard_drill_down_enabled: form.dashboard_drill_down_enabled,
          dashboard_unidad_enabled: form.dashboard_unidad_enabled,
          dashboard_top_productos_enabled: form.dashboard_top_productos_enabled,
          dashboard_platillos_enabled: form.dashboard_platillos_enabled,
          dashboard_top_n: form.dashboard_top_n,
          dashboard_mostrar_margen: form.dashboard_mostrar_margen,
          mesa_numero_oculto: form.mesa_numero_oculto,
          mesas_menu_enabled: form.mesas_menu_enabled,
          precuenta_enabled: form.precuenta_enabled,
          sidebar_permisos: form.sidebar_permisos,
          whatsapp_eventos: form.whatsapp_eventos,
          reportes_tabs_config: form.reportes_tabs_config,
        },
        config_impresora: {
          modelo: form.impresora_modelo,
          ancho: form.impresora_ancho,
          auto_print: form.impresora_auto_print,
          copias: form.impresora_copias,
        },
      };

      if (editingNew) {
        payload.tenant_id = user?.tenant_id;
        payload.empresa_id = user?.empresa_id;
        const { data } = await tiendasApi.create(payload);
        toast.success('Tienda creada');
        setEditingNew(false);
        setShowForm(false);
        await load();
        selectTienda(data);
      } else {
        await tiendasApi.update(selected.id, payload);
        toast.success('Configuracion guardada');
        window.dispatchEvent(new Event('tienda-config:cambio'));
        // Sincroniza el cache de layout del POS de ESTA tienda para que el cambio de
        // modalidad (restaurante/retail) se refleje al instante al abrir el POS, sin
        // esperar la revalidación en segundo plano del PosSwitcher.
        try { localStorage.setItem(`pos_layout_${selected.id}`, form.pos_layout === 'retail' ? 'retail' : 'restaurante'); } catch { /* ignore */ }
        await load();
        // Re-select to refresh
        const { data } = await tiendasApi.get(selected.id);
        selectTienda(data);
      }
    } catch (e: any) { toast.error(e.response?.data?.message || 'Error al guardar'); }
    finally { setLoading(false); }
  };

  // Aplica un preset de tipo de negocio SOLO al form en memoria de la tienda
  // seleccionada — no guarda solo, el admin revisa y presiona "Guardar" abajo.
  const applyBusinessPreset = (preset: BusinessPreset) => {
    const newSidebarPermisos: Record<string, string[]> = {};
    SIDEBAR_ROLES.forEach((rol) => {
      newSidebarPermisos[rol] = SIDEBAR_ALL_ROUTES.filter((r) => !preset.sidebarHide.includes(r));
    });
    setForm({ ...form, ...preset.patch, sidebar_permisos: newSidebarPermisos });
    setAppliedPreset(preset.label);
    toast.success(`Preset "${preset.label}" aplicado — revisa los ajustes y presiona Guardar`);
  };

  const handleDelete = async (tienda: any) => {
    try {
      await tiendasApi.delete(tienda.id);
      toast.success('Tienda eliminada');
      setDeleteConfirm(null);
      if (selected?.id === tienda.id) setSelected(null);
      load();
    } catch (e: any) { toast.error(e.response?.data?.message || 'Error al eliminar'); }
  };

  const handleNew = () => {
    setEditingNew(true);
    setSelected(null);
    setShowForm(true);
    setExpandedSection('general');
    setForm({
      nombre: '', direccion: '', telefono: '', email: '',
      zona_horaria: 'America/Mexico_City',
      iva_enabled: false, iva_porcentaje: 16, iva_incluido: true,
      modo_servicio: 'autoservicio', pos_layout: 'restaurante', tipo_cobro_mesa: 'post_pago', num_mesas: 20, self_order_enabled: false, self_order_url: '', habilitar_cuenta_abierta: false, mostrar_so_pendiente_en_pos: false, devoluciones_enabled: false, devoluciones_rol: 'admin', notas_por_item: false, notas_rapidas: '', notas_pedido_enabled: false, datos_envio_enabled: false, cliente_venta_enabled: false, en_sitio_visible: true, para_llevar_visible: true, pos_stock_badge_enabled: false, escaner_habilitado: false, cajero_dashboard_enabled: false, precuenta_enabled: false, cantidades_rapidas: '10,25,50,100', whatsapp_enabled: false, whatsapp_phone: '', whatsapp_token: '',
      impresora_modelo: '', impresora_ancho: 80, impresora_auto_print: false, impresora_copias: 1,
      caja_auto_enabled: false, caja_ocultar_ui: false,
      repartidores_control_enabled: false, repartidores_activo: true, repartidores_preguntar: 'todas',
      repartidores_modo_asignacion: 'al_cobrar', repartidores_codigo_ticket: false, repartidores_hoja_ruta: false, repartidores_conteo_billetes: false,
      dashboard_ventas_enabled: true, dashboard_selforder_enabled: true,
      dashboard_categorias_enabled: false, dashboard_drill_down_enabled: false,
      dashboard_unidad_enabled: false, dashboard_top_productos_enabled: false,
      dashboard_platillos_enabled: false,
      dashboard_top_n: 10, dashboard_mostrar_margen: false,
      mesa_numero_oculto: false, mesas_menu_enabled: true, sidebar_permisos: {}, whatsapp_eventos: { stock_bajo: true, resumen_diario: false },
      reportes_tabs_config: [
        { key: 'caja',     label: 'Cierre de Caja', enabled: true },
        { key: 'kpi',      label: 'KPI',            enabled: true },
        { key: 'clientes', label: 'Clientes',        enabled: true },
      ],
    });
  };

  const handleAparienciaChange = async (newTheme: ThemeName, newPalette: PaletteName) => {
    // Aplicar al DOM inmediatamente, sin importar si hay empresa_id
    setTheme(newTheme);
    setPalette(newPalette);
    // Guardar en localStorage para persistir entre recargas
    const stored = localStorage.getItem('pos_user');
    if (stored) {
      try {
        const u = JSON.parse(stored);
        u.config_apariencia = { tema: newTheme, paleta: newPalette };
        localStorage.setItem('pos_user', JSON.stringify(u));
      } catch {}
    }
    // Guardar en backend solo si hay empresa_id
    if (!user?.empresa_id) {
      toast.success('Apariencia aplicada');
      return;
    }
    try {
      await empresasApi.update(user.empresa_id, {
        config_apariencia: { tema: newTheme, paleta: newPalette },
      });
      toast.success('Apariencia guardada');
    } catch {
      toast.error('Error al guardar apariencia en servidor');
    }
  };

  // Escucha las basculas prendidas de la tienda seleccionada. Es el mismo socket que
  // usa el POS, solo para oir: aqui no se pesa nada, se arma la lista para elegir.
  useEffect(() => {
    const tiendaId = bsConfig?.tienda_id;
    if (!tiendaId) { setBsBasculas([]); return; }
    const base = baseSocket();
    // El JWT identifica QUE tienda puede escuchar este navegador. Va en el
    // handshake (no en el evento) para no acabar en un log de payloads.
    const sock = io(`${base}/bascula`, {
      transports: ['websocket'],
      auth: { token: localStorage.getItem('pos_token') || '' },
    });
    sock.on('connect', () => sock.emit('kiosk-join', { tienda_id: tiendaId }));
    sock.on('kiosk-error', () => setBsBasculas([]));
    sock.on('basculas-update', (d: { basculas: { bridge_id: string; estacion: string }[] }) => {
      setBsBasculas(d?.basculas || []);
    });
    return () => { sock.disconnect(); };
  }, [bsConfig?.tienda_id]);

  const loadBascula = async (tiendaId: number) => {
    try {
      const [cfgRes, prodRes] = await Promise.all([
        basculaApi.getConfig(tiendaId),
        basculaApi.getProductos(tiendaId).catch(() => ({ data: [] })),
      ]);
      setBsConfig(cfgRes.data);
      setBsForm({
        activo: cfgRes.data?.activo ?? false,
        usar_en_pos: cfgRes.data?.usar_en_pos ?? false,
        printer_modo: cfgRes.data?.printer_modo ?? 'red',
        printer_ip: cfgRes.data?.printer_ip ?? '',
        printer_port: cfgRes.data?.printer_port ?? 9100,
        printer_nombre: cfgRes.data?.printer_nombre ?? '',
        label_width_mm: cfgRes.data?.label_width_mm ?? 50,
        label_height_mm: cfgRes.data?.label_height_mm ?? 25,
        scale_port: cfgRes.data?.scale_port ?? '',
        scale_baud_rate: cfgRes.data?.scale_baud_rate ?? 9600,
        cajon_activo: cfgRes.data?.cajon_activo ?? false,
        cajon_abrir_en: cfgRes.data?.cajon_abrir_en ?? 'efectivo',
        cajon_pedir_pin: cfgRes.data?.cajon_pedir_pin ?? false,
      });
      setBsProductos(prodRes.data || []);
    } catch { /* silencioso: seccion opcional */ }
  };

  const saveBsConfig = async () => {
    if (!selected?.id) return;
    setBsSaving(true);
    try {
      const { data } = await basculaApi.updateConfig(selected.id, bsForm);
      setBsConfig(data);
      toast.success('Configuracion de bascula guardada');
    } catch { toast.error('Error al guardar configuracion de bascula'); }
    finally { setBsSaving(false); }
  };

  const regenBsToken = async () => {
    if (!selected?.id) return;
    if (!confirm('¿Regenerar token? El bridge actual dejara de conectarse hasta que actualices su .env')) return;
    try {
      const { data } = await basculaApi.regenerateToken(selected.id);
      setBsConfig((c: any) => ({ ...c, tienda_token: data.tienda_token }));
      toast.success('Token regenerado');
    } catch { toast.error('Error al regenerar token'); }
  };

  const loadGwConfig = useCallback(async () => {
    try {
      const { data } = await pagosGatewayApi.getConfig();
      setGwConfig(data);
      setGwForm({
        mp_access_token: data.mp_access_token || '',
        mp_public_key: data.mp_public_key || '',
        mp_user_id: data.mp_user_id || '',
        mp_point_device_id: data.mp_point_device_id || '',
        stripe_secret_key: data.stripe_secret_key || '',
        stripe_publishable_key: data.stripe_publishable_key || '',
        stripe_webhook_secret: data.stripe_webhook_secret || '',
        mp_qr_habilitado: data.opciones?.mp_qr_habilitado ?? false,
        mp_point_habilitado: data.opciones?.mp_point_habilitado ?? false,
        stripe_habilitado: data.opciones?.stripe_habilitado ?? false,
        confirmacion_automatica: data.opciones?.confirmacion_automatica ?? true,
        comision_mp_porcentaje: data.opciones?.comision_mp_porcentaje ?? 3.49,
        comision_stripe_porcentaje: data.opciones?.comision_stripe_porcentaje ?? 3.6,
      });
    } catch {}
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadGwConfig(); }, []);

  const saveGwConfig = async () => {
    setGwSaving(true);
    try {
      await pagosGatewayApi.saveConfig({
        mp_access_token: gwForm.mp_access_token,
        mp_public_key: gwForm.mp_public_key,
        mp_user_id: gwForm.mp_user_id,
        mp_point_device_id: gwForm.mp_point_device_id,
        stripe_secret_key: gwForm.stripe_secret_key,
        stripe_publishable_key: gwForm.stripe_publishable_key,
        stripe_webhook_secret: gwForm.stripe_webhook_secret,
        opciones: {
          mp_qr_habilitado: gwForm.mp_qr_habilitado,
          mp_point_habilitado: gwForm.mp_point_habilitado,
          stripe_habilitado: gwForm.stripe_habilitado,
          confirmacion_automatica: gwForm.confirmacion_automatica,
          comision_mp_porcentaje: Number(gwForm.comision_mp_porcentaje),
          comision_stripe_porcentaje: Number(gwForm.comision_stripe_porcentaje),
        },
      });
      toast.success('Configuración de pagos guardada');
      loadGwConfig();
    } catch { toast.error('Error al guardar configuración de pagos'); }
    finally { setGwSaving(false); }
  };

  const fetchSystemInfo = async () => {
    try {
      const { data } = await api.get('/health/info');
      setSystemInfo(data);
      // Always use the current browser origin for the QR — works correctly on VPS and local
      const qrUrl = window.location.origin;
      const dataUrl = await QRCode.toDataURL(qrUrl, { width: 200, margin: 2 });
      setQrDataUrl(dataUrl);
    } catch {}
  };

  const handleCopyUrl = (url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(''), 2000);
    }).catch(() => toast.error('No se pudo copiar'));
  };

  const buildMeseroQrs = useCallback(async () => {
    setLoadingQrs(true);
    try {
      const origin = window.location.origin;
      const isLocal = /localhost|127\.0\.0\.1/.test(origin);
      const entries: { label: string; url: string; tipo: 'internet' | 'local' | 'hostname' }[] = [];

      // Always: current browser origin
      entries.push({
        label: isLocal ? 'Este equipo (localhost)' : 'Acceso por Internet',
        url: origin,
        tipo: isLocal ? 'local' : 'internet',
      });

      if (isLocal && systemInfo) {
        // Hostname
        if (systemInfo.hostname && systemInfo.hostname !== 'localhost') {
          const u = new URL(origin);
          u.hostname = systemInfo.hostname;
          entries.push({ label: `Por nombre de equipo (${systemInfo.hostname})`, url: u.toString(), tipo: 'hostname' });
        }
        // Network IPs
        for (const ip of (systemInfo.ips || [])) {
          const u = new URL(origin);
          u.hostname = ip;
          entries.push({ label: `Red WiFi local (${ip})`, url: u.toString(), tipo: 'local' });
        }
      }

      // Generate QR for each
      const withQr = await Promise.all(
        entries.map(async (e) => ({
          ...e,
          qrDataUrl: await QRCode.toDataURL(e.url, { width: 200, margin: 2, color: { dark: '#1e293b', light: '#ffffff' } }),
        }))
      );
      setMeseroQrs(withQr);
    } finally {
      setLoadingQrs(false);
    }
  }, [systemInfo]);

  useEffect(() => {
    if (expandedSection === 'red') buildMeseroQrs();
  }, [expandedSection, buildMeseroQrs]);

  const toggleSection = (s: string) => setExpandedSection(expandedSection === s ? '' : s);

  const SectionHeader = ({ id, icon: Icon, title }: { id: string; icon: any; title: string }) => (
    <button onClick={() => toggleSection(id)} className="w-full flex items-center justify-between p-3 bg-iados-card/50 rounded-xl mb-2 hover:bg-iados-card transition-colors">
      <div className="flex items-center gap-2 font-bold text-sm">
        <Icon size={18} className="text-iados-accent" /> {title}
      </div>
      {expandedSection === id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
    </button>
  );

  usePageHeader({
    title: 'Configuración',
    subtitle: 'Tienda, tickets, módulos y más',
    icon: Settings,
    actions: configTab === 'tienda'
      ? <button onClick={() => handleNew()} className="btn-primary text-sm"><Plus size={16} className="mr-1" />Nueva Tienda</button>
      : undefined,
  });

  return (
    <div className="p-4 max-w-6xl mx-auto">

      {/* Indicador + selector de la tienda activa: visible en todas las pestañas para
          saber siempre sobre qué tienda se está trabajando y poder cambiarla rápido
          (recargando sus datos frescos). */}
      {['superadmin', 'admin'].includes(user?.rol || '') && tiendas.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 bg-iados-surface/60 border border-slate-700 rounded-xl px-4 py-2.5">
          <div className="w-9 h-9 rounded-lg bg-iados-primary/20 border border-iados-primary/40 flex items-center justify-center shrink-0">
            <Store size={18} className="text-iados-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 leading-none mb-0.5">Configurando tienda</p>
            <p className="font-bold text-sm truncate">{selected?.nombre || 'Ninguna seleccionada'}</p>
            {selected && (
              <div className="flex items-center flex-wrap gap-1.5 mt-1">
                <span className="text-xs text-slate-500 truncate">{selected.direccion || 'Sin direccion'}</span>
                {selected.config_pos?.modo_servicio === 'mesa' ? (
                  <span className="text-xs px-1.5 py-0.5 bg-blue-900/50 text-blue-300 rounded">Mesa</span>
                ) : (
                  <span className="text-xs px-1.5 py-0.5 bg-green-900/50 text-green-300 rounded">Autoservicio</span>
                )}
                {selected.id === user?.tienda_id && (
                  <span className="text-xs px-1.5 py-0.5 bg-amber-900/50 text-amber-300 rounded">Mi tienda</span>
                )}
                <span className="text-[10px] text-slate-600">ID {selected.id} · Tenant {selected.tenant_id} · Empresa {selected.empresa_id}</span>
              </div>
            )}
          </div>
          <select
            value={selected?.id ?? ''}
            onChange={(e) => { if (e.target.value) { selectTiendaFresh(Number(e.target.value)); setEditingNew(false); setShowForm(false); } }}
            className="ml-auto bg-iados-card border border-slate-600 rounded-lg px-3 py-2 text-sm max-w-[60%]"
          >
            <option value="" disabled>Elegir tienda…</option>
            {tiendas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-700 mb-4">
        {[
          { id: 'tienda',    label: 'Tienda' },
          { id: 'tickets',   label: 'Tickets' },
          ...(['superadmin', 'admin'].includes(user?.rol || '') ? [{ id: 'modulos', label: 'Modulos' }] : []),
          ...(['superadmin', 'admin'].includes(user?.rol || '') ? [{ id: 'mantenimiento', label: 'Mantenimiento' }] : []),
          ...(user?.rol === 'superadmin' ? [{ id: 'licencias', label: 'Licencias' }] : []),
          ...(user?.rol === 'superadmin' ? [{ id: 'especial', label: '⚙️ Conf. Especial' }] : []),
        ].map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setConfigTab(id as any)}
            className={`px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
              configTab === id ? 'bg-iados-primary text-white' : 'text-slate-400 hover:text-white hover:bg-iados-card'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {configTab === 'tickets' && <TicketsConfig />}
      {configTab === 'mantenimiento' && <MantenimientoPage />}
      {configTab === 'licencias' && user?.rol === 'superadmin' && <LicenciasAdmin />}

      {configTab === 'modulos' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 mb-3"><Layers size={18} className="text-iados-accent" /> Perfil de Negocio</h2>
            <PerfilNegocioPage />
          </div>
          <hr className="border-slate-700" />
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 mb-3"><Layers size={18} className="text-iados-accent" /> Inventario Dual</h2>
            <InventarioDualPage />
          </div>
          <hr className="border-slate-700" />
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 mb-3"><Truck size={18} className="text-iados-accent" /> Logística de Entregas</h2>
            <LogisticaConfigSection />
          </div>
          <hr className="border-slate-700" />

          {/* ── Configuraciones Especiales ─────────────────────────── */}
          <div className="bg-iados-card rounded-2xl border border-slate-700 p-5">
            <h3 className="font-semibold text-base mb-1 flex items-center gap-2">
              <Settings size={16} className="text-iados-primary" />
              Configuraciones Especiales
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Aplican únicamente para esta empresa. No afectan a otras empresas del sistema.
            </p>

            {/* Toggle 1: Mostrar precios */}
            <div className="flex items-start justify-between py-3 border-b border-slate-700/60">
              <div className="flex-1 pr-4">
                <p className="text-sm font-medium">Mostrar precios en menú público</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cuando está desactivado, los precios no aparecen en el menú QR, e-commerce ni en el catálogo del POS. El cliente solo ve productos y cantidades.
                </p>
              </div>
              <button
                onClick={() => handleToggleCfgEspecial('mostrar_precios', !cfgEspecial.mostrar_precios)}
                disabled={savingCfgEsp}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                  cfgEspecial.mostrar_precios ? 'bg-iados-primary' : 'bg-slate-600'
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.mostrar_precios ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            {/* Toggle 2: Precio manual */}
            <div className="flex items-start justify-between py-3 border-b border-slate-700/60">
              <div className="flex-1 pr-4">
                <p className="text-sm font-medium">Permitir precio manual al cobrar</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Al cobrar un pedido, el cajero ingresa el precio por unidad de cada producto manualmente. El total se calcula automáticamente. Útil para precios variables por cliente.
                </p>
              </div>
              <button
                onClick={() => handleToggleCfgEspecial('precio_manual', !cfgEspecial.precio_manual)}
                disabled={savingCfgEsp}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                  cfgEspecial.precio_manual ? 'bg-iados-primary' : 'bg-slate-600'
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.precio_manual ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            {/* Toggle 3: Notificaciones de estado al cliente */}
            <div className="flex items-start justify-between py-3">
              <div className="flex-1 pr-4">
                <p className="text-sm font-medium">Notificaciones de estado al cliente</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cuando el cliente hace un pedido por menú QR, su pantalla muestra el progreso en tiempo real: "En preparación" → "¡Listo para recoger!". El cajero confirma y el cliente lo ve al instante.
                </p>
              </div>
              <button
                onClick={() => handleToggleCfgEspecial('notif_cliente_estados', !cfgEspecial.notif_cliente_estados)}
                disabled={savingCfgEsp}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                  cfgEspecial.notif_cliente_estados ? 'bg-iados-primary' : 'bg-slate-600'
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.notif_cliente_estados ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            {/* ── Campos del formulario de pedido ───────────────────────── */}
            <div className="mt-4 pt-4 border-t border-slate-700">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-medium">Campos del formulario de pedido</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configura qué datos se solicitan al cliente al hacer un pedido por menú QR o tienda en línea.
                  </p>
                </div>
                {savingCampos && <div className="w-4 h-4 border-2 border-iados-primary border-t-transparent rounded-full animate-spin" />}
              </div>

              <div className="rounded-xl border border-slate-700 overflow-hidden">
                <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-0 bg-slate-800/60 px-4 py-2">
                  <span className="text-xs text-slate-400 font-medium">Campo</span>
                  <span className="text-xs text-slate-400 text-center w-16">Activo</span>
                  <span className="text-xs text-slate-400 text-center w-20">Requerido</span>
                  <span className="text-xs text-slate-400 text-center w-16">QR Mesa</span>
                  <span className="text-xs text-slate-400 text-center w-20">E-commerce</span>
                </div>

                {(Object.keys(campos) as CampoKey[]).map((key, i) => {
                  const c = campos[key];
                  const bloqueado = key === 'nombre';
                  return (
                    <div key={key} className={`grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-0 px-4 py-3 ${i > 0 ? 'border-t border-slate-700/60' : ''} ${bloqueado ? 'bg-slate-800/30' : ''}`}>
                      <div className="min-w-0">
                        <p className="text-sm font-medium flex items-center gap-2">
                          {c.label}
                          {bloqueado && <span className="text-xs text-slate-500 bg-slate-700/50 px-1.5 py-0.5 rounded">siempre</span>}
                        </p>
                      </div>
                      <div className="flex justify-center w-16">
                        <button
                          disabled={bloqueado}
                          onClick={() => handleCampoChange(key, 'activo', !c.activo)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${bloqueado ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${c.activo ? 'bg-iados-primary' : 'bg-slate-600'}`}>
                          <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${c.activo ? 'translate-x-4' : 'translate-x-0.5'}`} />
                        </button>
                      </div>
                      <div className="flex justify-center w-20">
                        <button
                          disabled={bloqueado || !c.activo}
                          onClick={() => handleCampoChange(key, 'requerido', !c.requerido)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${(bloqueado || !c.activo) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'} ${c.requerido ? 'bg-yellow-500' : 'bg-slate-600'}`}>
                          <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${c.requerido ? 'translate-x-4' : 'translate-x-0.5'}`} />
                        </button>
                      </div>
                      <div className="flex justify-center w-16">
                        <button
                          disabled={bloqueado || !c.activo}
                          onClick={() => handleCampoChange(key, 'selforder', !c.selforder)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${(bloqueado || !c.activo) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'} ${c.selforder ? 'bg-blue-500' : 'bg-slate-600'}`}>
                          <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${c.selforder ? 'translate-x-4' : 'translate-x-0.5'}`} />
                        </button>
                      </div>
                      <div className="flex justify-center w-20">
                        <button
                          disabled={!c.activo}
                          onClick={() => handleCampoChange(key, 'ecommerce', !c.ecommerce)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${!c.activo ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'} ${c.ecommerce ? 'bg-green-500' : 'bg-slate-600'}`}>
                          <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${c.ecommerce ? 'translate-x-4' : 'translate-x-0.5'}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-4 mt-3 flex-wrap">
                <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="w-2.5 h-2.5 rounded-full bg-iados-primary inline-block" />Activo</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" />Requerido</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />Menú QR</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />E-commerce</span>
              </div>
            </div>

            {/* Toggle 4: Módulo de empleados y asistencia biométrica — solo superadmin */}
            {user?.rol === 'superadmin' && (
              <div className="flex items-start justify-between py-3 mt-2 pt-4 border-t border-slate-600">
                <div className="flex-1 pr-4">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-medium">Módulo de empleados y asistencia biométrica</p>
                    <span className="text-xs bg-purple-900/50 text-purple-300 px-2 py-0.5 rounded-full">Solo superadmin</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Registro de empleados, captura de huella con HID DigitalPersona y dashboard de puntualidad.
                  </p>
                </div>
                <button
                  onClick={() => handleToggleCfgEspecial('empleados_enabled', !cfgEspecial.empleados_enabled)}
                  disabled={savingCfgEsp}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${cfgEspecial.empleados_enabled ? 'bg-purple-600' : 'bg-slate-600'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.empleados_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            )}

            {/* Toggle 5: Inventario compartido entre tiendas de la empresa */}
            <div className="flex items-start justify-between py-3 mt-2 pt-4 border-t border-slate-600">
              <div className="flex-1 pr-4">
                <p className="text-sm font-medium">Inventario compartido entre tiendas</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Si una tienda de esta empresa no tiene stock de un producto, el POS ofrece apartarlo en otra tienda de la misma empresa: el cliente paga aquí y pasa a recogerlo allá.
                </p>
              </div>
              <button
                onClick={() => handleToggleCfgEspecial('inventario_compartido', !cfgEspecial.inventario_compartido)}
                disabled={savingCfgEsp}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${cfgEspecial.inventario_compartido ? 'bg-iados-primary' : 'bg-slate-600'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.inventario_compartido ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            {/* Toggle 5b: Transferencias directas de stock entre tiendas — requiere inventario compartido */}
            <div className={`flex items-start justify-between py-3 pl-4 border-l-2 ${cfgEspecial.inventario_compartido ? 'border-iados-primary/40' : 'border-slate-700'}`}>
              <div className="flex-1 pr-4">
                <p className={`text-sm font-medium ${!cfgEspecial.inventario_compartido ? 'text-slate-500' : ''}`}>Transferencias directas entre tiendas</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Permite enviar stock de un producto de una tienda a otra (con folio de seguimiento), sin pasar por una venta. {!cfgEspecial.inventario_compartido && 'Requiere activar primero el inventario compartido.'}
                </p>
              </div>
              <button
                onClick={() => handleToggleCfgEspecial('transferencias_activo', !cfgEspecial.transferencias_activo)}
                disabled={savingCfgEsp || !cfgEspecial.inventario_compartido}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none disabled:opacity-40 ${cfgEspecial.transferencias_activo ? 'bg-iados-primary' : 'bg-slate-600'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.transferencias_activo ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>

          {/* ── Multi-moneda ──────────────────────────────────────────────── */}
          <div className="bg-iados-card rounded-2xl border border-slate-700 p-5">
            <h3 className="font-semibold text-base mb-1 flex items-center gap-2">
              <DollarSign size={16} className="text-iados-primary" />
              Moneda
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Los precios se siguen guardando y cobrando en pesos (MXN). Al activar una segunda moneda, el sistema solo la usa como referencia/conversión en catálogo, POS y tickets.
            </p>

            <div className="flex items-start justify-between py-3 border-b border-slate-700/60">
              <div className="flex-1 pr-4">
                <p className="text-sm font-medium">Activar segunda moneda (dólar americano)</p>
                <p className="text-xs text-slate-400 mt-0.5">Muestra el equivalente en USD junto al precio en pesos, según cómo lo configures abajo.</p>
              </div>
              <button
                onClick={() => handleUpdateMoneda({ activa: !cfgEspecial.moneda.activa })}
                disabled={savingMoneda}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${cfgEspecial.moneda.activa ? 'bg-iados-primary' : 'bg-slate-600'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${cfgEspecial.moneda.activa ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            {cfgEspecial.moneda.activa && (
              <div className="pt-4 space-y-4">
                <div>
                  <p className="text-sm font-medium mb-2">¿Cómo se obtiene el tipo de cambio?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleUpdateMoneda({ modo_tipo_cambio: 'manual' })}
                      disabled={savingMoneda}
                      className={`flex-1 rounded-xl border px-4 py-2.5 text-sm text-left transition-colors ${cfgEspecial.moneda.modo_tipo_cambio === 'manual' ? 'border-iados-primary bg-iados-primary/10' : 'border-slate-700 hover:border-slate-500'}`}
                    >
                      <span className="font-medium">Manual</span>
                      <p className="text-xs text-slate-400 mt-0.5">Tú capturas el valor del dólar.</p>
                    </button>
                    <button
                      onClick={() => handleUpdateMoneda({ modo_tipo_cambio: 'automatico' })}
                      disabled={savingMoneda}
                      className={`flex-1 rounded-xl border px-4 py-2.5 text-sm text-left transition-colors ${cfgEspecial.moneda.modo_tipo_cambio === 'automatico' ? 'border-iados-primary bg-iados-primary/10' : 'border-slate-700 hover:border-slate-500'}`}
                    >
                      <span className="font-medium">Automático</span>
                      <p className="text-xs text-slate-400 mt-0.5">Se actualiza 1 vez al día con el tipo de cambio FIX oficial del Banco de México.</p>
                    </button>
                  </div>
                </div>

                {cfgEspecial.moneda.modo_tipo_cambio === 'manual' ? (
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Pesos por 1 USD</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={cfgEspecial.moneda.tipo_cambio_manual || ''}
                      onChange={(e) => setCfgEspecial((prev) => ({ ...prev, moneda: { ...prev.moneda, tipo_cambio_manual: parseFloat(e.target.value) || 0 } }))}
                      onBlur={() => handleUpdateMoneda({ tipo_cambio_manual: cfgEspecial.moneda.tipo_cambio_manual })}
                      className="w-full max-w-[180px] bg-iados-surface border border-slate-600 rounded-lg px-3 py-2 text-sm"
                      placeholder="18.50"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm">
                    <RefreshCw size={14} className="text-slate-400" />
                    <span>
                      Tipo de cambio actual: <strong>${cfgEspecial.moneda.tipo_cambio_actual?.toFixed(2) || '—'}</strong>
                      {cfgEspecial.moneda.tipo_cambio_actualizado_at && (
                        <span className="text-slate-400"> · actualizado {new Date(cfgEspecial.moneda.tipo_cambio_actualizado_at).toLocaleString('es-MX')}</span>
                      )}
                    </span>
                  </div>
                )}

                <div>
                  <p className="text-sm font-medium mb-2">¿Qué importes se muestran?</p>
                  <select
                    value={cfgEspecial.moneda.modo_visualizacion}
                    onChange={(e) => handleUpdateMoneda({ modo_visualizacion: e.target.value as any })}
                    disabled={savingMoneda}
                    className="w-full max-w-xs bg-iados-surface border border-slate-600 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="ambas">Ambas monedas (MXN y USD)</option>
                    <option value="solo_base">Solo pesos (MXN)</option>
                    <option value="solo_secundaria">Solo dólares (USD)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* ── Generacion de imagenes de producto con IA ──────────────────── */}
          <div className="bg-iados-card rounded-2xl border border-slate-700 p-5">
            <h3 className="font-semibold text-base mb-1 flex items-center gap-2">
              <Sparkles size={16} className="text-iados-primary" />
              Generación de imágenes de producto con IA
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Botón "Generar con IA" en Productos: crea una foto de catálogo (fondo blanco) a partir del nombre/descripción.
              Por defecto usa un servicio gratuito (Pollinations, sin necesidad de configurar nada). Si capturas tu propia
              API key de OpenAI aquí, se usa esa en su lugar para mejor calidad — tiene costo por imagen y la key nunca se
              envía al navegador, la llamada la hace el servidor.
            </p>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <button
                type="button"
                onClick={() => setIaImgForm({ ...iaImgForm, provider: 'pollinations' })}
                className={`p-3 rounded-xl border-2 text-left transition-all ${iaImgForm.provider === 'pollinations' ? 'border-green-500 bg-green-900/20' : 'border-slate-700 bg-iados-card'}`}
              >
                <p className="font-bold text-sm">Gratis (Pollinations)</p>
                <p className="text-xs text-slate-400 mt-1">Sin costo, sin API key. Calidad variable, servicio comunitario.</p>
              </button>
              <button
                type="button"
                onClick={() => setIaImgForm({ ...iaImgForm, provider: 'openai' })}
                className={`p-3 rounded-xl border-2 text-left transition-all ${iaImgForm.provider === 'openai' ? 'border-blue-500 bg-blue-900/20' : 'border-slate-700 bg-iados-card'}`}
              >
                <p className="font-bold text-sm">OpenAI (de paga)</p>
                <p className="text-xs text-slate-400 mt-1">Mejor calidad y consistencia. Cobra por imagen generada (tu cuenta).</p>
              </button>
            </div>

            {iaImgForm.provider === 'openai' && (
              <div>
                <label className="text-xs text-slate-400 mb-1 block">API Key de OpenAI</label>
                <div className="flex gap-2">
                  <input
                    type={showIaImgKey ? 'text' : 'password'}
                    value={iaImgForm.openai_api_key}
                    onChange={(e) => setIaImgForm({ ...iaImgForm, openai_api_key: e.target.value })}
                    placeholder="sk-..."
                    className="input-touch flex-1 font-mono text-sm"
                  />
                  <button type="button" onClick={() => setShowIaImgKey(!showIaImgKey)} className="btn-secondary text-sm shrink-0">
                    {showIaImgKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Se obtiene en platform.openai.com → API Keys. Se guarda enmascarada; para reemplazarla, escribe una nueva.
                </p>
              </div>
            )}

            <button onClick={handleSaveIaImgConfig} disabled={savingIaImg} className="btn-primary text-sm mt-3">
              {savingIaImg ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      )}

      {/* ── TAB CONF. ESPECIAL (solo superadmin) ──────────────────────── */}
      {configTab === 'especial' && (
        <div className="space-y-4">
          {/* Selector cascada Tenant → Empresa → Tienda */}
          <div className="card space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Building2 size={16} className="text-iados-accent" /> Aplicar configuración a
            </h3>
            {especLoadingSelector ? (
              <div className="text-slate-400 text-sm flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Cargando...</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Tenant */}
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Tenant</label>
                  <select
                    value={especSelTenantId ?? ''}
                    onChange={(e) => {
                      const tid = e.target.value ? Number(e.target.value) : null;
                      setEspecSelTenantId(tid);
                      setEspecSelEmpresaId(null);
                      setSelected(null);
                    }}
                    className="input-touch text-sm"
                  >
                    <option value="">— Selecciona tenant —</option>
                    {especTenants.map((t) => (
                      <option key={t.id} value={t.id}>{t.nombre}</option>
                    ))}
                  </select>
                </div>
                {/* Empresa */}
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Empresa</label>
                  <select
                    value={especSelEmpresaId ?? ''}
                    disabled={!especSelTenantId}
                    onChange={(e) => {
                      const eid = e.target.value ? Number(e.target.value) : null;
                      setEspecSelEmpresaId(eid);
                      setSelected(null);
                    }}
                    className="input-touch text-sm disabled:opacity-50"
                  >
                    <option value="">— Selecciona empresa —</option>
                    {especEmpresas
                      .filter((e) => e.tenant_id === especSelTenantId)
                      .map((e) => (
                        <option key={e.id} value={e.id}>{e.nombre}</option>
                      ))}
                  </select>
                </div>
                {/* Tienda */}
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Tienda</label>
                  <select
                    value={selected?.id ?? ''}
                    disabled={!especSelEmpresaId}
                    onChange={(e) => {
                      if (!e.target.value) { setSelected(null); return; }
                      const empresa = especEmpresas.find((emp) => emp.id === especSelEmpresaId);
                      const tienda = (empresa?.tiendas || []).find((t: any) => t.id === Number(e.target.value));
                      if (tienda) {
                        // tiendas del relation pueden no tener config_pos completo → recargar via API
                        tiendasApi.get(tienda.id).then(({ data }) => selectTienda(data)).catch(() => {});
                      }
                    }}
                    className="input-touch text-sm disabled:opacity-50"
                  >
                    <option value="">— Selecciona tienda —</option>
                    {(especEmpresas.find((e) => e.id === especSelEmpresaId)?.tiendas || []).map((t: any) => (
                      <option key={t.id} value={t.id}>{t.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Asistente del negocio: se enciende por empresa (todas sus tiendas) o solo para una tienda */}
          {especSelEmpresaId && (
            <TarjetaAsistenteIa
              empresaId={especSelEmpresaId}
              empresaNombre={especEmpresas.find((e) => e.id === especSelEmpresaId)?.nombre}
              tiendaId={selected && Number(selected.empresa_id) === especSelEmpresaId ? selected.id : null}
              tiendaNombre={selected?.nombre}
            />
          )}

          {/* Funciones opcionales de la empresa y plantilla por giro */}
          {especSelEmpresaId && (
            <FuncionesEmpresa
              empresaId={especSelEmpresaId}
              empresaNombre={especEmpresas.find((e) => e.id === especSelEmpresaId)?.nombre}
              tiendaId={selected && Number(selected.empresa_id) === especSelEmpresaId ? selected.id : null}
              tiendaNombre={selected?.nombre}
            />
          )}

          {!selected ? (
            <div className="card text-center text-slate-500 py-6 text-sm">Selecciona Tenant → Empresa → Tienda para configurar</div>
          ) : (
            <>
              <div className="bg-amber-900/20 border border-amber-700/50 rounded-xl px-4 py-2 text-xs text-amber-300 flex items-center gap-2">
                <AlertTriangle size={14} /> Configurando: <span className="font-bold">{selected.nombre}</span> — solo visible para superadmin
              </div>

              {/* ── Sección Caja ── */}
              <div className="card space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2"><DollarSign size={16} className="text-green-400" /> Caja Automática (CDMX)</h3>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={form.caja_auto_enabled}
                    onChange={(e) => setForm({ ...form, caja_auto_enabled: e.target.checked })}
                    className="w-5 h-5 accent-iados-primary" />
                  <div>
                    <span className="text-sm font-medium">Caja automática por día natural</span>
                    <p className="text-xs text-slate-500">Se abre sola a las 00:00 y se cierra a las 23:59 hora CDMX, sin fondo de apertura</p>
                  </div>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={form.caja_ocultar_ui}
                    onChange={(e) => setForm({ ...form, caja_ocultar_ui: e.target.checked })}
                    className="w-5 h-5 accent-iados-primary" />
                  <div>
                    <span className="text-sm font-medium">Ocultar sección Caja del menú</span>
                    <p className="text-xs text-slate-500">Los cajeros/meseros no ven la opción Caja en el sidebar</p>
                  </div>
                </label>
              </div>

              {/* ── Sección Control de Repartidores (por tienda, solo superadmin) ── */}
              <div className="card space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2"><Bike size={16} className="text-amber-400" /> Control de Repartidores</h3>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={form.repartidores_control_enabled}
                    onChange={(e) => setForm({ ...form, repartidores_control_enabled: e.target.checked })}
                    className="w-5 h-5 accent-iados-primary" />
                  <div>
                    <span className="text-sm font-medium">Activar control y liquidación de repartidores en esta tienda</span>
                    <p className="text-xs text-slate-500">
                      Después de cobrar, la caja pregunta qué repartidor lleva el pedido (se escanea el QR de su gafete).
                      Aparece la opción «Repartidores» en el menú: cuánto debe cada uno, liquidaciones e historial.
                      El cobro no cambia y las demás tiendas no ven nada.
                    </p>
                  </div>
                </label>
                {form.repartidores_control_enabled && (
                  <div className="pl-8 space-y-2">
                    <span className="text-xs text-slate-400 block">¿En qué ventas preguntar por el repartidor?</span>
                    {([
                      ['todas', 'En todas las ventas', 'Si el pedido no sale a domicilio, el cajero oprime Esc o «Sin repartidor».'],
                      ['para_llevar', 'Solo en ventas «Para llevar»', 'Las ventas «En sitio» se cobran como siempre, sin preguntar.'],
                    ] as const).map(([valor, titulo, desc]) => (
                      <label key={valor} className="flex items-start gap-3 cursor-pointer">
                        <input type="radio" name="repartidores_preguntar" value={valor}
                          checked={form.repartidores_preguntar === valor}
                          onChange={() => setForm({ ...form, repartidores_preguntar: valor })}
                          className="w-4 h-4 mt-0.5 accent-iados-primary" />
                        <div>
                          <span className="text-sm">{titulo}</span>
                          <p className="text-xs text-slate-500">{desc}</p>
                        </div>
                      </label>
                    ))}
                    <span className="text-xs text-slate-400 block pt-2">¿Cómo se asigna el pedido al repartidor?</span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {([
                        ['al_cobrar', 'Al cobrar', 'La caja pregunta quién lo lleva.'],
                        ['despacho', 'En despacho', 'Se cobra sin preguntar; luego se escanea el gafete y los tickets.'],
                        ['ambos', 'Ambos', 'Se puede elegir al cobrar o despachar después.'],
                      ] as const).map(([valor, titulo, desc]) => (
                        <button key={valor} type="button"
                          onClick={() => setForm({ ...form, repartidores_modo_asignacion: valor, ...(valor !== 'al_cobrar' ? { repartidores_codigo_ticket: true } : {}) })}
                          className={`text-left p-2.5 rounded-xl border-2 ${form.repartidores_modo_asignacion === valor ? 'border-iados-primary bg-iados-primary/10' : 'border-iados-border/60'}`}>
                          <span className="block text-sm font-semibold text-iados-text">{titulo}</span>
                          <span className="block text-xs text-iados-sub">{desc}</span>
                        </button>
                      ))}
                    </div>
                    <Interruptor activo={form.repartidores_codigo_ticket} onCambio={(v) => setForm({ ...form, repartidores_codigo_ticket: v })}
                      deshabilitado={form.repartidores_modo_asignacion !== 'al_cobrar'}
                      etiqueta="Código de barras en el ticket"
                      descripcion={form.repartidores_modo_asignacion !== 'al_cobrar' ? 'Necesario para despachar: el ticket se escanea.' : 'Permite escanear el ticket para asignarlo o buscarlo.'} />
                    <Interruptor activo={form.repartidores_hoja_ruta} onCambio={(v) => setForm({ ...form, repartidores_hoja_ruta: v })}
                      etiqueta="Imprimir hoja de ruta" descripcion="Al terminar el despacho se imprime la lista de pedidos con dirección, teléfono y cuánto cobrar." />
                    <Interruptor activo={form.repartidores_conteo_billetes} onCambio={(v) => setForm({ ...form, repartidores_conteo_billetes: v })}
                      etiqueta="Liquidar contando billetes" descripcion="Al liquidar se cuenta el efectivo por denominación y se ve al instante si falta o sobra." />
                  </div>
                )}
              </div>

              {/* ── Sección Dashboard ── */}
              <div className="card space-y-4">
                <h3 className="font-bold text-sm flex items-center gap-2"><TrendingUp size={16} className="text-blue-400" /> Dashboard — Tabs visibles</h3>
                <p className="text-xs text-slate-500">Selecciona qué pestañas aparecen en el Dashboard para esta tienda.</p>

                {/* Grid de tabs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: 'dashboard_ventas_enabled',        label: 'Ventas',          desc: 'KPIs generales, tendencia y métodos de pago', defaultOn: true },
                    { key: 'dashboard_selforder_enabled',     label: 'Self Order',      desc: 'Pedidos QR, encuestas y métricas de autoservicio', defaultOn: true },
                    { key: 'dashboard_categorias_enabled',    label: 'Por Categoría',   desc: 'Ventas agrupadas por categoría de producto', defaultOn: false },
                    { key: 'dashboard_unidad_enabled',        label: 'Por Presentación',desc: 'Agrupa por campo Unidad del producto (pza, 1L, Grande…)', defaultOn: false },
                    { key: 'dashboard_top_productos_enabled', label: 'Top Productos',   desc: 'Ranking de productos con filtro por categoría', defaultOn: false },
                  ].map(({ key, label, desc }) => {
                    const checked = (form as any)[key] as boolean;
                    return (
                      <label key={key} className={`flex items-start gap-3 cursor-pointer p-3 rounded-xl border transition-colors ${checked ? 'border-iados-primary/60 bg-iados-primary/10' : 'border-slate-700 hover:border-slate-600'}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                          className="mt-0.5 w-4 h-4 accent-iados-primary shrink-0"
                        />
                        <div>
                          <span className="text-sm font-medium block">{label}</span>
                          <p className="text-xs text-slate-500">{desc}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Esto NO es un tab: es un bloque que aparece dentro del propio
                    tab de Ventas, debajo de los KPI. Por eso va fuera del grid
                    de arriba y colgado de `dashboard_ventas_enabled`. */}
                {form.dashboard_ventas_enabled && (
                  <label className={`flex items-start gap-3 cursor-pointer p-3 rounded-xl border transition-colors ${form.dashboard_platillos_enabled ? 'border-iados-primary/60 bg-iados-primary/10' : 'border-slate-700 hover:border-slate-600'}`}>
                    <input type="checkbox" checked={form.dashboard_platillos_enabled || false}
                      onChange={(e) => setForm({ ...form, dashboard_platillos_enabled: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-iados-primary shrink-0" />
                    <div>
                      <span className="text-sm font-medium block">Gráfica de platillos vendidos (dentro de Ventas)</span>
                      <p className="text-xs text-slate-500">Cuántas piezas se vendieron de cada platillo, junto a los KPI. Muestra el top {form.dashboard_top_n || 10} y al hacer clic abre el listado completo.</p>
                    </div>
                  </label>
                )}

                {/* Sub-opción drill-down (sólo si categorias está activo) */}
                {form.dashboard_categorias_enabled && (
                  <label className="flex items-center gap-3 cursor-pointer pl-4 border-l-2 border-iados-primary/40">
                    <input type="checkbox" checked={form.dashboard_drill_down_enabled || false}
                      onChange={(e) => setForm({ ...form, dashboard_drill_down_enabled: e.target.checked })}
                      className="w-4 h-4 accent-iados-primary" />
                    <div>
                      <span className="text-sm font-medium">Drill-down categoría → productos</span>
                      <p className="text-xs text-slate-500">Al expandir una categoría se ven los productos vendidos dentro de ella</p>
                    </div>
                  </label>
                )}

                {/* Opciones de tabla */}
                <div className="border-t border-slate-700 pt-3 space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="text-sm font-medium text-slate-300 flex-1">Número de ítems en tablas/gráficas</label>
                    <select
                      value={form.dashboard_top_n || 10}
                      onChange={(e) => setForm({ ...form, dashboard_top_n: Number(e.target.value) })}
                      className="input-touch text-sm w-24"
                    >
                      {[5, 10, 15, 20, 30, 50].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={form.dashboard_mostrar_margen || false}
                      onChange={(e) => setForm({ ...form, dashboard_mostrar_margen: e.target.checked })}
                      className="w-4 h-4 accent-iados-primary" />
                    <div>
                      <span className="text-sm font-medium">Mostrar precio promedio</span>
                      <p className="text-xs text-slate-500">Columna adicional en tablas de productos/presentación</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* ── Sección Mesas ── */}
              <div className="card space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2"><Monitor size={16} className="text-purple-400" /> Modo Mesa</h3>
                <div className="flex items-start justify-between py-1">
                  <div className="flex-1 pr-4">
                    <span className="text-sm font-medium">Mostrar "Mesas" en el menú lateral</span>
                    <p className="text-xs text-slate-500 mt-0.5">Aparece en el menú solo cuando la tienda tiene mesas dadas de alta. Apágalo para ocultarlo aunque tenga mesas.{' '}
                      <a href="/admin/mesas" className="text-iados-primary hover:underline">Administrar mesas</a></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mesas_menu_enabled: !form.mesas_menu_enabled })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                      form.mesas_menu_enabled ? 'bg-iados-primary' : 'bg-slate-600'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.mesas_menu_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={form.mesa_numero_oculto}
                    onChange={(e) => setForm({ ...form, mesa_numero_oculto: e.target.checked })}
                    className="w-5 h-5 accent-iados-primary" />
                  <div>
                    <span className="text-sm font-medium">Ocultar campo de número de mesa</span>
                    <p className="text-xs text-slate-500">En modo mesa el cajero no escribe el número — ideal si las mesas se asignan por QR</p>
                  </div>
                </label>
              </div>

              {/* ── Sección Sidebar por rol ── */}
              <div className="card space-y-4">
                <h3 className="font-bold text-sm flex items-center gap-2"><Eye size={16} className="text-amber-400" /> Menú lateral por rol</h3>
                <p className="text-xs text-slate-500">Marca qué opciones puede ver cada rol. Si dejas todo sin marcar, el rol ve su configuración por defecto.</p>
                {[
                  { rol: 'cajero',  label: 'Cajero',  color: 'text-blue-400' },
                  { rol: 'mesero',  label: 'Mesero',  color: 'text-green-400' },
                  { rol: 'manager', label: 'Manager', color: 'text-purple-400' },
                  { rol: 'admin',   label: 'Admin',   color: 'text-amber-400' },
                ].map(({ rol, label, color }) => {
                  const todosItems = [
                    { to: '/pos',                 label: 'POS' },
                    { to: '/dashboard',           label: 'Dashboard' },
                    { to: '/pedidos',             label: 'Pedidos' },
                    { to: '/caja',                label: 'Caja' },
                    { to: '/reportes',            label: 'Reportes' },
                    { to: '/inventario',          label: 'Inventario' },
                    { to: '/catalogos',           label: 'Catálogos' },
                    { to: '/admin/mesas',         label: 'Mesas' },
                    { to: '/admin/usuarios',      label: 'Usuarios' },
                    { to: '/admin/configuracion', label: 'Configuración' },
                    { to: '/admin/mantenimiento', label: 'Mantenimiento' },
                  ];
                  const permisos: string[] = form.sidebar_permisos[rol] || [];
                  const allChecked = permisos.length === 0;
                  return (
                    <div key={rol} className="border border-slate-700 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`font-medium text-sm ${color}`}>{label}</span>
                        <button
                          className="text-xs text-slate-400 hover:text-white"
                          onClick={() => setForm({ ...form, sidebar_permisos: { ...form.sidebar_permisos, [rol]: [] } })}
                        >
                          Reset (default)
                        </button>
                      </div>
                      {allChecked && <p className="text-xs text-slate-500 italic">Usando configuración por defecto del sistema</p>}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {todosItems.map(({ to, label: itemLabel }) => {
                          const checked = permisos.includes(to);
                          return (
                            <label key={to} className="flex items-center gap-2 cursor-pointer text-xs">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const newPermisos = e.target.checked
                                    ? [...permisos, to]
                                    : permisos.filter((p) => p !== to);
                                  setForm({ ...form, sidebar_permisos: { ...form.sidebar_permisos, [rol]: newPermisos } });
                                }}
                                className="accent-iados-primary"
                              />
                              {itemLabel}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ── Sección WhatsApp eventos ── */}
              <div className="card space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2"><Smartphone size={16} className="text-green-400" /> Notificaciones WhatsApp</h3>
                <p className="text-xs text-slate-500">Configura qué eventos disparan una notificación (requiere Fonnte habilitado en POS)</p>
                {[
                  { key: 'stock_bajo',      label: 'Stock bajo al hacer venta',     desc: 'Cuando un producto cae bajo el mínimo' },
                  { key: 'resumen_diario',  label: 'Resumen diario de ventas',       desc: 'Resumen a las 23:00 con total del día' },
                  { key: 'nueva_venta',     label: 'Cada nueva venta',               desc: 'Un mensaje por cada venta registrada' },
                ].map(({ key, label, desc }) => (
                  <label key={key} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.whatsapp_eventos[key] ?? false}
                      onChange={(e) => setForm({ ...form, whatsapp_eventos: { ...form.whatsapp_eventos, [key]: e.target.checked } })}
                      className="w-5 h-5 accent-iados-primary"
                    />
                    <div>
                      <span className="text-sm font-medium">{label}</span>
                      <p className="text-xs text-slate-500">{desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              {/* ── Sección Tabs de Reportes ── */}
              <div className="card space-y-3">
                <h3 className="font-bold text-sm flex items-center gap-2"><TrendingUp size={16} className="text-blue-400" /> Tabs de Reportes</h3>
                <p className="text-xs text-slate-500">Activa o desactiva cada pestaña y ajusta el orden en que aparecen. Aplica solo a esta tienda.</p>
                <div className="space-y-2">
                  {form.reportes_tabs_config.map((tab, idx) => (
                    <div key={tab.key} className="flex items-center gap-3 bg-iados-surface rounded-xl px-3 py-2 border border-slate-700">
                      <input
                        type="checkbox"
                        checked={tab.enabled}
                        onChange={(e) => {
                          const updated = form.reportes_tabs_config.map((t, i) =>
                            i === idx ? { ...t, enabled: e.target.checked } : t
                          );
                          setForm({ ...form, reportes_tabs_config: updated });
                        }}
                        className="w-5 h-5 accent-iados-primary shrink-0"
                      />
                      <span className={`text-sm flex-1 ${tab.enabled ? '' : 'text-slate-500 line-through'}`}>{tab.label}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const updated = [...form.reportes_tabs_config];
                            [updated[idx - 1], updated[idx]] = [updated[idx], updated[idx - 1]];
                            setForm({ ...form, reportes_tabs_config: updated });
                          }}
                          className="p-1 rounded hover:bg-iados-card disabled:opacity-20 text-slate-400 hover:text-white"
                        ><ChevronUp size={16} /></button>
                        <button
                          type="button"
                          disabled={idx === form.reportes_tabs_config.length - 1}
                          onClick={() => {
                            const updated = [...form.reportes_tabs_config];
                            [updated[idx + 1], updated[idx]] = [updated[idx], updated[idx + 1]];
                            setForm({ ...form, reportes_tabs_config: updated });
                          }}
                          className="p-1 rounded hover:bg-iados-card disabled:opacity-20 text-slate-400 hover:text-white"
                        ><ChevronDown size={16} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Botón guardar */}
              <button onClick={handleSave} disabled={loading} className="btn-success w-full text-base">
                {loading ? <Loader2 size={18} className="animate-spin mx-auto" /> : <><Save size={18} className="mr-2" />Guardar Configuración Especial</>}
              </button>
            </>
          )}
        </div>
      )}

      {configTab === 'tienda' && <div>
        {/* Panel de config a ancho completo. La tienda se elige en el selector superior;
            crear/editar/eliminar tiendas se administra en el módulo Tenants. */}
        <div className="space-y-2">
          {/* Logo empresa - siempre visible */}
          <div className="card">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-sm flex items-center gap-2"><Building2 size={16} className="text-iados-accent" /> Logo de Empresa</h3>
            </div>
            <div className="flex items-center gap-4">
              {empresaLogo ? (
                <img src={resolveUploadUrl(empresaLogo)} alt="Logo" className="w-16 h-16 rounded-xl object-cover border border-slate-700" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-iados-card flex items-center justify-center text-slate-500 border border-slate-700">
                  <Building2 size={24} />
                </div>
              )}
              <div>
                <p className="text-xs text-slate-400 mb-2">Aparece en el menu lateral, POS y tickets</p>
                <button onClick={() => logoRef.current?.click()} disabled={uploadingLogo} className="btn-secondary text-xs flex items-center gap-1">
                  <Upload size={14} /> {uploadingLogo ? 'Subiendo...' : 'Subir Logo'}
                </button>
                <input ref={logoRef} type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.heif" className="hidden" onChange={handleLogoUpload} />
              </div>
            </div>
          </div>

          {/* Preset de tipo de negocio — sugerencia de configuracion inicial, solo para ESTA tienda */}
          <div className="card space-y-3 border-2 border-iados-primary/30">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-2"><Sparkles size={16} className="text-iados-primary" /> Tipo de negocio</h3>
              <p className="text-xs text-slate-500 mt-1">
                Elige el que más se parezca a esta tienda para aplicar una configuración sugerida (menú lateral, modo de venta, escáner, devoluciones...).
                Solo afecta <strong>esta tienda</strong> — no cambia nada en la empresa ni en otras tiendas. Después de aplicar puedes seguir ajustando cualquier opción manualmente.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BUSINESS_PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => applyBusinessPreset(p)}
                  className={`p-3 rounded-xl border-2 text-left transition-colors ${appliedPreset === p.label ? 'border-iados-primary bg-iados-primary/10' : 'border-slate-700 hover:border-iados-primary/60'}`}
                >
                  <p className="text-lg mb-1">{p.emoji}</p>
                  <p className="font-bold text-xs">{p.label}</p>
                  <p className="text-[10px] text-slate-500">{p.desc}</p>
                </button>
              ))}
            </div>
            {appliedPreset && (
              <p className="text-xs text-green-400 flex items-center gap-1"><Check size={12} /> Preset "{appliedPreset}" aplicado abajo — revisa las secciones y presiona Guardar Configuración al final para confirmar.</p>
            )}
          </div>

          {/* Apariencia - Temas y Paletas (por empresa) */}
          <SectionHeader id="apariencia" icon={Palette} title="Apariencia" />
          {expandedSection === 'apariencia' && (
            <div className="card space-y-5">
              <p className="text-xs" style={{ color: 'rgb(var(--c-text-sub))' }}>
                Aplica a todos los usuarios de la empresa <strong>{user?.empresa_nombre}</strong> (Empresa ID: {user?.empresa_id}, Tenant: {user?.tenant_id})
              </p>
              {/* Temas */}
              <div>
                <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                  <LayoutGrid size={16} /> Plantilla / Tema
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {THEMES.map((t) => (
                    <button
                      key={t.key}
                      onClick={() => handleAparienciaChange(t.key, palette)}
                      className={`relative p-3 rounded-xl border-2 transition-all text-left ${
                        theme === t.key
                          ? 'border-iados-secondary bg-iados-secondary/10 ring-1 ring-iados-secondary/50'
                          : 'border-iados-card/60 hover:border-iados-card'
                      }`}
                    >
                      {/* Mini preview */}
                      <div
                        className="w-full h-16 mb-2 flex flex-col items-center justify-center gap-1"
                        style={{ backgroundColor: 'rgb(var(--c-card) / 0.6)', ...t.previewStyle }}
                      >
                        <div className="w-10 h-2 rounded-sm" style={{ backgroundColor: 'rgb(var(--c-primary))' }} />
                        <div className="flex gap-1">
                          <div className="w-6 h-1.5 rounded-sm" style={{ backgroundColor: 'rgb(var(--c-accent))' }} />
                          <div className="w-6 h-1.5 rounded-sm" style={{ backgroundColor: 'rgb(var(--c-secondary))', opacity: 0.5 }} />
                        </div>
                        <div className="w-12 h-1 rounded-sm" style={{ backgroundColor: 'rgb(var(--c-text-sub))', opacity: 0.3 }} />
                      </div>
                      <p className="font-bold text-xs">{t.name}</p>
                      <p className="text-[10px]" style={{ color: 'rgb(var(--c-text-sub))' }}>{t.desc}</p>
                      {theme === t.key && (
                        <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-iados-secondary flex items-center justify-center">
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paletas */}
              <div className="border-t border-iados-card pt-4">
                <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                  <Palette size={16} /> Paleta de Colores
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {PALETTES.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => handleAparienciaChange(theme, p.key)}
                      className={`relative p-3 rounded-xl border-2 transition-all text-left ${
                        palette === p.key
                          ? 'border-iados-secondary bg-iados-secondary/10 ring-1 ring-iados-secondary/50'
                          : 'border-iados-card/60 hover:border-iados-card'
                      }`}
                    >
                      {/* Color swatches */}
                      <div className="flex gap-1.5 mb-2">
                        {p.colors.map((c, i) => (
                          <div key={i} className="flex-1 h-8 rounded-lg first:rounded-l-xl last:rounded-r-xl" style={{ backgroundColor: c }} />
                        ))}
                      </div>
                      {/* Mini dark bg preview */}
                      <div className="w-full h-6 rounded-lg mb-2 flex items-center gap-1 px-2" style={{ backgroundColor: '#0f172a' }}>
                        <div className="w-4 h-2 rounded" style={{ backgroundColor: p.colors[0] }} />
                        <div className="flex-1 h-1 rounded-full" style={{ backgroundColor: p.colors[1], opacity: 0.5 }} />
                        <div className="w-3 h-2 rounded" style={{ backgroundColor: p.colors[2] }} />
                      </div>
                      <p className="font-bold text-xs">{p.name}</p>
                      {palette === p.key && (
                        <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center" style={{ backgroundColor: p.colors[1] }}>
                          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Modo claro/oscuro de ESTA tienda: se guarda al tocarlo */}
          {selected && (
            <div className="card flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <h3 className="font-bold text-sm text-iados-text">Pantalla clara u oscura</h3>
                <p className="text-xs text-iados-sub">Solo para «{selected.nombre}». Oscura cansa menos la vista; clara se lee mejor con mucha luz.</p>
              </div>
              <div className="flex gap-2" role="radiogroup" aria-label="Modo de pantalla">
                {([['oscuro', 'Oscura'], ['claro', 'Clara']] as const).map(([valor, texto]) => {
                  const activo = (selected.config_pos?.modo_visual === 'claro' ? 'claro' : 'oscuro') === valor;
                  return (
                    <button key={valor} type="button" role="radio" aria-checked={activo}
                      onClick={async () => {
                        if (activo) return;
                        try {
                          await tiendasApi.update(selected.id, { config_pos: { modo_visual: valor } });
                          setSelected({ ...selected, config_pos: { ...(selected.config_pos || {}), modo_visual: valor } });
                          if (Number(selected.id) === Number(user?.tienda_id)) {
                            useThemeStore.getState().setModoTienda(valor);
                            try { localStorage.setItem(`pos_modo_visual_${selected.id}`, valor); } catch { /* sin almacenamiento */ }
                          }
                          toast.success(valor === 'claro' ? 'Pantalla clara' : 'Pantalla oscura');
                        } catch { toast.error('No se pudo guardar'); }
                      }}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold border-2 ${activo ? 'border-iados-primary bg-iados-primary/15 text-iados-text' : 'border-iados-border/60 text-iados-sub'}`}>
                      {texto}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Seccion: Conexion y Red */}
          <SectionHeader id="red" icon={Wifi} title="Conexion y Red" />
          {expandedSection === 'red' && (
            <div className="card space-y-5">
              <div>
                <h4 className="font-semibold text-sm mb-1">QR de Acceso para Meseros / Cajeros</h4>
                <p className="text-xs" style={{ color: 'rgb(var(--c-text-sub))' }}>
                  El mesero escanea el QR con su celular y abre el sistema directamente. Cada QR usa un método de conexión diferente — imprime el que aplique a tu instalación.
                </p>
              </div>

              {loadingQrs ? (
                <div className="flex items-center gap-2 text-slate-500 text-sm">
                  <Wifi size={16} className="animate-pulse" /> Generando QR...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {meseroQrs.map((q, i) => (
                    <div key={i} className="rounded-xl border border-iados-card p-4 space-y-2 text-center">
                      {/* Badge tipo */}
                      <div className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${
                        q.tipo === 'internet' ? 'bg-blue-900/40 text-blue-300' :
                        q.tipo === 'hostname' ? 'bg-purple-900/40 text-purple-300' :
                        'bg-amber-900/40 text-amber-300'
                      }`}>
                        {q.tipo === 'internet' ? <Globe size={10} /> : q.tipo === 'hostname' ? <Monitor size={10} /> : <Wifi size={10} />}
                        {q.tipo === 'internet' ? 'Internet / VPS' : q.tipo === 'hostname' ? 'Nombre Equipo' : 'Red Local'}
                      </div>

                      <p className="text-xs font-medium" style={{ color: 'rgb(var(--c-text-sub))' }}>{q.label}</p>

                      <div className="bg-white p-2 rounded-xl inline-block mx-auto">
                        <img src={q.qrDataUrl} alt={q.label} className="w-36 h-36" />
                      </div>

                      <code className="text-xs text-slate-400 break-all block">{q.url}</code>

                      <div className="flex gap-1 justify-center">
                        <button
                          onClick={() => handleCopyUrl(q.url)}
                          className="text-xs px-2 py-1 rounded-lg bg-iados-card hover:opacity-80 flex items-center gap-1"
                        >
                          {copiedUrl === q.url ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                          Copiar
                        </button>
                        <button
                          onClick={() => {
                            const w = window.open('', '_blank');
                            if (!w) return;
                            w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>QR Acceso — ${q.label}</title>
                              <style>
                                body{font-family:Arial,sans-serif;text-align:center;padding:32px;background:#fff;color:#1e293b}
                                .card{display:inline-block;border:2px solid #e2e8f0;border-radius:20px;padding:28px 24px;max-width:320px}
                                .badge{display:inline-block;background:#0f172a;color:#fff;font-size:13px;font-weight:700;padding:6px 18px;border-radius:50px;margin:10px 0}
                                .url{font-size:11px;color:#94a3b8;margin-top:8px;word-break:break-all}
                                .steps{text-align:left;background:#f8fafc;border-radius:12px;padding:14px 16px;margin-top:12px;font-size:12px}
                                .steps h4{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;margin-bottom:8px}
                                .step{margin-bottom:6px;color:#334155}
                                button{background:#0f172a;color:#fff;padding:10px 24px;border:none;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer;margin-top:16px}
                                @media print{button{display:none}}
                              </style></head>
                              <body><div class="card">
                                <div style="font-size:22px;font-weight:800">POS-iaDoS</div>
                                <div class="badge">${q.label}</div>
                                <br/>
                                <img src="${q.qrDataUrl}" width="200" height="200" style="border-radius:12px;border:1px solid #e2e8f0"/>
                                <div class="url">${q.url}</div>
                                <div class="steps">
                                  <h4>Cómo conectarse</h4>
                                  <div class="step">📱 <strong>1.</strong> Abre la cámara de tu celular</div>
                                  <div class="step">🔍 <strong>2.</strong> Apunta al código QR</div>
                                  <div class="step">🔑 <strong>3.</strong> Inicia sesión con tu usuario y PIN</div>
                                </div>
                                <button onclick="window.print()">🖨️ Imprimir</button>
                              </div></body></html>`);
                            w.document.close();
                          }}
                          className="text-xs px-2 py-1 rounded-lg bg-iados-primary text-white hover:opacity-80 flex items-center gap-1"
                        >
                          <Printer size={11} /> Imprimir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Info additional */}
              {systemInfo && (
                <p className="text-xs text-slate-600">
                  Servidor: <span className="text-slate-400">{systemInfo.hostname}</span>
                  {' · '}Modo: <span className={systemInfo.mode === 'online' ? 'text-blue-400' : 'text-green-400'}>{systemInfo.mode || 'local'}</span>
                </p>
              )}

              {/* QR de Mesa (Self Order) */}
              {selected && (
                <div>
                  <p className="text-xs font-semibold text-slate-300 mb-2">QR de Mesa (Self Order)</p>
                  <select
                    value={mesaQrSelected}
                    onChange={async (e) => {
                      setMesaQrSelected(e.target.value);
                      if (e.target.value) {
                        const mesa = allMesas.find((m: any) => String(m.id) === e.target.value);
                        if (mesa) {
                          const slug = selected?.slug;
                          const path = slug
                            ? `/s/${slug}/${mesa.numero}`
                            : `/self-order/${selected.id}/${mesa.numero}`;
                          const url = `${window.location.origin}${path}`;
                          const qr = await QRCode.toDataURL(url, { width: 200, margin: 2 });
                          setMesaQrDataUrl(qr);
                        }
                      } else {
                        setMesaQrDataUrl('');
                      }
                    }}
                    className="input-touch text-sm mb-2 w-full"
                  >
                    <option value="">Seleccionar mesa...</option>
                    {allMesas.map((m: any) => (
                      <option key={m.id} value={m.id}>Mesa {m.numero}{m.nombre ? ` - ${m.nombre}` : ''}</option>
                    ))}
                  </select>
                  {mesaQrDataUrl && (
                    <div className="space-y-2">
                      <div className="bg-white p-2 rounded-xl inline-block">
                        <img src={mesaQrDataUrl} alt="QR Mesa" className="w-36 h-36" />
                      </div>
                      <div>
                        <button
                          onClick={() => {
                            const mesa = allMesas.find((m: any) => String(m.id) === mesaQrSelected);
                            if (mesa) {
                              const slug = selected?.slug;
                              const path = slug ? `/s/${slug}/${mesa.numero}` : `/self-order/${selected.id}/${mesa.numero}`;
                              const w = window.open('', '_blank');
                              if (w) {
                                w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>QR Mesa ${mesa.numero}</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:20px;background:white}.card{display:inline-block;border:2px solid #e2e8f0;border-radius:20px;padding:24px;margin:20px auto}@media print{button{display:none}}</style></head><body><div class="card"><div style="font-size:13px;color:#64748b">${selected.nombre || ''}</div><div style="font-size:24px;font-weight:800;background:#0f172a;color:white;padding:6px 20px;border-radius:50px;display:inline-block;margin:8px 0">Mesa ${mesa.numero}${mesa.nombre ? ' · ' + mesa.nombre : ''}</div><br/><img src="${mesaQrDataUrl}" width="200" height="200" style="border-radius:12px"/><br/><p style="font-size:12px;color:#94a3b8">📱 Escanea para hacer tu pedido</p><p style="font-size:10px;color:#cbd5e1">${window.location.origin}${path}</p><br/><button onclick="window.print()" style="background:#0f172a;color:white;padding:10px 24px;border:none;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer">🖨️ Imprimir</button></div></body></html>`);
                                w.document.close();
                              }
                            }
                          }}
                          className="text-xs bg-iados-primary text-white px-3 py-1.5 rounded-lg hover:opacity-90"
                        >
                          <Printer size={12} className="inline mr-1" />Imprimir QR Mesa
                        </button>
                      </div>
                    </div>
                  )}
                  {allMesas.length === 0 && (
                    <p className="text-xs text-slate-500">No hay mesas configuradas para esta tienda.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* El Menu Digital QR se movio a su propia pantalla (sidebar > Menu QR):
              es un modulo de cara al cliente y aqui, plegado entre impresoras y
              pasarelas, pasaba desapercibido. */}
          {selected && (
            <>
              <SectionHeader id="menu-digital" icon={QrCode} title="Menu Digital QR" />
              {expandedSection === 'menu-digital' && (
                <div className="card">
                  <p className="text-xs text-slate-400 mb-3">
                    Esta configuracion ahora vive en su propia pantalla, con mas espacio: publicar el menu,
                    imprimir el QR y atender los pedidos que entran por el.
                  </p>
                  <button
                    onClick={() => navigate('/admin/menu-qr')}
                    className="btn-primary text-xs flex items-center gap-1"
                  >
                    <QrCode size={14} /> Ir a Menu QR
                  </button>
                </div>
              )}
            </>
          )}

          {/* Seccion: Bascula de autoservicio (frutas y verduras) */}
          {selected && (
            <>
              <SectionHeader id="bascula" icon={Scale} title="Bascula de autoservicio" />
              {expandedSection === 'bascula' && (
                <div className="card space-y-5">
                  <p className="text-xs text-slate-400">
                    El cliente pesa su fruta/verdura, la selecciona en pantalla y se imprime una etiqueta con
                    codigo de barras (formato EAN-13 de peso variable, igual que en supermercados) que se
                    escanea en caja con el lector normal. Requiere bascula con salida serial/USB y una impresora
                    (etiquetadora en red, etiquetadora USB tipo Brother QL, o la predeterminada de Windows) — ver <code className="bg-slate-700 px-1 rounded text-blue-300">bascula-bridge/LEEME.txt</code>.
                  </p>

                  {/* Dos formas de usar la bascula, independientes entre si */}
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm mb-0.5">Kiosko de autoservicio</h4>
                      <p className="text-xs text-slate-500">Icono "Bascula" en el menu (ventana aparte) — el cliente pesa, se imprime etiqueta con precio y paga despues en caja.</p>
                    </div>
                    <button
                      onClick={() => setBsForm((f: any) => ({ ...f, activo: !f.activo }))}
                      className={`relative w-14 h-7 rounded-full transition-colors shrink-0 ml-3 ${bsForm.activo ? 'bg-green-600' : 'bg-slate-600'}`}
                    >
                      <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${bsForm.activo ? 'translate-x-7' : 'translate-x-0.5'}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-iados-card pt-4">
                    <div>
                      <h4 className="font-bold text-sm mb-0.5">Usar bascula en el POS</h4>
                      <p className="text-xs text-slate-500">Al agregar un producto por kg en una venta normal, el cajero pesa ahi mismo y se cobra junto con el resto del carrito.</p>
                    </div>
                    <button
                      onClick={() => setBsForm((f: any) => ({ ...f, usar_en_pos: !f.usar_en_pos }))}
                      className={`relative w-14 h-7 rounded-full transition-colors shrink-0 ml-3 ${bsForm.usar_en_pos ? 'bg-green-600' : 'bg-slate-600'}`}
                    >
                      <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${bsForm.usar_en_pos ? 'translate-x-7' : 'translate-x-0.5'}`} />
                    </button>
                  </div>

                  {/* Como se imprime la etiqueta del kiosko */}
                  <div className="border-t border-iados-card pt-4">
                    <h4 className="font-bold text-sm mb-2">Impresora de etiquetas</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        onClick={() => setBsForm((f: any) => ({ ...f, printer_modo: 'red' }))}
                        className={`p-3 rounded-lg text-left border transition-colors ${
                          (bsForm.printer_modo || 'red') === 'red'
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-iados-card hover:border-slate-600'
                        }`}
                      >
                        <div className="text-sm font-bold">Impresora de red (IP)</div>
                        <div className="text-xs text-slate-500 mt-0.5">Etiquetadora ZPL; la manda el bridge local.</div>
                      </button>
                      <button
                        onClick={() => setBsForm((f: any) => ({ ...f, printer_modo: 'usb' }))}
                        className={`p-3 rounded-lg text-left border transition-colors ${
                          bsForm.printer_modo === 'usb'
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-iados-card hover:border-slate-600'
                        }`}
                      >
                        <div className="text-sm font-bold">Etiquetadora USB (Brother QL)</div>
                        <div className="text-xs text-slate-500 mt-0.5">Va por USB a la PC del bridge; sale sola, sin dialogo.</div>
                      </button>
                      <button
                        onClick={() => setBsForm((f: any) => ({ ...f, printer_modo: 'navegador' }))}
                        className={`p-3 rounded-lg text-left border transition-colors ${
                          bsForm.printer_modo === 'navegador'
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-iados-card hover:border-slate-600'
                        }`}
                      >
                        <div className="text-sm font-bold">Impresora predeterminada de Windows</div>
                        <div className="text-xs text-slate-500 mt-0.5">La imprime el kiosko, igual que los tickets.</div>
                      </button>
                    </div>
                  </div>

                  {bsForm.printer_modo === 'navegador' ? (
                    <p className="text-xs text-slate-500">
                      La etiqueta sale por la impresora predeterminada de la PC donde este abierto el kiosko.
                      Configura ahi el mismo tamano de papel que elijas abajo, en orientacion horizontal, y
                      desactiva encabezados/margenes en el dialogo de impresion para que quepa completa.
                    </p>
                  ) : bsForm.printer_modo === 'usb' ? (
                    <div className="space-y-2">
                      <div>
                        <label className="text-xs text-slate-400 mb-1 block">Nombre de la impresora en Windows</label>
                        <input
                          value={bsForm.printer_nombre || ''}
                          onChange={(e) => setBsForm((f: any) => ({ ...f, printer_nombre: e.target.value }))}
                          placeholder="Brother QL-800"
                          className="input-touch text-sm"
                        />
                      </div>
                      <p className="text-xs text-slate-500">
                        Tiene que ser el nombre <b>exacto</b> con el que aparece en Windows (Configuracion &rarr;
                        Impresoras y escaneres) en la PC donde corre el bridge. Si lo dejas vacio se usa la que
                        este elegida en la ventana del bridge, seccion "Impresora de etiquetas" &mdash; eso es lo
                        mas seguro, porque ahi se elige de una lista. La etiqueta sale en silencio, sin dialogo de
                        impresion; el tamano del rollo se elige abajo y ademas conviene dejarlo puesto como
                        predeterminado en el driver de la Brother.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-slate-400 mb-1 block">IP de la impresora de etiquetas</label>
                        <input
                          value={bsForm.printer_ip || ''}
                          onChange={(e) => setBsForm((f: any) => ({ ...f, printer_ip: e.target.value }))}
                          placeholder="192.168.1.50"
                          className="input-touch text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-400 mb-1 block">Puerto (ZPL raw, normalmente 9100)</label>
                        <input
                          type="number"
                          value={bsForm.printer_port ?? 9100}
                          onChange={(e) => setBsForm((f: any) => ({ ...f, printer_port: Number(e.target.value) }))}
                          className="input-touch text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs text-slate-400 mb-1 block">Tamano de etiqueta (rollos estandar, siempre horizontal)</label>
                    <select
                      value={
                        MEDIDAS_ETIQUETA.some((m) => m.w === (bsForm.label_width_mm ?? 50) && m.h === (bsForm.label_height_mm ?? 25))
                          ? `${bsForm.label_width_mm ?? 50}x${bsForm.label_height_mm ?? 25}`
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value === 'custom') return;
                        const [w, h] = e.target.value.split('x').map(Number);
                        setBsForm((f: any) => ({ ...f, label_width_mm: w, label_height_mm: h }));
                      }}
                      className="input-touch text-sm"
                    >
                      {MEDIDAS_ETIQUETA.map((m) => (
                        <option key={`${m.w}x${m.h}`} value={`${m.w}x${m.h}`}>{m.etiqueta}</option>
                      ))}
                      <option value="custom">Personalizado</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Ancho de etiqueta (mm)</label>
                      <input
                        type="number"
                        value={bsForm.label_width_mm ?? 50}
                        onChange={(e) => setBsForm((f: any) => ({ ...f, label_width_mm: Number(e.target.value) }))}
                        className="input-touch text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Alto de etiqueta (mm)</label>
                      <input
                        type="number"
                        value={bsForm.label_height_mm ?? 25}
                        onChange={(e) => setBsForm((f: any) => ({ ...f, label_height_mm: Number(e.target.value) }))}
                        className="input-touch text-sm"
                      />
                    </div>
                  </div>

                  <button onClick={saveBsConfig} disabled={bsSaving} className="btn-secondary text-xs flex items-center justify-center gap-1">
                    <Save size={14} /> {bsSaving ? 'Guardando...' : 'Guardar configuracion'}
                  </button>

                  {/* Token del bridge */}
                  {bsConfig?.tienda_token && (
                    <div className="border-t border-iados-card pt-4">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-400 flex items-center gap-1"><Key size={11} /> Token del bridge (se pega en la ventana Configuracion del bridge)</label>
                        <button onClick={regenBsToken} className="text-xs text-slate-500 hover:text-red-400 transition-colors">
                          Regenerar
                        </button>
                      </div>
                      <code className="text-xs text-slate-600 break-all block">{bsConfig.tienda_token}</code>
                    </div>
                  )}

                  {/* De cual bascula lee ESTA computadora */}
                  <div className="border-t border-iados-card pt-4 space-y-2">
                    <h5 className="text-xs font-bold text-slate-400 flex items-center gap-1">
                      <Monitor size={11} /> Bascula que lee ESTA computadora
                    </h5>
                    <p className="text-xs text-slate-500">
                      Esto <b className="text-slate-400">no</b> es configuracion de la tienda: se guarda solo en esta
                      computadora y no afecta a las demas cajas. Una tienda puede tener varias basculas &mdash; la de
                      cobro, la del kiosko, la del mostrador &mdash; y cada maquina elige aqui cual de ellas lee.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {[
                        { modo: 'auto' as const, titulo: 'Automatico (recomendado)', ayuda: 'La bascula conectada a esta PC; si no hay, la que llegue por la red.' },
                        { modo: 'local' as const, titulo: 'Solo la de esta PC', ayuda: 'Nunca lee basculas de otras computadoras, ni con internet.' },
                        { modo: 'apagado' as const, titulo: 'Apagada', ayuda: 'No lee ninguna bascula: el peso se captura a mano.' },
                      ].map((op) => (
                        <button
                          key={op.modo}
                          onClick={() => { const v = { modo: op.modo, estacion: '' }; setBsOrigen(v); guardarOrigen(v); toast.success('Guardado en esta computadora'); }}
                          className={`p-3 rounded-lg text-left border transition-colors ${
                            bsOrigen.modo === op.modo ? 'border-blue-500 bg-blue-500/10' : 'border-iados-card hover:border-slate-600'}`}
                        >
                          <div className="text-sm font-bold">{op.titulo}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{op.ayuda}</div>
                        </button>
                      ))}
                    </div>

                    <div className="pt-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-400">
                          O leer una bascula de la red ({bsBasculas.length} prendida{bsBasculas.length === 1 ? '' : 's'} ahora)
                        </label>
                        {bsOrigen.modo === 'red' && (
                          <span className="text-xs text-blue-400">Leyendo: {bsOrigen.estacion}</span>
                        )}
                      </div>
                      {bsBasculas.length === 0 ? (
                        <p className="text-xs text-slate-600">
                          Ningun bridge conectado en esta tienda. Cada computadora con bascula se nombra en la ventana
                          del bridge, campo <b className="text-slate-500">"Nombre de esta computadora en la tienda"</b>.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {bsBasculas.map((b) => (
                            <button
                              key={b.bridge_id}
                              onClick={() => { const v = { modo: 'red' as const, estacion: b.estacion }; setBsOrigen(v); guardarOrigen(v); toast.success(`Esta PC leera la bascula "${b.estacion}"`); }}
                              className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                                bsOrigen.modo === 'red' && bsOrigen.estacion === b.estacion
                                  ? 'border-blue-500 bg-blue-500/10 text-blue-300'
                                  : 'border-slate-700 text-slate-400 hover:border-slate-600'}`}
                            >
                              <Scale size={11} className="inline mr-1" /> {b.estacion}
                            </button>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-slate-600 mt-2">
                        Leer una bascula de la red <b className="text-slate-500">necesita internet</b> y sirve para
                        supervisar o para una caja sin bascula propia. Para pesar y cobrar en la misma maquina, lo
                        correcto es "Automatico".
                      </p>
                    </div>
                  </div>

                  {/* Guia de instalacion del bridge fisico */}
                  <div className="border-t border-iados-card pt-4 space-y-3">
                    <h5 className="text-xs font-bold text-slate-400">Instalar en la PC de la caja (bascula y/o cajon de dinero)</h5>
                    <ol className="text-xs text-slate-400 space-y-1.5 list-decimal list-inside">
                      <li>Si va bascula: instalar primero el driver de puerto serial (VCP) de la bascula Torrey y conectarla por USB, encendida.</li>
                      <li>Si va cajon de dinero, hay dos formas de conectarlo y el bridge soporta las dos: <b className="text-slate-300">(A)</b> su cable RJ11 a un adaptador RJ11→USB <i>con chip serial</i>, o <b className="text-slate-300">(B)</b> ese mismo cable al puerto <b className="text-slate-300">DK / DRAWER</b> de la impresora de tickets, con la impresora conectada por USB a la PC.</li>
                      <li>Descargar el instalador de abajo <b className="text-slate-300">desde esta pagina</b> y ejecutarlo. <b className="text-slate-300">No cambiarle el nombre al archivo</b>: el token de esta tienda viaja en el nombre y el instalador lo lee solo.</li>
                      <li>Se instala solo y arranca al terminar (queda un icono en la bandeja de Windows, junto al reloj). Ya viene apuntando a esta tienda: no hay que pegar nada.</li>
                      <li>En la ventana <b className="text-slate-300">Configuracion</b> elegir el puerto COM de la bascula (se detectan solos) y, en Cajon de dinero, <b className="text-slate-300">como esta conectado</b>: opcion A (puerto COM del adaptador) u opcion B (elegir la impresora de tickets de la lista).</li>
                      <li>Para la bascula: <b className="text-slate-300">Detectar automaticamente</b> y luego <b className="text-slate-300">Guardar y reconectar</b>. Para el cajon: <b className="text-slate-300">Abrir ahora</b>, y si no abre, <b className="text-slate-300">Probar todos los comandos</b> para encontrar el que le sirve a ese modelo.</li>
                    </ol>
                    <p className="text-xs text-slate-500">
                      Todo queda guardado en esa PC: al reiniciar, el bridge levanta solo. Para cambiar algo despues,
                      clic derecho en el icono de la bandeja → <b className="text-slate-400">Configuracion</b>.
                    </p>
                    <p className="text-xs text-slate-500">
                      El bridge tambien levanta un puente en <code className="bg-slate-700 px-1 rounded text-blue-300">127.0.0.1:9333</code> de esa misma PC.
                      Gracias a eso <b className="text-slate-300">la bascula y el cajon siguen funcionando con el internet caido</b>: el POS le habla
                      directo a la maquina, sin pasar por el servidor. Si el POS corre en otra computadora de la tienda, se usa el
                      servidor como respaldo (eso si necesita internet).
                    </p>
                    {!bsConfig?.tienda_token && (
                      <p className="text-xs text-amber-400">Guarda la configuracion una vez para generar el token de esta tienda y habilitar la descarga.</p>
                    )}
                    <div className="flex items-center gap-3 flex-wrap pt-1">
                      {bsConfig?.tienda_token ? (
                        <a href={resolveUploadUrl(`/api/bridge/descargar/${bsConfig.tienda_token}`)} download
                          className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 border border-blue-800 rounded-lg px-3 py-1.5">
                          <Download size={12} /> Descargar instalador ya configurado para esta tienda
                        </a>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-slate-600 border border-slate-800 rounded-lg px-3 py-1.5">
                          <Download size={12} /> Descargar instalador (guarda la configuracion primero)
                        </span>
                      )}
                      <a href="https://redtorrey.com/software/vcp_v1-5-0_setup_w8_x64_64bits.zip" target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-300 border border-slate-700 rounded-lg px-3 py-1.5">
                        <ExternalLink size={12} /> Driver Torrey (Windows)
                      </a>
                      <a href={resolveUploadUrl('/api/uploads/downloads/bascula-bridge.zip')} download
                        className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 border border-slate-700 rounded-lg px-3 py-1.5">
                        <Download size={12} /> Version fuente (Node, avanzado)
                      </a>
                    </div>
                    <p className="text-xs text-slate-600">
                      Probado con basculas Torrey serie L-PCR / PCR con salida serial/USB, incluidas las que solo responden
                      cuando se les pregunta el peso. Para otras marcas, "Detectar automaticamente" prueba los comandos mas
                      comunes; si ninguno funciona se puede ajustar a mano en la misma ventana (ver <code className="bg-slate-700 px-1 rounded text-blue-300">bascula-bridge/LEEME.txt</code>).
                    </p>
                  </div>

                  {/* Preview de productos vendibles por peso */}
                  <div className="border-t border-iados-card pt-4">
                    <h5 className="text-xs font-bold text-slate-400 mb-2">
                      Productos con unidad "kg" ({bsProductos.length}) — estos son los que apareceran en la pantalla de bascula
                    </h5>
                    {bsProductos.length === 0 ? (
                      <p className="text-xs text-slate-600">Ningun producto tiene unidad "kg" todavia. Configuralos en Catalogos → Productos.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {bsProductos.map((p: any) => (
                          <span key={p.id} className="text-xs bg-slate-800 border border-slate-700 rounded-full px-2.5 py-1">{p.nombre}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Seccion: Cajon de dinero */}
          {selected && (
            <>
              <SectionHeader id="cajon" icon={Banknote} title="Cajon de dinero" />
              {expandedSection === 'cajon' && (
                <div className="card space-y-5">
                  <p className="text-xs text-slate-400">
                    El cajon se abre con un pulso al cerrar la venta. Como el pulso sale por el puente local de esa
                    PC, <b className="text-slate-300">el cajon abre aunque no haya internet</b>. El instalador y la
                    guia estan en la seccion <b className="text-slate-300">Bascula de autoservicio</b> — es el mismo programa.
                  </p>
                  <div className="text-xs text-slate-400 bg-iados-dark/50 rounded-lg p-3 space-y-2">
                    <p className="font-bold text-slate-300">Hay dos formas de cablearlo. Se elige en la ventana del bridge, en esa PC:</p>
                    <p>
                      <b className="text-slate-300">Opcion A — adaptador RJ11 → USB.</b> El cable del cajon entra a un adaptador
                      conectado a la PC y Windows le da su propio puerto COM. El adaptador tiene que traer chip serial: si al
                      conectarlo no aparece ningun puerto COM nuevo, es pasivo y no sirve.
                    </p>
                    <p>
                      <b className="text-slate-300">Opcion B — colgado de la impresora de tickets.</b> El cable del cajon entra al
                      puerto <b className="text-slate-300">DK / DRAWER / CASH</b> de la impresora, y la impresora va por USB a la PC.
                      Ahi no hay puerto COM: se elige la impresora de una lista y el pulso sale por la cola de impresion de Windows.
                    </p>
                    <p className="text-slate-500">
                      Si una no funciona con tu hardware, se cambia a la otra desde la misma ventana, sin reinstalar nada.
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    Ojo: un cajon solo se puede <b className="text-slate-400">abrir</b> por software. Cerrarlo es empujarlo con la
                    mano — es un resorte, no tiene motor. Ningun sistema puede cerrarlo, ni este ni otro.
                  </p>

                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm mb-0.5">Activar cajon de dinero</h4>
                      <p className="text-xs text-slate-500">Apagado no cambia nada: no aparece el boton en el POS ni se manda ningun pulso.</p>
                    </div>
                    <button
                      onClick={() => setBsForm((f: any) => ({ ...f, cajon_activo: !f.cajon_activo }))}
                      className={`relative w-14 h-7 rounded-full transition-colors shrink-0 ml-3 ${bsForm.cajon_activo ? 'bg-green-600' : 'bg-slate-600'}`}
                    >
                      <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${bsForm.cajon_activo ? 'translate-x-7' : 'translate-x-0.5'}`} />
                    </button>
                  </div>

                  {bsForm.cajon_activo && (
                    <>
                      <div className="border-t border-iados-card pt-4">
                        <h4 className="font-bold text-sm mb-2">Cuando se abre solo</h4>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { v: 'efectivo', t: 'Solo con efectivo', d: 'Lo normal: abre cuando el cobro incluyo billetes.' },
                            { v: 'siempre', t: 'En toda venta', d: 'Abre tambien con tarjeta o transferencia.' },
                            { v: 'manual', t: 'Nunca solo', d: 'Solo con el boton "Cajon" del POS.' },
                          ].map((o) => (
                            <button
                              key={o.v}
                              onClick={() => setBsForm((f: any) => ({ ...f, cajon_abrir_en: o.v }))}
                              className={`p-3 rounded-lg text-left border transition-colors ${
                                (bsForm.cajon_abrir_en || 'efectivo') === o.v
                                  ? 'border-blue-500 bg-blue-500/10'
                                  : 'border-iados-card hover:border-slate-600'
                              }`}
                            >
                              <div className="text-sm font-bold">{o.t}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{o.d}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-iados-card pt-4">
                        <div>
                          <h4 className="font-bold text-sm mb-0.5">Pedir PIN para abrirlo a mano</h4>
                          <p className="text-xs text-slate-500">
                            Abrir el cajon fuera de una venta mueve dinero sin comprobante. Con esto encendido, el boton
                            del POS pide el PIN del usuario. Requiere internet para validarlo: sin red, el boton no abre.
                          </p>
                        </div>
                        <button
                          onClick={() => setBsForm((f: any) => ({ ...f, cajon_pedir_pin: !f.cajon_pedir_pin }))}
                          className={`relative w-14 h-7 rounded-full transition-colors shrink-0 ml-3 ${bsForm.cajon_pedir_pin ? 'bg-green-600' : 'bg-slate-600'}`}
                        >
                          <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${bsForm.cajon_pedir_pin ? 'translate-x-7' : 'translate-x-0.5'}`} />
                        </button>
                      </div>
                    </>
                  )}

                  <button onClick={saveBsConfig} disabled={bsSaving} className="btn-secondary text-xs flex items-center justify-center gap-1">
                    <Save size={14} /> {bsSaving ? 'Guardando...' : 'Guardar configuracion'}
                  </button>
                </div>
              )}
            </>
          )}

          {(selected || editingNew) ? (
            <>
              <div className="card">
                <h3 className="font-bold text-lg mb-1">{editingNew ? 'Nueva Tienda' : selected.nombre}</h3>
                {!editingNew && <p className="text-xs text-slate-500 mb-3">ID: {selected.id} | Tenant: {selected.tenant_id} | Empresa: {selected.empresa_id}</p>}
              </div>

              {/* Seccion: Datos generales */}
              <SectionHeader id="general" icon={Store} title="Datos Generales" />
              {expandedSection === 'general' && (
                <div className="card space-y-3">
                  <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre de la tienda" className="input-touch" />
                  <input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} placeholder="Direccion" className="input-touch" />
                  <div className="grid grid-cols-2 gap-2">
                    <input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="Telefono" className="input-touch" />
                    <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="input-touch" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400">Zona Horaria</label>
                    <select value={form.zona_horaria} onChange={(e) => setForm({ ...form, zona_horaria: e.target.value })} className="input-touch">
                      <option value="America/Mexico_City">Ciudad de Mexico (CST)</option>
                      <option value="America/Tijuana">Tijuana (PST)</option>
                      <option value="America/Monterrey">Monterrey (CST)</option>
                      <option value="America/Cancun">Cancun (EST)</option>
                      <option value="America/Hermosillo">Hermosillo (MST)</option>
                    </select>
                  </div>

                  {/* Cuentas Abiertas */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.habilitar_cuenta_abierta}
                        onChange={(e) => setForm({ ...form, habilitar_cuenta_abierta: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Habilitar Cuentas Abiertas</span>
                        <p className="text-xs text-slate-500">Muestra botón "Cuenta" en el carrito para abrir una cuenta sin cobrar</p>
                      </div>
                    </label>
                  </div>

                  {/* Pre-cuenta */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.precuenta_enabled}
                        onChange={(e) => setForm({ ...form, precuenta_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Habilitar Pre-cuenta</span>
                        <p className="text-xs text-slate-500">Muestra botón para imprimir pre-cuenta en carrito, cuentas abiertas y pedidos</p>
                      </div>
                    </label>
                  </div>

                  {/* Dashboard para cajero */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.cajero_dashboard_enabled}
                        onChange={(e) => setForm({ ...form, cajero_dashboard_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Cajero puede ver Dashboard</span>
                        <p className="text-xs text-slate-500">Muestra el menú Dashboard al rol cajero</p>
                      </div>
                    </label>
                  </div>

                  {/* Alerta Self Order en POS */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.mostrar_so_pendiente_en_pos}
                        onChange={(e) => setForm({ ...form, mostrar_so_pendiente_en_pos: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Mostrar alerta Self Order en POS</span>
                        <p className="text-xs text-slate-500">Muestra en el POS los pedidos de mesa pendientes de confirmar al cliente</p>
                      </div>
                    </label>
                  </div>

                  {/* Notas por ítem */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={form.notas_por_item}
                        onChange={(e) => setForm({ ...form, notas_por_item: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Notas por ítem en carrito</span>
                        <p className="text-xs text-slate-500">Permite agregar nota/modificación a cada producto (toca el ítem para editarla)</p>
                      </div>
                    </label>
                    {form.notas_por_item && (
                      <div className="ml-8">
                        <label className="text-xs text-slate-400 block mb-1">Chips de notas rápidas (separados por coma)</label>
                        <input
                          type="text"
                          value={form.notas_rapidas || ''}
                          onChange={(e) => setForm({ ...form, notas_rapidas: e.target.value })}
                          placeholder="Sin cebolla, Extra picante, Sin sal, Bien cocido, Extra queso"
                          className="input-touch text-xs w-full"
                        />
                        <p className="text-xs text-slate-600 mt-1">Aparecen como botones de un toque al editar la nota de un ítem</p>
                      </div>
                    )}
                  </div>

                  {/* Nota general del pedido */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.notas_pedido_enabled}
                        onChange={(e) => setForm({ ...form, notas_pedido_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Nota general del pedido</span>
                        <p className="text-xs text-slate-500">Campo de texto libre en el carrito para instrucciones generales (sin cebolla, alergia, etc.)</p>
                      </div>
                    </label>
                  </div>

                  {/* Devoluciones */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={form.devoluciones_enabled ?? false}
                        onChange={(e) => setForm({ ...form, devoluciones_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Devoluciones / Reembolsos</span>
                        <p className="text-xs text-slate-500">Habilita el botón de devolución en el historial de ventas (Reportes)</p>
                      </div>
                    </label>
                    {form.devoluciones_enabled && (
                      <div className="ml-8 mt-2">
                        <label className="text-xs text-slate-400 mb-1 block">¿Quién puede hacer devoluciones?</label>
                        <select
                          value={form.devoluciones_rol ?? 'admin'}
                          onChange={(e) => setForm({ ...form, devoluciones_rol: e.target.value })}
                          className="input-touch text-sm"
                        >
                          <option value="admin">Solo Admin / Gerente</option>
                          <option value="cajero">También Cajero</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Datos de entrega (para llevar) */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={form.datos_envio_enabled}
                        onChange={(e) => setForm({ ...form, datos_envio_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Datos de entrega (para llevar)</span>
                        <p className="text-xs text-slate-500">Muestra campos de nombre, teléfono y dirección cuando el pedido es para llevar</p>
                      </div>
                    </label>
                  </div>

                  {/* Enlazar cliente por teléfono en la venta (opcional) */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={form.cliente_venta_enabled}
                        onChange={(e) => setForm({ ...form, cliente_venta_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Enlazar cliente por teléfono en la venta</span>
                        <p className="text-xs text-slate-500">Permite capturar (opcionalmente, no obligatorio) el teléfono/nombre del cliente al cobrar en el POS, con autocompletado de clientes ya registrados</p>
                      </div>
                    </label>
                  </div>

                  {/* Visibilidad EN SITIO / PARA LLEVAR en carrito */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <p className="text-sm font-medium mb-2">Botones de tipo de servicio en carrito</p>
                    <p className="text-xs text-slate-500 mb-3">Controla cuáles opciones aparecen en el POS (🍽️ En sitio / 🥡 Para llevar). Desactiva los que no apliquen para esta tienda.</p>
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.en_sitio_visible}
                          onChange={(e) => setForm({ ...form, en_sitio_visible: e.target.checked })}
                          className="w-5 h-5 accent-iados-primary rounded"
                        />
                        <span className="text-sm">🍽️ Mostrar <strong>En sitio</strong></span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.para_llevar_visible}
                          onChange={(e) => setForm({ ...form, para_llevar_visible: e.target.checked })}
                          className="w-5 h-5 accent-iados-primary rounded"
                        />
                        <span className="text-sm">🥡 Mostrar <strong>Para llevar</strong></span>
                      </label>
                    </div>
                  </div>

                  {/* Etiqueta stock bajo en tarjetas de producto */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.pos_stock_badge_enabled}
                        onChange={(e) => setForm({ ...form, pos_stock_badge_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Mostrar alerta de stock en tarjetas de producto</span>
                        <p className="text-xs text-slate-500">Muestra una etiqueta en cada producto del POS con la cantidad restante cuando está bajo o en el mínimo de stock</p>
                      </div>
                    </label>
                  </div>

                  {/* Cantidades rápidas */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="text-sm font-medium block mb-1">Botones de cantidad rápida</label>
                    <input
                      type="text"
                      value={form.cantidades_rapidas || ''}
                      onChange={(e) => setForm({ ...form, cantidades_rapidas: e.target.value })}
                      placeholder="10,25,50,100"
                      className="input-touch text-sm w-full"
                    />
                    <p className="text-xs text-slate-500 mt-1">Valores separados por coma. Aparecen en el selector de cantidad al mantener presionado un producto.</p>
                  </div>

                  {/* WhatsApp Fonnte */}
                  <div className="border-t border-slate-700 pt-3 mt-3 space-y-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.whatsapp_enabled}
                        onChange={(e) => setForm({ ...form, whatsapp_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Alertas WhatsApp (Fonnte)</span>
                        <p className="text-xs text-slate-500">Envía alerta cuando algún producto baje del stock mínimo al hacer una venta</p>
                      </div>
                    </label>
                    {form.whatsapp_enabled && (
                      <div className="ml-8 space-y-2">
                        <div>
                          <label className="text-xs text-slate-400 block mb-1">Teléfono destino (con código de país)</label>
                          <input
                            type="text"
                            value={form.whatsapp_phone}
                            onChange={(e) => setForm({ ...form, whatsapp_phone: e.target.value })}
                            placeholder="521XXXXXXXXXX"
                            className="input-touch text-sm w-full"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 block mb-1">Token de Fonnte</label>
                          <input
                            type="text"
                            value={form.whatsapp_token}
                            onChange={(e) => setForm({ ...form, whatsapp_token: e.target.value })}
                            placeholder="Pega aquí tu token de Fonnte"
                            className="input-touch text-sm w-full"
                          />
                        </div>
                        <div className="bg-slate-800 rounded-lg p-3 text-xs text-slate-400 space-y-1">
                          <p className="font-medium text-slate-300">Cómo configurar Fonnte (gratis, 3 min):</p>
                          <p>1. Regístrate en <span className="text-white font-mono">fonnte.com</span></p>
                          <p>2. Ve a <span className="text-white">Device → Add Device</span> y escanea el QR con tu WhatsApp</p>
                          <p>3. Ve a <span className="text-white">Token</span> en el menú y copia tu token</p>
                          <p>4. Pégalo aquí arriba. Gratis hasta 100 mensajes/día</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* IVA */}
                  <div className="border-t border-slate-700 pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer mb-3">
                      <input
                        type="checkbox"
                        checked={form.iva_enabled}
                        onChange={(e) => setForm({ ...form, iva_enabled: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded"
                      />
                      <div>
                        <span className="text-sm font-medium">Manejar IVA</span>
                        <p className="text-xs text-slate-500">Activa para aplicar impuesto a los productos</p>
                      </div>
                    </label>

                    {form.iva_enabled && (
                      <div className="space-y-3 pl-8">
                        <div>
                          <label className="text-xs text-slate-400">Porcentaje de IVA</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number" min="0" max="100" step="1"
                              value={form.iva_porcentaje}
                              onChange={(e) => setForm({ ...form, iva_porcentaje: Number(e.target.value) })}
                              className="input-touch w-24"
                            />
                            <span className="text-sm text-slate-400">%</span>
                          </div>
                        </div>

                        <div>
                          <label className="text-xs text-slate-400 mb-2 block">Modo de aplicacion</label>
                          <div className="grid grid-cols-1 gap-2">
                            <button
                              onClick={() => setForm({ ...form, iva_incluido: true })}
                              className={`p-3 rounded-xl border-2 text-left transition-all ${form.iva_incluido ? 'border-green-500 bg-green-900/20' : 'border-slate-700 bg-iados-card'}`}
                            >
                              <p className="font-bold text-sm">Precio ya incluye IVA</p>
                              <p className="text-xs text-slate-400">El precio del producto ya tiene el IVA incluido. Se desglosa en el ticket.</p>
                            </button>
                            <button
                              onClick={() => setForm({ ...form, iva_incluido: false })}
                              className={`p-3 rounded-xl border-2 text-left transition-all ${!form.iva_incluido ? 'border-blue-500 bg-blue-900/20' : 'border-slate-700 bg-iados-card'}`}
                            >
                              <p className="font-bold text-sm">IVA se suma al precio</p>
                              <p className="text-xs text-slate-400">El precio del producto es sin IVA. El impuesto se agrega al total.</p>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Seccion: Repartidores (el superadmin habilita el modulo; el admin lo prende o apaga) */}
              {form.repartidores_control_enabled && (
                <>
                  <SectionHeader id="repartidores" icon={Bike} title="Repartidores" />
                  {expandedSection === 'repartidores' && (
                    <div className="card space-y-3">
                      <div className="flex items-start justify-between py-1">
                        <div className="flex-1 pr-4">
                          <span className="text-sm font-medium">Usar Repartidores en esta tienda</span>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Encendido: aparece «Repartidores» en el menú lateral y la caja pregunta quién lleva el pedido.
                            Apagado: desaparece del menú y se cobra sin preguntar. Lo registrado no se borra.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, repartidores_activo: !form.repartidores_activo })}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${
                            form.repartidores_activo ? 'bg-iados-primary' : 'bg-slate-600'
                          }`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.repartidores_activo ? 'translate-x-6' : 'translate-x-1'}`} />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">Recuerda oprimir «Guardar» arriba.</p>
                    </div>
                  )}
                </>
              )}

              {/* Seccion: Modo POS */}
              <SectionHeader id="pos" icon={Monitor} title="Modo de Servicio POS" />
              {expandedSection === 'pos' && (
                <div className="card space-y-4">
                  <div>
                    <label className="text-sm text-slate-400 mb-2 block">Modalidad de servicio</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setForm({ ...form, modo_servicio: 'autoservicio' })}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${form.modo_servicio === 'autoservicio' ? 'border-green-500 bg-green-900/20' : 'border-slate-700 bg-iados-card'}`}
                      >
                        <p className="font-bold text-sm">Autoservicio / Caja</p>
                        <p className="text-xs text-slate-400 mt-1">El cajero toma el pedido y cobra de inmediato. Flujo clasico.</p>
                      </button>
                      <button
                        onClick={() => setForm({ ...form, modo_servicio: 'mesa' })}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${form.modo_servicio === 'mesa' ? 'border-blue-500 bg-blue-900/20' : 'border-slate-700 bg-iados-card'}`}
                      >
                        <p className="font-bold text-sm">Servicio a Mesa</p>
                        <p className="text-xs text-slate-400 mt-1">El mesero levanta pedidos asignados a una mesa.</p>
                      </button>
                    </div>
                  </div>

                  {/* Forma de operar (layout del POS) — solo en Autoservicio */}
                  {form.modo_servicio === 'autoservicio' && (
                    <div className="border-t border-slate-700 pt-4">
                      <label className="text-sm text-slate-400 mb-2 block">¿Cómo quieres operar el POS?</label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => setForm({ ...form, pos_layout: 'restaurante' })}
                          className={`p-4 rounded-xl border-2 text-left transition-all ${(form.pos_layout || 'restaurante') === 'restaurante' ? 'border-green-500 bg-green-900/20' : 'border-slate-700 bg-iados-card'}`}
                        >
                          <p className="font-bold text-sm">🍽️ Restaurante / Cafetería</p>
                          <p className="text-xs text-slate-400 mt-1">Cuadrícula de productos con imágenes. Es el layout actual (por defecto).</p>
                        </button>
                        <button
                          onClick={() => setForm({ ...form, pos_layout: 'retail' })}
                          className={`p-4 rounded-xl border-2 text-left transition-all ${form.pos_layout === 'retail' ? 'border-green-500 bg-green-900/20' : 'border-slate-700 bg-iados-card'}`}
                        >
                          <p className="font-bold text-sm">🛒 Tienda / Retail</p>
                          <p className="text-xs text-slate-400 mt-1">Escáner + tabla tipo supermercado (Soriana/HEB). Ideal para venta por código de barras. Mismo cobro (en sitio/para llevar).</p>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Escaner de codigo de barras */}
                  <div className="border-t border-slate-700 pt-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.escaner_habilitado}
                        onChange={(e) => setForm({ ...form, escaner_habilitado: e.target.checked })}
                        className="w-5 h-5 accent-iados-primary rounded mt-0.5"
                      />
                      <div>
                        <span className="text-sm font-medium flex items-center gap-1">
                          <Search size={14} className="text-iados-secondary" /> Cobro con pistola lectora de código de barras
                        </span>
                        <p className="text-xs text-slate-500 mt-0.5">
                          El cajero apunta la pistola al buscador del POS: si el código escaneado coincide con el código de barras
                          de un producto, se agrega al carrito automáticamente sin necesidad de tocar la pantalla. El buscador
                          táctil normal (por nombre/SKU) sigue funcionando igual. Da de alta el código de barras de cada producto
                          en Catálogo → Productos.
                        </p>
                      </div>
                    </label>
                  </div>

                  {form.modo_servicio === 'mesa' && (
                    <>
                      <div>
                        <label className="text-sm text-slate-400 mb-2 block">Tipo de cobro en mesa</label>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            onClick={() => setForm({ ...form, tipo_cobro_mesa: 'post_pago' })}
                            className={`p-4 rounded-xl border-2 text-left transition-all ${form.tipo_cobro_mesa === 'post_pago' ? 'border-amber-500 bg-amber-900/20' : 'border-slate-700 bg-iados-card'}`}
                          >
                            <p className="font-bold text-sm">Post Pago</p>
                            <p className="text-xs text-slate-400 mt-1">El mesero envia el pedido. El cajero cobra despues. Se notifica al cajero.</p>
                          </button>
                          <button
                            onClick={() => setForm({ ...form, tipo_cobro_mesa: 'pago_inmediato' })}
                            className={`p-4 rounded-xl border-2 text-left transition-all ${form.tipo_cobro_mesa === 'pago_inmediato' ? 'border-purple-500 bg-purple-900/20' : 'border-slate-700 bg-iados-card'}`}
                          >
                            <p className="font-bold text-sm">Pago Inmediato</p>
                            <p className="text-xs text-slate-400 mt-1">El mesero cobra en la mesa al momento de levantar el pedido.</p>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-sm text-slate-400 mb-1 block">Numero de mesas</label>
                        <input type="number" min="1" max="200" value={form.num_mesas} onChange={(e) => setForm({ ...form, num_mesas: Number(e.target.value) })} className="input-touch w-32" />
                      </div>

                      {/* Self Order QR */}
                      <div className="border-t border-slate-700 pt-4">
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.self_order_enabled}
                            onChange={(e) => setForm({ ...form, self_order_enabled: e.target.checked })}
                            className="w-5 h-5 accent-iados-primary rounded mt-0.5"
                          />
                          <div>
                            <span className="text-sm font-medium flex items-center gap-1">
                              <QrCode size={14} className="text-iados-secondary" /> Self Order (Pedido por QR)
                            </span>
                            <p className="text-xs text-slate-500 mt-0.5">
                              El cliente escanea el QR de su mesa y hace su pedido desde el celular. El mesero confirma.
                            </p>
                            {form.self_order_enabled && (
                              <div className="mt-3 space-y-1">
                                <label className="text-xs font-medium text-slate-400">URL base para QR de mesas</label>
                                <input
                                  type="url"
                                  value={form.self_order_url}
                                  onChange={(e) => setForm({ ...form, self_order_url: e.target.value })}
                                  placeholder={`${window.location.origin} (dejar vacío = usar URL actual)`}
                                  className="input-touch text-xs"
                                />
                                <p className="text-xs text-slate-500">
                                  WiFi local: <code>http://192.168.X.X:3000</code> &nbsp;|&nbsp;
                                  Internet (Worker): <code>https://pos-iados-relay.workers.dev</code>
                                </p>
                                {mdWorkerUrl && !form.self_order_url && (
                                  <button
                                    type="button"
                                    onClick={() => setForm({ ...form, self_order_url: mdWorkerUrl })}
                                    className="text-xs text-green-400 hover:underline mt-1 block"
                                  >
                                    ↑ Usar Worker URL del Menú Digital
                                  </button>
                                )}
                                {selected && (
                                  <button onClick={() => navigate('/admin/mesas')} className="text-xs text-iados-secondary hover:underline mt-1 block text-left">
                                    Ir a Gestión de Mesas para imprimir QR →
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Seccion: Impresora */}
              <SectionHeader id="impresora" icon={Printer} title="Impresora" />
              {expandedSection === 'impresora' && (
                <div className="card space-y-3">
                  <input value={form.impresora_modelo} onChange={(e) => setForm({ ...form, impresora_modelo: e.target.value })} placeholder="Modelo de impresora (ej: Epson TM-T20)" className="input-touch" />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-400">Ancho papel (mm)</label>
                      <select value={form.impresora_ancho} onChange={(e) => setForm({ ...form, impresora_ancho: Number(e.target.value) })} className="input-touch">
                        <option value={58}>58mm</option>
                        <option value={80}>80mm</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">Copias</label>
                      <input type="number" min="1" max="5" value={form.impresora_copias} onChange={(e) => setForm({ ...form, impresora_copias: Number(e.target.value) })} className="input-touch" />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.impresora_auto_print} onChange={(e) => setForm({ ...form, impresora_auto_print: e.target.checked })} className="w-5 h-5 rounded" />
                    <span className="text-sm">Imprimir automaticamente al completar venta</span>
                  </label>
                </div>
              )}

              {/* Seccion: Pasarelas de Pago */}
              <SectionHeader id="pagos" icon={CreditCard} title="Pasarelas de Pago" />
              {expandedSection === 'pagos' && (
                <div className="card space-y-4">
                  <p className="text-xs text-slate-400">Conecta MercadoPago o Stripe para cobrar con QR o terminal físico. Las claves se almacenan cifradas por tienda.</p>

                  {/* MercadoPago */}
                  <div className="border border-blue-600/30 rounded-xl p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm flex items-center gap-2 text-blue-300"><Wifi size={15} /> MercadoPago</h4>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input type="checkbox" checked={gwForm.mp_qr_habilitado || false} onChange={e => setGwForm({ ...gwForm, mp_qr_habilitado: e.target.checked })} className="w-4 h-4 rounded" />
                          QR
                        </label>
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input type="checkbox" checked={gwForm.mp_point_habilitado || false} onChange={e => setGwForm({ ...gwForm, mp_point_habilitado: e.target.checked })} className="w-4 h-4 rounded" />
                          Point
                        </label>
                      </div>
                    </div>
                    <div className="grid gap-2">
                      <div>
                        <label className="text-xs text-slate-400">Access Token</label>
                        <div className="relative">
                          <input
                            type={gwShowMpToken ? 'text' : 'password'}
                            value={gwForm.mp_access_token || ''}
                            onChange={e => setGwForm({ ...gwForm, mp_access_token: e.target.value })}
                            placeholder="APP_USR-xxxxx..."
                            className="input-touch pr-10 text-xs"
                          />
                          <button onClick={() => setGwShowMpToken(!gwShowMpToken)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400">
                            {gwShowMpToken ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-slate-400">Public Key</label>
                        <input type="text" value={gwForm.mp_public_key || ''} onChange={e => setGwForm({ ...gwForm, mp_public_key: e.target.value })} placeholder="APP_USR-xxxxx..." className="input-touch text-xs" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-slate-400">User ID (Collector)</label>
                          <input type="text" value={gwForm.mp_user_id || ''} onChange={e => setGwForm({ ...gwForm, mp_user_id: e.target.value })} placeholder="123456789" className="input-touch text-xs" />
                        </div>
                        <div>
                          <label className="text-xs text-slate-400">Point Device ID</label>
                          <input type="text" value={gwForm.mp_point_device_id || ''} onChange={e => setGwForm({ ...gwForm, mp_point_device_id: e.target.value })} placeholder="PAX_A910__..." className="input-touch text-xs" />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-slate-400">Comisión MP % (info, no se descuenta automáticamente)</label>
                        <input type="number" step="0.01" value={gwForm.comision_mp_porcentaje ?? 3.49} onChange={e => setGwForm({ ...gwForm, comision_mp_porcentaje: e.target.value })} className="input-touch text-xs" />
                      </div>
                    </div>
                  </div>

                  {/* Stripe */}
                  <div className="border border-purple-600/30 rounded-xl p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm flex items-center gap-2 text-purple-300"><CreditCard size={15} /> Stripe</h4>
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input type="checkbox" checked={gwForm.stripe_habilitado || false} onChange={e => setGwForm({ ...gwForm, stripe_habilitado: e.target.checked })} className="w-4 h-4 rounded" />
                        Habilitado
                      </label>
                    </div>
                    <div className="grid gap-2">
                      <div>
                        <label className="text-xs text-slate-400">Secret Key</label>
                        <div className="relative">
                          <input
                            type={gwShowStripeKey ? 'text' : 'password'}
                            value={gwForm.stripe_secret_key || ''}
                            onChange={e => setGwForm({ ...gwForm, stripe_secret_key: e.target.value })}
                            placeholder="sk_live_xxxx... o sk_test_xxxx..."
                            className="input-touch pr-10 text-xs"
                          />
                          <button onClick={() => setGwShowStripeKey(!gwShowStripeKey)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400">
                            {gwShowStripeKey ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-slate-400">Publishable Key</label>
                        <input type="text" value={gwForm.stripe_publishable_key || ''} onChange={e => setGwForm({ ...gwForm, stripe_publishable_key: e.target.value })} placeholder="pk_live_xxxx..." className="input-touch text-xs" />
                      </div>
                      <div>
                        <label className="text-xs text-slate-400">Comisión Stripe % (info)</label>
                        <input type="number" step="0.01" value={gwForm.comision_stripe_porcentaje ?? 3.6} onChange={e => setGwForm({ ...gwForm, comision_stripe_porcentaje: e.target.value })} className="input-touch text-xs" />
                      </div>
                    </div>
                  </div>

                  {/* General options */}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={gwForm.confirmacion_automatica ?? true} onChange={e => setGwForm({ ...gwForm, confirmacion_automatica: e.target.checked })} className="w-5 h-5 rounded" />
                    <span className="text-sm">Confirmación automática (polling cada 3s)</span>
                  </label>
                  <p className="text-xs text-slate-500">Si se desactiva, el cajero confirmará manualmente el pago del gateway.</p>

                  <button onClick={saveGwConfig} disabled={gwSaving} className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50">
                    <Save size={16} /> {gwSaving ? 'Guardando...' : 'Guardar Configuración de Pagos'}
                  </button>
                </div>
              )}

              {/* Boton guardar */}
              <button onClick={handleSave} disabled={loading || !form.nombre} className="btn-primary w-full text-lg mt-4 disabled:opacity-50 flex items-center justify-center gap-2">
                <Save size={20} /> {loading ? 'Guardando...' : 'Guardar Configuracion'}
              </button>
            </>
          ) : (
            <div className="card text-center text-slate-500 py-16">
              <Settings size={48} className="mx-auto mb-3 opacity-30" />
              <p>Selecciona una tienda para configurar</p>
            </div>
          )}
        </div>
      </div>}

      {/* Modal confirmar eliminacion */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="card max-w-sm w-full text-center space-y-4">
            <Trash2 size={40} className="mx-auto text-red-400" />
            <h3 className="text-lg font-bold">Eliminar Tienda</h3>
            <p className="text-slate-400">Seguro que deseas eliminar <strong>{deleteConfirm.nombre}</strong>?</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteConfirm(null)} className="btn-secondary flex-1">Cancelar</button>
              <button onClick={() => handleDelete(deleteConfirm)} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl flex-1">Eliminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
