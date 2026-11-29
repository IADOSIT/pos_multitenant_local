import { create } from 'zustand';
import { serviciosApi } from '../api/endpoints';
import { usePOSStore } from './pos.store';
import type { CartItem } from '../types';

// Servicios en el POS (estetica, barberia, limpieza...): quien atendio, cliente con
// paquetes de sesiones y saldo a favor. TODO depende de banderas de la empresa que solo
// el superadmin enciende; apagado por omision, asi las demas empresas no ven nada nuevo.

export interface ConfigServicio {
  producto_id: number;
  es_servicio: boolean;
  requiere_empleado: boolean;
  sesiones: number | null;
  vigencia_dias: number | null;
  duracion_min: number | null;
}

export interface Empleada {
  id: number;
  nombre: string;
  cargo: string | null;
  imagen_url: string | null;
  checo_hoy: boolean;
}

export interface PaqueteCliente {
  id: number;
  producto_id: number;
  producto_nombre: string;
  sesiones_total: number;
  sesiones_usadas: number;
  restantes: number;
  vence_at: string | null;
  estado: string;
  usable: boolean;
}

export interface ClienteServicio {
  id: number;
  nombre: string;
  telefono: string | null;
  saldo: number;
  paquetes: PaqueteCliente[];
}

interface ServiciosState {
  servicios: boolean;   // empleada por linea
  sesiones: boolean;    // paquetes de sesiones
  saldos: boolean;      // saldo a favor del cliente
  configs: Record<number, ConfigServicio>;
  empleadas: Empleada[];
  cliente: ClienteServicio | null;
  cargandoCliente: boolean;
  banderas: Record<string, boolean>; // todas las banderas de la empresa (ya con dependencias)
  menuGiro: string[];                // rutas que la plantilla del giro sube al inicio del menu
  cargar: (contexto: string) => Promise<void>;
  apagar: () => void;
  elegirCliente: (id: number) => Promise<void>;
  refrescarCliente: () => Promise<void>;
  quitarCliente: () => void;
}

const APAGADO = {
  servicios: false, sesiones: false, saldos: false,
  configs: {} as Record<number, ConfigServicio>,
  empleadas: [] as Empleada[],
  cliente: null as ClienteServicio | null,
  cargandoCliente: false,
  banderas: {} as Record<string, boolean>,
  menuGiro: [] as string[],
};

const CLAVE_CACHE = 'pos_servicios_cache';
let contextoActual = '';

function leerCache(contexto: string): any | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CACHE) || 'null');
    return c && c.contexto === contexto ? c : null;
  } catch { return null; }
}

function guardarCache(contexto: string, datos: any) {
  try { localStorage.setItem(CLAVE_CACHE, JSON.stringify({ contexto, ...datos })); } catch { /* sin almacenamiento */ }
}

function aplicar(set: any, d: any) {
  const configs: Record<number, ConfigServicio> = {};
  for (const c of d.servicios || []) configs[Number(c.producto_id)] = c;
  set({
    servicios: !!d.b_servicios, sesiones: !!d.b_sesiones, saldos: !!d.b_saldos, configs, empleadas: d.empleadas || [],
    banderas: d.banderas || {}, menuGiro: Array.isArray(d.menu) ? d.menu : [],
  });
}

export const useServiciosStore = create<ServiciosState>((set, get) => ({
  ...APAGADO,

  cargar: async (contexto) => {
    contextoActual = contexto;
    try {
      const { data: est } = await serviciosApi.estado();
      if (contextoActual !== contexto) return;
      const b = est?.banderas || {};
      const datos: any = {
        b_servicios: b.servicios_enabled === true,
        b_sesiones: b.sesiones_enabled === true,
        b_saldos: b.saldos_clientes_enabled === true,
        servicios: [], empleadas: [],
        banderas: b,
        menu: Array.isArray(est?.plantilla?.menu) ? est.plantilla.menu : [],
      };
      if (!datos.b_servicios && !datos.b_sesiones && !datos.b_saldos) {
        set({ ...APAGADO, banderas: datos.banderas, menuGiro: datos.menu });
        guardarCache(contexto, datos);
        return;
      }
      const [cat, emp] = await Promise.all([
        serviciosApi.catalogo().catch(() => ({ data: { servicios: [] } })),
        datos.b_servicios ? serviciosApi.empleadas().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
      ]);
      if (contextoActual !== contexto) return;
      datos.servicios = cat.data?.servicios || [];
      datos.empleadas = Array.isArray(emp.data) ? emp.data : [];
      aplicar(set, datos);
      guardarCache(contexto, datos);
    } catch {
      // Sin red: lo ultimo que se supo de esta misma tienda (asi el POS sigue pidiendo la empleada).
      const c = leerCache(contexto);
      if (c) aplicar(set, c); else set({ ...APAGADO });
    }
  },

  apagar: () => { contextoActual = ''; set({ ...APAGADO }); },

  elegirCliente: async (id) => {
    set({ cargandoCliente: true });
    try {
      const { data } = await serviciosApi.ficha(id);
      set({
        cliente: {
          id: Number(data.cliente.id),
          nombre: data.cliente.nombre,
          telefono: data.cliente.telefono || null,
          saldo: Number(data.saldo) || 0,
          paquetes: (data.paquetes || []).filter((p: PaqueteCliente) => p.usable),
        },
      });
    } finally {
      set({ cargandoCliente: false });
    }
  },

  refrescarCliente: async () => {
    const c = get().cliente;
    if (c) await get().elegirCliente(c.id).catch(() => {});
  },

  quitarCliente: () => set({ cliente: null }),
}));

// ── Reglas (funciones puras: se usan en el POS y en el cobro) ──────────

export function configDe(productoId: number): ConfigServicio | undefined {
  return useServiciosStore.getState().configs[productoId];
}

/** El producto es un servicio que se le asigna a alguien al venderlo. */
export function pideEmpleada(productoId: number): boolean {
  const s = useServiciosStore.getState();
  const c = s.configs[productoId];
  return s.servicios && !!c?.es_servicio && s.empleadas.length > 0;
}

/** Vender este producto abre un paquete de varias sesiones (necesita cliente). */
export function esPaquete(productoId: number): boolean {
  const s = useServiciosStore.getState();
  return s.sesiones && Number(s.configs[productoId]?.sesiones || 0) > 1;
}

/** Lo que falta para poder cobrar este carrito, o null si esta completo. */
export function faltaParaCobrar(cart: CartItem[]): string | null {
  const s = useServiciosStore.getState();
  if (!s.servicios && !s.sesiones) return null;
  for (const it of cart) {
    const c = s.configs[it.producto_id];
    if (!c) continue;
    if (s.servicios && c.es_servicio && c.requiere_empleado && !it.empleado_id) {
      return `Falta elegir quién atendió "${it.nombre}"`;
    }
    if (s.sesiones && !it.paquete_id && Number(c.sesiones || 0) > 1 && !s.cliente) {
      return `"${it.nombre}" es un paquete de sesiones: elige al cliente antes de cobrar`;
    }
  }
  return null;
}

// Al vaciarse el carrito (venta cobrada o cancelada) se suelta al cliente elegido.
usePOSStore.subscribe((estado, previo) => {
  if (previo.cart.length > 0 && estado.cart.length === 0 && useServiciosStore.getState().cliente) {
    useServiciosStore.getState().quitarCliente();
  }
});
