import { create } from 'zustand';

// Control de Repartidores: interruptor POR TIENDA (config_pos de la tienda en contexto).
// Lo llena MainLayout con la misma lectura de config_pos que ya hacia; apagado por omision.
export type PreguntarRepartidor = 'todas' | 'para_llevar';
// al_cobrar: la cajera escanea el gafete al cobrar | despacho: la cajera solo cobra y en
// Despacho se escanea ticket + gafete | ambos: las dos formas.
export type ModoAsignacion = 'al_cobrar' | 'despacho' | 'ambos';

interface RepartidoresCtlState {
  habilitado: boolean;
  preguntar: PreguntarRepartidor;
  modoAsignacion: ModoAsignacion;
  codigoTicket: boolean;
  hojaRuta: boolean;
  conteoBilletes: boolean;
  setDesdeConfig: (cp: any) => void;
  apagar: () => void;
}

const APAGADO = {
  habilitado: false,
  preguntar: 'todas' as PreguntarRepartidor,
  modoAsignacion: 'al_cobrar' as ModoAsignacion,
  codigoTicket: false,
  hojaRuta: false,
  conteoBilletes: false,
};

export const useRepartidoresCtlStore = create<RepartidoresCtlState>((set) => ({
  ...APAGADO,
  setDesdeConfig: (cp) => {
    const modo = cp?.repartidores_modo_asignacion;
    const habilitado = cp?.repartidores_control_enabled === true && cp?.repartidores_activo !== false;
    set({
      habilitado,
      preguntar: cp?.repartidores_preguntar === 'para_llevar' ? 'para_llevar' : 'todas',
      modoAsignacion: modo === 'despacho' || modo === 'ambos' ? modo : 'al_cobrar',
      codigoTicket: habilitado && cp?.repartidores_codigo_ticket === true,
      hojaRuta: habilitado && cp?.repartidores_hoja_ruta === true,
      conteoBilletes: habilitado && cp?.repartidores_conteo_billetes === true,
    });
  },
  apagar: () => set({ ...APAGADO }),
}));
