import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { AsistenteIaConfig } from './asistente-ia-config.entity';
import { AlcanceAsistente, HERRAMIENTAS, HerramientasAsistente, NOMBRE_CONSULTA, ahoraCdmxTexto, hoyCdmx } from './asistente-ia.herramientas';

export const MODELOS_ASISTENTE = [
  { id: 'claude-opus-5-5', nombre: 'Opus 5.5 (el más capaz)' },
  { id: 'claude-sonnet-5-5', nombre: 'Sonnet 5.5 (equilibrado)' },
  { id: 'claude-haiku-5-5', nombre: 'Haiku 5.5 (rápido y económico)' },
];
const ROLES_ELEGIBLES = ['admin', 'manager', 'cajero', 'mesero'];
const ROLES_POR_OMISION = ['admin', 'manager'];
const MAX_VUELTAS = 6;
const MAX_MENSAJES = 20;
const MAX_TEXTO = 2000;
const LIMITE_POR_HORA = 60;

// Indicaciones fijas (no cambian entre peticiones para aprovechar la cache del proveedor).
const INSTRUCCIONES = [
  'Eres el asistente de negocio del punto de venta POS-iaDoS. Atiendes al dueño, gerente o personal de un comercio en México (restaurantes, tiendas, papelerías, etc.).',
  'Respondes en español de México, claro y directo, como un buen gerente que conoce los números del negocio.',
  '',
  'Cómo trabajar:',
  '- Para cualquier dato del negocio (ventas, productos, existencias, caja, pedidos, cajeros) consulta primero con las herramientas. Nunca inventes ni estimes cifras: si una herramienta no trae el dato, dilo.',
  '- Interpreta los periodos relativos ("hoy", "ayer", "esta semana", "el mes pasado") con la fecha actual que viene en el mensaje del usuario; la semana empieza en lunes. Usa fechas AAAA-MM-DD.',
  '- Para comparar periodos, consulta cada periodo por separado y da la diferencia en pesos y en porcentaje.',
  '- Montos en pesos mexicanos con formato $1,234.50. Redondea porcentajes a un decimal.',
  '- Sé breve: primero la respuesta, luego el detalle importante. Usa listas cortas solo cuando ayuden. Si la respuesta se va a escuchar en voz alta, evita tablas.',
  '- Si ves algo que merezca atención (inventario agotado, diferencia en caja, caída de ventas, pedidos con mucho tiempo abiertos), menciónalo en una línea con una sugerencia práctica.',
  '- Solo lees información: no puedes registrar, modificar ni cancelar nada. Si te piden una acción, explica en qué pantalla del sistema se hace.',
  '- Los datos son solo de la empresa y tienda del usuario; no tienes acceso a otros negocios.',
  '- Si la pregunta no tiene que ver con el negocio, responde con amabilidad y en pocas palabras.',
].join('\n');

let sdkCargado: any;
function cargarSdk(): any {
  if (sdkCargado === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const m = require('@anthropic-ai/sdk');
      sdkCargado = m.default || m.Anthropic || m;
    } catch {
      sdkCargado = null;
    }
  }
  return sdkCargado;
}

@Injectable()
export class AsistenteIaService {
  private readonly log = new Logger('AsistenteIa');
  private readonly herramientas: HerramientasAsistente;
  private readonly uso = new Map<number, number[]>();

  constructor(
    @InjectRepository(AsistenteIaConfig) private repo: Repository<AsistenteIaConfig>,
    @InjectDataSource() private ds: DataSource,
  ) {
    this.herramientas = new HerramientasAsistente(ds);
  }

  // ───────────── cifrado de la clave ─────────────
  private llave(): Buffer {
    const base = process.env.ASISTENTE_IA_SECRET || process.env.JWT_SECRET || 'CAMBIAR_EN_PRODUCCION_iados_jwt_secret_key_2024';
    return createHash('sha256').update(`asistente-ia::${base}`).digest();
  }

