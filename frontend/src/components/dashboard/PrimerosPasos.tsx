import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Circle, Rocket, X } from 'lucide-react';
import { serviciosApi } from '../../api/endpoints';
import { useAuthStore } from '../../store/auth.store';
import { Barra, Boton, Insignia } from '../ui/kit';

// Lista de primeros pasos según la plantilla del giro. Solo para quien administra;
// se puede ocultar (por empresa, en este equipo) y desaparece sola al completarse.

const llave = (empresaId?: number | null) => `pos_primeros_pasos_oculto_${empresaId || 0}`;
const leerOculto = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };

export default function PrimerosPasos() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const esGestion = ['superadmin', 'admin', 'manager'].includes(user?.rol || '');
  const k = llave(user?.empresa_id);
  const [oculto, setOculto] = useState(() => leerOculto(k));
  const [datos, setDatos] = useState<any | null>(null);

  useEffect(() => {
    if (!esGestion || !user?.empresa_id || leerOculto(k)) return;
    serviciosApi.primerosPasos().then(({ data }) => setDatos(data)).catch(() => setDatos(null));
  }, [esGestion, user?.empresa_id]);

  if (!esGestion || oculto || !datos?.plantilla || !datos.total || datos.completo) return null;

  const ocultar = () => {
    try { localStorage.setItem(k, '1'); } catch { /* sin almacenamiento: se oculta solo en esta visita */ }
    setOculto(true);
  };
  const siguiente = datos.pasos.find((p: any) => !p.hecho);

  return (
    <section className="card space-y-3" aria-label="Primeros pasos">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-iados-primary/15 text-iados-primary grid place-items-center shrink-0"><Rocket size={20} /></span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-iados-text">Deja listo tu negocio <Insignia tono="info">{datos.plantilla.nombre}</Insignia></p>
          <p className="text-xs text-iados-sub">{datos.hechos} de {datos.total} listos{siguiente ? ` · Sigue: ${siguiente.titulo}` : ''}</p>
        </div>
        <button type="button" onClick={ocultar} className="p-2 text-iados-sub hover:text-iados-text" aria-label="Ocultar primeros pasos" title="Ocultar"><X size={18} /></button>
      </div>
      <Barra valor={datos.hechos} max={datos.total} />
      <ol className="grid sm:grid-cols-2 gap-2">
        {datos.pasos.map((p: any) => (
          <li key={p.clave} className={`flex items-start gap-3 rounded-xl border p-3 ${p.hecho ? 'border-iados-border/40 opacity-70' : 'border-iados-border/70'}`}>
            {p.hecho ? <CheckCircle2 size={20} className="text-emerald-500 shrink-0 mt-0.5" /> : <Circle size={20} className="text-iados-sub shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <p className={`font-semibold text-sm ${p.hecho ? 'text-iados-sub line-through' : 'text-iados-text'}`}>{p.titulo}</p>
              {!p.hecho && <p className="text-xs text-iados-sub">{p.texto}</p>}
              {p.detalle && <p className="text-xs text-iados-sub">{p.detalle}</p>}
            </div>
            {!p.hecho && p.ruta && <Boton chico variante="secundario" onClick={() => navigate(p.ruta)}>{p.boton || 'Ir'}</Boton>}
          </li>
        ))}
      </ol>
    </section>
  );
}
