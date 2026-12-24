import { ANCHO_PET, PET } from "../pet.ts";
import type { Trazo } from "../puntos.ts";
import type { Zona } from "../zonas.ts";
import { TAMANO_ENTERO, TAMANO_MINI, dibujarTamano } from "./tamano.ts";

export interface Punto {
    fila: number;
    col: number;
}

// Dónde está el bloque de null y qué tamaño tiene la mascota (tamano.ts).
export interface Pose extends Punto {
    tamano: number;
}

export interface Medida {
    ancho: number;
    alto: number;
}

export interface Pantalla {
    filas: number;
    columnas: number;
}

// La mascota flota una fila arriba y abajo: su overlay tiene una fila más que
// el dibujo, vacía arriba o abajo según el momento.
export const ALTO_MASCOTA = PET.length + 1;

// Columnas entre la mascota y el globo (cuya primera columna es la colita).
const SEPARACION = 1;

export const DURACION_VIAJE = 450;
// Si además cambia de tamaño, tarda más, para que se vea cómo encoge o crece.
export const DURACION_CAMBIO = 750;
export const PERIODO_FLOTACION = 1600;

// El bloque es la mascota a la izquierda y el globo a la derecha, una fila
// más abajo para que la colita quede a la altura de los ojos.
export function medidaBloque(globo: Medida): Medida {
    return {
        ancho: ANCHO_PET + SEPARACION + globo.ancho,
        alto: Math.max(ALTO_MASCOTA, globo.alto + 1),
    };
}

export function posicionGlobo(bloque: Punto): Punto {
    return { fila: bloque.fila + 1, col: bloque.col + ANCHO_PET + SEPARACION };
}

function limitar(valor: number, minimo: number, maximo: number) {
    return Math.max(minimo, Math.min(valor, Math.max(minimo, maximo)));
}

// Dónde va el bloque. Si se posa, la mascota queda justo sobre la zona (el
// dibujo del inicio). Si no hay zona, en el centro. Si no, debajo de la zona y
// su marco si cabe (o siempre, con `soloDebajo`), si no encima, y si tampoco,
// donde haya más sitio; en horizontal, centrado con la zona. Siempre dentro de
// la pantalla.
export function ubicar(
    zona: Zona | undefined,
    posar: boolean,
    bloque: Medida,
    pantalla: Pantalla,
    soloDebajo = false,
): Punto {
    const dentro = (punto: Punto): Punto => ({
        fila: limitar(punto.fila, 0, pantalla.filas - bloque.alto),
        col: limitar(punto.col, 0, pantalla.columnas - bloque.ancho),
    });
    if (!zona) {
        return dentro({
            fila: Math.floor((pantalla.filas - bloque.alto) / 2),
            col: Math.floor((pantalla.columnas - bloque.ancho) / 2),
        });
    }
    if (posar) {
        // La primera fila del overlay es la que queda libre al flotar.
        return dentro({ fila: zona.fila - 1, col: zona.col });
    }

    // Lo que ocupa el marco fuera de la zona. Con `soloDebajo` la zona es
    // solo un ancla, sin marco.
    const margen = zona.borde === "dentro" || soloDebajo ? 0 : 1;
    const col = Math.round(zona.col + zona.ancho / 2 - bloque.ancho / 2);
    const abajo = zona.fila + zona.alto + margen;
    const arriba = zona.fila - margen - bloque.alto;
    if (soloDebajo || abajo + bloque.alto <= pantalla.filas) {
        return dentro({ fila: abajo, col });
    }
    if (arriba >= 0) {
        return dentro({ fila: arriba, col });
    }
    const sitioAbajo = pantalla.filas - abajo;
    const sitioArriba = zona.fila - margen;
    return dentro({ fila: sitioAbajo >= sitioArriba ? abajo : arriba, col });
}

