import api from './client';

// Control de versión / despliegue (versión autoritativa en BD)
export const deployApi = {
  version: () => api.get('/deploy/version'),
  enProgreso: (data: { mensaje?: string; version?: string } = {}) => api.post('/deploy/en-progreso', data),
  completada: (data: { mensaje?: string; version?: string } = {}) => api.post('/deploy/completada', data),
};

// Auth
export const authApi = {
  login:          (email: string, password: string) => api.post('/auth/login', { email, password }),
  loginPin:       (pin: string, tienda_id: number, user_id?: number) => api.post('/auth/login-pin', { pin, tienda_id, user_id }),
  me:             () => api.get('/auth/me'),
  tiendaUsers:    (tienda_id: number)               => api.get(`/auth/tienda-users?tienda_id=${tienda_id}`),
  verifyPin:      (pin: string, tienda_id: number)  => api.post('/auth/verify-pin', { pin, tienda_id }),
};

// Users
export const usersApi = {
  list: () => api.get('/users'),
  get: (id: number) => api.get(`/users/${id}`),
  createWizard: (data: any) => api.post('/users/wizard', data),
  update: (id: number, data: any) => api.put(`/users/${id}`, data),
  toggle: (id: number) => api.patch(`/users/${id}/toggle`),
  delete: (id: number) => api.delete(`/users/${id}`),
};

// Tenants
export const tenantsApi = {
  list: () => api.get('/tenants'),
  get: (id: number) => api.get(`/tenants/${id}`),
  create: (data: any) => api.post('/tenants', data),
  update: (id: number, data: any) => api.put(`/tenants/${id}`, data),
  delete: (id: number) => api.delete(`/tenants/${id}`),
};

// Empresas
export const empresasApi = {
  list: () => api.get('/empresas'),
  get: (id: number) => api.get(`/empresas/${id}`),
  create: (data: any) => api.post('/empresas', data),
  update: (id: number, data: any) => api.put(`/empresas/${id}`, data),
  delete: (id: number) => api.delete(`/empresas/${id}`),
  uploadLogo: (id: number, file: File) => {
    const form = new FormData();
    form.append('logo', file);
    return api.post(`/empresas/${id}/upload-logo`, form);
  },
  setConfigEspecial: (id: number, data: Partial<{ mostrar_precios: boolean; precio_manual: boolean; notif_cliente_estados: boolean; empleados_enabled: boolean; campos_formulario: any; auto_cancel_horas: number; inventario_compartido: boolean; transferencias_activo: boolean; moneda: any }>) =>
    api.patch(`/empresas/${id}/config-especial`, data),
  monedaHistorial: (id: number, periodo: 'dia' | 'semana' | 'mes' | 'anio') =>
    api.get(`/empresas/${id}/moneda-historial`, { params: { periodo } }),
};

// Tiendas
export const tiendasApi = {
  list: () => api.get('/tiendas'),
  get: (id: number) => api.get(`/tiendas/${id}`),
  create: (data: any) => api.post('/tiendas', data),
  update: (id: number, data: any) => api.put(`/tiendas/${id}`, data),
  delete: (id: number) => api.delete(`/tiendas/${id}`),
};

// Categorías
export const categoriasApi = {
  list: () => api.get('/categorias'),
  get: (id: number) => api.get(`/categorias/${id}`),
  create: (data: any) => api.post('/categorias', data),
  update: (id: number, data: any) => api.put(`/categorias/${id}`, data),
  delete: (id: number) => api.delete(`/categorias/${id}`),
};

// Productos
export const productosApi = {
  list: (categoriaId?: number) => api.get('/productos', { params: { categoria_id: categoriaId } }),
  forPOS: () => api.get('/productos/pos'),
  get: (id: number) => api.get(`/productos/${id}`),
  create: (data: any) => api.post('/productos', data),
  update: (id: number, data: any) => api.put(`/productos/${id}`, data),
  delete: (id: number) => api.delete(`/productos/${id}`),
  imageSearch: (q: string) => api.get('/productos/image-search', { params: { q } }),
  getIaImagenesConfig: () => api.get('/productos/ia-imagenes-config'),
  saveIaImagenesConfig: (data: { provider?: 'pollinations' | 'openai'; openai_api_key?: string }) => api.put('/productos/ia-imagenes-config', data),
  generateImage: (prompt: string) => api.post('/productos/generate-image', { prompt }),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('image', file);
    return api.post('/productos/upload-image', form);
  },
  purgeInactive: () => api.post('/productos/purge-inactive'),
  csvTemplate: () => api.get('/productos/csv/template', { responseType: 'blob' }),
  csvImport: (file: File, update: boolean) => {
    const form = new FormData();
    form.append('file', file);
    // Catalogos grandes (miles de filas) se procesan uno por uno en el backend y pueden
    // tardar minutos — el timeout global de 10s del cliente cortaba el import a medias.
    return api.post(`/productos/csv/import?update=${update}`, form, { timeout: 300000 });
  },
  stockOtrasTiendas: (id: number) => api.get(`/productos/${id}/stock-otras-tiendas`),
};

