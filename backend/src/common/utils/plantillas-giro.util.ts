/**
 * Plantillas por giro: un punto de partida que el superadmin aplica a una empresa.
 *
 * Aplicar una plantilla SOLO enciende funciones (banderas de empresa y llaves de
 * config_pos de las tiendas elegidas) y guarda `giro_plantilla`. Nunca apaga nada,
 * nunca borra datos y nunca crea productos: lo que el cliente ya tenía sigue igual.
 * Después, cada interruptor se puede mover a mano como siempre.
 *
 * La misma plantilla decide qué opciones del menú van primero y la lista de
 * "Primeros pasos" que ve el administrador hasta terminar de configurar.
 */

export interface PasoInicio {
  clave: string;
  titulo: string;
  texto: string;
  ruta: string;          // pantalla donde se hace el paso
  boton: string;         // texto del botón que lleva a esa pantalla
}

export interface PlantillaGiro {
  clave: string;
  nombre: string;
  descripcion: string;
  icono: string;                          // nombre de ícono lucide
  empresa: Record<string, true>;          // banderas de empresa que enciende
  tienda: Record<string, any>;            // llaves de config_pos para las tiendas elegidas
  menu: string[];                         // rutas que suben al inicio del menú, en este orden
  pasos: string[];                        // claves de PASOS_INICIO, en orden
}

export const PASOS_INICIO: Record<string, PasoInicio> = {
  datos_ticket: {
    clave: 'datos_ticket', titulo: 'Tu negocio en el ticket',
    texto: 'Escribe el nombre, dirección y teléfono que saldrán impresos.',
    ruta: '/admin/tickets', boton: 'Editar ticket',
  },
  impresora: {
    clave: 'impresora', titulo: 'Conecta la impresora',
    texto: 'Elige la impresora de tickets de esta tienda e imprime una prueba.',
    ruta: '/admin/configuracion', boton: 'Configurar impresora',
  },
  categorias: {
    clave: 'categorias', titulo: 'Crea tus categorías',
    texto: 'Agrupa lo que vendes para encontrarlo rápido en el POS.',
    ruta: '/catalogos', boton: 'Ir a catálogos',
  },
  productos: {
    clave: 'productos', titulo: 'Da de alta lo que vendes',
    texto: 'Productos o servicios con su precio. Puedes empezar con pocos.',
    ruta: '/catalogos', boton: 'Agregar productos',
  },
  empleadas: {
    clave: 'empleadas', titulo: 'Registra a tu equipo con foto',
    texto: 'Con foto, la cajera elige de un toque quién atendió a cada cliente.',
    ruta: '/admin/usuarios', boton: 'Registrar equipo',
  },
  servicios: {
    clave: 'servicios', titulo: 'Marca cuáles son servicios',
    texto: 'Indica qué productos son servicios y si piden a la persona que atiende.',
    ruta: '/servicios', boton: 'Configurar servicios',
  },
  paquetes: {
    clave: 'paquetes', titulo: 'Crea un paquete de sesiones',
    texto: 'Ejemplo: "5 lavados" — el cliente paga una vez y lo va usando.',
    ruta: '/servicios', boton: 'Crear paquete',
  },
  comisiones: {
    clave: 'comisiones', titulo: 'Define las comisiones',
    texto: 'Escríbelas como frase: "Cada empleada gana el 10% de sus servicios".',
    ruta: '/comisiones', boton: 'Definir comisiones',
  },
  repartidores: {
    clave: 'repartidores', titulo: 'Da de alta a tus repartidores',
    texto: 'A cada uno se le imprime su gafete con código para escanearlo.',
    ruta: '/repartidores', boton: 'Agregar repartidores',
  },
  mesas: {
    clave: 'mesas', titulo: 'Acomoda tus mesas',
    texto: 'Dibuja el salón para tomar pedidos por mesa.',
    ruta: '/admin/mesas', boton: 'Acomodar mesas',
  },
  usuarios: {
    clave: 'usuarios', titulo: 'Crea el usuario de cada cajera',
    texto: 'Cada quien entra con su usuario: así sabes quién cobró qué.',
    ruta: '/admin/usuarios', boton: 'Crear usuarios',
  },
  caja: {
    clave: 'caja', titulo: 'Abre tu primera caja',
    texto: 'Indica con cuánto efectivo empiezas el día.',
    ruta: '/caja', boton: 'Abrir caja',
  },
  primera_venta: {
    clave: 'primera_venta', titulo: 'Haz tu primera venta',
    texto: 'Cobra algo de prueba para ver el ticket completo.',
    ruta: '/pos', boton: 'Ir a vender',
  },
  primer_despacho: {
    clave: 'primer_despacho', titulo: 'Despacha un pedido',
    texto: 'Escanea el gafete del repartidor y luego el código del ticket.',
    ruta: '/repartidores', boton: 'Ir a despacho',
  },
  primera_liquidacion: {
    clave: 'primera_liquidacion', titulo: 'Liquida a un repartidor',
    texto: 'Cuenta los billetes que entrega y el sistema te dice si cuadra.',
    ruta: '/repartidores', boton: 'Ir a liquidar',
  },
};

