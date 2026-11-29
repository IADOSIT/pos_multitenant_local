import { DataSource } from 'typeorm';
export declare class ServiciosService {
    private db;
    constructor(db: DataSource);
    estado(scope: any): Promise<{
        empresa_id: null;
        banderas: Record<string, boolean>;
        empleados_enabled?: undefined;
        giro_plantilla?: undefined;
        plantilla?: undefined;
    } | {
        empresa_id: any;
        banderas: Record<string, boolean>;
        empleados_enabled: boolean;
        giro_plantilla: any;
        plantilla: {
            clave: string;
            nombre: string;
            icono: string;
            menu: string[];
        } | null;
    }>;
    private resumenPlantilla;
    private nombreLlave;
    plantillas(empresaId?: number): Promise<{
        plantillas: {
            clave: string;
            nombre: string;
            descripcion: string;
            icono: string;
            empresa: {
                clave: string;
                nombre: string;
            }[];
            tienda: {
                clave: string;
                nombre: string;
            }[];
            pasos: string[];
        }[];
        actual: null;
    } | {
        plantillas: {
            clave: string;
            nombre: string;
            descripcion: string;
            icono: string;
            empresa: {
                clave: string;
                nombre: string;
            }[];
            tienda: {
                clave: string;
                nombre: string;
            }[];
            pasos: string[];
        }[];
        actual: {
            empresa_id: number;
            empresa_nombre: any;
            giro_plantilla: any;
            empresa: {
                [k: string]: boolean;
            };
            tiendas: any;
        };
    }>;
    aplicarPlantilla(body: any, scope: any): Promise<{
        plantilla: null;
        empresa: {
            encendidas: never[];
        };
        tiendas: never[];
    } | {
        plantilla: {
            clave: string;
            nombre: string;
        };
        empresa: {
            encendidas: {
                clave: string;
                nombre: string;
            }[];
        };
        tiendas: {
            id: number;
            nombre: string;
            cambios: {
                clave: string;
                nombre: string;
            }[];
        }[];
    }>;
    private hay;
    primerosPasos(scope: any): Promise<{
        plantilla: null;
        pasos: never[];
        hechos: number;
        total: number;
        completo: boolean;
    } | {
        plantilla: {
            clave: string;
            nombre: string;
            icono: string;
        };
        pasos: {
            detalle?: string | undefined;
            hecho: boolean;
            clave: string;
            titulo: string;
            texto: string;
            ruta: string;
            boton: string;
        }[];
        hechos: number;
        total: number;
        completo: boolean;
    }>;
    private exigirAlguna;
    private productoDeEmpresa;
    catalogo(scope: any): Promise<{
        banderas: Record<string, boolean>;
        servicios: any;
        componentes: any;
    }>;
    getConfigProducto(productoId: number, scope: any): Promise<{
        producto: any;
        config: {
            es_servicio: boolean;
            requiere_empleado: boolean;
            sesiones: number | null;
            vigencia_dias: number | null;
            duracion_min: number | null;
        } | null;
        componentes: any;
    }>;
    setConfigProducto(productoId: number, data: any, scope: any): Promise<{
        producto: any;
        config: {
            es_servicio: boolean;
            requiere_empleado: boolean;
            sesiones: number | null;
            vigencia_dias: number | null;
            duracion_min: number | null;
        } | null;
        componentes: any;
    }>;
    setComponentes(productoId: number, lista: any[], scope: any): Promise<{
        producto: any;
        config: {
            es_servicio: boolean;
            requiere_empleado: boolean;
            sesiones: number | null;
            vigencia_dias: number | null;
            duracion_min: number | null;
        } | null;
        componentes: any;
    }>;
    empleadas(scope: any): Promise<any>;
    private exigirClientes;
    buscarClientes(q: string, scope: any): Promise<any>;
    private limpiarCliente;
    crearCliente(data: any, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    actualizarCliente(id: number, data: any, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    private clienteDeEmpresa;
    fichaCliente(id: number, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    abonar(clienteId: number, data: any, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    ajustarSaldo(clienteId: number, data: any, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    cancelarPaquete(id: number, scope: any): Promise<{
        cliente: {
            id: number;
            nombre: any;
            telefono: any;
            email: any;
            notas: any;
            activo: boolean;
            created_at: any;
        };
        saldo: number;
        paquetes: any;
        visitas: any;
        movimientos: any;
    }>;
    reporteAtenciones(scope: any, desde?: string, hasta?: string, empleadoId?: number): Promise<{
        por_empleada: any;
        detalle: any;
    }>;
}
