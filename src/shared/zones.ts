// Una zona es un rectángulo de la pantalla donde una extensión dibujó algo
// con nombre. Las extensiones no se importan entre sí: las publican por el
// bus de eventos de Pi (`pi.events`) para que la bienvenida pueda señalarlas.

export interface Zone {
    id: string;
    // Fila y columna de la terminal, desde 0.
    row: number;
    col: number;
    width: number;
    height: number;
    // «fuera» rodea la zona con el marco; «dentro» lo dibuja sobre su
    // contorno, para lo que ya tiene bordes propios (el editor); «flechas»
    // pone solo ▶ y ◀ a sus lados, para una fila de una lista, sin tapar las
    // de alrededor.
    border?: "outside" | "inside" | "arrows";
}

export const ZONES_EVENT = "qode:zones";

// Cada aviso reemplaza todas las zonas anteriores del mismo origen.
export interface ZonesNotice {
    origin: "bar" | "start" | "menu" | "chat" | "sidebar";
    zones: Zone[];
}

// Clave para no repetir un aviso igual al anterior en cada fotograma.
export function zonesKey(zones: Zone[]) {
    return JSON.stringify(zones);
}

// Dónde está null. Mientras flota por la pantalla (la bienvenida, una lección) no
// puede verse también dibujado en su sitio: quien lo mueve lo avisa y quien lo
// dibuja lo quita.
export const NULL_EVENT = "qode:null";

export type NullPlace = "leaving" | "outside" | "returning" | "at-home";

export interface NullNotice {
    place: NullPlace;
}

// El chat (extensión `chat`): escondido en la «portada», ya visible mientras
// null viaja de la tarjeta del inicio a su lado («abriendo») y «abierto».
export const CHAT_EVENT = "qode:chat";

export type ChatStatus = "cover" | "opening" | "open";

export interface ChatNotice {
    status: ChatStatus;
    // El usuario acaba de entrar desde la portada con Enter.
    withEnter?: boolean;
}
