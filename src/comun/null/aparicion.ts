import { dibujarPuntos } from "../puntos.ts";
import type { Trazo } from "../puntos.ts";
import type { Pantalla, Punto } from "./movimiento.ts";
import { TAMANO_ENTERO, silueta } from "./tamano.ts";

// Lo que tarda null en formarse, y en deshacerse, que es lo mismo al revés.
export const DURACION_APARICION = 1300;
// Lo que tarda cada punto en llegar a su sitio.
const VUELO = 550;
// Desde cuánto más lejos llega cada uno, en puntos, y lo que gira por el camino.
const LEJOS = 9;
const GIRO = Math.PI * 1.2;
// Las vueltas de la espiral en la que van saliendo.
const VUELTAS = 2.5;
// Celdas alrededor de null por las que pasan los puntos.
const MARGEN_COLS = 6;
const MARGEN_FILAS = 3;

interface Particula {
    // Su sitio en la silueta.
    x: number;
    y: number;
    // El mismo desde el centro.
    radio: number;
    angulo: number;
    sale: number;
}

let particulas: Particula[] | undefined;

// Los puntos del dibujo original, en el orden de una espiral de fuera hacia dentro.
function preparar(): Particula[] {
    const puntos = silueta(TAMANO_ENTERO);
    const cx = TAMANO_ENTERO / 2;
    const cy = puntos.length / 2;
    const lejos = Math.hypot(cx, cy);
    const sinOrden = puntos.flatMap((fila, y) =>
        fila.flatMap((lleno, x) => {
            if (!lleno) {
                return [];
            }
            const radio = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            const angulo = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
            const vuelta = angulo / (2 * Math.PI) + 0.5;
            return [{ x, y, radio, angulo, turno: Math.floor((1 - radio / lejos) * VUELTAS) + vuelta }];
        }),
    );
    const ultimo = Math.max(...sinOrden.map(({ turno }) => turno));
    return sinOrden.map(({ turno, ...resto }) => ({
        ...resto,
        sale: (turno / ultimo) * (DURACION_APARICION - VUELO),
    }));
}

/** De 0 a 1: null empieza tenue, como un fantasma. */
export function nitidez(ms: number) {
    return Math.max(0, Math.min(1, ms / DURACION_APARICION));
}

/**
 * null formándose en espiral, a los `ms` milisegundos: las líneas de su overlay y
 * dónde van, sin salirse de la pantalla. `pose` es donde queda al terminar, con todos
 * sus puntos en su sitio.
 */
export function dibujarAparicion(
    pose: Punto,
    ms: number,
    trazo: Trazo,
    pantalla: Pantalla,
): { punto: Punto; lineas: string[] } {
    particulas ??= preparar();
    const alto = silueta(TAMANO_ENTERO).length;
    const cx = TAMANO_ENTERO / 2;
    const cy = alto / 2;
    const cols = Math.min(MARGEN_COLS, pose.col);
    // La primera fila de la pose es la que queda libre al flotar.
    const filas = Math.min(MARGEN_FILAS, pose.fila + 1);
    const punto = { fila: pose.fila + 1 - filas, col: pose.col - cols };
    const altoTotal = Math.min(filas + MARGEN_FILAS + Math.ceil(alto / 4), pantalla.filas - punto.fila);
    const anchoTotal = Math.min(cols + MARGEN_COLS + TAMANO_ENTERO / 2, pantalla.columnas - punto.col);
    const lienzo = Array.from({ length: Math.max(0, altoTotal) * 4 }, () =>
        Array<boolean>(Math.max(0, anchoTotal) * 2).fill(false),
    );
    for (const { x, y, radio, angulo, sale } of particulas) {
        const p = (ms - sale) / VUELO;
        if (p <= 0) {
            continue;
        }
        const falta = (1 - Math.min(1, p)) ** 2;
        const lejos = radio + falta * LEJOS;
        const giro = angulo - falta * GIRO;
        const px = falta === 0 ? x : Math.floor(cx + Math.cos(giro) * lejos);
        const py = falta === 0 ? y : Math.floor(cy + Math.sin(giro) * lejos);
        const fila = lienzo[py + filas * 4];
        if (fila?.[px + cols * 2] !== undefined) {
            fila[px + cols * 2] = true;
        }
    }
    return { punto, lineas: dibujarPuntos(lienzo, trazo) };
}
