import { create } from 'zustand';

export type ThemeName = 'default' | 'moderno' | 'elegante' | 'neon' | 'compacto' | 'claro';
export type PaletteName = 'default' | 'esmeralda' | 'purpura' | 'rubi' | 'oceano';
// Modo visual POR TIENDA (config_pos.modo_visual). 'oscuro' (o sin valor) respeta el tema de la
// empresa; 'claro' pone el tema claro solo en esa tienda, sin tocar lo que eligio la empresa.
export type ModoVisual = 'oscuro' | 'claro';

interface ThemeState {
  theme: ThemeName;
  palette: PaletteName;
  modoTienda: ModoVisual;
  setModoTienda: (m: ModoVisual | string | null | undefined) => void;
  setTheme: (t: ThemeName) => void;
  setPalette: (p: PaletteName) => void;
  applyFromEmpresa: (config: { tema?: string; paleta?: string } | null | undefined) => void;
  resetToDefault: () => void;
}

let modoActual: ModoVisual = 'oscuro';

function applyToDOM(theme: ThemeName, palette: PaletteName) {
  const el = document.documentElement;
  const efectivo = modoActual === 'claro' ? 'claro' : theme;
  el.dataset.theme = efectivo === 'default' ? '' : efectivo;
  el.dataset.palette = palette === 'default' ? '' : palette;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: 'default',
  palette: 'default',
  modoTienda: 'oscuro',

  setModoTienda: (m) => {
    set((s) => {
      modoActual = m === 'claro' ? 'claro' : 'oscuro';
      applyToDOM(s.theme, s.palette);
      return { modoTienda: modoActual };
    });
  },

  setTheme: (theme) => {
    set((s) => {
      applyToDOM(theme, s.palette);
      return { theme };
    });
  },

  setPalette: (palette) => {
    set((s) => {
      applyToDOM(s.theme, palette);
      return { palette };
    });
  },

  applyFromEmpresa: (config) => {
    const theme = (config?.tema as ThemeName) || 'default';
    const palette = (config?.paleta as PaletteName) || 'default';
    applyToDOM(theme, palette);
    set({ theme, palette });
  },

  resetToDefault: () => {
    modoActual = 'oscuro';
    applyToDOM('default', 'default');
    set({ theme: 'default', palette: 'default', modoTienda: 'oscuro' });
  },
}));

// On first load: start with default (will be overridden by applyFromEmpresa on login)
applyToDOM('default', 'default');