// Apartados (reservas de inventario compartido entre tiendas)
export const apartadosApi = {
  pendientes: () => api.get('/apartados/pendientes'),
  buscarPorFolio: (folio: string) => api.get(`/apartados/folio/${encodeURIComponent(folio)}`),
  entregar: (id: number) => api.post(`/apartados/${id}/entregar`),
  cancelar: (id: number, motivo: string) => api.post(`/apartados/${id}/cancelar`, { motivo }),
};

// Ecommerce (admin)
export const ecommerceApi = {
  getConfig: () => api.get('/ecommerce/config'),
  saveConfig: (data: any) => api.put('/ecommerce/config', data),
  verificarSubdominio: (sub: string) => api.get('/ecommerce/config/verificar-subdominio', { params: { subdominio: sub } }),
  generarSubdominio: (nombre: string) => api.post('/ecommerce/config/generar-subdominio', { nombre }),
  getTemas: () => api.get('/ecommerce/config/temas'),
  uploadBanner: (file: File) => {
    const form = new FormData();
    form.append('image', file);
    return api.post('/ecommerce/config/upload-banner', form);
  },
  // Productos
  getProductoConfig: (id: number) => api.get(`/ecommerce/productos/${id}/config`),
  saveProductoConfig: (id: number, data: any) => api.put(`/ecommerce/productos/${id}/config`, data),
  bulkVisibilidad: (ids: number[], visible: boolean) => api.post('/ecommerce/productos/bulk-visibilidad', { ids, visible }),
  // Escaparate: que productos se ven en la tienda en linea y en que orden.
  listEscaparate: (params?: { buscar?: string; limit?: number }) => api.get('/ecommerce/escaparate', { params }),
  saveEscaparate: (items: { producto_id: number; visible_ecommerce?: boolean; orden_ecommerce?: number; precio_antes?: number | null }[]) =>
    api.put('/ecommerce/escaparate', { items }),
  // Pedidos
  listPedidos: (params?: any) => api.get('/ecommerce/pedidos', { params }),
  getPedido: (id: number) => api.get(`/ecommerce/pedidos/${id}`),
  updateEstado: (id: number, estado: string, notas?: string) => api.put(`/ecommerce/pedidos/${id}/estado`, { estado, notas_internas: notas }),
  // Fija precios a una solicitud de cotizacion: la manda "por cobrar" al POS.
  cotizarPedido: (id: number, data: { items: { producto_id: number; precio_unitario: number }[]; descuento?: number; notas_internas?: string; tienda_id?: number }) =>
    api.put(`/ecommerce/pedidos/${id}/cotizar`, data),
  deletePedido: (id: number) => api.delete(`/ecommerce/pedidos/${id}`),
};

// Ventas
export const ventasApi = {
  crear: (data: any) => api.post('/ventas', data),
  list: (desde?: string, hasta?: string) => api.get('/ventas', { params: { desde, hasta } }),
  get: (id: number) => api.get(`/ventas/${id}`),
  cancelar: (id: number, motivo: string) => api.post(`/ventas/${id}/cancelar`, { motivo }),
  sync: (ventas: any[]) => api.post('/ventas/sync', { ventas }),
  clientes: (q?: string) => api.get('/ventas/clientes', { params: q ? { q } : {} }),
  buscar: (q: string) => api.get('/ventas/buscar', { params: { q } }),
};

// Devoluciones
export const devolucionesApi = {
  crear: (data: any) => api.post('/devoluciones', data),
  porVenta: (ventaId: number) => api.get(`/devoluciones/venta/${ventaId}`),
  list: (desde?: string, hasta?: string) => api.get('/devoluciones', { params: { desde, hasta } }),
};

// Caja
export const cajaApi = {
  abrir: (data: any) => api.post('/caja/abrir', data),
  cerrar: (id: number, data: any) => api.post(`/caja/${id}/cerrar`, data),
  movimiento: (id: number, data: any) => api.post(`/caja/${id}/movimiento`, data),
  corteX: (id: number) => api.get(`/caja/${id}/corte-x`),
  activa: () => api.get('/caja/activa'),
  list: () => api.get('/caja'),
  reporte: (id: number) => api.get(`/caja/${id}/reporte`),
};

