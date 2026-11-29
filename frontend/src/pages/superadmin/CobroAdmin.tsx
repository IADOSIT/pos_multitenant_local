import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Landmark, KeyRound, Plug, Receipt, Users, Copy, RefreshCw, Plus, Save, Trash2 } from 'lucide-react';
import { cobroApi } from '../../api/endpoints';
import { usePageHeader } from '../../store/pageHeader.store';
import { money } from '../../utils/money';
import { Aviso, Ayuda, Boton, Insignia, Interruptor, Modal, Tarjeta, Vacio } from '../../components/ui/kit';

// Superadmin › Cobro y facturación. Llaves, avisos, planes y lo que se ha cobrado.
// Todo nace apagado: nada cobra hasta encender «Cobro en línea» aquí y la bandera
// «Cobro de suscripción en línea» en la empresa (Config › Conf. Especial).

type Pestana = 'config' | 'planes' | 'suscripciones' | 'pagos';
const msg = (e: any, def = 'No se pudo completar') => e?.response?.data?.message || def;
const fecha = (v: any) => (v ? new Date(v).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const SECRETOS: { campo: string; nombre: string; ayuda: string }[] = [
  { campo: 'stripe_llave', nombre: 'Stripe · llave secreta', ayuda: 'sk_test_… para pruebas, sk_live_… para cobrar de verdad.' },
  { campo: 'stripe_webhook', nombre: 'Stripe · secreto del webhook', ayuda: 'whsec_… del endpoint que das de alta en Stripe.' },
  { campo: 'cfdi_llave', nombre: 'CFDI Express · llave', ayuda: 'sk_test_… timbra en pruebas; sk_live_… timbra ante el SAT.' },
  { campo: 'resend_llave', nombre: 'Resend · llave', ayuda: 're_… para los correos de renovación y facturas.' },
  { campo: 'twilio_token', nombre: 'Twilio · Auth Token', ayuda: 'Token de la cuenta de Twilio para WhatsApp.' },
];

const TEXTOS: { campo: string; nombre: string; ph?: string }[] = [
  { campo: 'app_nombre', nombre: 'Nombre comercial en avisos', ph: 'POS-iaDoS' },
  { campo: 'app_url', nombre: 'URL del sistema', ph: 'https://pos.iados.online' },
  { campo: 'correo_remitente', nombre: 'Remitente de correos', ph: 'POS-iaDoS <cobros@tudominio.mx>' },
  { campo: 'cfdi_merchant_id', nombre: 'CFDI Express · Merchant ID' },
  { campo: 'cfdi_serie', nombre: 'Serie de las facturas', ph: 'POS' },
  { campo: 'twilio_sid', nombre: 'Twilio · Account SID', ph: 'AC…' },
  { campo: 'twilio_from', nombre: 'Twilio · número de WhatsApp', ph: '+5215512345678' },
  { campo: 'twilio_servicio', nombre: 'Twilio · Messaging Service (opcional)', ph: 'MG…' },
  { campo: 'twilio_plantilla_cuenta', nombre: 'Twilio · plantilla de avisos', ph: 'HX…' },
];
const REGIMEN_EMISOR: Record<string, string> = { '626': '626 · RESICO', '612': '612 · Persona física con actividad empresarial', '601': '601 · Persona moral' };

export default function CobroAdmin() {
  usePageHeader({ title: 'Cobro y facturación', subtitle: 'Suscripciones con tarjeta, CFDI y avisos', icon: Landmark });
  const [pestana, setPestana] = useState<Pestana>('config');
  const PESTANAS: [Pestana, string, any][] = [
    ['config', 'Llaves y avisos', KeyRound],
    ['planes', 'Planes', Receipt],
    ['suscripciones', 'Suscripciones', Users],
    ['pagos', 'Pagos y facturas', Plug],
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {PESTANAS.map(([k, t, I]) => (
          <button key={k} type="button" onClick={() => setPestana(k)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold ${pestana === k ? 'bg-iados-primary text-white' : 'bg-iados-card text-iados-sub hover:text-iados-text'}`}>
            <I size={16} /> {t}
          </button>
        ))}
        <div className="ml-auto">
          <Ayuda titulo="¿Cómo se enciende?">
            <p>1. Pega las llaves y guarda. Prueba cada servicio con su botón.</p>
            <p>2. En Stripe, da de alta el webhook con la URL y los eventos que aparecen aquí.</p>
            <p>3. Enciende «Cobro en línea».</p>
            <p>4. En Config › Conf. Especial de cada empresa, enciende «Cobro de suscripción en línea». Solo esa empresa verá «Plan» en su menú.</p>
          </Ayuda>
        </div>
      </div>
      {pestana === 'config' && <Configuracion />}
      {pestana === 'planes' && <Planes />}
      {pestana === 'suscripciones' && <Suscripciones />}
      {pestana === 'pagos' && <Pagos />}
    </div>
  );
}

// ───────────────────────── Configuración ─────────────────────────

function Configuracion() {
  const [cfg, setCfg] = useState<any | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [secretos, setSecretos] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState<string | null>(null);
  const [para, setPara] = useState({ correo: '', whatsapp: '' });
  const [resultado, setResultado] = useState<{ que: string; ok: boolean; mensaje: string } | null>(null);

  const cargar = () => cobroApi.config().then(({ data }) => {
    setCfg(data);
    setForm(Object.fromEntries([...TEXTOS.map((t) => [t.campo, t.campo === 'twilio_sid' ? '' : data[t.campo] || '']), ['regimen_emisor', data.regimen_emisor]]));
    setSecretos({});
  }).catch((e) => toast.error(msg(e, 'No se pudo leer la configuración')));
  useEffect(() => { cargar(); }, []);

  const guardar = async (extra: Record<string, any> = {}) => {
    setGuardando(true);
    try {
      const dto: Record<string, any> = { ...extra };
      if (!Object.keys(extra).length) {
        for (const t of TEXTOS) {
          const v = String(form[t.campo] ?? '').trim();
          if (t.campo === 'twilio_sid') { if (v) dto.twilio_sid = v; continue; }
          if (v !== String(cfg?.[t.campo] || '')) dto[t.campo] = v || null;
        }
        if (form.regimen_emisor !== cfg?.regimen_emisor) dto.regimen_emisor = form.regimen_emisor;
        for (const [k, v] of Object.entries(secretos)) if (v.trim()) dto[k] = v.trim();
      }
      const { data } = await cobroApi.guardarConfig(dto);
      toast.success(data?.mensaje || 'Guardado');
      await cargar();
    } catch (e) { toast.error(msg(e, 'No se pudo guardar')); } finally { setGuardando(false); }
  };

  const probar = async (que: 'stripe' | 'facturacion' | 'correo' | 'whatsapp') => {
    setProbando(que); setResultado(null);
    try {
      const destino = que === 'correo' ? para.correo : que === 'whatsapp' ? para.whatsapp : undefined;
      const { data } = await cobroApi.probar(que, destino);
      setResultado({ que, ok: !!data?.ok, mensaje: data?.mensaje || (data?.ok ? 'Correcto' : 'Falló') });
    } catch (e) { setResultado({ que, ok: false, mensaje: msg(e) }); } finally { setProbando(null); }
  };

  const plantillas = async (crear: boolean) => {
    setProbando('plantillas');
    try {
      const { data } = await cobroApi.plantillasWhatsapp(crear);
      const lista: any[] = data?.plantillas || [];
      const aprobadas = lista.filter((p) => p.estado === 'aprobada').length;
      setResultado({ que: 'plantillas', ok: lista.length > 0 && aprobadas === lista.length,
        mensaje: lista.map((p) => `${p.titulo}: ${p.estado}${p.motivo ? ` (${p.motivo})` : ''}`).join(' · ') || 'Sin plantillas' });
      await cargar();
    } catch (e) { setResultado({ que: 'plantillas', ok: false, mensaje: msg(e) }); } finally { setProbando(null); }
  };

  if (!cfg) return <Tarjeta><p className="text-iados-sub text-sm">Cargando…</p></Tarjeta>;
  const s = cfg.servicio || {};
  const copiar = (t: string) => navigator.clipboard?.writeText(t).then(() => toast.success('Copiado'));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Estado" className="lg:col-span-2" acciones={<Boton chico variante="secundario" icono={<RefreshCw size={16} />} onClick={cargar}>Actualizar</Boton>}>
        <div className="flex flex-wrap gap-2 mb-3">
          <Insignia tono={s.cobro ? 'exito' : s.activo ? 'aviso' : 'neutro'}>{s.cobro ? 'Cobro listo' : s.activo ? 'Cobro incompleto' : 'Cobro apagado'}</Insignia>
          {s.cobro && <Insignia tono={s.modoPrueba ? 'info' : 'exito'}>{s.modoPrueba ? 'Stripe en pruebas' : 'Stripe real'}</Insignia>}
          <Insignia tono={s.facturacion ? (s.facturacionPrueba ? 'info' : 'exito') : 'neutro'}>{s.facturacion ? (s.facturacionPrueba ? 'CFDI en pruebas' : 'CFDI real') : 'Facturación apagada'}</Insignia>
          <Insignia tono={s.correo ? 'exito' : 'neutro'}>{s.correo ? 'Correo listo' : 'Sin correo'}</Insignia>
          <Insignia tono={s.whatsapp ? 'exito' : 'neutro'}>{s.whatsapp ? 'WhatsApp listo' : 'Sin WhatsApp'}</Insignia>
        </div>
        {s.motivo && <Aviso tono="aviso" className="mb-3">{s.motivo}</Aviso>}
        <div className="grid sm:grid-cols-3 gap-x-6">
          <Interruptor activo={!!cfg.activo} deshabilitado={guardando} onCambio={(v) => guardar({ activo: v })}
            etiqueta="Cobro en línea" descripcion="Permite contratar y renovar con tarjeta." />
          <Interruptor activo={!!cfg.facturacion_activa} deshabilitado={guardando} onCambio={(v) => guardar({ facturacion_activa: v })}
            etiqueta="Facturación (CFDI 4.0)" descripcion="Timbra cada pago que pida factura." />
          <Interruptor activo={!!cfg.whatsapp_activo} deshabilitado={guardando} onCambio={(v) => guardar({ whatsapp_activo: v })}
            etiqueta="Avisos por WhatsApp" descripcion="Además del correo, si la empresa lo acepta." />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Llaves" subtitulo="Se guardan cifradas. Solo se muestran los últimos 4 caracteres. Deja vacío para no cambiar.">
        <div className="space-y-3">
          {SECRETOS.map((x) => (
            <div key={x.campo}>
              <div className="flex items-center gap-2 mb-1">
                <label className="text-sm font-semibold text-iados-text flex-1">{x.nombre}</label>
                {cfg[x.campo] ? <Insignia tono="exito">{cfg[x.campo]}</Insignia> : <Insignia>Sin capturar</Insignia>}
                {cfg[x.campo] && (
                  <button type="button" title="Quitar llave" className="p-1 rounded text-iados-sub hover:text-red-500" onClick={() => guardar({ [x.campo]: null })}>
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <input type="password" autoComplete="off" className="input-touch w-full" placeholder={x.ayuda}
                value={secretos[x.campo] || ''} onChange={(e) => setSecretos({ ...secretos, [x.campo]: e.target.value })} />
            </div>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Datos del emisor y avisos">
        <div className="space-y-3">
          <div>
            <label className="text-sm font-semibold text-iados-text block mb-1">Régimen fiscal del emisor</label>
            <select className="input-touch w-full" value={form.regimen_emisor || '626'} onChange={(e) => setForm({ ...form, regimen_emisor: e.target.value })}>
              {(cfg.regimenes_emisor || ['626', '612', '601']).map((r: string) => <option key={r} value={r}>{REGIMEN_EMISOR[r] || r}</option>)}
            </select>
          </div>
          {TEXTOS.map((t) => (
            <div key={t.campo}>
              <label className="text-sm font-semibold text-iados-text block mb-1">
                {t.nombre}{t.campo === 'twilio_sid' && cfg.twilio_sid ? <span className="font-normal text-iados-sub"> · actual {cfg.twilio_sid}</span> : null}
              </label>
              <input className="input-touch w-full" placeholder={t.campo === 'twilio_sid' && cfg.twilio_sid ? 'Deja vacío para no cambiar' : t.ph}
                value={form[t.campo] ?? ''} onChange={(e) => setForm({ ...form, [t.campo]: e.target.value })} />
            </div>
          ))}
        </div>
      </Tarjeta>

      <div className="lg:col-span-2 flex justify-end">
        <Boton icono={<Save size={18} />} cargando={guardando} onClick={() => guardar()}>Guardar configuración</Boton>
      </div>

      <Tarjeta titulo="Webhook de Stripe" subtitulo="Da de alta este endpoint en Stripe › Desarrolladores › Webhooks con estos eventos.">
        <div className="flex items-center gap-2 mb-3">
          <code className="flex-1 min-w-0 truncate text-sm bg-iados-card rounded-lg px-3 py-2 text-iados-text">{cfg.webhook_url}</code>
          <Boton chico variante="secundario" icono={<Copy size={16} />} onClick={() => copiar(cfg.webhook_url)}>Copiar</Boton>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(cfg.eventos || []).map((e: string) => <Insignia key={e}>{e}</Insignia>)}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Probar conexiones">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Boton chico variante="secundario" cargando={probando === 'stripe'} onClick={() => probar('stripe')}>Probar Stripe</Boton>
            <Boton chico variante="secundario" cargando={probando === 'facturacion'} onClick={() => probar('facturacion')}>Probar CFDI Express</Boton>
          </div>
          <div className="flex gap-2">
            <input className="input-touch flex-1" placeholder="Correo para la prueba" value={para.correo} onChange={(e) => setPara({ ...para, correo: e.target.value })} />
            <Boton chico variante="secundario" cargando={probando === 'correo'} onClick={() => probar('correo')}>Probar correo</Boton>
          </div>
          <div className="flex gap-2">
            <input className="input-touch flex-1" placeholder="WhatsApp para la prueba (+52…)" value={para.whatsapp} onChange={(e) => setPara({ ...para, whatsapp: e.target.value })} />
            <Boton chico variante="secundario" cargando={probando === 'whatsapp'} onClick={() => probar('whatsapp')}>Probar WhatsApp</Boton>
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton chico variante="fantasma" cargando={probando === 'plantillas'} onClick={() => plantillas(false)}>Ver plantillas de WhatsApp</Boton>
            <Boton chico variante="fantasma" cargando={probando === 'plantillas'} onClick={() => plantillas(true)}>Dar de alta plantillas</Boton>
          </div>
          {resultado && <Aviso tono={resultado.ok ? 'exito' : 'peligro'}>{resultado.mensaje}</Aviso>}
        </div>
      </Tarjeta>
    </div>
  );
}

// ───────────────────────── Planes ─────────────────────────

const PLAN_VACIO = { clave: '', nombre: '', descripcion: '', precio_mensual: '', precio_anual: '', licencia_plan: 'basico', max_tiendas: 1, max_usuarios: 3, orden: 0, activo: true };

function Planes() {
  const [planes, setPlanes] = useState<any[] | null>(null);
  const [editando, setEditando] = useState<any | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const cargar = () => cobroApi.planes().then(({ data }) => setPlanes(data || [])).catch((e) => { setPlanes([]); toast.error(msg(e)); });
  useEffect(() => { cargar(); }, []);

  const guardar = async () => {
    setGuardando(true);
    try {
      const dto = { ...editando, precio_mensual: Number(editando.precio_mensual), precio_anual: Number(editando.precio_anual),
        max_tiendas: Number(editando.max_tiendas), max_usuarios: Number(editando.max_usuarios), orden: Number(editando.orden) };
      const { data } = nuevo ? await cobroApi.crearPlan(dto) : await cobroApi.guardarPlan(editando.clave, dto);
      toast.success(data?.mensaje || 'Guardado');
      setEditando(null); await cargar();
    } catch (e) { toast.error(msg(e)); } finally { setGuardando(false); }
  };

  if (!planes) return <Tarjeta><p className="text-iados-sub text-sm">Cargando…</p></Tarjeta>;
  const campo = (k: string, etiqueta: string, tipo = 'text') => (
    <div>
      <label className="text-sm font-semibold text-iados-text block mb-1">{etiqueta}</label>
      <input type={tipo} className="input-touch w-full" value={editando?.[k] ?? ''} disabled={k === 'clave' && !nuevo}
        onChange={(e) => setEditando({ ...editando, [k]: e.target.value })} />
    </div>
  );

  return (
    <Tarjeta titulo="Planes" subtitulo="Precios con IVA incluido. Cambiar un precio aplica solo a contrataciones nuevas."
      acciones={<Boton chico icono={<Plus size={16} />} onClick={() => { setNuevo(true); setEditando({ ...PLAN_VACIO }); }}>Nuevo plan</Boton>}>
      {!planes.length ? <Vacio titulo="Sin planes" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-iados-sub border-b border-iados-border/50">
              <th className="py-2 pr-3">Plan</th><th className="pr-3 text-right">Mensual</th><th className="pr-3 text-right">Anual</th>
              <th className="pr-3">Límites</th><th className="pr-3">Licencia</th><th className="pr-3">Estado</th><th className="pr-3 text-right">Suscritos</th><th />
            </tr></thead>
            <tbody>
              {planes.map((p) => (
                <tr key={p.clave} className="border-b border-iados-border/30 text-iados-text">
                  <td className="py-2 pr-3"><span className="font-semibold">{p.nombre}</span> <span className="text-iados-sub">· {p.clave}</span></td>
                  <td className="pr-3 text-right tabular-nums">{money(p.precio_mensual)}</td>
                  <td className="pr-3 text-right tabular-nums">{money(p.precio_anual)}</td>
                  <td className="pr-3">{p.max_tiendas} tiendas · {p.max_usuarios} usuarios</td>
                  <td className="pr-3">{p.licencia_plan}</td>
                  <td className="pr-3"><Insignia tono={p.activo ? 'exito' : 'neutro'}>{p.activo ? 'A la venta' : 'Oculto'}</Insignia></td>
                  <td className="pr-3 text-right tabular-nums">{p.suscripciones}</td>
                  <td className="text-right"><Boton chico variante="fantasma" onClick={() => { setNuevo(false); setEditando({ ...p }); }}>Editar</Boton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editando && (
        <Modal titulo={nuevo ? 'Nuevo plan' : `Editar ${editando.nombre}`} onCerrar={() => setEditando(null)} ancho="lg"
          pie={<><Boton variante="secundario" onClick={() => setEditando(null)}>Cancelar</Boton><Boton cargando={guardando} onClick={guardar}>Guardar</Boton></>}>
          <div className="grid sm:grid-cols-2 gap-3">
            {campo('clave', 'Clave (minúsculas)')}
            {campo('nombre', 'Nombre')}
            <div className="sm:col-span-2">{campo('descripcion', 'Descripción')}</div>
            {campo('precio_mensual', 'Precio mensual con IVA', 'number')}
            {campo('precio_anual', 'Precio anual con IVA', 'number')}
            {campo('max_tiendas', 'Máximo de tiendas', 'number')}
            {campo('max_usuarios', 'Máximo de usuarios', 'number')}
            <div>
              <label className="text-sm font-semibold text-iados-text block mb-1">Licencia que otorga</label>
              <select className="input-touch w-full" value={editando.licencia_plan} onChange={(e) => setEditando({ ...editando, licencia_plan: e.target.value })}>
                <option value="basico">basico</option><option value="pro">pro</option><option value="enterprise">enterprise</option>
              </select>
            </div>
            {campo('orden', 'Orden', 'number')}
            <div className="sm:col-span-2">
              <Interruptor activo={!!editando.activo} onCambio={(v) => setEditando({ ...editando, activo: v })} etiqueta="A la venta" descripcion="Apagado: no se ofrece, pero quien ya lo tiene lo conserva." />
            </div>
          </div>
        </Modal>
      )}
    </Tarjeta>
  );
}

// ───────────────────────── Suscripciones ─────────────────────────

const TONO_SUS: Record<string, any> = { activa: 'exito', atrasada: 'peligro', pendiente: 'aviso', cancelada: 'neutro' };

function Suscripciones() {
  const [filas, setFilas] = useState<any[] | null>(null);
  const [cancelar, setCancelar] = useState<any | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const cargar = () => cobroApi.suscripciones().then(({ data }) => setFilas(data || [])).catch((e) => { setFilas([]); toast.error(msg(e)); });
  useEffect(() => { cargar(); }, []);

  const confirmarCancelar = async () => {
    setTrabajando(true);
    try {
      const { data } = await cobroApi.cancelarSuscripcion(cancelar.empresa_id);
      toast.success(data?.mensaje || 'Cancelada'); setCancelar(null); await cargar();
    } catch (e) { toast.error(msg(e)); } finally { setTrabajando(false); }
  };

  if (!filas) return <Tarjeta><p className="text-iados-sub text-sm">Cargando…</p></Tarjeta>;
  return (
    <Tarjeta titulo="Suscripciones" acciones={<Boton chico variante="secundario" icono={<RefreshCw size={16} />} onClick={cargar}>Actualizar</Boton>}>
      {!filas.length ? <Vacio icono={<Users size={28} />} titulo="Nadie ha contratado todavía" texto="Cuando una empresa pague su plan aparecerá aquí." /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-iados-sub border-b border-iados-border/50">
              <th className="py-2 pr-3">Empresa</th><th className="pr-3">Plan</th><th className="pr-3 text-right">Monto</th><th className="pr-3">Estado</th>
              <th className="pr-3">Vence</th><th className="pr-3 text-right">Cobrado</th><th />
            </tr></thead>
            <tbody>
              {filas.map((s) => (
                <tr key={s.id} className="border-b border-iados-border/30 text-iados-text">
                  <td className="py-2 pr-3 font-semibold">{s.empresa}</td>
                  <td className="pr-3">{s.plan_nombre || s.plan} · {s.periodicidad}</td>
                  <td className="pr-3 text-right tabular-nums">{money(s.monto)}</td>
                  <td className="pr-3">
                    <Insignia tono={TONO_SUS[s.estado] || 'neutro'}>{s.estado}</Insignia>
                    {s.cancelar_al_fin && <Insignia tono="aviso" className="ml-1">no renueva</Insignia>}
                  </td>
                  <td className="pr-3">{fecha(s.periodo_fin)}</td>
                  <td className="pr-3 text-right tabular-nums">{money(s.cobrado)} <span className="text-iados-sub">({s.pagos})</span></td>
                  <td className="text-right">{s.estado !== 'cancelada' && <Boton chico variante="fantasma" onClick={() => setCancelar(s)}>Cancelar</Boton>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cancelar && (
        <Modal titulo="Cancelar suscripción" subtitulo={cancelar.empresa} onCerrar={() => setCancelar(null)}
          pie={<><Boton variante="secundario" onClick={() => setCancelar(null)}>Volver</Boton><Boton variante="peligro" cargando={trabajando} onClick={confirmarCancelar}>Cancelar ya</Boton></>}>
          <p className="text-sm text-iados-sub">Se cancela de inmediato en Stripe y no se harán más cargos. La licencia conserva los días ya pagados.</p>
        </Modal>
      )}
    </Tarjeta>
  );
}

// ───────────────────────── Pagos y facturas ─────────────────────────

const TONO_CFDI: Record<string, any> = { emitida: 'exito', pendiente: 'aviso', error: 'peligro', no_aplica: 'neutro', sin_datos: 'neutro', cancelada: 'neutro' };
const TEXTO_CFDI: Record<string, string> = { emitida: 'emitida', pendiente: 'pendiente', error: 'error', no_aplica: 'no pidió', sin_datos: 'sin datos fiscales', cancelada: 'cancelada' };

function Pagos() {
  const [pagos, setPagos] = useState<any[] | null>(null);
  const [ajustar, setAjustar] = useState<any[]>([]);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [cancelarCfdi, setCancelarCfdi] = useState<any | null>(null);
  const [motivo, setMotivo] = useState<'02' | '03'>('02');

  const cargar = () => Promise.all([cobroApi.pagos(), cobroApi.porAjustar()])
    .then(([a, b]) => { setPagos(a.data || []); setAjustar(b.data || []); })
    .catch((e) => { setPagos([]); toast.error(msg(e)); });
  useEffect(() => { cargar(); }, []);

  const accion = async (clave: string, fn: () => Promise<any>) => {
    setTrabajando(clave);
    try {
      const { data } = await fn();
      (data?.ok === false ? toast.error : toast.success)(data?.mensaje || 'Listo');
      await cargar();
    } catch (e) { toast.error(msg(e)); } finally { setTrabajando(null); }
  };

  if (!pagos) return <Tarjeta><p className="text-iados-sub text-sm">Cargando…</p></Tarjeta>;
  return (
    <div className="space-y-4">
      {!!ajustar.length && (
        <Tarjeta titulo="Facturas por ajustar" subtitulo="Pagos reembolsados cuya factura ya estaba timbrada: cancélala ante el SAT o registra la nota de crédito.">
          <div className="space-y-2">
            {ajustar.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-iados-card/60 border border-iados-border/40 p-3 text-sm">
                <span className="font-semibold text-iados-text">{f.empresa}</span>
                <span className="text-iados-sub">{f.cfdi_serie}{f.cfdi_folio} · {money(f.monto)} · reembolsado {money(f.reembolsado)}</span>
                <div className="ml-auto flex gap-2">
                  <Boton chico variante="secundario" onClick={() => { setMotivo('02'); setCancelarCfdi(f); }}>Cancelar CFDI</Boton>
                  <Boton chico variante="fantasma" cargando={trabajando === `nc${f.id}`}
                    onClick={() => accion(`nc${f.id}`, () => cobroApi.atender(f.id, { resultado: 'nota_credito' }))}>Ya hice nota de crédito</Boton>
                </div>
              </div>
            ))}
          </div>
        </Tarjeta>
      )}
      <Tarjeta titulo="Pagos recibidos" acciones={<Boton chico variante="secundario" icono={<RefreshCw size={16} />} onClick={cargar}>Actualizar</Boton>}>
        {!pagos.length ? <Vacio icono={<Receipt size={28} />} titulo="Sin pagos todavía" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-iados-sub border-b border-iados-border/50">
                <th className="py-2 pr-3">Fecha</th><th className="pr-3">Empresa</th><th className="pr-3">Concepto</th><th className="pr-3 text-right">Monto</th>
                <th className="pr-3">Factura</th><th />
              </tr></thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-b border-iados-border/30 text-iados-text align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{fecha(p.pagado_en)}</td>
                    <td className="pr-3 font-semibold">{p.empresa}</td>
                    <td className="pr-3">{p.concepto}</td>
                    <td className="pr-3 text-right tabular-nums">
                      {money(p.monto)}{p.reembolsado > 0 && <span className="block text-xs text-red-500">−{money(p.reembolsado)}</span>}
                    </td>
                    <td className="pr-3">
                      <Insignia tono={p.cfdi_confirmando ? 'info' : TONO_CFDI[p.cfdi_estado] || 'neutro'}>
                        {p.cfdi_confirmando ? 'confirmando' : TEXTO_CFDI[p.cfdi_estado] || p.cfdi_estado || '—'}
                      </Insignia>
                      {p.cfdi_folio && <span className="ml-1 text-iados-sub">{p.cfdi_serie}{p.cfdi_folio}</span>}
                      {p.cfdi_error && <span className="block text-xs text-red-500 max-w-xs">{p.cfdi_error}</span>}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {['pendiente', 'error'].includes(p.cfdi_estado) && !p.cfdi_confirmando && (
                        <Boton chico variante="fantasma" cargando={trabajando === `r${p.id}`}
                          onClick={() => accion(`r${p.id}`, () => cobroApi.reintentarFactura(p.id))}>Reintentar</Boton>
                      )}
                      {p.cfdi_estado === 'emitida' && !p.cfdi_por_cancelar && (
                        <Boton chico variante="fantasma" onClick={() => { setMotivo('02'); setCancelarCfdi(p); }}>Cancelar CFDI</Boton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      {cancelarCfdi && (
        <Modal titulo="Cancelar factura ante el SAT" subtitulo={`${cancelarCfdi.empresa} · ${cancelarCfdi.cfdi_serie || ''}${cancelarCfdi.cfdi_folio || ''}`}
          onCerrar={() => setCancelarCfdi(null)}
          pie={<><Boton variante="secundario" onClick={() => setCancelarCfdi(null)}>Volver</Boton>
            <Boton variante="peligro" cargando={trabajando === 'cancelar'}
              onClick={() => accion('cancelar', () => cobroApi.cancelarCfdi(cancelarCfdi.id, motivo)).then(() => setCancelarCfdi(null))}>Cancelar factura</Boton></>}>
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm text-iados-text cursor-pointer">
              <input type="radio" checked={motivo === '02'} onChange={() => setMotivo('02')} className="mt-1" />
              <span><b>02</b> · Comprobante emitido con errores sin relación</span>
            </label>
            <label className="flex items-start gap-2 text-sm text-iados-text cursor-pointer">
              <input type="radio" checked={motivo === '03'} onChange={() => setMotivo('03')} className="mt-1" />
              <span><b>03</b> · No se llevó a cabo la operación</span>
            </label>
            <Aviso tono="aviso">La cancelación ante el SAT no se puede deshacer.</Aviso>
          </div>
        </Modal>
      )}
    </div>
  );
}
