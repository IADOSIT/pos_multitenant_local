/**
 * Avisos del cobro: correo con Resend (REST) y WhatsApp con Twilio (REST + Content API).
 * Es independiente del WhatsApp de logística: usa su propia cuenta (la de cobro_config)
 * y sus propias plantillas con prefijo «posiados_». Enviar nunca lanza error: si algo
 * falla se registra y se sigue.
 */

export interface MensajeAviso {
  asunto: string;
  titulo: string;
  parrafos: string[];
  boton?: { texto: string; url: string };
  nota?: string;
}

export interface CuentaAvisos {
  appNombre: string;
  appUrl: string;
  resendKey: string | null;
  remitente: string | null;
  twilioSid: string | null;
  twilioToken: string | null;
  /** Número remitente de WhatsApp (+52…). */
  twilioFrom: string | null;
  /** Messaging Service (MG…), opcional. */
  twilioServicio: string | null;
  /** Content SID (HX…) de la plantilla de avisos de cuenta. */
  plantillaCuenta: string | null;
}

export class AvisoError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
  }
}

const API_TWILIO = 'https://api.twilio.com';
const API_CONTENIDO = 'https://content.twilio.com';

export interface DefPlantilla {
  clave: 'cuenta';
  campo: 'twilio_plantilla_cuenta';
  nombre: string;
  titulo: string;
  cuerpo: string;
  muestras: Record<string, string>;
}

/** Plantillas de WhatsApp del cobro; prefijo «posiados_» porque el número puede ser compartido. */
export function definicionesPlantillas(app: string): DefPlantilla[] {
  return [
    {
      clave: 'cuenta',
      campo: 'twilio_plantilla_cuenta',
      nombre: 'posiados_aviso_cuenta',
      titulo: 'Avisos de cuenta y cobro al administrador',
      cuerpo: `Hola {{1}}, hay un aviso sobre la cuenta de ${app} de {{2}}: {{3}}. Te mandamos el detalle a tu correo y también lo puedes ver en tu panel de ${app}.`,
      muestras: { '1': 'Diana', '2': 'Distribuidora Atlas, S.A. de C.V.', '3': 'recibimos tu pago de $249.00' },
    },
  ];
}

export function estadoAprobacion(s: string | undefined): string {
  switch ((s ?? '').toLowerCase()) {
    case 'approved':
      return 'aprobada';
    case 'pending':
    case 'received':
    case 'in_review':
      return 'en revisión';
    case 'rejected':
      return 'rechazada';
    case 'paused':
      return 'pausada por WhatsApp';
    case 'disabled':
      return 'desactivada por WhatsApp';
    case '':
    case 'unsubmitted':
      return 'sin enviar';
    default:
      return s!;
  }
}

/** «Recibimos tu pago…» → «recibimos tu pago…» para meterlo dentro de la plantilla. */
export function fraseDeAviso(asunto: string): string {
  const s = asunto.trim().replace(/[.\s]+$/, '');
  return /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]*(\s|$)/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;
}

/** Teléfono internacional sin «+». 10 dígitos = México. */
export function telefonoWhatsapp(t: string | null | undefined): string | null {
  const d = (t ?? '').replace(/\D/g, '');
  if (d.length === 10) return `52${d}`;
  if (d.length === 13 && d.startsWith('521')) return `52${d.slice(3)}`;
  if (d.length === 12 && d.startsWith('52')) return d;
  if (d.length >= 11 && d.length <= 15 && !d.startsWith('52') && !d.startsWith('0')) return d;
  return null;
}

export function telefonoEnmascarado(t: string): string {
  return t.length > 4 ? `${'•'.repeat(Math.max(0, t.length - 4))}${t.slice(-4)}` : '••••';
}

export function parametroPlantilla(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, 1000) || '-';
}