// Pedidos
export const pedidosApi = {
  crear: (data: any) => api.post('/pedidos', data),
  list: (estado?: string) => api.get('/pedidos', { params: { estado } }),
  pendientes: () => api.get('/pedidos/pendientes'),
  count: () => api.get('/pedidos/count'),
  get: (id: number) => api.get(`/pedidos/${id}`),
  updateEstado: (id: number, estado: string) => api.patch(`/pedidos/${id}/estado`, { estado }),
  cobrar: (id: number, pagoData: any) => api.post(`/pedidos/${id}/cobrar`, pagoData),
  cobrarParcial: (id: number, pagoData: any) => api.post(`/pedidos/${id}/cobrar-parcial`, pagoData),
  actualizarItems: (id: number, data: any) => api.put(`/pedidos/${id}/items`, data),
  cancelar: (id: number, motivo: string) => api.post(`/pedidos/${id}/cancelar`, { motivo }),
  buscarClientes: (q: string) => api.get('/pedidos/clientes/buscar', { params: { q } }),
};

// Dashboard
export const dashboardApi = {
  kpi: (desde: string, hasta: string, tiendaId?: number) =>
    api.get('/dashboard/kpi', { params: { desde, hasta, tienda_id: tiendaId } }),
  tendencia: (semanas?: number) => api.get('/dashboard/tendencia', { params: { semanas } }),
  pedidosCount: () => api.get('/dashboard/pedidos-count'),
  ventasCategoria: (desde: string, hasta: string) =>
    api.get('/dashboard/ventas-categoria', { params: { desde, hasta } }),
  ventasProducto: (desde: string, hasta: string, categoriaId?: number, limit?: number) =>
    api.get('/dashboard/ventas-producto', { params: { desde, hasta, categoria_id: categoriaId, limit } }),
  ventasUnidad: (desde: string, hasta: string) =>
    api.get('/dashboard/ventas-unidad', { params: { desde, hasta } }),
};

// Tickets
export const ticketsApi = {
  getConfig: () => api.get('/tickets/config'),
  saveConfig: (data: any) => api.post('/tickets/config', data),
  updateConfig: (id: number, data: any) => api.put(`/tickets/config/${id}`, data),
  uploadLogo: (file: File) => {
    const form = new FormData();
    form.append('logo', file);
    return api.post('/tickets/upload-logo', form);
  },
  preview: (venta: any) => api.post('/tickets/preview', { venta }),
  precuenta: (data: any) => api.post('/tickets/precuenta', data),
};

// Licencias
export const licenciasApi = {
  estado: () => api.get('/licencias/estado'),
  activar: (codigo: string, machine_fingerprint?: string) => api.post('/licencias/activar', { codigo, machine_fingerprint }),
  activarConToken: (token: string, machine_fingerprint?: string) => api.post('/licencias/activar-token', { token, machine_fingerprint }),
  heartbeat: () => api.post('/licencias/heartbeat'),
  list: () => api.get('/licencias'),
  get: (id: number) => api.get(`/licencias/${id}`),
  generarCodigo: (data: any) => api.post('/licencias/generar-codigo', data),
  generarToken: (licencia_id: number, activation_code: string) => api.post('/licencias/generar-token', { licencia_id, activation_code }),
  suspender: (id: number) => api.post(`/licencias/${id}/suspender`),
  reactivar: (id: number) => api.post(`/licencias/${id}/reactivar`),
  activarDirecto: (id: number, data: any) => api.post(`/licencias/${id}/activar-directo`, data),
  update: (id: number, data: any) => api.put(`/licencias/${id}`, data),
  delete: (id: number) => api.delete(`/licencias/${id}`),
};

// Materia Prima
export const materiaPrimaApi = {
  list: () => api.get('/materia-prima'),
  get: (id: number) => api.get(`/materia-prima/${id}`),
  create: (data: any) => api.post('/materia-prima', data),
  update: (id: number, data: any) => api.put(`/materia-prima/${id}`, data),
  delete: (id: number) => api.delete(`/materia-prima/${id}`),
  deleteAll: () => api.post('/materia-prima/delete-all'),
  csvTemplate: () => api.get('/materia-prima/csv/template', { responseType: 'blob' }),
  csvExport: () => api.get('/materia-prima/csv/export', { responseType: 'blob' }),
  csvImport: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/materia-prima/csv/import', form);
  },
};

// Inventario
export const inventarioApi = {
  listStock: (tiendaId?: number) => api.get('/inventario/stock', { params: tiendaId ? { tienda_id: tiendaId } : undefined }),
  listMovimientos: () => api.get('/inventario/movimientos'),
  getMovimientos: (productoId: number) => api.get(`/inventario/movimientos/${productoId}`),
  registrarMovimiento: (data: any) => api.post('/inventario/movimiento', data),
  updateProducto: (id: number, data: any) => api.put(`/inventario/producto/${id}`, data),
  csvTemplate: () => api.get('/inventario/csv/template', { responseType: 'blob' }),
  csvExport: (tiendaId?: number) => api.get('/inventario/csv/export', { responseType: 'blob', params: tiendaId ? { tienda_id: tiendaId } : undefined }),
  csvImport: (file: File, tiendaId?: number) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/inventario/csv/import', form, { params: tiendaId ? { tienda_id: tiendaId } : undefined });
  },
  vistaGeneral: () => api.get('/inventario/vista-general'),
};

