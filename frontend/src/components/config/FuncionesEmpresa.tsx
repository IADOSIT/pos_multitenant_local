import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Scissors, Bike, UtensilsCrossed, Store, Sparkles, Wand2, Check } from 'lucide-react';
import { empresasApi, serviciosApi } from '../../api/endpoints';
import { Aviso, Ayuda, Boton, Insignia, Interruptor, Tarjeta } from '../ui/kit';

// Conf. Especial (solo superadmin): funciones opcionales de UNA empresa y plantilla por giro.
// Apagar una función solo la oculta; nunca borra datos.

const FUNCIONES: { clave: string; nombre: string; texto: string; necesita?: string }[] = [
  { clave: 'servicios_enabled', nombre: 'Servicios y empleada que atiende', texto: 'En caja se elige quién atendió cada servicio; ficha del cliente con visitas.' },
  { clave: 'sesiones_enabled', nombre: 'Paquetes de sesiones', texto: 'Vende paquetes (ej. 5 limpiezas) y la ficha muestra los sellos usados.', necesita: 'servicios_enabled' },
  { clave: 'kits_enabled', nombre: 'Kits e insumos', texto: 'Un producto descuenta varios insumos del inventario al venderse.' },
  { clave: 'saldos_clientes_enabled', nombre: 'Anticipos y saldos de clientes', texto: 'El cliente deja dinero a cuenta y lo usa en compras siguientes.' },
  { clave: 'comisiones_enabled', nombre: 'Comisiones', texto: 'Reglas en frase, avance del mes y pago de empleadas y repartidores.' },
  { clave: 'comisiones_avance_visible', nombre: 'La empleada ve su avance', texto: 'Las cajeras ven cuánto llevan ganado y cuánto les falta para subir de escalón.', necesita: 'comisiones_enabled' },
  { clave: 'woocommerce_enabled', nombre: 'Conexión con WooCommerce', texto: 'Sincroniza existencias y pedidos con la tienda en línea del cliente.' },
  { clave: 'cobro_enabled', nombre: 'Cobro de suscripción en línea', texto: 'La empresa paga su plan con tarjeta y descarga sus facturas en «Plan». Requiere Superadmin › Cobro configurado.' },
];
const ICONOS: Record<string, any> = { Scissors, Bike, UtensilsCrossed, Store };

interface Props { empresaId: number; empresaNombre?: string; tiendaId?: number | null; tiendaNombre?: string }

