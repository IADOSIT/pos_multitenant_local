import { NavLink } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import EstadoOffline from '../pos/EstadoOffline';
import BotonAsistente from '../asistente/BotonAsistente';
import EnVivoUsuarios from './EnVivoUsuarios';

/**
 * Accesos fijos de la barra superior, iguales en todas las pantallas:
 * «En vivo» (usuarios en línea por empresa y tienda), aviso de conexión (solo si no
 * hay internet o quedan ventas por subir: se suben solas), asistente y Ayuda / manual.
 */
export default function AccionesHeader({ compacto = false }: { compacto?: boolean }) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <EnVivoUsuarios compacto={compacto} />
      <EstadoOffline compacto={compacto} />
      <BotonAsistente compacto={compacto} />
      <NavLink
        to="/ayuda"
        title="Ayuda y manual"
        aria-label="Ayuda y manual"
        className={({ isActive }) => compacto
          ? `p-1.5 rounded-lg transition-colors ${isActive ? 'text-white bg-iados-primary/25' : 'text-slate-400 hover:text-white'}`
          : `h-9 w-9 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
            isActive ? 'bg-iados-primary/25 border-iados-primary/60 text-white' : 'border-slate-600 text-slate-300 hover:text-white hover:border-iados-primary'
          }`}
      >
        <BookOpen size={compacto ? 20 : 16} />
      </NavLink>
    </div>
  );
}