// Transferencias directas de inventario entre tiendas (misma empresa)
export const transferenciasApi = {
  crear: (data: { tienda_destino_id: number; producto_id: number; cantidad: number; notas?: string }) =>
    api.post('/transferencias', data),
  pendientesRecibir: () => api.get('/transferencias/pendientes-recibir'),
  enviadas: () => api.get('/transferencias/enviadas'),
  buscarPorFolio: (folio: string) => api.get(`/transferencias/folio/${encodeURIComponent(folio)}`),
  recibir: (id: number) => api.post(`/transferencias/${id}/recibir`),
  cancelar: (id: number, motivo: string) => api.post(`/transferencias/${id}/cancelar`, { motivo }),
};

// Print
export const printApi = {
  print: (content: string, config?: any) => api.post('/print', { content, config }),
  queue: () => api.get('/print/queue'),
};

// Menu Digital
export const menuDigitalApi = {
  getStatus:       (tiendaId: number) => api.get(`/menu-digital/config/${tiendaId}`),
  updateConfig:    (tiendaId: number, data: any) => api.put(`/menu-digital/config/${tiendaId}`, data),
  regenerateKey:   (tiendaId: number) => api.post(`/menu-digital/config/${tiendaId}/regenerate-key`),
  publish:         (tiendaId: number) => api.post(`/menu-digital/publish/${tiendaId}`),
  getServerInfo:   () => api.get('/menu-digital/server-info'),
  getLogs:         (tiendaId: number) => api.get(`/menu-digital/logs/${tiendaId}`),
  getPendingOrders:(tiendaId: number) => api.get(`/menu-digital/orders/${tiendaId}`),
  updateOrder:     (orderId: number, status: string, tiendaId: number) =>
    api.patch(`/menu-digital/orders/${orderId}/status`, { status, tienda_id: tiendaId }),
  // Public (no auth required - called directly)
  getPublicMenu:   (slug: string) => api.get(`/menu-digital/view/${slug}`),
  createOrder:     (slug: string, data: any) => api.post(`/menu-digital/view/${slug}/order`, data),
  getOrderStatus:  (token: string) => api.get(`/menu-digital/order-status/${token}`),
};

// Mesas
export const mesasApi = {
  list: () => api.get('/mesas'),
  create: (data: any) => api.post('/mesas', data),
  update: (id: number, data: any) => api.put(`/mesas/${id}`, data),
  remove: (id: number) => api.delete(`/mesas/${id}`),
  getAsignaciones: () => api.get('/mesas/asignaciones'),
  asignar: (mesa_id: number, user_id: number, user_nombre: string) =>
    api.post(`/mesas/${mesa_id}/asignar`, { user_id, user_nombre }),
  desasignar: (mesa_id: number) => api.delete(`/mesas/${mesa_id}/asignar`),
  getJuntas: () => api.get('/mesas/juntas'),
  juntar: (mesa_principal_id: number, mesa_secundaria_id: number) =>
    api.post('/mesas/juntar', { mesa_principal_id, mesa_secundaria_id }),
  separar: (mesa_principal_id: number, mesa_secundaria_id: number) =>
    api.post('/mesas/separar', { mesa_principal_id, mesa_secundaria_id }),
};

// Self Order
export const selfOrderApi = {
  // Public (customer phone — no auth needed)
  getTienda: (tienda_id: number, mesa_numero: number) =>
    api.get(`/public/self-order/${tienda_id}/${mesa_numero}`),
  getMenu: (tienda_id: number) =>
    api.get(`/public/self-order/${tienda_id}/menu/productos`),
  crearPedido: (tienda_id: number, mesa_numero: number, data: any) =>
    api.post(`/public/self-order/${tienda_id}/${mesa_numero}/pedido`, data),
  getStatus: (token: string) =>
    api.get(`/public/self-order/status/${token}`),
  responderEncuesta: (token: string, data: any) =>
    api.post(`/public/self-order/encuesta/${token}`, data),
  getTiendaBySlug: (slug: string, mesa_numero: number) =>
    api.get(`/public/self-order/s/${slug}/${mesa_numero}`),
  getMenuBySlug: (slug: string) =>
    api.get(`/public/self-order/s/${slug}/menu/productos`),
  crearPedidoBySlug: (slug: string, mesa_numero: number, data: any) =>
    api.post(`/public/self-order/s/${slug}/${mesa_numero}/pedido`, data),
  // Protected (mesero/admin in POS)
  confirmar: (pedido_id: number) => api.post(`/self-order/pedidos/${pedido_id}/confirmar`),
  rechazar: (pedido_id: number, motivo: string) =>
    api.post(`/self-order/pedidos/${pedido_id}/rechazar`, { motivo }),
  kpis: (desde?: string, hasta?: string) =>
    api.get('/self-order/kpis', { params: { desde, hasta } }),
};

