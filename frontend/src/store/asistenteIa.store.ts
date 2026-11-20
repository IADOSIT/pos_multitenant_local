import { create } from 'zustand';
import { asistenteIaApi } from '../api/endpoints';
import { hablar, callar } from '../components/asistente/voz';

// Asistente de negocio: estado global para que el panel sea independiente de la
// pantalla (sigue abierto y conserva la conversación al navegar). Apagado por omisión.
export interface MensajeAsistente {
  id: number;
  rol: 'usuario' | 'asistente';
  texto: string;
  consultas?: string[];
  error?: boolean;
}

const CLAVE_LEER = 'pos_asistente_leer';
let siguienteId = 1;

function leerPreferencia(): boolean {
  try { return localStorage.getItem(CLAVE_LEER) === '1'; } catch { return false; }
}

interface AsistenteIaState {
  contexto: string;
  habilitado: boolean;
  listo: boolean;
  motivo: string | null;
  voz: boolean;
  abierto: boolean;
  mensajes: MensajeAsistente[];
  enviando: boolean;
  leerSiempre: boolean;
  hablando: number | null;
  cargarEstado: (contexto: string) => Promise<void>;
  apagar: () => void;
  alternar: () => void;
  cerrar: () => void;
  limpiar: () => void;
  setLeerSiempre: (v: boolean) => void;
  leer: (m: MensajeAsistente) => void;
  detenerVoz: () => void;
  enviar: (texto: string, porVoz?: boolean) => Promise<void>;
}

export const useAsistenteIaStore = create<AsistenteIaState>((set, get) => ({
  contexto: '',
  habilitado: false,
  listo: false,
  motivo: null,
  voz: true,
  abierto: false,
  mensajes: [],
  enviando: false,
  leerSiempre: leerPreferencia(),
  hablando: null,

  cargarEstado: async (contexto) => {
    if (contexto !== get().contexto) {
      callar();
      set({ contexto, mensajes: [], enviando: false, hablando: null });
    }
    try {
      const { data } = await asistenteIaApi.estado();
      if (get().contexto !== contexto) return;
      const habilitado = data?.habilitado === true;
      set({
        habilitado,
        listo: habilitado && data?.listo === true,
        motivo: data?.motivo || null,
        voz: data?.voz !== false,
        abierto: habilitado ? get().abierto : false,
      });
    } catch {
      // Sin respuesta (offline, servidor viejo sin el módulo): se deja como estaba.
    }
  },

  apagar: () => { callar(); set({ habilitado: false, abierto: false, mensajes: [], contexto: '', hablando: null }); },
  alternar: () => set((s) => ({ abierto: s.habilitado ? !s.abierto : false })),
  cerrar: () => set({ abierto: false }),
  limpiar: () => { callar(); set({ mensajes: [], hablando: null }); },

  setLeerSiempre: (v) => {
    try { localStorage.setItem(CLAVE_LEER, v ? '1' : '0'); } catch {}
    if (!v) callar();
    set({ leerSiempre: v, hablando: v ? get().hablando : null });
  },

  leer: (m) => {
    set({ hablando: m.id });
    hablar(m.texto, () => { if (get().hablando === m.id) set({ hablando: null }); });
  },

  detenerVoz: () => { callar(); set({ hablando: null }); },

  enviar: async (texto, porVoz) => {
    const limpio = texto.trim();
    if (!limpio || get().enviando || !get().habilitado) return;
    const contexto = get().contexto;
    const pregunta: MensajeAsistente = { id: siguienteId++, rol: 'usuario', texto: limpio };
    const historial = [...get().mensajes.filter((m) => !m.error), pregunta];
    set({ mensajes: [...get().mensajes, pregunta], enviando: true });
    try {
      const { data } = await asistenteIaApi.chat(historial.slice(-20).map((m) => ({ rol: m.rol, texto: m.texto })));
      if (get().contexto !== contexto) return;
      const resp: MensajeAsistente = { id: siguienteId++, rol: 'asistente', texto: String(data?.texto || ''), consultas: data?.consultas || [] };
      set({ mensajes: [...get().mensajes, resp], enviando: false });
      if (get().voz && (porVoz || get().leerSiempre)) get().leer(resp);
    } catch (err: any) {
      if (get().contexto !== contexto) return;
      const st = err?.response?.status;
      const msg = err?.response?.data?.message;
      const texto = typeof msg === 'string' && msg
        ? msg
        : !err?.response
          ? 'No hay conexión con el servidor. Revisa el internet e intenta de nuevo.'
          : st === 403
            ? 'El asistente no está disponible para tu usuario.'
            : 'No se pudo obtener respuesta. Intenta de nuevo.';
      set({ mensajes: [...get().mensajes, { id: siguienteId++, rol: 'asistente', texto, error: true }], enviando: false });
    }
  },
}));
