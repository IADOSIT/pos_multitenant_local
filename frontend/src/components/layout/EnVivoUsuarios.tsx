import { useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Building2, Store, Smartphone, Monitor, X } from 'lucide-react';
import { alTenerPresencia, presenciaDisponible } from '../../api/presencia';
import { etiquetaDeRuta } from './navItems';
import { useAuthStore } from '../../store/auth.store';

interface UsuarioResumen {
  usuario_id: number; nombre: string; rol: string;
  empresa_id: number | null; tienda_id: number | null;
  pantalla: string; movil: boolean; sesiones: number; conectado_desde: number;
}
interface Resumen {
  total_usuarios: number; usuarios: UsuarioResumen[];
  empresas: Record<number, string>; tiendas: Record<number, string>;
}

const ROLES: Record<string, string> = {
  superadmin: 'Superadmin', admin: 'Administrador', manager: 'Gerente',
  cajero: 'Cajero', mesero: 'Mesero', repartidor: 'Repartidor', asistente: 'Asistente',
};

function hace(desde: number): string {
  const min = Math.floor((Date.now() - desde) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

/**
 * «En vivo»: cuántos usuarios están conectados ahora y en qué empresa / tienda.
 * Superadmin ve todas las empresas; admin y gerente, solo la suya (lo decide el
 * servidor con el JWT). En el resto de roles y en instalaciones locales no aparece.
 */
export default function EnVivoUsuarios({ compacto = false }: { compacto?: boolean }) {
  const rol = useAuthStore(s => s.user?.rol);
  const permitido = presenciaDisponible() && (rol === 'superadmin' || rol === 'admin' || rol === 'manager');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [, setTick] = useState(0);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!permitido) return;
    let actual: Socket | null = null;
    const alResumen = (r: Resumen) => setResumen(r);
    const unirse = () => { try { actual?.emit('resumen-join'); } catch { /* opcional */ } };
    const baja = alTenerPresencia((s) => {
      if (actual && actual !== s) { actual.off('presencia:resumen', alResumen); actual.off('connect', unirse); }
      actual = s;
      s.on('presencia:resumen', alResumen);
      s.on('connect', unirse);
      if (s.connected) unirse();
    });
    return () => {
      baja();
      actual?.off('presencia:resumen', alResumen);
      actual?.off('connect', unirse);
    };
  }, [permitido]);

  // Refresca los «hace 5 min» mientras la lista está abierta.
  useEffect(() => {
    if (!abierto) return;
    const t = setInterval(() => setTick(n => n + 1), 30000);
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    return () => { clearInterval(t); document.removeEventListener('mousedown', fuera); };
  }, [abierto]);

  // Empresa → tienda → usuarios.
  const grupos = useMemo(() => {
    if (!resumen) return [];
    const porEmpresa = new Map<number | null, Map<number | null, UsuarioResumen[]>>();
    for (const u of resumen.usuarios) {
      if (!porEmpresa.has(u.empresa_id)) porEmpresa.set(u.empresa_id, new Map());
      const porTienda = porEmpresa.get(u.empresa_id)!;
      if (!porTienda.has(u.tienda_id)) porTienda.set(u.tienda_id, []);
      porTienda.get(u.tienda_id)!.push(u);
    }
    const nombreE = (id: number | null) => id == null ? 'Sin empresa' : (resumen.empresas[id] || `Empresa ${id}`);
    const nombreT = (id: number | null) => id == null ? 'Sin tienda elegida' : (resumen.tiendas[id] || `Tienda ${id}`);
    return [...porEmpresa.entries()]
      .map(([eid, tiendas]) => ({
        nombre: nombreE(eid),
        total: [...tiendas.values()].reduce((n, l) => n + l.length, 0),
        tiendas: [...tiendas.entries()]
          .map(([tid, usuarios]) => ({ nombre: nombreT(tid), usuarios, sin: tid == null }))
          .sort((a, b) => (a.sin ? 1 : b.sin ? -1 : a.nombre.localeCompare(b.nombre))),
      }))
      .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
  }, [resumen]);

  if (!permitido) return null;

  const total = resumen?.total_usuarios ?? 0;
  const varias = grupos.length > 1;

  return (
    <div className="relative shrink-0" ref={caja}>
      <button
        onClick={() => setAbierto(v => !v)}
        title="Usuarios en línea ahora"
        className={`${compacto ? 'h-8 px-2' : 'h-9 px-2.5'} flex items-center gap-1.5 rounded-lg border text-xs font-medium bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25`}
      >
        <span className="relative flex w-2.5 h-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping motion-reduce:hidden" />
          <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-emerald-400" />
        </span>
        <span className="hidden sm:inline">En vivo</span>
        <span className="tabular-nums font-semibold">{resumen ? total : '…'}</span>
      </button>

      {abierto && (
        <div className="absolute right-0 top-full mt-2 z-[9990] w-[min(22rem,calc(100vw-2rem))] max-h-[70vh] flex flex-col rounded-xl border border-slate-700 bg-slate-800 shadow-2xl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
            <div>
              <p className="text-white text-sm font-semibold">{total} {total === 1 ? 'usuario en línea' : 'usuarios en línea'}</p>
              <p className="text-[11px] text-slate-400">
                {rol === 'superadmin' ? `${grupos.length} ${grupos.length === 1 ? 'empresa' : 'empresas'}` : 'Tu empresa'} · se actualiza solo
              </p>
            </div>
            <button onClick={() => setAbierto(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700" aria-label="Cerrar">
              <X size={14} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {!resumen && <p className="text-xs text-slate-400 px-1">Conectando…</p>}
            {resumen && !total && <p className="text-xs text-slate-400 px-1">Nadie conectado en este momento.</p>}
            {grupos.map(g => (
              <div key={g.nombre} className="space-y-1.5">
                {(varias || rol === 'superadmin') && (
                  <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-400 px-1">
                    <Building2 size={12} /> {g.nombre} <span className="ml-auto tabular-nums">{g.total}</span>
                  </p>
                )}
                {g.tiendas.map(t => (
                  <div key={t.nombre} className="rounded-lg bg-slate-900/60 p-2">
                    <p className="flex items-center gap-1.5 text-xs text-slate-300 font-medium mb-1">
                      <Store size={12} className="text-slate-500" /> {t.nombre}
                      <span className="ml-auto text-slate-500 tabular-nums">{t.usuarios.length}</span>
                    </p>
                    {t.usuarios.map(u => (
                      <div key={u.usuario_id} className="flex items-center gap-2 py-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-white truncate">
                            {u.nombre} <span className="text-[11px] text-slate-500">· {ROLES[u.rol] || u.rol}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {etiquetaDeRuta(u.pantalla)} · {hace(u.conectado_desde)}{u.sesiones > 1 ? ` · ${u.sesiones} ventanas` : ''}
                          </p>
                        </div>
                        {u.movil ? <Smartphone size={13} className="text-slate-500 shrink-0" /> : <Monitor size={13} className="text-slate-500 shrink-0" />}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