// Encuestas
export const encuestasApi = {
  list: (limit?: number) => api.get('/encuestas', { params: { limit } }),
  kpis: (desde?: string, hasta?: string) =>
    api.get('/encuestas/kpis', { params: { desde, hasta } }),
};

// Pasarelas de Pago
export const pagosGatewayApi = {
  getConfig:        () => api.get('/pagos-gateway/config'),
  saveConfig:       (data: any) => api.put('/pagos-gateway/config', data),
  // MP QR
  crearQrMP:        (body: any) => api.post('/pagos-gateway/mp/qr', body),
  getEstadoMP:      (externalId: string) => api.get(`/pagos-gateway/mp/estado/${externalId}`),
  // MP Point
  crearPointMP:     (body: any) => api.post('/pagos-gateway/mp/point', body),
  getEstadoPoint:   (intentId: string) => api.get(`/pagos-gateway/mp/point/${intentId}`),
  // Stripe
  crearStripeIntent:(body: any) => api.post('/pagos-gateway/stripe/intent', body),
  getEstadoStripe:  (intentId: string) => api.get(`/pagos-gateway/stripe/estado/${intentId}`),
  // History
  getTransacciones: (limit?: number) => api.get('/pagos-gateway/transacciones', { params: { limit } }),
};

// Backup / Mantenimiento
export const backupApi = {
  getConfig:   () => api.get('/backup/config'),
  updateConfig:(data: any) => api.put('/backup/config', data),
  getLogs:     () => api.get('/backup/logs'),
  listFiles:   () => api.get('/backup/files'),
  ejecutar:    (tipo: 'db' | 'excel' | 'completo', tienda_id?: number) => api.post('/backup/ejecutar', { tipo, tienda_id }),
  download:    (filename: string) => api.get(`/backup/download/${filename}`, { responseType: 'blob' }),
  deleteLog:    (id: number) => api.delete(`/backup/${id}`),
  limpiarDemo:  (data: { ventas: boolean; pedidos: boolean; caja: boolean; inventario: boolean; productos?: boolean; categorias?: boolean }) =>
    api.post('/backup/limpiar-demo', data),
  testSftp:     () => api.post('/backup/test-sftp', {}, { timeout: 15000 }),
  validar:      (filename: string) => api.post('/backup/validar', { filename }),
  restaurar:    (filename: string) => api.post('/backup/restaurar', { filename }),
  importFile:   (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/backup/import', form);
  },
};

// Logística
export const logisticaApi = {
  getRepartidores: () => api.get('/logistica/repartidores'),
  createRepartidor: (data: any) => api.post('/logistica/repartidores', data),
  updateRepartidor: (id: number, data: any) => api.put(`/logistica/repartidores/${id}`, data),
  toggleRepartidor: (id: number) => api.patch(`/logistica/repartidores/${id}/toggle`),
  asignar: (pedido_id: number, repartidor_id: number) =>
    api.post('/logistica/asignar', { pedido_id, repartidor_id }),
  getEntregas: (params?: any) => api.get('/logistica/entregas', { params }),
  getEntregaByPedido: (pedido_id: number) => api.get(`/logistica/entregas/pedido/${pedido_id}`),
  updateEstado: (id: number, estado: string, notas?: string) =>
    api.patch(`/logistica/entregas/${id}/estado`, { estado, notas }),
  getConfig: () => api.get('/logistica/config'),
  upsertConfig: (data: any) => api.put('/logistica/config', data),
  getMetricas: (desde: string, hasta: string) =>
    api.get('/logistica/metricas', { params: { desde, hasta } }),
  getLogNotif: (pedido_id?: number) =>
    api.get('/logistica/notif-log', { params: pedido_id ? { pedido_id } : {} }),
  getRepartidorView: (token: string) => api.get(`/public/logistica/${token}`),
  updateEstadoByToken: (token: string, entrega_id: number, estado: string, notas?: string) =>
    api.patch(`/public/logistica/${token}/entrega/${entrega_id}`, { estado, notas }),
};

