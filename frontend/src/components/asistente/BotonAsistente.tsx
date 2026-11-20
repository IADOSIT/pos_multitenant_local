import { Sparkles } from 'lucide-react';
import { useAsistenteIaStore } from '../../store/asistenteIa.store';

// Botón del encabezado. No pinta nada si el superadmin no habilitó el asistente.
export default function BotonAsistente({ compacto = false }: { compacto?: boolean }) {
  const habilitado = useAsistenteIaStore((s) => s.habilitado);
  const abierto = useAsistenteIaStore((s) => s.abierto);
  const alternar = useAsistenteIaStore((s) => s.alternar);
  if (!habilitado) return null;

  if (compacto) {
    return (
      <button
        type="button"
        onClick={alternar}
        title="Asistente"
        aria-label="Abrir asistente"
        aria-pressed={abierto}
        className={`p-1.5 rounded-lg transition-colors ${abierto ? 'bg-iados-primary/25 text-iados-secondary' : 'text-iados-secondary hover:bg-iados-primary/15'}`}
      >
        <Sparkles size={20} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={alternar}
      title="Asistente del negocio"
      aria-pressed={abierto}
      className={`h-9 px-3 rounded-lg border flex items-center gap-1.5 text-sm font-medium transition-colors shrink-0 ${
        abierto
          ? 'bg-iados-primary/25 border-iados-primary/60 text-white'
          : 'bg-iados-primary/10 border-iados-primary/40 text-iados-secondary hover:bg-iados-primary/20'
      }`}
    >
      <Sparkles size={16} />
      <span className="hidden lg:inline">Asistente</span>
    </button>
  );
}