export function motivoFalloTwilio(codigo: number | undefined, estado?: number): string {
  switch (codigo) {
    case 20003:
    case 20005:
      return 'Twilio rechazó las credenciales: revisa el Account SID y el Auth Token.';
    case 20404:
      return 'Twilio no encontró esa cuenta o esa plantilla: revisa el Account SID y el SID de la plantilla (HX…).';
    case 20429:
    case 63018:
    case 63038:
      return 'Se alcanzó el límite de envíos de la cuenta de Twilio. Intenta más tarde.';
    case 21211:
    case 21614:
    case 63024:
      return 'El número de destino no es válido para WhatsApp.';
    case 21408:
      return 'La cuenta de Twilio no tiene permiso para enviar a ese país. Actívalo en Twilio → Messaging → Geo permissions.';
    case 21212:
    case 21606:
    case 21660:
    case 63007:
      return 'El número remitente no está dado de alta como remitente de WhatsApp en esa cuenta de Twilio.';
    case 21701:
    case 21703:
    case 21704:
    case 21705:
      return 'El Messaging Service no existe o no tiene remitentes de WhatsApp. Revisa su SID (MG…) o déjalo vacío.';
    case 21654:
    case 21655:
      return 'El SID de la plantilla (HX…) no existe en esa cuenta de Twilio.';
    case 21656:
      return 'Las variables no coinciden con la plantilla: debe llevar {{1}} nombre, {{2}} empresa y {{3}} aviso.';
    case 63016:
      return 'WhatsApp solo deja escribir primero con una plantilla aprobada: revisa que la plantilla (HX…) ya esté aprobada.';
    case 63003:
    case 63032:
    case 63033:
      return 'No se pudo entregar: el número no tiene WhatsApp o no acepta mensajes de empresas.';
    case 63013:
    case 63112:
      return 'WhatsApp rechazó el mensaje por sus políticas, o Meta tiene pausada la cuenta. Revisa su estado en Twilio.';
    case 20001:
    case 30002:
    case 30010:
      return 'La cuenta de Twilio está suspendida o sin saldo. Revisa su estado en Twilio.';
    default:
      if (estado === 401) return 'Twilio rechazó las credenciales: revisa el Account SID y el Auth Token.';
      return `WhatsApp no aceptó el mensaje${codigo ? ` (Twilio ${codigo})` : ''}. Revisa la configuración e intenta de nuevo.`;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML sencillo del correo (estilos en línea para que se vea igual en cualquier cliente). */
export function htmlCorreo(app: string, m: MensajeAviso): string {
  const parrafos = m.parrafos.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1f2933">${esc(p)}</p>`).join('');
  const boton =
    m.boton && /^https?:\/\//.test(m.boton.url)
      ? `<p style="margin:22px 0"><a href="${esc(m.boton.url)}" style="background:#0f62fe;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:6px;font-weight:600;font-size:15px;display:inline-block">${esc(m.boton.texto)}</a></p>`
      : '';
  const nota = m.nota ? `<p style="margin:18px 0 0;font-size:13px;color:#52606d">${esc(m.nota)}</p>` : '';
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f2f4f7;font-family:Segoe UI,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:28px 18px">
<div style="background:#ffffff;border-radius:10px;padding:28px 26px">
<p style="margin:0 0 6px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#52606d">${esc(app)}</p>
<h1 style="margin:0 0 18px;font-size:21px;color:#102a43">${esc(m.titulo)}</h1>
${parrafos}${boton}${nota}
</div>
<p style="margin:14px 0 0;font-size:12px;color:#7b8794;text-align:center">Aviso automático de ${esc(app)}.</p>
</div></body></html>`;
}

export class Avisos {
  constructor(private readonly c: CuentaAvisos) {}

  get correoActivo(): boolean {
    return !!this.c.resendKey && !!this.c.remitente;
  }

  get whatsappConfigurado(): boolean {
    return !!this.c.twilioSid && !!this.c.twilioToken && !!(this.c.twilioFrom || this.c.twilioServicio);
  }

  get whatsappActivo(): boolean {
    return this.whatsappConfigurado && !!this.c.plantillaCuenta;
  }

  /** Correo con Resend. Lanza AvisoError (quien llama decide si lo atrapa). */
  async enviarCorreo(para: string[], m: MensajeAviso): Promise<void> {
    const destinos = [...new Set(para.map((x) => (x || '').trim().toLowerCase()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))];
    if (!destinos.length) return;
    if (!this.correoActivo) throw new AvisoError('Falta la llave de Resend o el remitente del correo.', 400);
    let r: Response;
    try {
      r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.c.resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: this.c.remitente, to: destinos, subject: m.asunto.slice(0, 200), html: htmlCorreo(this.c.appNombre, m) }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new AvisoError('No hubo respuesta del servicio de correo.');
    }
    if (!r.ok) {
      const j = (await r.json().catch(() => ({}))) as { message?: string };
      throw new AvisoError(`El servicio de correo respondió ${r.status}${j.message ? `: ${String(j.message).slice(0, 200)}` : ''}.`, r.status === 401 || r.status === 403 ? 400 : 502);
    }
  }

  private autorizacion(): string {
    return `Basic ${Buffer.from(`${this.c.twilioSid}:${this.c.twilioToken}`).toString('base64')}`;
  }

  private async peticion<T>(metodo: 'GET' | 'POST', ruta: string, campos?: Record<string, string>): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${API_TWILIO}/2010-04-01/Accounts/${encodeURIComponent(this.c.twilioSid || '')}${ruta}`, {
        method: metodo,
        headers: {
          Authorization: this.autorizacion(),
          Accept: 'application/json',
          ...(campos ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        ...(metodo === 'POST' && campos ? { body: new URLSearchParams(campos).toString() } : {}),
        signal: AbortSignal.timeout(15_000),
        redirect: 'error',
      });
    } catch {
      throw new AvisoError('No hubo respuesta de Twilio. Intenta de nuevo en unos minutos.');
    }
    const datos = (await r.json().catch(() => ({}))) as T & { code?: number; message?: string };
    if (!r.ok) throw new AvisoError(motivoFalloTwilio(datos.code, r.status));
    return datos;
  }

  private async peticionContenido<T>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${API_CONTENIDO}${ruta}`, {
        method: metodo,
        headers: {
          Authorization: this.autorizacion(),
          Accept: 'application/json',
          ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(metodo === 'POST' && cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
        signal: AbortSignal.timeout(20_000),
        redirect: 'error',
      });
    } catch {
      throw new AvisoError('No hubo respuesta de Twilio. Intenta de nuevo en unos minutos.');
    }
    const datos = (await r.json().catch(() => ({}))) as T & { code?: number; message?: string };
    if (!r.ok) {
      const base = motivoFalloTwilio(datos.code, r.status);
      const detalle = datos.code && ![20003, 20404].includes(datos.code) && datos.message ? ` Twilio dice: ${String(datos.message).slice(0, 200)}` : '';
      throw new AvisoError(base + detalle);
    }
    return datos;
  }

  /** Mensaje con plantilla aprobada: {{1}} nombre, {{2}} empresa, {{3}} aviso. */
  async enviarWhatsapp(para: string, parametros: string[]): Promise<string> {
    if (!this.whatsappActivo) throw new AvisoError('WhatsApp de avisos no está configurado.', 400);
    const variables = Object.fromEntries(parametros.map((p, i) => [String(i + 1), parametroPlantilla(p)]));
    const campos: Record<string, string> = {
      To: `whatsapp:+${para}`,
      ContentSid: this.c.plantillaCuenta!,
      ContentVariables: JSON.stringify(variables),
    };
    if (this.c.twilioFrom) campos.From = `whatsapp:${this.c.twilioFrom.startsWith('+') ? this.c.twilioFrom : `+${this.c.twilioFrom.replace(/\D/g, '')}`}`;
    if (this.c.twilioServicio) campos.MessagingServiceSid = this.c.twilioServicio;
    const r = await this.peticion<{ sid?: string }>('POST', '/Messages.json', campos);
    return r.sid ?? '';
  }

  private async listarPlantillas(): Promise<{ sid: string; nombre: string; estado: string; motivo: string }[]> {
    type Item = { sid?: string; friendly_name?: string; approval_requests?: Record<string, unknown> | null };
    const salida: { sid: string; nombre: string; estado: string; motivo: string }[] = [];
    let ruta: string | null = '/v1/ContentAndApprovals?PageSize=500';
    for (let pagina = 0; ruta && pagina < 10; pagina++) {
      const r: { contents?: Item[]; meta?: { next_page_url?: string | null } } = await this.peticionContenido('GET', ruta);
      for (const x of r.contents ?? []) {
        const a = (x.approval_requests ?? {}) as Record<string, unknown>;
        const w = ((a['whatsapp'] as Record<string, unknown> | undefined) ?? a) as { status?: string; rejection_reason?: string };
        if (x.sid) salida.push({ sid: x.sid, nombre: x.friendly_name ?? '', estado: String(w.status ?? 'unsubmitted'), motivo: String(w.rejection_reason ?? '') });
      }
      const sig = r.meta?.next_page_url;
      ruta = sig ? sig.replace(/^https?:\/\/[^/]+/, '') : null;
    }
    return salida;
  }

  /**
   * Revisa (y con `crear`, crea y manda a aprobación) las plantillas del cobro en
   * Twilio. Reusa las que ya existan con el mismo nombre y nunca toca otras.
   */
  async plantillas(crear: boolean): Promise<{ plantillas: { clave: string; nombre: string; titulo: string; sid: string; estado: string; motivo: string }[]; sids: Record<string, string> }> {
    if (!this.whatsappConfigurado) throw new AvisoError('Primero guarda el Account SID, el Auth Token y el número remitente.', 400);
    const actuales = await this.listarPlantillas();
    const rango = (e: string) => ({ approved: 0, pending: 1, received: 1, in_review: 1, unsubmitted: 2 } as Record<string, number>)[e.toLowerCase()] ?? 3;
    const plantillas: { clave: string; nombre: string; titulo: string; sid: string; estado: string; motivo: string }[] = [];
    const sids: Record<string, string> = {};
    for (const d of definicionesPlantillas(this.c.appNombre)) {
      let p =
        actuales.find((x) => !!this.c.plantillaCuenta && x.sid === this.c.plantillaCuenta) ??
        actuales.filter((x) => x.nombre === d.nombre && rango(x.estado) < 3).sort((a, b) => rango(a.estado) - rango(b.estado))[0];
      if (!p && crear) {
        const n = await this.peticionContenido<{ sid?: string }>('POST', '/v1/Content', {
          friendly_name: d.nombre,
          language: 'es_MX',
          variables: d.muestras,
          types: { 'twilio/text': { body: d.cuerpo } },
        });
        if (!n.sid) throw new AvisoError(`Twilio no devolvió el SID de la plantilla ${d.nombre}.`);
        p = { sid: n.sid, nombre: d.nombre, estado: 'unsubmitted', motivo: '' };
      }
      if (p && crear && p.estado.toLowerCase() === 'unsubmitted') {
        const a = await this.peticionContenido<{ status?: string; rejection_reason?: string }>('POST', `/v1/Content/${encodeURIComponent(p.sid)}/ApprovalRequests/whatsapp`, {
          name: d.nombre,
          category: 'UTILITY',
        });
        p = { ...p, estado: a.status ?? 'received', motivo: a.rejection_reason ?? '' };
      }
      if (p) sids[d.campo] = p.sid;
      plantillas.push({ clave: d.clave, nombre: d.nombre, titulo: d.titulo, sid: p?.sid ?? '', estado: p ? estadoAprobacion(p.estado) : 'no existe', motivo: p?.motivo ?? '' });
    }
    return { plantillas, sids };
  }

  /** Verifica la cuenta de Twilio y, con un número, manda la plantilla con datos de muestra. */
  async probarWhatsapp(para?: string): Promise<{ ok: boolean; mensaje: string }> {
    if (!this.whatsappConfigurado) return { ok: false, mensaje: 'Falta el Account SID, el Auth Token o el número remitente de Twilio.' };
    try {
      const n = await this.peticion<{ friendly_name?: string; status?: string; type?: string }>('GET', '.json');
      if (n.status && n.status !== 'active') return { ok: false, mensaje: `La cuenta de Twilio está ${n.status === 'suspended' ? 'suspendida' : 'cerrada'}.` };
      const prueba = n.type === 'Trial' ? ' Es una cuenta de prueba: solo envía a números verificados.' : '';
      const base = `Cuenta correcta: ${n.friendly_name ?? 'sin nombre'}.${prueba}`;
      if (!para) return { ok: true, mensaje: base + (this.c.plantillaCuenta ? '' : ' Falta la plantilla de avisos (créala con el botón de plantillas).') };
      const destino = telefonoWhatsapp(para);
      if (!destino) return { ok: false, mensaje: 'El número de prueba no es válido.' };
      if (!this.c.plantillaCuenta) return { ok: false, mensaje: 'Primero crea la plantilla de avisos y espera su aprobación.' };
      const p = (await this.listarPlantillas().catch(() => [])).find((x) => x.sid === this.c.plantillaCuenta);
      if (p && estadoAprobacion(p.estado) !== 'aprobada') return { ok: false, mensaje: `${base} La plantilla está ${estadoAprobacion(p.estado)} en WhatsApp; se podrá probar cuando Meta la apruebe.` };
      await this.enviarWhatsapp(destino, ['Diana', 'Distribuidora Atlas, S.A. de C.V.', 'esto es un mensaje de prueba']);
      return { ok: true, mensaje: `${base} Twilio aceptó el mensaje de prueba para ${telefonoEnmascarado(destino)}.` };
    } catch (e) {
      return { ok: false, mensaje: e instanceof AvisoError ? e.message : 'No se pudo probar la cuenta de Twilio.' };
    }
  }

  async probarCorreo(para: string): Promise<{ ok: boolean; mensaje: string }> {
    try {
      await this.enviarCorreo([para], {
        asunto: `Prueba de correo de ${this.c.appNombre}`,
        titulo: 'El correo de avisos funciona',
        parrafos: ['Este es un correo de prueba de los avisos de cobro y facturación.'],
      });
      return { ok: true, mensaje: 'Correo de prueba enviado.' };
    } catch (e) {
      return { ok: false, mensaje: e instanceof AvisoError ? e.message : 'No se pudo enviar el correo de prueba.' };
    }
  }
}
