import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Sparkles, Loader2, KeyRound, PlugZap, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { asistenteIaApi } from '../../api/endpoints';

// Conf. Especial (solo superadmin): enciende el asistente para toda una empresa o para
// una tienda en particular. Se guarda en su propia tabla, aparte de la configuración de la tienda.
interface Props {
  empresaId: number;
  empresaNombre?: string;
  tiendaId?: number | null;
  tiendaNombre?: string;
}

const ROLES: { id: string; nombre: string }[] = [
  { id: 'admin', nombre: 'Administrador' },
  { id: 'manager', nombre: 'Gerente' },
  { id: 'cajero', nombre: 'Cajero' },
  { id: 'mesero', nombre: 'Mesero' },
];

export default function TarjetaAsistenteIa({ empresaId, empresaNombre, tiendaId, tiendaNombre }: Props) {
  const [alcance, setAlcance] = useState<'empresa' | 'tienda'>('empresa');
  const [datos, setDatos] = useState<any>(null);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [form, setForm] = useState({ activo: false, modelo: 'claude-opus-5-5', roles: ['admin', 'manager'] as string[], voz_habilitada: true });
  const [clave, setClave] = useState('');
  const [borrarClave, setBorrarClave] = useState(false);

  const destinoTienda = alcance === 'tienda' && tiendaId ? tiendaId : null;

  const cargar = async (tId: number | null) => {
    setCargando(true);
    setResultado(null);
    try {
      const { data } = await asistenteIaApi.config(empresaId, tId);
      setDatos(data);
      const c = data.config;
      // Una tienda sin configuración propia arranca con los valores de la empresa.
      const base = tId && !c.existe && data.empresa ? data.empresa : c;
      setForm({ activo: !!c.activo || (!!tId && !c.existe && !!data.empresa?.activo), modelo: base.modelo, roles: base.roles, voz_habilitada: base.voz_habilitada });
      setClave('');
      setBorrarClave(false);
    } catch (err: any) {
      setDatos(null);
      toast.error(err?.response?.data?.message || 'No se pudo leer la configuración del asistente');
    } finally {
      setCargando(false);
    }
  };

  // Al cambiar de empresa o tienda: si la tienda ya tiene configuración propia se abre en "Solo esta tienda".
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (tiendaId) {
        try {
          const { data } = await asistenteIaApi.config(empresaId, tiendaId);
          if (!vivo) return;
          if (data?.config?.existe) { setAlcance('tienda'); return; }
        } catch {}
      }
      if (vivo) setAlcance('empresa');
    })();
    return () => { vivo = false; };
  }, [empresaId, tiendaId]);

  useEffect(() => { cargar(destinoTienda); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [empresaId, destinoTienda]);

  const avisarCambio = () => window.dispatchEvent(new Event('asistente-ia:cambio'));

  const guardar = async () => {
    setGuardando(true);
    try {
      const body: any = { empresa_id: empresaId, tienda_id: destinoTienda, ...form };
      if (borrarClave) body.borrar_clave = true;
      else if (clave.trim()) body.api_key = clave.trim();
      const { data } = await asistenteIaApi.guardar(body);
      setDatos(data);
      setClave('');
      setBorrarClave(false);
      toast.success('Asistente guardado');
      avisarCambio();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const heredar = async () => {
    if (!tiendaId) return;
    setGuardando(true);
    try {
      await asistenteIaApi.heredar(empresaId, tiendaId);
      toast.success('La tienda vuelve a usar la configuración de la empresa');
      setAlcance('empresa');
      avisarCambio();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'No se pudo quitar la configuración de la tienda');
    } finally {
      setGuardando(false);
    }
  };

  const probar = async () => {
    setProbando(true);
    setResultado(null);
    try {
      const body: any = { empresa_id: empresaId, tienda_id: destinoTienda, modelo: form.modelo };
      if (clave.trim()) body.api_key = clave.trim();
      const { data } = await asistenteIaApi.probar(body);
      setResultado({ ok: true, texto: `Conexión correcta con ${data.modelo} (${(data.ms / 1000).toFixed(1)} s)` });
    } catch (err: any) {
      setResultado({ ok: false, texto: err?.response?.data?.message || 'No se pudo conectar' });
    } finally {
      setProbando(false);
    }
  };

  const c = datos?.config;
  const claveActual: string | null = c?.clave || null;
  const claveEmpresa: string | null = destinoTienda ? datos?.empresa?.clave || null : null;
  const origenClave = claveActual
    ? `Guardada: ${claveActual}`
    : claveEmpresa
      ? `Usa la de la empresa (${claveEmpresa})`
      : datos?.clave_servidor
        ? 'Usa la clave general del servidor'
        : 'Sin clave: el asistente no podrá responder';

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="font-bold text-sm flex items-center gap-2"><Sparkles size={16} className="text-iados-secondary" /> Asistente del negocio</h3>
        {cargando && <Loader2 size={14} className="animate-spin text-slate-400" />}
      </div>
      <p className="text-xs text-slate-400 -mt-2">
        Botón en el encabezado para consultar ventas, productos, inventario, caja y pedidos por texto o voz. Solo lee información.
      </p>

      {tiendaId ? (
        <div className="grid grid-cols-2 gap-2">
          {(['empresa', 'tienda'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAlcance(a)}
              className={`text-left rounded-xl border px-3 py-2 text-xs transition-colors ${
                alcance === a ? 'border-iados-primary bg-iados-primary/15 text-white' : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <span className="block font-semibold text-sm">{a === 'empresa' ? 'Toda la empresa' : 'Solo esta tienda'}</span>
              {a === 'empresa' ? empresaNombre || 'Todas sus tiendas' : `${tiendaNombre || 'Tienda'} (manda sobre la empresa)`}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-300">Aplica a <span className="font-semibold">toda la empresa{empresaNombre ? ` ${empresaNombre}` : ''}</span>. Elige una tienda si quieres una configuración distinta solo para ella.</p>
      )}

      {datos && !datos.componente_instalado && (
        <div className="rounded-xl border border-amber-700/50 bg-amber-900/20 px-3 py-2 text-xs text-amber-200 flex gap-2">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" /> Este servidor no tiene instalado el componente del asistente; hay que actualizarlo antes de usarlo.
        </div>
      )}
      {destinoTienda && c && !c.existe && (
        <p className="text-xs text-slate-400">Esta tienda hoy usa la configuración de la empresa ({datos?.empresa?.activo ? 'encendido' : 'apagado'}). Al guardar aquí tendrá la suya propia.</p>
      )}

      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} className="w-5 h-5 accent-iados-primary" />
        <div>
          <span className="text-sm font-medium">Asistente habilitado</span>
          <p className="text-xs text-slate-500">{form.activo ? 'Encendido: los roles marcados ven el botón en el encabezado.' : 'Apagado: nadie ve el botón y no se consume nada.'}</p>
        </div>
      </label>

      <div className="space-y-1.5">
        <label className="text-xs text-slate-400 flex items-center gap-1.5"><KeyRound size={13} /> Clave de Anthropic</label>
        <input
          type="password"
          autoComplete="off"
          value={clave}
          disabled={borrarClave}
          onChange={(e) => setClave(e.target.value)}
          placeholder={claveActual ? 'Escribe una nueva para reemplazarla' : 'sk-ant-…'}
          className="input-touch text-sm disabled:opacity-50"
        />
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-slate-500">{origenClave}</span>
          {claveActual && (
            <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
              <input type="checkbox" checked={borrarClave} onChange={(e) => setBorrarClave(e.target.checked)} className="accent-red-500" /> Quitar clave guardada
            </label>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Modelo</label>
          <select value={form.modelo} onChange={(e) => setForm({ ...form, modelo: e.target.value })} className="input-touch text-sm">
            {(datos?.modelos || [{ id: 'claude-opus-5-5', nombre: 'Opus 5.5' }]).map((m: any) => (
              <option key={m.id} value={m.id}>{m.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Voz</label>
          <label className="flex items-center gap-2 cursor-pointer min-h-[48px]">
            <input type="checkbox" checked={form.voz_habilitada} onChange={(e) => setForm({ ...form, voz_habilitada: e.target.checked })} className="w-5 h-5 accent-iados-primary" />
            <span className="text-sm">Dictar preguntas y escuchar respuestas</span>
          </label>
        </div>
      </div>

      <div>
        <label className="text-xs text-slate-400 mb-1.5 block">¿Quién lo ve? (el superadmin siempre)</label>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => {
            const on = form.roles.includes(r.id);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setForm({ ...form, roles: on ? form.roles.filter((x) => x !== r.id) : [...form.roles, r.id] })}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  on ? 'border-iados-primary bg-iados-primary/20 text-white' : 'border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {r.nombre}
              </button>
            );
          })}
        </div>
      </div>

      {resultado && (
        <p className={`text-xs flex items-center gap-1.5 ${resultado.ok ? 'text-green-400' : 'text-red-400'}`}>
          {resultado.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />} {resultado.texto}
        </p>
      )}

      <div className="flex flex-wrap gap-2 justify-end">
        {destinoTienda && c?.existe && (
          <button type="button" onClick={heredar} disabled={guardando} className="px-3 h-10 rounded-xl text-xs text-slate-400 hover:text-white border border-slate-700 disabled:opacity-50">
            Usar la de la empresa
          </button>
        )}
        <button type="button" onClick={probar} disabled={probando || guardando || cargando} className="px-3 h-10 rounded-xl text-sm border border-slate-600 text-slate-200 hover:bg-slate-700/40 flex items-center gap-1.5 disabled:opacity-50">
          {probando ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />} Probar conexión
        </button>
        <button type="button" onClick={guardar} disabled={guardando || cargando} className="px-4 h-10 rounded-xl text-sm font-semibold bg-iados-primary text-white flex items-center gap-1.5 disabled:opacity-50">
          {guardando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Guardar asistente
        </button>
      </div>
    </div>
  );
}