// Control y Liquidacion de Repartidores (opcional por tienda; lo habilita el superadmin)
export const repartidoresCtlApi = {
  estado: () => api.get('/repartidores-control/estado'),
  repartidores: () => api.get('/repartidores-control/repartidores'),
  crearRepartidor: (data: { nombre: string; telefono?: string }) => api.post('/repartidores-control/repartidores', data),
  actualizarRepartidor: (id: number, data: any) => api.put(`/repartidores-control/repartidores/${id}`, data),
  regenerarCodigo: (id: number) => api.post(`/repartidores-control/repartidores/${id}/regenerar-codigo`),
  asignar: (data: { codigo?: string; repartidor_id?: number; venta_id?: number; folio?: string; folio_offline?: string; origen?: string }) =>
    api.post('/repartidores-control/asignar', data),
  reasignar: (id: number, data: { codigo?: string; repartidor_id?: number; motivo?: string }) =>
    api.post(`/repartidores-control/asignaciones/${id}/reasignar`, data),
  quitar: (id: number, motivo: string) => api.post(`/repartidores-control/asignaciones/${id}/quitar`, { motivo }),
  tablero: () => api.get('/repartidores-control/tablero'),
  pendientes: (repartidorId: number) => api.get(`/repartidores-control/repartidores/${repartidorId}/pendientes`),
  // Con `conteo` ({ "500": 2, "100": 3 }) el servidor calcula lo recibido sumando billetes y monedas.
  liquidar: (data: { repartidor_id: number; asignacion_ids: number[]; efectivo_recibido?: number; conteo?: Record<string, number>; notas?: string }) =>
    api.post('/repartidores-control/liquidar', data),
  liquidaciones: (params?: any) => api.get('/repartidores-control/liquidaciones', { params }),
  liquidacion: (id: number) => api.get(`/repartidores-control/liquidaciones/${id}`),
  historial: (params?: any) => api.get('/repartidores-control/historial', { params }),
};

// Servicios, kits, sesiones y saldos de clientes (banderas de empresa que enciende el superadmin)
export const serviciosApi = {
  estado: () => api.get('/servicios/estado'),
  // Plantillas por giro (solo superadmin) y primeros pasos del administrador
  plantillas: (empresa_id?: number) => api.get('/servicios/plantillas', { params: empresa_id ? { empresa_id } : {} }),
  aplicarPlantilla: (data: { empresa_id: number; clave: string | null; tienda_ids?: number[] }) => api.post('/servicios/plantillas/aplicar', data),
  primerosPasos: () => api.get('/servicios/primeros-pasos'),
  catalogo: () => api.get('/servicios/catalogo'),
  producto: (id: number) => api.get(`/servicios/productos/${id}`),
  guardarProducto: (id: number, data: any) => api.put(`/servicios/productos/${id}`, data),
  guardarComponentes: (id: number, data: any) => api.put(`/servicios/productos/${id}/componentes`, data),
  empleadas: () => api.get('/servicios/empleadas'),
  buscarClientes: (q: string) => api.get('/servicios/clientes', { params: { q } }),
  crearCliente: (data: any) => api.post('/servicios/clientes', data),
  ficha: (id: number) => api.get(`/servicios/clientes/${id}`),
  actualizarCliente: (id: number, data: any) => api.put(`/servicios/clientes/${id}`, data),
  abonar: (id: number, data: any) => api.post(`/servicios/clientes/${id}/abonos`, data),
  ajustarSaldo: (id: number, data: any) => api.post(`/servicios/clientes/${id}/ajustes`, data),
  cancelarPaquete: (id: number) => api.put(`/servicios/paquetes/${id}/cancelar`),
  atenciones: (params: { desde?: string; hasta?: string; empleado_id?: number }) =>
    api.get('/servicios/reportes/atenciones', { params }),
};

// Comisiones de empleadas y repartidores (bandera de empresa `comisiones_enabled`)
export const comisionesApi = {
  reglas: () => api.get('/comisiones/reglas'),
  crearRegla: (data: any) => api.post('/comisiones/reglas', data),
  actualizarRegla: (id: number, data: any) => api.put(`/comisiones/reglas/${id}`, data),
  eliminarRegla: (id: number) => api.delete(`/comisiones/reglas/${id}`),
  simular: (data: any) => api.post('/comisiones/simular', data),
  avance: (tipo: 'empleado' | 'repartidor', id: number) => api.get(`/comisiones/avance/${tipo}/${id}`),
  config: () => api.get('/comisiones/config'),
  guardarConfig: (data: any) => api.put('/comisiones/config', data),
  liquidaciones: (periodo?: string) => api.get('/comisiones/liquidaciones', { params: { periodo } }),
  calcular: (data: any) => api.post('/comisiones/liquidaciones/calcular', data),
  liquidacion: (id: number) => api.get(`/comisiones/liquidaciones/${id}`),
  ajuste: (id: number, data: any) => api.post(`/comisiones/liquidaciones/${id}/ajustes`, data),
  cerrar: (id: number) => api.put(`/comisiones/liquidaciones/${id}/cerrar`),
  reabrir: (id: number) => api.put(`/comisiones/liquidaciones/${id}/reabrir`),
  pagar: (id: number, data?: any) => api.put(`/comisiones/liquidaciones/${id}/pagar`, data || {}),
};

