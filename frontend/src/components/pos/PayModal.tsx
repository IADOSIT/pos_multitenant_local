import { useState, useRef, useEffect, useCallback } from 'react';
import { usePOSStore, ultimaCajaConocida } from '../../store/pos.store';
import { useAuthStore } from '../../store/auth.store';
import { offlineActions } from '../../store/offline.store';
import { ventasApi, ticketsApi, pedidosApi, pagosGatewayApi, cajaApi, empresasApi } from '../../api/endpoints';
import { resolveUploadUrl } from '../../api/client';
import { guardarConfigTicket, configTicketCache, ticketOfflineRaw } from '../../utils/ticketOffline';
import { abrirCajon, debeAbrirPorVenta } from '../../api/puenteLocal';
import { printTicket } from '../../utils/printTicket';
import { money } from '../../utils/money';
import { avisarVentaCobrada } from '../../utils/ventaCobrada';
import { useRepartidoresCtlStore } from '../../store/repartidoresCtl.store';
import { useServiciosStore, faltaParaCobrar } from '../../store/servicios.store';
import { ClienteServicioChip } from './ServiciosPOS';
import toast from 'react-hot-toast';
import { X, DollarSign, CreditCard, ArrowRightLeft, Banknote, Printer, ShoppingBag, Wifi, Smartphone, RotateCw, CheckCircle2, XCircle, Wallet } from 'lucide-react';

interface Props {
  onClose: (mantenerAbierta?: boolean) => void;
  isOnline: boolean;
  pedido?: any; // si se pasa, cobrar este pedido en lugar del carrito
  cajaManaged?: boolean; // caja_auto_enabled o caja_ocultar_ui — si no hay caja, intentar abrir
  inline?: boolean; // true = embebido en un panel (modo retail), sin overlay ni encabezado
  disabled?: boolean; // true = sin productos: mostrar controles visibles pero inactivos, en $0
}

type MetodoPago = 'efectivo' | 'tarjeta' | 'transferencia' | 'mixto' | 'mp_qr' | 'mp_point' | 'stripe';

// Navegación por teclado ESPACIAL dentro del panel de cobro (modo retail):
// ↑/↓ pasan a la sección de arriba/abajo, ←/→ se mueven dentro de la fila.
function payFocusables(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>('button, input')).filter(
    (el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null,
  );
}
function paySpatialNext(panel: HTMLElement, dir: 'up' | 'down' | 'left' | 'right'): HTMLElement | null {
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !panel.contains(cur)) return payFocusables(panel)[0] || null;
  const c = cur.getBoundingClientRect();
  const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const el of payFocusables(panel)) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2, ey = r.top + r.height / 2;
    const dx = ex - cx, dy = ey - cy;
    if (dir === 'down' && dy <= 2) continue;
    if (dir === 'up' && dy >= -2) continue;
    if (dir === 'right' && dx <= 2) continue;
    if (dir === 'left' && dx >= -2) continue;
    const score = (dir === 'up' || dir === 'down') ? Math.abs(dy) + Math.abs(dx) * 3 : Math.abs(dx) + Math.abs(dy) * 3;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

