import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Receipt, CreditCard, FileText, Download, Check, Store, Users } from 'lucide-react';
import { cobroApi } from '../../api/endpoints';
import { usePageHeader } from '../../store/pageHeader.store';
import { money } from '../../utils/money';
import { Aviso, Ayuda, Boton, Cifra, Insignia, Interruptor, Modal, Tarjeta, Vacio } from '../../components/ui/kit';

// Plan y facturación de la empresa (administrador). Solo existe si el superadmin
// encendió «Cobro de suscripción en línea» para esta empresa.

type Periodicidad = 'mensual' | 'anual';
type Accion = 'contratar' | 'cambiar_plan' | 'reanudar';
const msg = (e: any, def = 'No se pudo completar') => e?.response?.data?.message || def;
const fecha = (v: any) => (v ? new Date(v).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' }) : '—');
const ESTADO_SUS: Record<string, [string, any]> = {
  activa: ['Activa', 'exito'], atrasada: ['Pago pendiente', 'peligro'], pendiente: ['Confirmando pago', 'aviso'], cancelada: ['Cancelada', 'neutro'],
};
const USOS_CFDI: [string, string][] = [['G03', 'G03 · Gastos en general'], ['S01', 'S01 · Sin efectos fiscales']];

export default function PlanPage() {
  usePageHeader({ title: 'Plan y facturación', subtitle: 'Tu plan, tus pagos y tus facturas', icon: Receipt });
  const [params, setParams] = useSearchParams();
  const [estado, setEstado] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodicidad, setPeriodicidad] = useState<Periodicidad>('mensual');
  const [consentir, setConsentir] = useState<{ accion: Accion; plan?: any } | null>(null);
  const [cambiar, setCambiar] = useState(false);
  const [trabajando, setTrabajando] = useState<string | null>(null);

  const cargar = () => cobroApi.estado()
    .then(({ data }) => { setEstado(data); setError(null); if (data?.suscripcion?.periodicidad) setPeriodicidad(data.suscripcion.periodicidad); })
    .catch((e) => setError(msg(e, 'No se pudo cargar tu plan')));

  useEffect(() => {
    const pago = params.get('pago');
    const sesion = params.get('sesion');
    if (pago === 'listo' && sesion) {
      cobroApi.confirmar(sesion)
        .then(() => toast.success('Pago recibido. ¡Gracias!'))
        .catch(() => toast('Estamos confirmando tu pago; en unos minutos se verá aquí.'))
        .finally(() => { setParams({}, { replace: true }); cargar(); });
    } else {
      if (pago === 'cancelado') { toast('No se hizo ningún cargo.'); setParams({}, { replace: true }); }
      cargar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accion = async (clave: string, fn: () => Promise<any>) => {
    setTrabajando(clave);
    try {
      const { data } = await fn();
      if (data?.url) { window.location.href = data.url; return; }
      (data?.ok === false ? toast.error : toast.success)(data?.mensaje || 'Listo');
      await cargar();
    } catch (e) { toast.error(msg(e)); } finally { setTrabajando(null); }
  };

  if (error) return <Tarjeta><Vacio icono={<Receipt size={28} />} titulo="Plan y facturación no disponible" texto={error} /></Tarjeta>;
  if (!estado) return <Tarjeta><p className="text-iados-sub text-sm">Cargando…</p></Tarjeta>;

  const s = estado.servicio || {};
  const sus = estado.suscripcion;
  const vigente = sus && ['activa', 'atrasada', 'pendiente'].includes(sus.estado);
  const planes: any[] = (estado.planes || []).filter((p: any) => p.activo);

  return (
    <div className="space-y-4">
      {!s.cobro && <Aviso tono="info" titulo="La contratación en línea aún no está disponible">Escríbenos y te ayudamos a activar o renovar tu plan.</Aviso>}
      {s.cobro && s.modoPrueba && <Aviso tono="aviso">Modo de pruebas: ningún cargo es real.</Aviso>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Cifra etiqueta="Plan" valor={sus?.plan_nombre || estado.licencia?.plan || '—'} nota={sus ? ESTADO_SUS[sus.estado]?.[0] : estado.prueba?.activa ? 'Prueba gratis' : undefined} />
        <Cifra etiqueta={sus?.cancelar_al_fin ? 'Termina' : sus ? 'Próximo cobro' : 'Prueba hasta'}
          valor={<span className="text-lg">{fecha(sus?.periodo_fin || estado.prueba?.fin || estado.licencia?.fecha_fin)}</span>} />
        <Cifra etiqueta="Tiendas" valor={`${estado.uso?.tiendas ?? 0}${sus?.max_tiendas ? ` / ${sus.max_tiendas}` : ''}`} />
        <Cifra etiqueta="Usuarios" valor={`${estado.uso?.usuarios ?? 0}${sus?.max_usuarios ? ` / ${sus.max_usuarios}` : ''}`} />
      </div>

      {vigente ? (
        <Tarjeta titulo={`Plan ${sus.plan_nombre}`} subtitulo={`${money(sus.monto)} ${sus.periodicidad === 'anual' ? 'al año' : 'al mes'}${sus.retencion_isr ? ' (con retención de ISR)' : ''}`}
          acciones={<Insignia tono={ESTADO_SUS[sus.estado]?.[1] || 'neutro'}>{ESTADO_SUS[sus.estado]?.[0] || sus.estado}</Insignia>}>
          {sus.estado === 'atrasada' && <Aviso tono="peligro" className="mb-3">No pudimos cobrar tu último pago. Actualiza tu tarjeta para no perder el acceso.</Aviso>}
          {sus.cancelar_al_fin && <Aviso tono="aviso" className="mb-3">Tu plan no se renovará. Seguirás teniendo acceso hasta el {fecha(sus.periodo_fin)}.</Aviso>}
          <div className="flex flex-wrap gap-2">
            {sus.tarjeta && <Boton variante="secundario" icono={<CreditCard size={18} />} cargando={trabajando === 'portal'} onClick={() => accion('portal', cobroApi.portal)}>Tarjeta y recibos</Boton>}
            {s.cobro && !sus.cancelar_al_fin && sus.estado === 'activa' && <Boton variante="secundario" onClick={() => setCambiar(true)}>Cambiar de plan</Boton>}
            {s.cobro && sus.cancelar_al_fin && <Boton onClick={() => setConsentir({ accion: 'reanudar' })}>Reanudar renovación</Boton>}
            {!sus.cancelar_al_fin && <Boton variante="fantasma" cargando={trabajando === 'cancelar'} onClick={() => accion('cancelar', cobroApi.cancelar)}>No renovar</Boton>}
          </div>
        </Tarjeta>
      ) : (
        <Tarjeta titulo="Elige tu plan" subtitulo="Precios con IVA incluido. Cancela cuando quieras."
          acciones={
            <div className="flex rounded-xl bg-iados-card p-1">
              {(['mensual', 'anual'] as Periodicidad[]).map((p) => (
                <button key={p} type="button" onClick={() => setPeriodicidad(p)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${periodicidad === p ? 'bg-iados-primary text-white' : 'text-iados-sub hover:text-iados-text'}`}>
                  {p === 'mensual' ? 'Mensual' : 'Anual'}
                </button>
              ))}
            </div>
          }>
          {!planes.length ? <Vacio titulo="Sin planes disponibles" /> : (
            <div className="grid gap-3 md:grid-cols-3">
              {planes.map((p) => {
                const precio = periodicidad === 'anual' ? p.precio_anual : p.precio_mensual;
                return (
                  <div key={p.clave} className="rounded-2xl border border-iados-border/50 bg-iados-card/40 p-4 flex flex-col gap-3">
                    <div>
                      <p className="font-bold text-iados-text text-lg">{p.nombre}</p>
                      {p.descripcion && <p className="text-sm text-iados-sub">{p.descripcion}</p>}
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-iados-text">{money(precio)}<span className="text-sm font-normal text-iados-sub"> /{periodicidad === 'anual' ? 'año' : 'mes'}</span></p>
                    {periodicidad === 'anual' && p.ahorro_anual > 0 && <Insignia tono="exito">Ahorras {money(p.ahorro_anual)}</Insignia>}
                    <ul className="text-sm text-iados-sub space-y-1">
                      <li className="flex items-center gap-2"><Store size={15} /> Hasta {p.max_tiendas} {p.max_tiendas === 1 ? 'tienda' : 'tiendas'}</li>
                      <li className="flex items-center gap-2"><Users size={15} /> Hasta {p.max_usuarios} usuarios</li>
                    </ul>
                    <Boton className="mt-auto" disabled={!s.cobro} onClick={() => setConsentir({ accion: 'contratar', plan: p })}>Contratar</Boton>
                  </div>
                );
              })}
            </div>
          )}
        </Tarjeta>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <DatosFiscales estado={estado} onGuardado={cargar} />
        <Tarjeta titulo="Avisos de tu cuenta" subtitulo="Te avisamos por correo antes de cada renovación y cuando tu factura esté lista.">
          {s.whatsapp ? (
            <Interruptor activo={!!estado.whatsapp_avisos} deshabilitado={trabajando === 'pref'} etiqueta="Recibir también por WhatsApp"
              onCambio={(v) => accion('pref', () => cobroApi.preferencias({ whatsapp_avisos: v }))} />
          ) : <p className="text-sm text-iados-sub">Los avisos llegan al correo del administrador.</p>}
        </Tarjeta>
      </div>

      <Pagos pagos={estado.pagos || []} facturacion={!!s.facturacion} onCambio={cargar} />

      {consentir && (
        <Consentimiento accion={consentir.accion} plan={consentir.plan} periodicidad={periodicidad} conDatos={!!estado.datos_fiscales?.correo}
          facturacion={!!s.facturacion} onCerrar={() => setConsentir(null)} onHecho={() => { setConsentir(null); cargar(); }} />
      )}
      {cambiar && (
        <Modal titulo="Cambiar de plan" onCerrar={() => setCambiar(false)} ancho="lg">
          <div className="space-y-2">
            {planes.filter((p) => p.clave !== sus?.plan).map((p) => (
              <button key={p.clave} type="button" onClick={() => { setCambiar(false); setConsentir({ accion: 'cambiar_plan', plan: p }); }}
                className="w-full text-left rounded-xl border border-iados-border/50 hover:border-iados-primary p-3 flex items-center gap-3">
                <span className="flex-1">
                  <span className="block font-semibold text-iados-text">{p.nombre}</span>
                  <span className="block text-sm text-iados-sub">{p.max_tiendas} tiendas · {p.max_usuarios} usuarios</span>
                </span>
                <span className="font-bold tabular-nums text-iados-text">{money(sus?.periodicidad === 'anual' ? p.precio_anual : p.precio_mensual)}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

// ───────────────────────── Autorización del cargo ─────────────────────────

function Consentimiento({ accion, plan, periodicidad, conDatos, facturacion, onCerrar, onHecho }: {
  accion: Accion; plan?: any; periodicidad: Periodicidad; conDatos: boolean; facturacion: boolean; onCerrar: () => void; onHecho: () => void;
}) {
  const [c, setC] = useState<any | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [factura, setFactura] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    cobroApi.consentimiento({ accion, plan: plan?.clave, periodicidad: accion === 'contratar' ? periodicidad : undefined })
      .then(({ data }) => setC(data)).catch((e) => { toast.error(msg(e)); onCerrar(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmar = async () => {
    setEnviando(true);
    try {
      if (accion === 'contratar') {
        const { data } = await cobroApi.suscribir({ plan: plan.clave, periodicidad, factura });
        if (data?.url) { window.location.href = data.url; return; }
      } else {
        const { data } = accion === 'cambiar_plan' ? await cobroApi.cambiarPlan(plan.clave) : await cobroApi.reanudar();
        toast.success(data?.mensaje || 'Listo');
      }
      onHecho();
    } catch (e) { toast.error(msg(e)); } finally { setEnviando(false); }
  };

  const titulo = accion === 'contratar' ? `Contratar ${plan?.nombre}` : accion === 'cambiar_plan' ? `Cambiar a ${plan?.nombre}` : 'Reanudar renovación';
  return (
    <Modal titulo={titulo} icono={<CreditCard size={22} />} onCerrar={onCerrar}
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
        <Boton disabled={!c || !acepto} cargando={enviando} onClick={confirmar}>{accion === 'contratar' ? 'Ir a pagar' : 'Confirmar'}</Boton></>}>
      {!c ? <p className="text-sm text-iados-sub">Preparando…</p> : (
        <div className="space-y-3">
          <p className="text-sm text-iados-text whitespace-pre-line">{c.texto}</p>
          {accion === 'contratar' && facturacion && (
            <Interruptor activo={factura} onCambio={setFactura} deshabilitado={!conDatos} etiqueta="Quiero factura"
              descripcion={conDatos ? 'Timbramos tu CFDI con tus datos fiscales.' : 'Primero guarda tus datos fiscales, incluido el correo.'} />
          )}
          <label className="flex items-start gap-2 text-sm text-iados-text cursor-pointer">
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-1" />
            <span>Autorizo el cargo descrito arriba.</span>
          </label>
        </div>
      )}
    </Modal>
  );
}

// ───────────────────────── Datos fiscales ─────────────────────────

function DatosFiscales({ estado, onGuardado }: { estado: any; onGuardado: () => void }) {
  const d = estado.datos_fiscales || {};
  const [form, setForm] = useState({ rfc: d.rfc || '', razon_social: d.razon_social || '', regimen: d.regimen || '', cp: d.cp || '', uso_cfdi: d.uso_cfdi || 'G03', correo: d.correo || '' });
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    setGuardando(true);
    try {
      const { data } = await cobroApi.datosFiscales(form);
      toast.success(data?.mensaje || 'Guardado'); onGuardado();
    } catch (e) { toast.error(msg(e)); } finally { setGuardando(false); }
  };
  const campo = (k: keyof typeof form, etiqueta: string, ph?: string) => (
    <div>
      <label className="text-sm font-semibold text-iados-text block mb-1">{etiqueta}</label>
      <input className="input-touch w-full" placeholder={ph} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </div>
  );
  return (
    <Tarjeta titulo="Datos fiscales" subtitulo="Tal como aparecen en tu Constancia de Situación Fiscal."
      acciones={<Ayuda titulo="¿Para qué?"><p>Con estos datos timbramos la factura de cada pago. Si no los capturas, conservas el recibo de pago.</p></Ayuda>}>
      <div className="grid sm:grid-cols-2 gap-3">
        {campo('rfc', 'RFC')}
        {campo('cp', 'Código postal fiscal')}
        <div className="sm:col-span-2">{campo('razon_social', 'Nombre o razón social', 'Sin régimen de capital (ej. sin «S.A. de C.V.»)')}</div>
        <div className="sm:col-span-2">
          <label className="text-sm font-semibold text-iados-text block mb-1">Régimen fiscal</label>
          <select className="input-touch w-full" value={form.regimen} onChange={(e) => setForm({ ...form, regimen: e.target.value })}>
            <option value="">Elige…</option>
            {(estado.regimenes || []).map((r: any) => <option key={r.clave} value={r.clave}>{r.clave} · {r.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-semibold text-iados-text block mb-1">Uso del CFDI</label>
          <select className="input-touch w-full" value={form.uso_cfdi} onChange={(e) => setForm({ ...form, uso_cfdi: e.target.value })}>
            {USOS_CFDI.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </div>
        {campo('correo', 'Correo para la factura')}
      </div>
      <div className="flex justify-end mt-3"><Boton cargando={guardando} icono={<Check size={18} />} onClick={guardar}>Guardar datos</Boton></div>
    </Tarjeta>
  );
}

// ───────────────────────── Pagos ─────────────────────────

const CFDI: Record<string, [string, any]> = {
  emitida: ['Factura lista', 'exito'], pendiente: ['En proceso', 'aviso'], error: ['Por reintentar', 'aviso'],
  sin_datos: ['Sin factura', 'neutro'], no_aplica: ['Sin factura', 'neutro'], cancelada: ['Cancelada', 'neutro'],
};

function Pagos({ pagos, facturacion, onCambio }: { pagos: any[]; facturacion: boolean; onCambio: () => void }) {
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const facturar = async (id: number) => {
    setTrabajando(`f${id}`);
    try {
      const { data } = await cobroApi.facturar(id);
      (data?.ok === false ? toast.error : toast.success)(data?.mensaje || 'Listo'); onCambio();
    } catch (e) { toast.error(msg(e)); } finally { setTrabajando(null); }
  };
  const descargar = async (p: any, formato: 'pdf' | 'xml') => {
    setTrabajando(`${formato}${p.id}`);
    try {
      const { data } = await cobroApi.descargar(p.id, formato);
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url; a.download = `Factura-${p.cfdi_serie || ''}${p.cfdi_folio || p.id}.${formato}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch { toast.error('No se pudo descargar la factura'); } finally { setTrabajando(null); }
  };
  return (
    <Tarjeta titulo="Pagos y facturas">
      {!pagos.length ? <Vacio icono={<FileText size={28} />} titulo="Aún no hay pagos" texto="Aquí verás cada cobro con su recibo y su factura." /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-iados-sub border-b border-iados-border/50">
              <th className="py-2 pr-3">Fecha</th><th className="pr-3">Concepto</th><th className="pr-3 text-right">Monto</th><th className="pr-3">Factura</th><th />
            </tr></thead>
            <tbody>
              {pagos.map((p) => {
                const [texto, tono] = p.cfdi_confirmando ? ['Confirmando con el SAT', 'info'] : CFDI[p.cfdi_estado] || [p.cfdi_estado, 'neutro'];
                const puedeFacturar = facturacion && ['sin_datos', 'no_aplica', 'error'].includes(p.cfdi_estado) && !p.cfdi_confirmando && p.reembolsado < p.monto;
                return (
                  <tr key={p.id} className="border-b border-iados-border/30 text-iados-text">
                    <td className="py-2 pr-3 whitespace-nowrap">{fecha(p.pagado_en)}</td>
                    <td className="pr-3">{p.concepto}</td>
                    <td className="pr-3 text-right tabular-nums">{money(p.monto)}{p.reembolsado > 0 && <span className="block text-xs text-iados-sub">reembolsado {money(p.reembolsado)}</span>}</td>
                    <td className="pr-3"><Insignia tono={tono}>{texto}</Insignia></td>
                    <td className="text-right whitespace-nowrap">
                      {p.cfdi_estado === 'emitida' && <>
                        <Boton chico variante="fantasma" icono={<Download size={15} />} cargando={trabajando === `pdf${p.id}`} onClick={() => descargar(p, 'pdf')}>PDF</Boton>
                        <Boton chico variante="fantasma" icono={<Download size={15} />} cargando={trabajando === `xml${p.id}`} onClick={() => descargar(p, 'xml')}>XML</Boton>
                      </>}
                      {puedeFacturar && <Boton chico variante="fantasma" cargando={trabajando === `f${p.id}`} onClick={() => facturar(p.id)}>Facturar</Boton>}
                      {p.recibo_url && <a href={p.recibo_url} target="_blank" rel="noreferrer" className="text-sm text-iados-primary hover:underline ml-2">Recibo</a>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  );
}
