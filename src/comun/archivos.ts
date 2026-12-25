// Lo que las extensiones se piden sobre los archivos del proyecto, por el bus de
// eventos de Pi (`pi.events`). Las rutas son absolutas.

// Ver sus cambios sin confirmar (extensión `cambios`); sin ruta, la lista.
export const EVENTO_VER_CAMBIOS = "qode:ver-cambios";
export interface AvisoVerCambios {
    ruta?: string;
}

// Abrirlo para editarlo (extensión `editor`), en esa línea, desde 1.
export const EVENTO_EDITAR = "qode:editar";
export interface AvisoEditar {
    ruta: string;
    linea?: number;
}

// El usuario lo guardó desde el editor.
export const EVENTO_GUARDADO = "qode:guardado";
export interface AvisoGuardado {
    ruta: string;
}