// null justo sobre un dibujo suyo y con su tamaño, o lo más cerca que quepa.
export function poseEn(zona: Zona, pantalla: Pantalla): Pose {
    // La zona de la miniatura junto al chat, que siempre cabe.
    if (zona.id === "null") {
        return { fila: zona.fila - 1, col: zona.col, tamano: TAMANO_MINI };
    }
    const punto = ubicar(zona, true, { ancho: ANCHO_PET, alto: ALTO_MASCOTA }, pantalla);
    return { ...punto, tamano: TAMANO_ENTERO };
}

// Lo que ocupa null entero en una pose, con la fila que deja libre al flotar.
export function zonaDePose({ fila, col }: Punto): Zona {
    return { id: "null", fila, col, ancho: ANCHO_PET, alto: ALTO_MASCOTA };
}

export function duracionDe(desde: Pose, hasta: Pose) {
    return desde.tamano === hasta.tamano ? DURACION_VIAJE : DURACION_CAMBIO;
}

// La pose a los `ms` milisegundos de salir. Al cambiar de tamaño arranca y
// frena despacio, y avanza por fracciones de celda.
export function enCamino(desde: Pose, hasta: Pose, ms: number): Pose {
    const p = Math.max(0, Math.min(1, ms / duracionDe(desde, hasta)));
    if (desde.tamano === hasta.tamano) {
        return { ...interpolar(desde, hasta, p), tamano: hasta.tamano };
    }
    const suave = p * p * (3 - 2 * p);
    const entre = (a: number, b: number) => a + (b - a) * suave;
    return {
        fila: entre(desde.fila, hasta.fila),
        col: entre(desde.col, hasta.col),
        tamano: entre(desde.tamano, hasta.tamano),
    };
}

// null en una pose: las líneas de su overlay y dónde va. Entero es el dibujo de
// siempre; en los demás tamaños se coloca al punto más cercano, no a la celda.
export function dibujarPose(pose: Pose, subida: 0 | 1, trazo: Trazo): { punto: Punto; lineas: string[] } {
    if (pose.tamano === TAMANO_ENTERO && Number.isInteger(pose.fila) && Number.isInteger(pose.col)) {
        return { punto: { fila: pose.fila, col: pose.col }, lineas: lineasMascota(subida) };
    }
    const x = Math.max(0, Math.round(pose.col * 2));
    // La primera fila es la que queda libre al flotar.
    const y = Math.max(0, Math.round((pose.fila + 1 - subida) * 4));
    return {
        punto: { fila: Math.floor(y / 4), col: Math.floor(x / 2) },
        lineas: dibujarTamano(Math.round(pose.tamano), trazo, x % 2, y % 4),
    };
}

// Viaje de un punto a otro que frena al llegar. `progreso` va de 0 a 1.
export function interpolar(desde: Punto, hasta: Punto, progreso: number): Punto {
    const p = Math.max(0, Math.min(1, progreso));
    const suave = 1 - (1 - p) ** 3;
    return {
        fila: Math.round(desde.fila + (hasta.fila - desde.fila) * suave),
        col: Math.round(desde.col + (hasta.col - desde.col) * suave),
    };
}

// Cuánto sube la mascota al flotar (0 o 1 fila) a los `ms` milisegundos.
export function flotacion(ms: number): 0 | 1 {
    return ms % PERIODO_FLOTACION < PERIODO_FLOTACION / 2 ? 0 : 1;
}

// Las líneas del overlay de la mascota: el dibujo, intacto, con la fila libre
// abajo cuando sube y arriba cuando baja, y la separación con el globo a la
// derecha, para que el bloque mida siempre lo mismo. Al componerse con
// transparencia (transparencia.ts), esos huecos dejan ver lo de debajo.
export function lineasMascota(subida: 0 | 1): string[] {
    const relleno = " ".repeat(SEPARACION);
    const vacia = " ".repeat(ANCHO_PET);
    return (subida ? [...PET, vacia] : [vacia, ...PET]).map((linea) => linea + relleno);
}