export default function PayModal({ onClose, isOnline, pedido, cajaManaged, inline, disabled }: Props) {
  const { cart, getSubtotal, getImpuestos, getTotal, clearCart, cajaActiva, setCajaActiva, tipoServicio, notaPedido, clienteNombre, clienteTelefono, clienteDireccion } = usePOSStore();
  const { user } = useAuthStore();

  // Precio manual — modo PEDIDO (cobrar mesa/pedido existente): pedido.detalles no vive en el
  // carrito de Zustand, así que aquí SÍ se captura el precio en este mismo modal.
  // Modo CARRITO (venta directa/mesa nueva): el precio manual ya se captura en CartPanel antes
  // de llegar aquí — cada item del carrito trae su propio item.precioManual, y CartPanel ya
  // bloquea "Cobrar" si falta algún precio, así que este modal solo lee lo que ya viene resuelto.
  const itemsParaPrecio: { id: string | number; nombre: string; cantidad: number }[] = pedido
    ? (pedido.detalles || []).map((d: any) => ({ id: d.id, nombre: d.producto_nombre, cantidad: Number(d.cantidad) }))
    : [];

  const [cfgEspecial, setCfgEspecial] = useState<{ precio_manual: boolean }>({ precio_manual: false });
  const [preciosManual, setPreciosManual] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    itemsParaPrecio.forEach((it) => { init[it.id] = ''; });
    return init;
  });

  useEffect(() => {
    if (user?.empresa_id) {
      empresasApi.get(user.empresa_id)
        .then((r) => setCfgEspecial({ precio_manual: r.data?.config_especial?.precio_manual === true }))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.empresa_id]);

  // Solo aplica el flujo de captura separado en modo pedido — en modo carrito ya viene resuelto
  const precioManualActivo = cfgEspecial.precio_manual && !!pedido;

  const todosPreciosIngresados = !precioManualActivo || itemsParaPrecio.every((it) => {
    const v = preciosManual[it.id];
    return v !== undefined && v !== '' && !isNaN(parseFloat(v)) && parseFloat(v) >= 0;
  });

  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [pagoEfectivo, setPagoEfectivo] = useState('');
  const [pagoTarjeta, setPagoTarjeta] = useState('');
  const [pagoTransferencia, setPagoTransferencia] = useState('');
  const [loading, setLoading] = useState(false);
  const [ventaCompletada, setVentaCompletada] = useState<any>(null);
  const [propina, setPropina] = useState(0);
  const [propinaCustom, setPropinaCustom] = useState('');
  const [ticketCfg, setTicketCfg] = useState<any>(null);
  const ticketRawRef = useRef<string>('');
  const totalBase = precioManualActivo
    ? itemsParaPrecio.reduce((sum, it) => sum + (parseFloat(preciosManual[it.id] || '0') || 0) * it.cantidad, 0)
    : (pedido ? Number(pedido.total) : getTotal());
  const totalVenta = totalBase + propina;
  // Saldo a favor del cliente (modulo de servicios, solo con red y en venta directa).
  // `total` es lo que falta por cobrar: todo el cobro de abajo trabaja sobre ese resto.
  const svcSaldos = useServiciosStore((s) => s.saldos);
  const svcCliente = useServiciosStore((s) => s.cliente);
  const [usarSaldo, setUsarSaldo] = useState(false);
  const saldoDisponible = !pedido && isOnline && svcSaldos && svcCliente ? Math.max(0, Number(svcCliente.saldo) || 0) : 0;
  const pagoSaldo = usarSaldo && saldoDisponible > 0 ? Math.round(Math.min(saldoDisponible, totalVenta) * 100) / 100 : 0;
  const total = pagoSaldo > 0 ? Math.max(0, Math.round((totalVenta - pagoSaldo) * 100) / 100) : totalVenta;
  useEffect(() => { setUsarSaldo(false); }, [svcCliente?.id]);

  // Gateway state
  const [gwConfig, setGwConfig] = useState<any>(null);
  const [gwQrDataUrl, setGwQrDataUrl] = useState<string>('');
  const [gwExternalId, setGwExternalId] = useState<string>('');
  const [gwIntentId, setGwIntentId] = useState<string>('');
  const [gwEstado, setGwEstado] = useState<'idle' | 'pending' | 'processing' | 'approved' | 'rejected' | 'cancelled'>('idle');
  const gwPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gwTransaccionIdRef = useRef<number>(0);

  const stopGwPoll = useCallback(() => {
    if (gwPollRef.current) { clearInterval(gwPollRef.current); gwPollRef.current = null; }
  }, []);

  useEffect(() => {
    if (isOnline) {
      pagosGatewayApi.getConfig().then(r => setGwConfig(r.data)).catch(() => {});
      ticketsApi.getConfig().then(r => { setTicketCfg(r.data); guardarConfigTicket(r.data); }).catch(() => {});
    } else {
      // Sin red: la ultima config bajada es la que se usa para imprimir offline.
      setTicketCfg(configTicketCache());
    }
    return () => stopGwPoll();
  }, [isOnline, stopGwPoll]);

  const folio = pedido?.folio || `POS-${Date.now()}`;

  const cambio = metodo === 'efectivo' ? Math.max(0, Number(pagoEfectivo || 0) - total) : 0;

  const addDenom = (d: number) => {
    if (metodo === 'tarjeta') {
      setPagoTarjeta((prev) => String(Math.round((Number(prev || 0) + d) * 100) / 100));
    } else if (metodo === 'transferencia') {
      setPagoTransferencia((prev) => String(Math.round((Number(prev || 0) + d) * 100) / 100));
    } else {
      setPagoEfectivo((prev) => String(Math.round((Number(prev || 0) + d) * 100) / 100));
    }
  };
  // Tras tocar un billete CON MOUSE, el foco salta al importe (con teclado se conserva
  // para poder seguir navegando con flechas). e.detail === 0 ⇒ activado por teclado.
  const focarImporte = () => (document.querySelector('#retail-pago-panel input[inputmode="decimal"]') as HTMLInputElement | null)?.focus();

  const canPay = () => {
    if (precioManualActivo && (!todosPreciosIngresados || total <= 0)) return false;
    if (metodo === 'efectivo') return Number(pagoEfectivo || 0) >= total;
    if (metodo === 'tarjeta' || metodo === 'transferencia') return true;
    if (metodo === 'mixto') {
      return (Number(pagoEfectivo || 0) + Number(pagoTarjeta || 0) + Number(pagoTransferencia || 0)) >= total;
    }
    if (metodo === 'mp_qr' || metodo === 'mp_point' || metodo === 'stripe') {
      return gwEstado === 'approved'; // only allow confirm when gateway approved
    }
    return false;
  };

  // ── Gateway helpers ──────────────────────────────────────────────────────────

  const iniciarQrMP = async () => {
    setLoading(true);
    setGwEstado('pending');
    setGwQrDataUrl('');
    setGwExternalId('');
    stopGwPoll();
    try {
      const items = pedido
        ? pedido.detalles?.map((d: any) => ({ sku: d.sku, nombre: d.producto_nombre, precio: precioManualActivo ? (parseFloat(preciosManual[d.id] || '0') || 0) : Number(d.precio), cantidad: Number(d.cantidad) }))
        : cart.map(i => ({ sku: i.sku, nombre: i.nombre, precio: i.precioManual ?? i.precio, cantidad: i.cantidad }));
      const { data } = await pagosGatewayApi.crearQrMP({ total, folio, items });
      setGwExternalId(data.external_id);
      gwTransaccionIdRef.current = data.transaccion_id;
      // Generate QR code image from qr_data string (qrcode se carga bajo demanda)
      const { default: QRCode } = await import('qrcode');
      const dataUrl = await QRCode.toDataURL(data.qr_data, { width: 250, margin: 2 });
      setGwQrDataUrl(dataUrl);
      // Start polling
      gwPollRef.current = setInterval(async () => {
        try {
          const { data: st } = await pagosGatewayApi.getEstadoMP(data.external_id);
          if (st.estado === 'approved') {
            setGwEstado('approved');
            stopGwPoll();
            toast.success('¡Pago aprobado por MercadoPago!');
          } else if (st.estado === 'rejected' || st.estado === 'cancelled') {
            setGwEstado('rejected');
            stopGwPoll();
            toast.error('Pago rechazado / cancelado');
          }
        } catch {}
      }, 3000);
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Error al crear QR MP');
      setGwEstado('idle');
    } finally {
      setLoading(false);
    }
  };

  const iniciarPointMP = async () => {
    setLoading(true);
    setGwEstado('pending');
    setGwIntentId('');
    stopGwPoll();
    try {
      const { data } = await pagosGatewayApi.crearPointMP({ total, folio });
      setGwIntentId(data.intent_id);
      gwTransaccionIdRef.current = data.transaccion_id;
      toast.success('Solicitud enviada al terminal Point');
      gwPollRef.current = setInterval(async () => {
        try {
          const { data: st } = await pagosGatewayApi.getEstadoPoint(data.intent_id);
          if (st.estado === 'approved') {
            setGwEstado('approved');
            stopGwPoll();
            toast.success('¡Pago aprobado en terminal!');
          } else if (st.estado === 'cancelled' || st.estado === 'rejected') {
            setGwEstado('rejected');
            stopGwPoll();
            toast.error('Pago cancelado en terminal');
          } else if (st.estado === 'processing') {
            setGwEstado('processing');
          }
        } catch {}
      }, 3000);
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Error al enviar a terminal MP Point');
      setGwEstado('idle');
    } finally {
      setLoading(false);
    }
  };

  const iniciarStripe = async () => {
    setLoading(true);
    setGwEstado('pending');
    setGwIntentId('');
    stopGwPoll();
    try {
      const { data } = await pagosGatewayApi.crearStripeIntent({ total, folio });
      setGwIntentId(data.intent_id);
      gwTransaccionIdRef.current = data.transaccion_id;
      toast('Esperando confirmación de pago Stripe...', { icon: '💳' });
      gwPollRef.current = setInterval(async () => {
        try {
          const { data: st } = await pagosGatewayApi.getEstadoStripe(data.intent_id);
          if (st.estado === 'approved') {
            setGwEstado('approved');
            stopGwPoll();
            toast.success('¡Pago Stripe aprobado!');
          } else if (st.estado === 'cancelled') {
            setGwEstado('rejected');
            stopGwPoll();
            toast.error('Pago Stripe cancelado');
          }
        } catch {}
      }, 4000);
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Error Stripe');
      setGwEstado('idle');
    } finally {
      setLoading(false);
    }
  };

  const cancelarGw = () => {
    stopGwPoll();
    setGwEstado('idle');
    setGwQrDataUrl('');
    setGwExternalId('');
    setGwIntentId('');
  };

  const ticketConfigRef = useRef<any>(null);
  // Folio en codigo de barras al pie del ticket: solo si la tienda usa Despacho de repartidores.
  const barrasRef = useRef<string | null>(null);
  const folioEnBarras = (folio?: string | null) =>
    (useRepartidoresCtlStore.getState().codigoTicket && folio ? String(folio) : null);

  /**
   * Pulso al cajon de dinero al cerrar la venta.
   *
   * Va por el puente local (127.0.0.1), asi que abre igual con el internet caido; si
   * el POS corre en otra computadora, cae al respaldo por la nube. Nunca se espera su
   * resultado ni se avisa de un fallo: el cobro ya se hizo y el cajon siempre se puede
   * abrir con la llave. El cajon solo abre — cerrarlo es a mano, no hay forma de
   * hacerlo por software.
   */
  const pulsoCajon = () => {
    const huboEfectivo = Number(pagoEfectivo || 0) > 0;
    if (!debeAbrirPorVenta(metodo, huboEfectivo)) return;
    abrirCajon(Number(localStorage.getItem('pos_tienda_id')) || undefined).catch(() => {});
  };

  const generarEImprimir = async (ventaData: any) => {
    pulsoCajon();
    try {
      const { data: ticket } = await ticketsApi.preview(ventaData);
      ticketRawRef.current = ticket.raw;
      ticketConfigRef.current = ticket;
      barrasRef.current = folioEnBarras(ventaData?.folio);
      if (ticket.impresion_enabled !== false) {
        printTicket(ticket.raw, ticket.ancho_papel, ticket.fuente_familia, ticket.fuente_tamano, resolveUploadUrl(ticket.logo_url), ticket.logo_posicion, ticket.copias || 1, ticket.modo_impresion, barrasRef.current);
      }
    } catch {
      toast.error('No se pudo generar el ticket');
    }
  };

  /**
   * Ticket de una venta cobrada sin internet: se arma en el propio navegador con la
   * ultima configuracion bajada, porque el ticket normal lo renderiza el servidor.
   */
  const imprimirTicketOffline = (ventaData: any, folioOffline: string) => {
    pulsoCajon();
    try {
      const cfg = ticketCfg || configTicketCache();
      const raw = ticketOfflineRaw(ventaData, folioOffline, cfg);
      ticketRawRef.current = raw;
      ticketConfigRef.current = cfg;
      barrasRef.current = folioEnBarras(folioOffline);
      if (cfg?.impresion_enabled !== false) {
        printTicket(raw, cfg?.ancho_papel, cfg?.fuente_familia, cfg?.fuente_tamano, null, cfg?.logo_posicion, cfg?.copias || 1, cfg?.modo_impresion, barrasRef.current);
      }
    } catch {
      // Si no se puede imprimir, la venta ya quedo guardada: eso es lo que no se puede perder.
    }
  };

  const handleReprint = () => {
    if (ticketRawRef.current) {
      const t = ticketConfigRef.current;
      printTicket(ticketRawRef.current, t?.ancho_papel, t?.fuente_familia, t?.fuente_tamano, resolveUploadUrl(t?.logo_url), t?.logo_posicion, t?.copias || 1, t?.modo_impresion, barrasRef.current);
    }
  };

  const isGatewayMethod = (m: MetodoPago) => m === 'mp_qr' || m === 'mp_point' || m === 'stripe';

  const buildVentaData = () => ({
    // Sin internet puede no haberse podido consultar la caja activa: se usa la ultima
    // conocida para que la venta encolada se enganche a un corte al sincronizar.
    caja_id: cajaActiva?.id ?? ultimaCajaConocida() ?? undefined,
    items: cart.map((i) => ({
      producto_id: i.producto_id,
      sku: i.sku,
      nombre: i.nombre,
      precio: i.precioManual ?? i.precio,
      cantidad: i.cantidad,
      descuento: i.descuento,
      impuesto: i.impuesto,
      modificadores: i.modificadores,
      notas: i.notas,
      apartado_tienda_id: i.apartado_tienda_id,
      ...(i.empleado_id ? { empleado_id: i.empleado_id, empleado_nombre: i.empleado_nombre } : {}),
      ...(i.paquete_id ? { paquete_id: i.paquete_id } : {}),
    })),
    subtotal: getSubtotal(),
    descuento: 0,
    impuestos: getImpuestos(),
    total: totalVenta,
    ...(svcCliente ? { cliente_id: svcCliente.id } : {}),
    ...(pagoSaldo > 0 ? { saldo_cliente: { monto: pagoSaldo } } : {}),
    propina: propina || 0,
    metodo_pago: isGatewayMethod(metodo) ? 'tarjeta' : metodo,
    pago_efectivo: metodo === 'efectivo' || metodo === 'mixto' ? Number(pagoEfectivo || 0) : null,
    pago_tarjeta: (metodo === 'tarjeta' || metodo === 'mixto' || isGatewayMethod(metodo)) ? Number(pagoTarjeta || total) : null,
    pago_transferencia: metodo === 'transferencia' || metodo === 'mixto' ? Number(pagoTransferencia || total) : null,
    cambio,
    tipo_servicio: tipoServicio,
    notas: notaPedido || undefined,
    cliente_nombre: clienteNombre || undefined,
    cliente_telefono: clienteTelefono || undefined,
    cliente_direccion: clienteDireccion || undefined,
    gateway: isGatewayMethod(metodo) ? metodo : undefined,
    gateway_transaccion_id: isGatewayMethod(metodo) ? gwTransaccionIdRef.current : undefined,
    pagos: [],
  });

  const buildPagoData = () => ({
    caja_id: cajaActiva?.id,
    metodo_pago: isGatewayMethod(metodo) ? 'tarjeta' : metodo,
    pago_efectivo: metodo === 'efectivo' || metodo === 'mixto' ? Number(pagoEfectivo || 0) : null,
    pago_tarjeta: (metodo === 'tarjeta' || metodo === 'mixto' || isGatewayMethod(metodo)) ? Number(pagoTarjeta || total) : null,
    pago_transferencia: metodo === 'transferencia' || metodo === 'mixto' ? Number(pagoTransferencia || total) : null,
    cambio,
    propina: propina || 0,
    gateway: isGatewayMethod(metodo) ? metodo : undefined,
    gateway_transaccion_id: isGatewayMethod(metodo) ? gwTransaccionIdRef.current : undefined,
    precios_override: precioManualActivo
      ? itemsParaPrecio.map((it) => ({ detalle_id: it.id, precio_unitario: parseFloat(preciosManual[it.id] || '0') || 0 }))
      : undefined,
    pagos: [],
  });

  const handlePay = async (mantenerAbierta = false) => {
    if (!canPay()) return;
    if (!pedido) {
      const falta = faltaParaCobrar(cart);
      if (falta) { toast.error(falta); return; }
    }
    setLoading(true);

    try {
      // Si la caja está gestionada automáticamente y todavía no hay caja activa, intentar abrirla ahora.
      // Sin internet no hay a quien preguntarle: la venta se encola y se engancha al corte al sincronizar.
      if (!cajaActiva && cajaManaged && isOnline) {
        try {
          let activaCaja: any = null;
          try { const { data } = await cajaApi.activa(); activaCaja = data; } catch {}
          if (!activaCaja) {
            const diaNatural = new Date().toLocaleDateString('es-MX');
            const { data } = await cajaApi.abrir({ fondo: 0, nombre: `Caja-${diaNatural}` });
            activaCaja = data;
          }
          setCajaActiva(activaCaja);
        } catch {
          toast.error('No se pudo abrir la caja automáticamente');
          setLoading(false);
          return;
        }
      }

      if (pedido) {
        // ── Modo pedido: cobrar pedido existente ──
        const pagoData = buildPagoData();
        if (mantenerAbierta) {
          const { data } = await pedidosApi.cobrarParcial(pedido.id, pagoData);
          window.dispatchEvent(new Event('inventario:changed'));
          generarEImprimir(data.venta);
          toast.success(`Pago Mesa ${pedido.mesa} registrado — cuenta sigue abierta`);
          onClose(true);
        } else {
          const { data } = await pedidosApi.cobrar(pedido.id, pagoData);
          window.dispatchEvent(new Event('inventario:changed'));
          generarEImprimir(data.venta);
          toast.success(`Mesa ${pedido.mesa} cobrada`);
          // Modo restaurante (no inline): sin pantalla de confirmacion, regresa directo al POS.
          // Modo inline (retail): breve tarjeta que se autocierra sola (ver efecto mas abajo).
          if (inline) setVentaCompletada(data.venta); else onClose();
          avisarVentaCobrada({
            venta_id: data.venta?.id, folio: data.venta?.folio, total: data.venta?.total,
            tipo_servicio: pedido.tipo_servicio, pedido_id: pedido.id,
          });
        }
      } else {
        // ── Modo carrito: venta directa ──
        const ventaData = buildVentaData();
        if (isOnline) {
          const { data } = await ventasApi.crear(ventaData);
          window.dispatchEvent(new Event('inventario:changed'));
          generarEImprimir(data);
          if (mantenerAbierta) {
            toast.success(`Pago $${data.total} registrado — puedes agregar más items`);
            onClose();
          } else {
            toast.success(`Venta ${data.folio} completada`);
            clearCart();
            if (inline) setVentaCompletada(data); else onClose();
            avisarVentaCobrada({ venta_id: data.id, folio: data.folio, total: data.total, tipo_servicio: tipoServicio });
          }
        } else {
          const folio = await offlineActions.saveVentaOffline(ventaData);
          imprimirTicketOffline(ventaData, folio);
          if (mantenerAbierta) {
            toast.success(`Pago offline ${folio} guardado — puedes agregar más items`);
            onClose();
          } else {
            toast.success(`Venta offline ${folio} guardada`);
            clearCart();
            if (inline) setVentaCompletada({ folio_offline: folio, total }); else onClose();
            avisarVentaCobrada({ folio_offline: folio, total, tipo_servicio: tipoServicio });
          }
        }
      }
    } catch (err: any) {
      // Si el servidor respondió (4xx/5xx), mostrar el mensaje real — NO guardar offline
      if (err.response) {
        toast.error(err.response?.data?.message || 'Error al procesar pago');
      } else if (!pedido && pagoSaldo > 0) {
        // El saldo del cliente se valida en el servidor: sin red no se puede usar.
        toast.error('Sin conexión: quita el pago con saldo y cobra de otra forma');
      } else if (!pedido) {
        // Error de red real (sin respuesta) — guardar offline
        const ventaData = buildVentaData();
        const folio = await offlineActions.saveVentaOffline(ventaData);
        imprimirTicketOffline(ventaData, folio);
        if (mantenerAbierta) {
          toast(`Pago offline ${folio} — puedes agregar más items`, { icon: '📡' });
          onClose();
        } else {
          toast('Guardada offline por error de red', { icon: '📡' });
          clearCart();
          if (inline) setVentaCompletada({ folio_offline: folio, total }); else onClose();
          avisarVentaCobrada({ folio_offline: folio, total, tipo_servicio: tipoServicio });
        }
      } else {
        toast.error(err.response?.data?.message || 'Error al procesar pago');
      }
    } finally {
      setLoading(false);
    }
  };

  // Modo inline (retail): F12 completa la venta desde cualquier lado del POS.
  useEffect(() => {
    if (!inline) return;
    const h = (e: KeyboardEvent) => {
      // F12 (donde el navegador lo permita) o Alt/Option+P (Mac y Windows): completar venta.
      if (e.key === 'F12' || (e.altKey && e.code === 'KeyP')) {
        e.preventDefault();
        if (!disabled && canPay() && !loading) handlePay(false);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inline, disabled, loading, metodo, pagoEfectivo, pagoTarjeta, pagoTransferencia, total, gwEstado]);

  // Modo inline: tras completar la venta, cerrar solo (o con Enter/Esc/F12) para
  // devolver el foco al buscador y poder reanudar la siguiente venta.
  useEffect(() => {
    if (!inline || !ventaCompletada) return;
    const t = setTimeout(() => onClose(), 1600);
    const h = (e: KeyboardEvent) => {
      if (['Enter', 'Escape', 'F12', ' '].includes(e.key)) { e.preventDefault(); clearTimeout(t); onClose(); }
    };
    window.addEventListener('keydown', h);
    return () => { clearTimeout(t); window.removeEventListener('keydown', h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inline, ventaCompletada]);

  if (ventaCompletada) {
    return (
      <div className={inline ? 'h-full flex items-center justify-center p-4' : 'fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4'}>
        <div className={inline ? 'w-full text-center space-y-4' : 'card max-w-md w-full text-center space-y-4'}>
          <div className="text-6xl">✅</div>
          <h2 className="text-2xl font-bold">Venta Completada</h2>
          <p className="text-lg text-iados-accent font-bold">
            {ventaCompletada.folio || ventaCompletada.folio_offline}
          </p>
          <p className="text-3xl font-bold">${money(ventaCompletada.total)}</p>
          {cambio > 0 && (
            <p className="text-xl text-green-400">Cambio: ${money(cambio)}</p>
          )}
          {ticketRawRef.current && (
            <button onClick={handleReprint} className="btn-secondary w-full text-lg flex items-center justify-center gap-2">
              <Printer size={20} />
              Reimprimir Ticket
            </button>
          )}
          <button onClick={() => onClose()} className="btn-primary w-full text-lg">
            Nueva Venta
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={inline ? 'flex-1 min-h-0 flex flex-col' : 'fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4'}>
      <div
        id={inline ? 'retail-pago-panel' : undefined}
        onKeyDown={inline ? (e) => {
          // Enter avanza a la SIGUIENTE sección: método → importe → Completar → (cobrar).
          if (e.key === 'Enter') {
            const active = document.activeElement as HTMLElement | null;
            if (active?.dataset.paySection === 'metodo') {
              e.preventDefault();
              (document.querySelector('#retail-pago-panel input[inputmode="decimal"]') as HTMLElement | null)?.focus();
            } else if (active?.tagName === 'INPUT') {
              e.preventDefault();
              (document.querySelector('#retail-pago-panel [data-pay-complete]') as HTMLElement | null)?.focus();
            }
            // billetes / Exacto / Completar: se deja su acción nativa (sumar / cobrar).
            return;
          }
          const map: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowDown: 'down', ArrowUp: 'up', ArrowLeft: 'left', ArrowRight: 'right' };
          const dir = map[e.key];
          if (!dir) return;
          const active = document.activeElement as HTMLElement | null;
          // En un input, ←/→ mueven el cursor del texto; solo ↑/↓ cambian de sección.
          if (active && active.tagName === 'INPUT' && (dir === 'left' || dir === 'right')) return;
          const next = paySpatialNext(e.currentTarget as HTMLElement, dir);
          if (next) {
            e.preventDefault();
            next.focus();
            if (next.tagName === 'INPUT') (next as HTMLInputElement).select?.();
          } else {
            // Borde del panel: la flecha "sale" → volver a los productos del carrito.
            e.preventDefault();
            document.getElementById('retail-buscar')?.focus();
          }
        } : undefined}
        className={inline ? 'w-full flex-1 min-h-0 flex flex-col' : 'card max-w-lg w-full max-h-[90vh] overflow-y-auto'}
      >
        {!inline && (
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold">Cobrar</h2>
              {pedido && (
                <p className="text-sm text-slate-400">
                  Mesa {pedido.mesa} · {pedido.folio} · {pedido.detalles?.length || 0} items
                  {pedido.cuenta_abierta && <span className="ml-2 text-orange-400">· Cuenta abierta</span>}
                </p>
              )}
            </div>
            <button onClick={() => onClose()} className="p-2 hover:bg-iados-card rounded-xl"><X size={24} /></button>
          </div>
        )}

        {/* Contenido medio: scrollea solo si no cabe; el botón queda como footer fijo abajo. */}
        <div className={inline ? 'flex-1 min-h-0 overflow-y-auto' : 'contents'}>
        {precioManualActivo && (
          <div className="mb-4">
            <p className="text-xs text-yellow-400 uppercase tracking-wider font-medium mb-2">
              Ingresa precio por unidad
            </p>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {itemsParaPrecio.map((it) => (
                <div key={it.id} className="flex items-center gap-3 bg-iados-card rounded-xl p-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{it.nombre}</p>
                    <p className="text-xs text-slate-400">{it.cantidad} pza</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-slate-400 text-xs">$/u</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={preciosManual[it.id] ?? ''}
                      onChange={e => {
                        const v = e.target.value.replace(/[^0-9.]/g, '');
                        setPreciosManual(prev => ({ ...prev, [it.id]: v }));
                      }}
                      onFocus={e => e.target.select()}
                      className="w-24 bg-iados-bg border border-slate-600 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:border-iados-primary"
                    />
                    <span className="text-xs text-slate-500 w-16 text-right">
                      = ${money((parseFloat(preciosManual[it.id] || '0') || 0) * it.cantidad)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {!todosPreciosIngresados && (
              <p className="text-xs text-yellow-400 text-center mt-2">⚠ Ingresa el precio de todos los productos</p>
            )}
          </div>
        )}

        <div className="text-center mb-6">
          {(pedido?.tipo_servicio === 'para_llevar' || (!pedido && tipoServicio === 'para_llevar')) && (
            <div className="inline-flex items-center gap-1 bg-orange-600/20 border border-orange-500/40 text-orange-300 text-sm font-medium px-3 py-1 rounded-full mb-3">
              <ShoppingBag size={14} /> Para llevar
            </div>
          )}
          <p className="text-sm text-slate-400">{pagoSaldo > 0 ? 'Por cobrar' : 'Total a cobrar'}</p>
          <p className="text-4xl font-bold text-iados-accent">${money(total)}</p>
          {pagoSaldo > 0 && (
            <p className="text-sm text-iados-sub mt-1 tabular-nums">Venta ${money(totalVenta)} · Saldo −${money(pagoSaldo)}</p>
          )}
          {propina > 0 && (
            <p className="text-sm text-green-400 mt-1">Propina incluida: ${money(propina)} · Base: ${money(totalBase)}</p>
          )}
        </div>

        {/* Servicios: cliente y su saldo a favor (solo empresas con el modulo encendido) */}
        {!pedido && !inline && <div className="mb-3"><ClienteServicioChip conSesiones={false} /></div>}
        {saldoDisponible > 0 && !disabled && (
          <button
            type="button"
            onClick={() => setUsarSaldo((v) => !v)}
            aria-pressed={usarSaldo}
            className={`w-full mb-3 flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors ${usarSaldo ? 'bg-iados-primary/15 border-iados-primary' : 'bg-iados-card border-iados-border/40 hover:border-iados-primary'}`}
          >
            <Wallet size={20} className="text-iados-primary shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-iados-text">{usarSaldo ? 'Pagando con saldo' : 'Usar saldo del cliente'}</span>
              <span className="block text-xs text-iados-sub tabular-nums">Tiene ${money(saldoDisponible)} a favor</span>
            </span>
            <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${usarSaldo ? 'bg-iados-primary border-iados-primary text-white' : 'border-iados-border'}`}>
              {usarSaldo && <CheckCircle2 size={14} />}
            </span>
          </button>
        )}

        {/* Métodos de pago */}
        <div className={`grid gap-2 mb-2 ${inline ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {([
            { key: 'efectivo', label: 'Efectivo', icon: Banknote },
            { key: 'tarjeta', label: 'Tarjeta', icon: CreditCard },
            { key: 'transferencia', label: 'Transfer.', icon: ArrowRightLeft },
            { key: 'mixto', label: 'Mixto', icon: DollarSign },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              data-pay-section="metodo"
              disabled={disabled}
              onClick={() => { setMetodo(key); cancelarGw(); }}
              onFocus={inline && !disabled ? () => { setMetodo(key); cancelarGw(); } : undefined}
              className={`btn-touch flex-col outline-none focus:ring-2 focus:ring-inset focus:ring-white/60 disabled:opacity-50 disabled:cursor-not-allowed ${
                inline ? 'gap-0.5 text-[11px] font-medium py-2 px-1' : 'gap-1 text-sm'
              } ${metodo === key ? 'bg-iados-primary ring-2 ring-inset ring-iados-secondary' : 'bg-iados-card'}`}
            >
              <Icon size={inline ? 18 : 24} />
              {label}
            </button>
          ))}
        </div>

        {/* Gateway buttons (only when online and configured) */}
        {isOnline && gwConfig && (
          <div className="flex gap-2 mb-6 flex-wrap">
            {gwConfig.opciones?.mp_qr_habilitado && (
              <button
                onClick={() => { setMetodo('mp_qr'); cancelarGw(); }}
                className={`flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                  metodo === 'mp_qr' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-iados-card border-slate-600 text-slate-300 hover:border-blue-500'
                }`}
              >
                <Wifi size={14} /> MP QR
              </button>
            )}
            {gwConfig.opciones?.mp_point_habilitado && (
              <button
                onClick={() => { setMetodo('mp_point'); cancelarGw(); }}
                className={`flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                  metodo === 'mp_point' ? 'bg-blue-600 border-blue-500 text-white' : 'bg-iados-card border-slate-600 text-slate-300 hover:border-blue-500'
                }`}
              >
                <Smartphone size={14} /> MP Point
              </button>
            )}
            {gwConfig.opciones?.stripe_habilitado && (
              <button
                onClick={() => { setMetodo('stripe'); cancelarGw(); }}
                className={`flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                  metodo === 'stripe' ? 'bg-purple-600 border-purple-500 text-white' : 'bg-iados-card border-slate-600 text-slate-300 hover:border-purple-500'
                }`}
              >
                <CreditCard size={14} /> Stripe
              </button>
            )}
          </div>
        )}

        {/* En modo inline (retail) el orden es: método → billetes → captura de dinero.
            En el modal normal se conserva el orden original (campos → billetes). */}
        <div className={inline ? 'flex flex-col' : 'contents'}>
        <div className={inline ? 'order-2' : 'contents'}>
        {/* Campos de pago según método */}
        {(metodo === 'efectivo' || metodo === 'mixto') && (
          <div className="mb-4">
            <div className="flex gap-2 items-center mb-3">
              {metodo === 'mixto' && <label className="text-sm text-slate-400 shrink-0">Efectivo</label>}
              <input
                type="text"
                inputMode="decimal"
                id={inline ? 'retail-pago-input' : undefined}
                disabled={disabled}
                value={pagoEfectivo}
                onChange={(e) => setPagoEfectivo(e.target.value.replace(/[^0-9.]/g, ''))}
                onFocus={e => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { e.preventDefault(); if (inline) (document.querySelector('#retail-pago-panel button') as HTMLElement | null)?.focus(); return; }
                  // En inline el panel avanza a Completar; en el modal, Enter cobra directo.
                  if (e.key === 'Enter' && !inline && canPay() && !loading) { e.preventDefault(); handlePay(false); }
                }}
                className="input-touch text-2xl text-center flex-1"
                placeholder="0.00"
                autoFocus={!inline}
              />
              {Number(pagoEfectivo) > 0 && (
                <button
                  onClick={() => setPagoEfectivo('')}
                  className="p-3 rounded-xl bg-iados-card text-slate-400 hover:text-red-400 transition-colors"
                  title="Limpiar"
                >
                  <X size={20} />
                </button>
              )}
            </div>
          </div>
        )}

        {(metodo === 'tarjeta' || metodo === 'mixto') && (
          <div className="mb-4">
            <div className="flex gap-2 items-center mb-3">
              <label className="text-sm text-slate-400 shrink-0">Tarjeta</label>
              <input
                type="text"
                inputMode="decimal"
                disabled={disabled}
                value={pagoTarjeta}
                onChange={(e) => setPagoTarjeta(e.target.value.replace(/[^0-9.]/g, ''))}
                onFocus={e => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { e.preventDefault(); if (inline) (document.querySelector('#retail-pago-panel button') as HTMLElement | null)?.focus(); return; }
                  // En inline el panel avanza a Completar; en el modal, Enter cobra directo.
                  if (e.key === 'Enter' && !inline && canPay() && !loading) { e.preventDefault(); handlePay(false); }
                }}
                className="input-touch text-xl text-center flex-1"
                placeholder={metodo === 'tarjeta' ? total.toFixed(2) : '0.00'}
              />
              {Number(pagoTarjeta) > 0 && (
                <button onClick={() => setPagoTarjeta('')} className="p-3 rounded-xl bg-iados-card text-slate-400 hover:text-red-400 transition-colors"><X size={20} /></button>
              )}
            </div>
          </div>
        )}

        {(metodo === 'transferencia' || metodo === 'mixto') && (
          <div className="mb-4">
            <div className="flex gap-2 items-center mb-3">
              <label className="text-sm text-slate-400 shrink-0">Transferencia</label>
              <input
                type="text"
                inputMode="decimal"
                disabled={disabled}
                value={pagoTransferencia}
                onChange={(e) => setPagoTransferencia(e.target.value.replace(/[^0-9.]/g, ''))}
                onFocus={e => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { e.preventDefault(); if (inline) (document.querySelector('#retail-pago-panel button') as HTMLElement | null)?.focus(); return; }
                  // En inline el panel avanza a Completar; en el modal, Enter cobra directo.
                  if (e.key === 'Enter' && !inline && canPay() && !loading) { e.preventDefault(); handlePay(false); }
                }}
                className="input-touch text-xl text-center flex-1"
                placeholder={metodo === 'transferencia' ? total.toFixed(2) : '0.00'}
              />
              {Number(pagoTransferencia) > 0 && (
                <button onClick={() => setPagoTransferencia('')} className="p-3 rounded-xl bg-iados-card text-slate-400 hover:text-red-400 transition-colors"><X size={20} /></button>
              )}
            </div>
          </div>
        )}

        </div>{/* /order-2 campos */}
        <div className={inline ? 'order-1' : 'contents'}>
        {/* Pad de denominaciones — solo Efectivo (tarjeta/transferencia son monto exacto). */}
        {metodo === 'efectivo' && (
          <div className="mb-4">
            <p className="text-xs text-slate-500 mb-2 text-center">Toca cada billete / moneda que entrega el cliente</p>
            <div className="grid grid-cols-4 gap-2 mb-2">
              {([1000, 500, 200, 100] as const).map((d) => (
                <button
                  key={d}
                  disabled={disabled}
                  onClick={(e) => { addDenom(d); if (inline && e.detail > 0) focarImporte(); }}
                  className="bg-iados-card border border-slate-700 hover:bg-iados-primary/30 hover:border-iados-primary py-4 rounded-xl text-sm font-bold transition-colors active:scale-95 outline-none focus:ring-2 focus:ring-inset focus:ring-iados-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ${d >= 1000 ? `${d / 1000}k` : d}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {([50, 20, 10, 5] as const).map((d) => (
                <button
                  key={d}
                  disabled={disabled}
                  onClick={(e) => { addDenom(d); if (inline && e.detail > 0) focarImporte(); }}
                  className="bg-iados-card border border-slate-700 hover:bg-iados-primary/30 hover:border-iados-primary py-4 rounded-xl text-sm font-bold transition-colors active:scale-95 outline-none focus:ring-2 focus:ring-inset focus:ring-iados-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ${d}
                </button>
              ))}
            </div>
            <button
              disabled={disabled}
              onClick={(e) => { addDenom(total - Number(pagoEfectivo || 0)); if (inline && e.detail > 0) focarImporte(); }}
              className="btn-secondary w-full text-sm py-3 outline-none focus:ring-2 focus:ring-inset focus:ring-iados-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Exacto — ${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </button>
          </div>
        )}
        </div>{/* /order-1 billetes */}
        </div>{/* /wrapper reorden inline */}

        {/* Propina opcional */}
        {ticketCfg?.propina_enabled && (
          <div className="mb-4 p-3 bg-iados-card/50 rounded-xl border border-slate-700">
            <p className="text-xs text-slate-400 mb-2 font-medium">Propina (opcional)</p>
            <div className="flex gap-2 flex-wrap mb-2">
              <button
                onClick={() => { setPropina(0); setPropinaCustom(''); }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${propina === 0 && !propinaCustom ? 'bg-iados-primary border-iados-secondary text-white' : 'bg-iados-card border-slate-600 text-slate-300'}`}
              >
                Sin propina
              </button>
              {(ticketCfg.propina_porcentajes || '10,15,20').split(',').map((p: string) => {
                const pct = Number(p.trim());
                const monto = Math.round(totalBase * pct) / 100;
                return (
                  <button
                    key={pct}
                    onClick={() => { setPropina(monto); setPropinaCustom(''); }}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${propina === monto && !propinaCustom ? 'bg-green-700 border-green-500 text-white' : 'bg-iados-card border-slate-600 text-slate-300 hover:border-green-500'}`}
                  >
                    {pct}% · ${money(monto)}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-xs text-slate-500 shrink-0">Otro:</span>
              <input
                type="text"
                inputMode="decimal"
                value={propinaCustom}
                onChange={(e) => { const v = e.target.value.replace(/[^0-9.]/g, ''); setPropinaCustom(v); setPropina(Number(v) || 0); }}
                onFocus={e => e.target.select()}
                placeholder="0.00"
                className="input-touch text-sm text-center flex-1 py-1.5"
              />
            </div>
          </div>
        )}

        {/* Cambio */}
        {metodo === 'efectivo' && Number(pagoEfectivo) > 0 && (
          <div className="text-center mb-4 p-3 bg-green-900/30 rounded-xl">
            <span className="text-sm text-green-300">Cambio: </span>
            <span className="text-2xl font-bold text-green-400">${money(cambio)}</span>
          </div>
        )}

        {/* ── Gateway panels ────────────────────────────────────────────── */}
        {metodo === 'mp_qr' && (
          <div className="mb-4 p-4 bg-iados-card/50 rounded-xl border border-blue-600/30 text-center space-y-3">
            <p className="text-sm font-bold text-blue-300">MercadoPago — Código QR</p>
            {gwEstado === 'idle' && (
              <button onClick={iniciarQrMP} disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                <Wifi size={16} /> {loading ? 'Generando...' : 'Generar QR de cobro'}
              </button>
            )}
            {gwEstado === 'pending' && gwQrDataUrl && (
              <>
                <img src={gwQrDataUrl} alt="QR MP" className="mx-auto rounded-xl w-52 h-52" />
                <p className="text-xs text-slate-400">Muestra este QR al cliente para que pague con la app MP</p>
                <div className="flex items-center justify-center gap-2 text-yellow-400 text-sm animate-pulse">
                  <RotateCw size={14} className="animate-spin" /> Esperando pago...
                </div>
                <button onClick={cancelarGw} className="text-xs text-red-400 hover:text-red-300">Cancelar</button>
              </>
            )}
            {gwEstado === 'approved' && (
              <div className="flex flex-col items-center gap-2 text-green-400">
                <CheckCircle2 size={48} />
                <p className="font-bold">¡Pago aprobado!</p>
                <p className="text-xs text-slate-400">Confirma la venta para registrarla</p>
              </div>
            )}
            {(gwEstado === 'rejected' || gwEstado === 'cancelled') && (
              <div className="flex flex-col items-center gap-2 text-red-400">
                <XCircle size={40} />
                <p className="font-bold">Pago rechazado</p>
                <button onClick={cancelarGw} className="text-xs text-slate-400 hover:text-white">Reintentar</button>
              </div>
            )}
          </div>
        )}

        {metodo === 'mp_point' && (
          <div className="mb-4 p-4 bg-iados-card/50 rounded-xl border border-blue-600/30 text-center space-y-3">
            <p className="text-sm font-bold text-blue-300">MercadoPago Point — Terminal físico</p>
            {gwEstado === 'idle' && (
              <button onClick={iniciarPointMP} disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                <Smartphone size={16} /> {loading ? 'Enviando...' : 'Enviar cobro al terminal'}
              </button>
            )}
            {gwEstado === 'pending' && (
              <div className="space-y-2">
                <div className="text-5xl">📱</div>
                <p className="text-sm text-slate-300">Solicitud enviada al terminal</p>
                <div className="flex items-center justify-center gap-2 text-yellow-400 text-sm animate-pulse">
                  <RotateCw size={14} className="animate-spin" /> Esperando respuesta del cliente...
                </div>
                <button onClick={cancelarGw} className="text-xs text-red-400">Cancelar</button>
              </div>
            )}
            {gwEstado === 'processing' && (
              <div className="flex flex-col items-center gap-2 text-blue-400">
                <RotateCw size={36} className="animate-spin" />
                <p>Procesando pago en terminal...</p>
              </div>
            )}
            {gwEstado === 'approved' && (
              <div className="flex flex-col items-center gap-2 text-green-400">
                <CheckCircle2 size={48} />
                <p className="font-bold">¡Pago aprobado en terminal!</p>
              </div>
            )}
            {(gwEstado === 'rejected' || gwEstado === 'cancelled') && (
              <div className="flex flex-col items-center gap-2 text-red-400">
                <XCircle size={40} />
                <p className="font-bold">Cancelado en terminal</p>
                <button onClick={cancelarGw} className="text-xs text-slate-400 hover:text-white">Reintentar</button>
              </div>
            )}
          </div>
        )}

        {metodo === 'stripe' && (
          <div className="mb-4 p-4 bg-iados-card/50 rounded-xl border border-purple-600/30 text-center space-y-3">
            <p className="text-sm font-bold text-purple-300">Stripe — Tarjeta</p>
            {gwEstado === 'idle' && (
              <button onClick={iniciarStripe} disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                <CreditCard size={16} /> {loading ? 'Procesando...' : 'Iniciar cobro Stripe'}
              </button>
            )}
            {gwEstado === 'pending' && (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-yellow-400 animate-pulse">
                  <RotateCw size={14} className="animate-spin" /> Esperando pago...
                </div>
                <p className="text-xs text-slate-400">Intent ID: {gwIntentId.substring(0, 20)}...</p>
                <button onClick={cancelarGw} className="text-xs text-red-400">Cancelar</button>
              </div>
            )}
            {gwEstado === 'approved' && (
              <div className="flex flex-col items-center gap-2 text-green-400">
                <CheckCircle2 size={48} />
                <p className="font-bold">¡Pago Stripe confirmado!</p>
              </div>
            )}
            {(gwEstado === 'rejected' || gwEstado === 'cancelled') && (
              <div className="flex flex-col items-center gap-2 text-red-400">
                <XCircle size={40} />
                <p className="font-bold">Pago cancelado</p>
                <button onClick={cancelarGw} className="text-xs text-slate-400 hover:text-white">Reintentar</button>
              </div>
            )}
          </div>
        )}

        </div>{/* /scroll medio */}

        {/* ── Confirm / pay buttons ─────────────────────────────────────────── */}
        {/* En inline (retail) el botón es un footer fijo abajo del panel (sin scroll). */}
        <div className={inline ? 'shrink-0 pt-3 border-t border-slate-700' : ''}>
          <button
            data-pay-complete
            onClick={() => handlePay(false)}
            disabled={disabled || !canPay() || loading}
            className="btn-success w-full text-lg disabled:opacity-50 outline-none focus:ring-2 focus:ring-inset focus:ring-white/70"
          >
            {loading ? 'Procesando...' : pedido ? `Cobrar Mesa ${pedido.mesa} — $${money(total)}` : `Completar Venta $${money(total)}`}
          </button>
        </div>

      </div>
    </div>
  );
}