export default function FuncionesEmpresa({ empresaId, empresaNombre, tiendaId, tiendaNombre }: Props) {
  const [datos, setDatos] = useState<any | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  const [soloTienda, setSoloTienda] = useState(true);
  const [resultado, setResultado] = useState<any | null>(null);

  const cargar = () => serviciosApi.plantillas(empresaId).then(({ data }) => setDatos(data)).catch(() => setDatos(null));
  useEffect(() => { setDatos(null); setElegida(null); setResultado(null); cargar(); }, [empresaId]);

  const valores: Record<string, boolean> = datos?.actual?.empresa || {};
  const cambiar = async (clave: string, v: boolean) => {
    setGuardando(clave);
    try {
      // Al apagar una función también se apaga la que depende de ella.
      const cambio: Record<string, boolean> = { [clave]: v };
      if (!v) FUNCIONES.filter((f) => f.necesita === clave && valores[f.clave]).forEach((f) => { cambio[f.clave] = false; });
      await empresasApi.setConfigEspecial(empresaId, cambio as any);
      toast.success(v ? 'Encendido' : 'Apagado');
      await cargar();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo guardar');
    } finally { setGuardando(null); }
  };

  const aplicar = async () => {
    if (!elegida) return;
    setGuardando('plantilla');
    try {
      const { data } = await serviciosApi.aplicarPlantilla({
        empresa_id: empresaId, clave: elegida, ...(soloTienda && tiendaId ? { tienda_ids: [tiendaId] } : {}),
      });
      setResultado(data);
      toast.success(`Plantilla «${data?.plantilla?.nombre}» aplicada`);
      await cargar();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'No se pudo aplicar');
    } finally { setGuardando(null); }
  };

  if (!datos) return null;
  const actual = datos.actual?.giro_plantilla;
  const p = datos.plantillas.find((x: any) => x.clave === elegida);

  return (
    <Tarjeta titulo={<span className="flex items-center gap-2"><Sparkles size={16} className="text-iados-accent" /> Funciones de {empresaNombre || 'la empresa'}</span>}
      subtitulo="Aplican a todas sus tiendas. Apagar una función la oculta; no borra nada."
      acciones={
        <Ayuda titulo="¿Plantilla o interruptores?">
          <p>La <strong>plantilla del giro</strong> enciende de un jalón lo que ese negocio usa, acomoda su menú y le muestra sus primeros pasos. Solo enciende: nunca apaga.</p>
          <p>Con los <strong>interruptores</strong> afinas una por una.</p>
        </Ayuda>
      }>
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-iados-text flex items-center gap-2">
            <Wand2 size={16} /> Plantilla por giro {actual && <Insignia tono="exito">Actual: {datos.plantillas.find((x: any) => x.clave === actual)?.nombre || actual}</Insignia>}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {datos.plantillas.map((pl: any) => {
              const Icono = ICONOS[pl.icono] || Store;
              const sel = elegida === pl.clave;
              return (
                <button key={pl.clave} type="button" onClick={() => { setElegida(sel ? null : pl.clave); setResultado(null); }}
                  className={`text-left p-3 rounded-xl border-2 flex gap-3 ${sel ? 'border-iados-primary bg-iados-primary/10' : 'border-iados-border/60 hover:border-iados-border'}`}>
                  <Icono size={22} className="text-iados-primary shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-iados-text">{pl.nombre}</span>
                    <span className="block text-xs text-iados-sub">{pl.descripcion}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {p && (
            <div className="rounded-xl border border-iados-border/60 p-3 space-y-2 text-sm">
              {p.empresa.length > 0 && <p className="text-iados-text"><strong>Enciende:</strong> {p.empresa.map((x: any) => x.nombre).join(', ')}</p>}
              {p.tienda.length > 0 && <p className="text-iados-text"><strong>En la tienda:</strong> {p.tienda.map((x: any) => x.nombre).join(', ')}</p>}
              {p.pasos.length > 0 && <p className="text-iados-sub">Primeros pasos: {p.pasos.join(' → ')}</p>}
              {p.tienda.length > 0 && tiendaId && (
                <Interruptor activo={soloTienda} onCambio={setSoloTienda}
                  etiqueta={`Solo en «${tiendaNombre || 'la tienda elegida'}»`}
                  descripcion="Apagado, los ajustes de tienda se aplican a todas las tiendas de la empresa." />
              )}
              <Boton icono={<Check size={18} />} cargando={guardando === 'plantilla'} onClick={aplicar}>Aplicar plantilla</Boton>
            </div>
          )}
          {resultado && (
            <Aviso tono="exito" titulo="Listo">
              {resultado.empresa?.encendidas?.length || resultado.tiendas?.some((t: any) => t.cambios.length)
                ? [
                  ...(resultado.empresa?.encendidas || []).map((x: any) => x.nombre),
                  ...(resultado.tiendas || []).filter((t: any) => t.cambios.length).map((t: any) => `${t.nombre}: ${t.cambios.map((c: any) => c.nombre).join(', ')}`),
                ].join(' · ')
                : 'Ya tenía todo encendido; solo se guardó el giro.'}
            </Aviso>
          )}
        </div>

        <div className="space-y-3 border-t border-iados-border/50 pt-4">
          {FUNCIONES.map((f) => {
            const bloqueada = !!f.necesita && !valores[f.necesita];
            return (
              <div key={f.clave}>
                <Interruptor activo={!!valores[f.clave]} deshabilitado={bloqueada || guardando != null} onCambio={(v) => cambiar(f.clave, v)}
                  etiqueta={f.nombre}
                  descripcion={bloqueada ? `Primero enciende «${FUNCIONES.find((x) => x.clave === f.necesita)?.nombre}».` : f.texto} />
              </div>
            );
          })}
        </div>
      </div>
    </Tarjeta>
  );
}
