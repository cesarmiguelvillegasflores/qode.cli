// Una zona es un rectángulo de la pantalla donde una extensión dibujó algo
// con nombre. Las extensiones no se importan entre sí: las publican por el
// bus de eventos de Pi (`pi.events`) para que la bienvenida pueda señalarlas.

export interface Zona {
    id: string;
    // Fila y columna de la terminal, desde 0.
    fila: number;
    col: number;
    ancho: number;
    alto: number;
    // «fuera» rodea la zona con el marco; «dentro» lo dibuja sobre su
    // contorno, para lo que ya tiene bordes propios (el editor); «flechas»
    // pone solo ▶ y ◀ a sus lados, para una fila de una lista, sin tapar las
    // de alrededor.
    borde?: "fuera" | "dentro" | "flechas";
}

export const EVENTO_ZONAS = "qode:zonas";

// Cada aviso reemplaza todas las zonas anteriores del mismo origen.
export interface AvisoZonas {
    origen: "barra" | "inicio" | "menu" | "chat" | "lateral";
    zonas: Zona[];
}

// Clave para no repetir un aviso igual al anterior en cada fotograma.
export function claveDeZonas(zonas: Zona[]) {
    return JSON.stringify(zonas);
}

// Dónde está null. Mientras flota por la pantalla (la bienvenida, una lección) no
// puede verse también dibujado en su sitio: quien lo mueve lo avisa y quien lo
// dibuja lo quita.
export const EVENTO_NULL = "qode:null";

export type LugarNull = "saliendo" | "fuera" | "volviendo" | "en-casa";

export interface AvisoNull {
    lugar: LugarNull;
}

// El chat (extensión `chat`): escondido en la «portada», ya visible mientras
// null viaja de la tarjeta del inicio a su lado («abriendo») y «abierto».
export const EVENTO_CHAT = "qode:chat";

export type EstadoChat = "portada" | "abriendo" | "abierto";

export interface AvisoChat {
    estado: EstadoChat;
    // El usuario acaba de entrar desde la portada con Enter.
    conEnter?: boolean;
}