export const PLANTILLAS_GIRO: PlantillaGiro[] = [
  {
    clave: 'servicios',
    nombre: 'Estética, barbería o limpieza',
    descripcion: 'Quién atendió a cada cliente, paquetes de sesiones, anticipos y comisiones.',
    icono: 'Scissors',
    empresa: {
      empleados_enabled: true,
      servicios_enabled: true,
      sesiones_enabled: true,
      saldos_clientes_enabled: true,
      comisiones_enabled: true,
      comisiones_avance_visible: true,
    },
    tienda: {},
    menu: ['/pos', '/caja', '/servicios', '/comisiones', '/dashboard', '/reportes'],
    pasos: ['datos_ticket', 'empleadas', 'categorias', 'productos', 'servicios', 'paquetes', 'comisiones', 'usuarios', 'caja', 'primera_venta'],
  },
  {
    clave: 'polleria',
    nombre: 'Pollería o comida con reparto',
    descripcion: 'La cajera solo cobra; al salir, se escanea el ticket y el pedido queda con el repartidor.',
    icono: 'Bike',
    empresa: {},
    tienda: {
      repartidores_control_enabled: true,
      repartidores_modo_asignacion: 'despacho',
      repartidores_codigo_ticket: true,
      repartidores_hoja_ruta: true,
      repartidores_conteo_billetes: true,
    },
    menu: ['/pos', '/repartidores', '/pedidos', '/caja', '/dashboard'],
    pasos: ['datos_ticket', 'impresora', 'productos', 'repartidores', 'usuarios', 'caja', 'primera_venta', 'primer_despacho', 'primera_liquidacion'],
  },
  {
    clave: 'restaurante',
    nombre: 'Restaurante o cafetería',
    descripcion: 'Pedidos por mesa, comandas y cuenta dividida.',
    icono: 'UtensilsCrossed',
    empresa: {},
    tienda: {},
    menu: ['/pos', '/pedidos', '/admin/mesas', '/caja', '/dashboard'],
    pasos: ['datos_ticket', 'impresora', 'categorias', 'productos', 'mesas', 'usuarios', 'caja', 'primera_venta'],
  },
  {
    clave: 'tienda',
    nombre: 'Tienda, abarrotes o refacciones',
    descripcion: 'Venta rápida con código de barras e inventario.',
    icono: 'Store',
    empresa: {},
    tienda: {},
    menu: ['/pos', '/inventario', '/caja', '/catalogos', '/reportes'],
    pasos: ['datos_ticket', 'impresora', 'categorias', 'productos', 'usuarios', 'caja', 'primera_venta'],
  },
];

/** Nombre legible de cada llave de config_pos que una plantilla puede mover. */
export const NOMBRE_CONFIG_POS: Record<string, string> = {
  repartidores_control_enabled: 'Control de repartidores',
  repartidores_modo_asignacion: 'Modo despacho (se escanea el ticket al salir)',
  repartidores_codigo_ticket: 'Código de barras en el ticket',
  repartidores_hoja_ruta: 'Hoja de ruta impresa',
  repartidores_conteo_billetes: 'Liquidar contando billetes',
};

export function plantillaPorClave(clave: any): PlantillaGiro | undefined {
  return PLANTILLAS_GIRO.find((p) => p.clave === clave);
}