// Tienda en linea WooCommerce (bandera de empresa `woocommerce_enabled`)
export const woocommerceApi = {
  estado: () => api.get('/woocommerce/estado'),
  guardarConfig: (data: any) => api.put('/woocommerce/config', data),
  secretoWebhook: () => api.get('/woocommerce/webhook-secreto'),
  probar: () => api.post('/woocommerce/probar'),
  emparejar: () => api.post('/woocommerce/emparejar'),
  parejas: () => api.get('/woocommerce/parejas'),
  buscar: (q: string) => api.get('/woocommerce/buscar', { params: { q } }),
  emparejarManual: (data: any) => api.post('/woocommerce/parejas', data),
  quitarPareja: (productoId: number) => api.delete(`/woocommerce/parejas/${productoId}`),
  sincronizar: (forzar = false) => api.post('/woocommerce/sincronizar', { forzar }),
  traerPedidos: () => api.post('/woocommerce/pedidos/traer'),
  reintentar: (id: number) => api.post(`/woocommerce/pedidos/${id}/reintentar`),
};

// Bascula de autoservicio (frutas y verduras)
export const basculaApi = {
  getConfig: (tiendaId: number) => api.get(`/bascula/config/${tiendaId}`),
  updateConfig: (tiendaId: number, data: any) => api.put(`/bascula/config/${tiendaId}`, data),
  regenerateToken: (tiendaId: number) => api.post(`/bascula/config/${tiendaId}/regenerate-token`),
  getProductos: (tiendaId: number) => api.get(`/bascula/productos/${tiendaId}`),
  registrarPesaje: (data: { tienda_id: number; producto_id: number; peso_kg: number }) =>
    api.post('/bascula/pesaje', data),
  // Cajon de dinero por la nube (respaldo; el camino normal es el puente local)
  abrirCajon: (tiendaId: number) => api.post(`/bascula/cajon/${tiendaId}/abrir`),
  bridgeDisponible: () => api.get('/bascula/bridge/disponible'),
};

// Perfiles de Negocio
export const perfilesApi = {
  getActivo:      ()                     => api.get('/perfiles/activo'),
  activar:        (perfil_clave: string) => api.post('/perfiles/activar', { perfil_clave }),
  desactivar:     (clave: string)        => api.delete(`/perfiles/desactivar/${clave}`),
  alertasStock:   (modulo?: string)      => api.get('/perfiles/alertas-stock', { params: modulo ? { modulo } : {} }),
  resumenModulo:  (modulo: string)       => api.get(`/perfiles/resumen/${modulo}`),
  stockPorModulo: (modulo?: string)      => api.get('/inventario/stock-modulo', { params: modulo ? { modulo } : {} }),
};

// Empleados + Asistencia Biométrica
export const empleadosApi = {
  list:           ()                        => api.get('/empleados'),
  create:         (d: any)                  => api.post('/empleados', d),
  update:         (id: number, d: any)      => api.put(`/empleados/${id}`, d),
  toggle:         (id: number)              => api.patch(`/empleados/${id}/toggle`),
  clearHuella:    (id: number)              => api.delete(`/empleados/${id}/huella`),
  getHorario:     (id: number)              => api.get(`/empleados/${id}/horario`),
  setHorario:     (id: number, h: any[])    => api.put(`/empleados/${id}/horario`, { horarios: h }),
  getAsistencias: (params?: any)            => api.get('/empleados/asistencia', { params }),
  manual:         (d: any)                  => api.post('/empleados/asistencia/manual', d),
  delRegistro:    (id: number)              => api.delete(`/empleados/asistencia/${id}`),
  kpis:           (desde?: string, hasta?: string) => api.get('/empleados/asistencia/kpis', { params: { desde, hasta } }),
  getBioConfig:   ()                        => api.get('/empleados/biometrico/config'),
  putBioConfig:   (d: any)                  => api.put('/empleados/biometrico/config', d),
  regenToken:     ()                        => api.patch('/empleados/biometrico/regenerar-token'),
};

// Mantenimiento en sitio (solo instalacion local; en la nube devuelve 404)
export const mantenimientoApi = {
  estado:      ()                 => api.get('/mantenimiento/estado'),
  respaldos:   ()                 => api.get('/mantenimiento/respaldos'),
  trabajo:     (id: string)       => api.get(`/mantenimiento/trabajo/${id}`),
  respaldar:   (d: { etiqueta?: string; sin_excel?: boolean; sin_imagenes?: boolean } = {}) =>
                                     api.post('/mantenimiento/respaldar', d),
  excel:       ()                 => api.post('/mantenimiento/excel'),
  imagenes:    (arreglar = false) => api.post('/mantenimiento/imagenes', { arreglar }),
  ajustes:     ()                 => api.post('/mantenimiento/ajustes'),
  revertir:    (respaldo: string) => api.post('/mantenimiento/revertir', { respaldo }),
  // El servidor espera hasta 20 s al origen de actualizaciones; con los 10 s del
  // cliente la pantalla se rendia antes de saber la respuesta.
  actualizacion: (forzar = false) =>
    api.get('/mantenimiento/actualizacion', { params: forzar ? { forzar: 1 } : {}, timeout: 30000 }),
  // Esta llamada no regresa hasta que el paquete bajo y se verifico. Con el
  // timeout global la pantalla decia "no se pudo" mientras el equipo si seguia
  // actualizando por detras.
  actualizar:  (paquete?: string) =>
    api.post('/mantenimiento/actualizar', paquete ? { paquete } : {}, { timeout: 25 * 60 * 1000 }),
};

