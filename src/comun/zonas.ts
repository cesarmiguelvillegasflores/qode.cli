// Una zona es un rectángulo de la pantalla donde una extensión dibujó algo
// con nombre. Las extensiones no se importan entre sí: las publican por el
// bus de eventos de Pi (`pi.events`) para que la guía pueda señalarlas.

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
    origen: "barra" | "inicio" | "menu";
    zonas: Zona[];
}

// Clave para no repetir un aviso igual al anterior en cada fotograma.
export function claveDeZonas(zonas: Zona[]) {
    return JSON.stringify(zonas);
}

// Durante el recorrido la mascota sale de la tarjeta del inicio: la guía dice
// al inicio cómo dibujarla. «sin-mascota» deja su hueco (mientras la mascota
// sale o vuelve) y «solo-logo» centra «qode» solo (durante el recorrido).
export const EVENTO_TARJETA = "qode:tarjeta";

export type EstadoTarjeta = "completa" | "sin-mascota" | "solo-logo";

export interface AvisoTarjeta {
    estado: EstadoTarjeta;
}
