import { ANCHO_PET, PET } from "../pet.ts";
import type { Zona } from "../zonas.ts";

export interface Punto {
    fila: number;
    col: number;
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

// null justo sobre un dibujo suyo, o lo más cerca que quepa.
export function posarEn(zona: Zona, pantalla: Pantalla): Punto {
    return ubicar(zona, true, { ancho: ANCHO_PET, alto: ALTO_MASCOTA }, pantalla);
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