// Asistente de negocio (opcional por empresa o tienda; lo habilita el superadmin)
export const asistenteIaApi = {
  estado: () => api.get('/asistente-ia/estado'),
  chat: (mensajes: { rol: 'usuario' | 'asistente'; texto: string }[]) =>
    api.post('/asistente-ia/chat', { mensajes }, { timeout: 240000 }),
  config: (empresa_id: number, tienda_id?: number | null) =>
    api.get('/asistente-ia/config', { params: { empresa_id, ...(tienda_id ? { tienda_id } : {}) } }),
  guardar: (data: any) => api.put('/asistente-ia/config', data),
  heredar: (empresa_id: number, tienda_id: number) =>
    api.delete('/asistente-ia/config', { params: { empresa_id, tienda_id } }),
  probar: (data: any) => api.post('/asistente-ia/probar', data, { timeout: 90000 }),
};

// Cobro de suscripción en línea (bandera de empresa `cobro_enabled`; la configuración es solo del superadmin)
export const cobroApi = {
  estado: () => api.get('/cobro/estado'),
  consentimiento: (params: { accion: 'contratar' | 'cambiar_plan' | 'reanudar'; plan?: string; periodicidad?: 'mensual' | 'anual' }) =>
    api.get('/cobro/consentimiento', { params }),
  suscribir: (data: { plan: string; periodicidad: 'mensual' | 'anual'; factura?: boolean }) => api.post('/cobro/suscribir', data),
  confirmar: (sesion: string) => api.post('/cobro/confirmar', { sesion }),
  cancelar: () => api.post('/cobro/cancelar'),
  reanudar: () => api.post('/cobro/reanudar'),
  cambiarPlan: (plan: string) => api.post('/cobro/cambiar-plan', { plan }),
  portal: () => api.post('/cobro/portal'),
  preferencias: (data: { whatsapp_avisos: boolean }) => api.put('/cobro/preferencias', data),
  datosFiscales: (data: any) => api.put('/cobro/datos-fiscales', data),
  facturar: (pagoId: number) => api.post(`/cobro/pagos/${pagoId}/facturar`, {}, { timeout: 60000 }),
  descargar: (pagoId: number, formato: 'pdf' | 'xml') =>
    api.get(`/cobro/pagos/${pagoId}/cfdi/${formato}`, { responseType: 'blob', timeout: 60000 }),
  // Superadmin
  config: () => api.get('/cobro/admin/config'),
  guardarConfig: (data: any) => api.put('/cobro/admin/config', data),
  probar: (que: 'stripe' | 'facturacion' | 'correo' | 'whatsapp', para?: string) =>
    api.post(`/cobro/admin/probar/${que}`, para ? { para } : {}, { timeout: 60000 }),
  plantillasWhatsapp: (crear: boolean) => api.post('/cobro/admin/whatsapp/plantillas', { crear }, { timeout: 60000 }),
  planes: () => api.get('/cobro/admin/planes'),
  crearPlan: (data: any) => api.post('/cobro/admin/planes', data),
  guardarPlan: (clave: string, data: any) => api.put(`/cobro/admin/planes/${clave}`, data),
  suscripciones: () => api.get('/cobro/admin/suscripciones'),
  cancelarSuscripcion: (empresaId: number) => api.post(`/cobro/admin/suscripciones/${empresaId}/cancelar`),
  pagos: () => api.get('/cobro/admin/pagos'),
  reintentarFactura: (pagoId: number) => api.post(`/cobro/admin/pagos/${pagoId}/reintentar`, {}, { timeout: 60000 }),
  porAjustar: () => api.get('/cobro/admin/facturas-por-ajustar'),
  atender: (pagoId: number, data: { resultado: 'cancelada' | 'nota_credito'; nota?: string }) =>
    api.post(`/cobro/admin/pagos/${pagoId}/atender`, data),
  cancelarCfdi: (pagoId: number, motivo: '02' | '03') =>
    api.post(`/cobro/admin/pagos/${pagoId}/cancelar-cfdi`, { motivo }, { timeout: 60000 }),
};
