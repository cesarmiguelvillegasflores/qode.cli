import { ANCHO_MINI, ANCHO_PET, SPRITE } from "../pet.ts";
import { braille, octante } from "../puntos.ts";
import type { Trazo } from "../puntos.ts";

// null a cualquier tamaño entre el entero y la miniatura, calculado siempre
// del sprite original y con sus proporciones. Los tamaños son su ancho en
// puntos (dos por columna): el entero tiene un punto por píxel del sprite.
export const TAMANO_ENTERO = ANCHO_PET * 2;
export const TAMANO_MINI = ANCHO_MINI * 2;

// Un punto se llena si el sprite cubre al menos esta parte de él. Con menos de
// la mitad, los trazos finos de los ojos se conservan en todos los tamaños.
const COBERTURA = 0.4;

const siluetas = new Map<number, boolean[][]>();

// Los puntos llenos de null con ese ancho.
export function silueta(ancho: number): boolean[][] {
    let puntos = siluetas.get(ancho);
    if (!puntos) {
        const escala = SPRITE[0]!.length / ancho;
        const alto = Math.round(SPRITE.length / escala);
        const escalaAlto = SPRITE.length / alto;
        puntos = Array.from({ length: alto }, (_, y) =>
            Array.from(
                { length: ancho },
                (_, x) => cubierto(x * escala, y * escalaAlto, escala, escalaAlto) >= COBERTURA,
            ),
        );
        siluetas.set(ancho, puntos);
    }
    return puntos;
}

// Qué parte de un rectángulo del sprite está dibujada, de 0 a 1.
function cubierto(x: number, y: number, ancho: number, alto: number) {
    const comun = (desde: number, largo: number, pixel: number) =>
        Math.max(0, Math.min(desde + largo, pixel + 1) - Math.max(desde, pixel));
    let area = 0;
    for (let fila = Math.floor(y); fila < y + alto; fila++) {
        for (let col = Math.floor(x); col < x + ancho; col++) {
            if (SPRITE[fila]?.[col] === "#") {
                area += comun(y, alto, fila) * comun(x, ancho, col);
            }
        }
    }
    return area / (ancho * alto);
}

// null con ese ancho, corrido dentro de la primera celda: hasta 1 punto a la
// derecha y hasta 3 abajo.
export function dibujarTamano(ancho: number, trazo: Trazo, derecha = 0, abajo = 0): string[] {
    const puntos = silueta(ancho);
    return Array.from({ length: Math.ceil((abajo + puntos.length) / 4) }, (_, fila) =>
        Array.from({ length: Math.ceil((derecha + ancho) / 2) }, (_, col) => {
            let bits = 0;
            for (let i = 0; i < 8; i++) {
                const y = fila * 4 + (i >> 1) - abajo;
                const x = col * 2 + (i & 1) - derecha;
                bits |= puntos[y]?.[x] ? 1 << i : 0;
            }
            return trazo(bits);
        }).join(""),
    );
}

// Con qué caracteres dibujarlo: octantes, que son macizos, en las terminales
// que los dibujan ellas mismas sin depender de la fuente; si no, los mismos
// puntos en braille. No hay forma de preguntarlo: se reconocen por su entorno,
// que también heredan los multiplexores.
export function trazoDe(entorno: NodeJS.ProcessEnv): Trazo {
    const conOctantes =
        entorno["KITTY_WINDOW_ID"] !== undefined ||
        entorno["KITTY_PID"] !== undefined ||
        entorno["GHOSTTY_RESOURCES_DIR"] !== undefined ||
        /^(xterm-kitty|xterm-ghostty|foot)/.test(entorno["TERM"] ?? "");
    return conOctantes ? octante : braille;
}

// null en miniatura, junto al chat.
export function dibujoMini(entorno: NodeJS.ProcessEnv): readonly string[] {
    return dibujarTamano(TAMANO_MINI, trazoDe(entorno));
}