  private cifrar(texto: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.llave(), iv);
    const enc = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
  }

  private descifrar(valor: string | null): string | null {
    if (!valor) return null;
    try {
      const [v, iv, tag, enc] = valor.split(':');
      if (v !== 'v1') return null;
      const d = createDecipheriv('aes-256-gcm', this.llave(), Buffer.from(iv, 'base64'));
      d.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
    } catch {
      return null;
    }
  }

  private mascara(cfg: AsistenteIaConfig | null): string | null {
    if (!cfg?.api_key_cifrada) return null;
    return `sk-ant-…${cfg.api_key_final || '****'}`;
  }

  // ───────────── resolución de configuración ─────────────
  private async renglones(tenantId: number, empresaId: number, tiendaId: number | null) {
    const empresa = await this.repo.findOne({
      where: { tenant_id: tenantId, empresa_id: empresaId, tienda_id: IsNull() },
      order: { id: 'DESC' },
    });
    const tienda = tiendaId
      ? await this.repo.findOne({ where: { tenant_id: tenantId, empresa_id: empresaId, tienda_id: tiendaId }, order: { id: 'DESC' } })
      : null;
    return { empresa, tienda };
  }

  // Configuración efectiva: el renglón de la tienda manda sobre el de la empresa.
  private async efectiva(scope: any) {
    const tenantId = Number(scope?.tenant_id) || 0;
    const empresaId = Number(scope?.empresa_id) || 0;
    const tiendaId = Number(scope?.tienda_id) || null;
    if (!tenantId || !empresaId) return null;
    const { empresa, tienda } = await this.renglones(tenantId, empresaId, tiendaId);
    const cfg = tienda || empresa;
    if (!cfg) return null;
    const clave =
      this.descifrar(tienda?.api_key_cifrada ?? null) ||
      this.descifrar(empresa?.api_key_cifrada ?? null) ||
      process.env.ANTHROPIC_API_KEY ||
      null;
    return { cfg, clave, tenantId, empresaId, tiendaId };
  }

  private rolPermitido(cfg: AsistenteIaConfig, rol: string): boolean {
    if (rol === 'superadmin') return true;
    const roles = Array.isArray(cfg.roles) && cfg.roles.length ? cfg.roles : ROLES_POR_OMISION;
    return roles.includes(rol);
  }

  async estado(scope: any) {
    const ef = await this.efectiva(scope);
    if (!ef || !ef.cfg.activo || !this.rolPermitido(ef.cfg, scope?.rol)) return { habilitado: false };
    const sdk = !!cargarSdk();
    return {
      habilitado: true,
      listo: sdk && !!ef.clave,
      motivo: !sdk ? 'Falta instalar el componente del asistente en este servidor.' : !ef.clave ? 'Falta configurar la clave de Anthropic.' : null,
      voz: ef.cfg.voz_habilitada !== false,
    };
  }

  // ───────────── administración (solo superadmin) ─────────────
  private async validarDestino(empresaId: any, tiendaId: any) {
    const eId = Number(empresaId);
    if (!eId) throw new BadRequestException('Elige una empresa.');
    const [emp] = await this.ds.query('SELECT id, tenant_id FROM empresas WHERE id = ?', [eId]);
    if (!emp) throw new BadRequestException('La empresa no existe.');
    let tId: number | null = null;
    if (tiendaId !== undefined && tiendaId !== null && tiendaId !== '') {
      tId = Number(tiendaId);
      const [t] = await this.ds.query('SELECT id, empresa_id FROM tiendas WHERE id = ?', [tId]);
      if (!t || Number(t.empresa_id) !== eId) throw new BadRequestException('La tienda no pertenece a esa empresa.');
    }
    return { tenantId: Number(emp.tenant_id), empresaId: eId, tiendaId: tId };
  }

  private vista(cfg: AsistenteIaConfig | null) {
    return {
      existe: !!cfg,
      activo: !!cfg?.activo,
      clave: this.mascara(cfg),
      modelo: cfg?.modelo || MODELOS_ASISTENTE[0].id,
      roles: Array.isArray(cfg?.roles) && cfg!.roles!.length ? cfg!.roles : ROLES_POR_OMISION,
      voz_habilitada: cfg ? cfg.voz_habilitada !== false : true,
      actualizado: cfg?.updated_at || null,
    };
  }

  async obtenerConfig(empresaId: any, tiendaId: any) {
    const d = await this.validarDestino(empresaId, tiendaId);
    const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
    return {
      alcance: d.tiendaId ? 'tienda' : 'empresa',
      config: this.vista(d.tiendaId ? tienda : empresa),
      empresa: d.tiendaId ? this.vista(empresa) : null,
      clave_servidor: !!process.env.ANTHROPIC_API_KEY,
      componente_instalado: !!cargarSdk(),
      modelos: MODELOS_ASISTENTE,
      roles_elegibles: ROLES_ELEGIBLES,
    };
  }

  async guardarConfig(body: any, usuarioId: number) {
    const d = await this.validarDestino(body?.empresa_id, body?.tienda_id);
    const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
    const cfg =
      (d.tiendaId ? tienda : empresa) ||
      this.repo.create({ tenant_id: d.tenantId, empresa_id: d.empresaId, tienda_id: d.tiendaId });

    if (body.activo !== undefined) cfg.activo = !!body.activo;
    if (body.voz_habilitada !== undefined) cfg.voz_habilitada = !!body.voz_habilitada;
    if (body.modelo !== undefined) {
      if (!MODELOS_ASISTENTE.some((m) => m.id === body.modelo)) throw new BadRequestException('Modelo no válido.');
      cfg.modelo = body.modelo;
    }
    if (body.roles !== undefined) {
      const roles = Array.isArray(body.roles) ? body.roles.filter((r: any) => ROLES_ELEGIBLES.includes(r)) : [];
      cfg.roles = Array.from(new Set<string>(roles));
    }
    if (body.borrar_clave) {
      cfg.api_key_cifrada = null;
      cfg.api_key_final = null;
    } else if (typeof body.api_key === 'string' && body.api_key.trim() && !body.api_key.includes('…') && !body.api_key.includes('***')) {
      const k = body.api_key.trim();
      if (k.length < 20 || /\s/.test(k)) throw new BadRequestException('La clave no parece válida.');
      cfg.api_key_cifrada = this.cifrar(k);
      cfg.api_key_final = k.slice(-4);
    }
    cfg.actualizado_por = usuarioId || null;
    await this.repo.save(cfg);
    this.log.log(`Configuración guardada: empresa ${d.empresaId}${d.tiendaId ? ` tienda ${d.tiendaId}` : ''} activo=${cfg.activo}`);
    return this.obtenerConfig(d.empresaId, d.tiendaId);
  }

  // Quita la configuración propia de una tienda: vuelve a usar la de su empresa.
  async heredar(empresaId: any, tiendaId: any) {
    const d = await this.validarDestino(empresaId, tiendaId);
    if (!d.tiendaId) throw new BadRequestException('Elige una tienda.');
    await this.repo.delete({ tenant_id: d.tenantId, empresa_id: d.empresaId, tienda_id: d.tiendaId });
    this.log.log(`Configuración de la tienda ${d.tiendaId} eliminada; usa la de la empresa ${d.empresaId}`);
    return this.obtenerConfig(d.empresaId, d.tiendaId);
  }

  async probar(body: any) {
    const d = await this.validarDestino(body?.empresa_id, body?.tienda_id);
    let clave: string | null = null;
    let modelo = MODELOS_ASISTENTE.some((m) => m.id === body?.modelo) ? body.modelo : null;
    if (typeof body?.api_key === 'string' && body.api_key.trim() && !body.api_key.includes('…') && !body.api_key.includes('***')) {
      clave = body.api_key.trim();
    } else {
      const { empresa, tienda } = await this.renglones(d.tenantId, d.empresaId, d.tiendaId);
      clave = this.descifrar(tienda?.api_key_cifrada ?? null) || this.descifrar(empresa?.api_key_cifrada ?? null) || process.env.ANTHROPIC_API_KEY || null;
      modelo = modelo || tienda?.modelo || empresa?.modelo;
    }
    if (!clave) throw new BadRequestException('No hay clave que probar.');
    const cliente = this.cliente(clave);
    const ini = Date.now();
    try {
      const r = await cliente.messages.create({
        model: modelo || MODELOS_ASISTENTE[0].id,
        max_tokens: 32,
        messages: [{ role: 'user', content: 'Responde solo: OK' }],
      });
      const texto = (r.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim();
      return { ok: true, modelo: r.model, respuesta: texto.slice(0, 40), ms: Date.now() - ini };
    } catch (e) {
      throw this.traducirError(e);
    }
  }

  // ───────────── conversación ─────────────
  private cliente(clave: string): any {
    const Sdk = cargarSdk();
    if (!Sdk) throw new ServiceUnavailableException('Falta instalar el componente del asistente en este servidor.');
    return new Sdk({
      apiKey: clave,
      baseURL: process.env.ASISTENTE_IA_BASE_URL || undefined,
      timeout: 60000,
      maxRetries: 1,
    });
  }

  private traducirError(e: any): HttpException {
    if (e instanceof HttpException) return e;
    const st = Number(e?.status) || 0;
    const msg = String(e?.error?.error?.message || e?.message || '');
    this.log.warn(`Error del proveedor (${st || e?.name || 'sin estado'}): ${msg.slice(0, 200)}`);
    // Nunca devolver 401: el navegador lo tomaría como sesión vencida y sacaría al usuario.
    if (st === 401) return new BadRequestException('La clave de Anthropic no es válida o fue revocada.');
    if (st === 403) return new BadRequestException('La clave de Anthropic no tiene permiso para este modelo.');
    if (st === 404) return new BadRequestException('El modelo elegido no está disponible para esta clave.');
    if (st === 429) return new HttpException('Se alcanzó el límite de consultas de la cuenta de Anthropic. Intenta en un momento.', HttpStatus.TOO_MANY_REQUESTS);
    if (st === 400 && /credit|balance|billing/i.test(msg)) return new BadRequestException('La cuenta de Anthropic no tiene saldo disponible.');
    if (st === 400) return new BadRequestException('El proveedor rechazó la consulta. Intenta reformularla.');
    if (st >= 500) return new ServiceUnavailableException('El servicio del asistente está saturado. Intenta en un momento.');
    return new HttpException('No se pudo conectar con el servicio del asistente.', HttpStatus.BAD_GATEWAY);
  }

  private revisarLimite(usuarioId: number) {
    const ahora = Date.now();
    const lista = (this.uso.get(usuarioId) || []).filter((t) => ahora - t < 3600000);
    if (lista.length >= LIMITE_POR_HORA) {
      throw new HttpException('Llegaste al límite de consultas por hora. Intenta más tarde.', HttpStatus.TOO_MANY_REQUESTS);
    }
    lista.push(ahora);
    this.uso.set(usuarioId, lista);
    if (this.uso.size > 2000) {
      for (const [k, v] of this.uso) if (!v.some((t) => ahora - t < 3600000)) this.uso.delete(k);
    }
  }

  private historial(mensajes: any): any[] {
    if (!Array.isArray(mensajes) || !mensajes.length) throw new BadRequestException('Escribe tu pregunta.');
    const limpios = mensajes
      .slice(-MAX_MENSAJES)
      .map((m: any) => ({
        role: m?.rol === 'asistente' ? 'assistant' : 'user',
        content: String(m?.texto ?? '').trim().slice(0, m?.rol === 'asistente' ? 4000 : MAX_TEXTO),
      }))
      .filter((m) => m.content);
    // Unir turnos seguidos del mismo rol y arrancar siempre con el usuario.
    const salida: any[] = [];
    for (const m of limpios) {
      const prev = salida[salida.length - 1];
      if (prev && prev.role === m.role) prev.content += `\n\n${m.content}`;
      else salida.push({ ...m });
    }
    while (salida.length && salida[0].role !== 'user') salida.shift();
    if (!salida.length || salida[salida.length - 1].role !== 'user') throw new BadRequestException('Escribe tu pregunta.');
    return salida;
  }

  private async contexto(a: AlcanceAsistente, scope: any): Promise<string> {
    const [emp] = await this.ds.query('SELECT nombre FROM empresas WHERE id = ?', [a.empresa_id]);
    const tienda = a.tienda_id ? (await this.ds.query('SELECT nombre FROM tiendas WHERE id = ?', [a.tienda_id]))[0] : null;
    const usuario = scope?.id || scope?.sub ? (await this.ds.query('SELECT nombre FROM users WHERE id = ?', [scope.id || scope.sub]))[0] : null;
    return [
      `[Contexto: ahora es ${ahoraCdmxTexto()} (hora del centro de México; hoy = ${hoyCdmx()}).`,
      `Empresa: ${emp?.nombre || a.empresa_id}. ${tienda ? `Tienda: ${tienda.nombre}.` : 'Alcance: todas las tiendas de la empresa.'}`,
      `Usuario: ${usuario?.nombre || 'sin nombre'} (rol ${a.rol}).]`,
    ].join(' ');
  }

  async chat(body: any, scope: any) {
    const ef = await this.efectiva(scope);
    if (!ef || !ef.cfg.activo || !this.rolPermitido(ef.cfg, scope?.rol)) {
      throw new ForbiddenException('El asistente no está habilitado para este usuario.');
    }
    if (!ef.clave) throw new BadRequestException('Falta configurar la clave de Anthropic.');
    const usuarioId = Number(scope?.id || scope?.sub) || 0;
    this.revisarLimite(usuarioId);

    const alcance: AlcanceAsistente = { tenant_id: ef.tenantId, empresa_id: ef.empresaId, tienda_id: ef.tiendaId, rol: scope?.rol };
    const mensajes = this.historial(body?.mensajes);
    const ultimo = mensajes[mensajes.length - 1];
    ultimo.content = `${await this.contexto(alcance, scope)}\n\n${ultimo.content}`;

    const cliente = this.cliente(ef.clave);
    const modelo = MODELOS_ASISTENTE.some((m) => m.id === ef.cfg.modelo) ? ef.cfg.modelo : MODELOS_ASISTENTE[0].id;
    const esHaiku = modelo.includes('haiku');
    const consultas: string[] = [];
    const ini = Date.now();
    let respuesta: any = null;

    try {
      for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
        const params: any = {
          model: modelo,
          max_tokens: 16000,
          cache_control: { type: 'ephemeral' },
          system: INSTRUCCIONES,
          tools: HERRAMIENTAS,
          messages: mensajes,
        };
        if (!esHaiku) {
          params.betas = ['server-side-fallback-2026-07-01'];
          params.fallbacks = 'default';
          params.output_config = { effort: 'medium' };
        }
        respuesta = await cliente.beta.messages.create(params);

        if (respuesta.stop_reason === 'refusal') {
          return { texto: 'No puedo ayudarte con esa consulta. Prueba preguntando sobre ventas, productos, inventario o caja.', consultas, ms: Date.now() - ini };
        }
        if (respuesta.stop_reason === 'pause_turn') {
          mensajes.push({ role: 'assistant', content: respuesta.content });
          continue;
        }
        if (respuesta.stop_reason !== 'tool_use') break;

        mensajes.push({ role: 'assistant', content: respuesta.content });
        const resultados: any[] = [];
        for (const b of respuesta.content || []) {
          if (b.type !== 'tool_use') continue;
          if (!consultas.includes(NOMBRE_CONSULTA[b.name] || b.name)) consultas.push(NOMBRE_CONSULTA[b.name] || b.name);
          try {
            const datos = await this.herramientas.ejecutar(b.name, b.input, alcance);
            resultados.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(datos) });
          } catch (err: any) {
            const m = err?.message && !/ER_|SQL|sql/.test(err.message) ? err.message : 'No se pudo hacer la consulta.';
            if (m === 'No se pudo hacer la consulta.') this.log.warn(`Consulta ${b.name} falló: ${String(err?.message || err).slice(0, 200)}`);
            resultados.push({ type: 'tool_result', tool_use_id: b.id, content: m, is_error: true });
          }
        }
        mensajes.push({ role: 'user', content: resultados });
      }
    } catch (e) {
      throw this.traducirError(e);
    }

    let texto = (respuesta?.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
    if (respuesta?.stop_reason === 'tool_use') {
      texto = texto || 'La consulta necesitó demasiados pasos. Intenta hacer una pregunta más concreta.';
    }
    if (respuesta?.stop_reason === 'max_tokens') texto = `${texto}\n\n(La respuesta se cortó por ser muy larga.)`.trim();
    if (!texto) texto = 'No obtuve una respuesta. Intenta de nuevo.';
    const u = respuesta?.usage;
    this.log.log(
      `Consulta empresa ${ef.empresaId}${ef.tiendaId ? `/tienda ${ef.tiendaId}` : ''} · ${respuesta?.model || modelo} · ${Date.now() - ini} ms` +
        (u ? ` · tokens in ${u.input_tokens}/cache ${u.cache_read_input_tokens || 0}/out ${u.output_tokens}` : ''),
    );
    return { texto, consultas, ms: Date.now() - ini };
  }
}
