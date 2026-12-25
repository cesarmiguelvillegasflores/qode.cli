import type { Actividad } from "../../comun/actividad.ts";
import { TAMANO_MINI, reducir } from "../../comun/null/tamano.ts";
import { ANCHO_MINI, SPRITE } from "../../comun/pet.ts";
import type { Trazo } from "../../comun/puntos.ts";

// null en miniatura con lo que lleva en cada actividad: una nube, una lupa, un
// pico, un teclado o un enchufe. Son los dibujos del usuario a la mitad, un punto
// por cada dos píxeles, como la miniatura. El cuerpo se calcula siempre del sprite;
// los objetos se pasaron a mano de sus píxeles, movidos lo justo para caber en
// las cuatro filas que null ya ocupa.

// Columnas que añaden los objetos a la derecha de null.
export const ANCHO_OBJETO = 6;
const COLUMNAS = ANCHO_MINI + ANCHO_OBJETO;
const FILAS = 4;

// `#` es null y `O` el objeto.
interface Pieza {
    x: number;
    y: number;
    puntos: readonly string[];
}

interface Pose {
    cuerpo: readonly string[];
    // Puntos que bajan los ojos; en negativo, suben.
    mirada: number;
    // Lo que dura cada fotograma, en milisegundos.
    ms: number;
    fotogramas: readonly (readonly Pieza[])[];
}

function cambiarFilas(sprite: readonly string[], cambios: Record<number, string>): string[] {
    return sprite.map((fila, y) => cambios[y] ?? fila);
}

// Con el pie derecho levantado.
const PIE_LEVANTADO = "..........####..............";
const EN_UN_PIE = cambiarFilas(SPRITE, { 23: PIE_LEVANTADO, 24: PIE_LEVANTADO });
// Con el pie derecho adelantado, para hacer fuerza.
const CADERA = "....########################";
const PIE_ADELANTE = "..........####..........####";
const APOYADO = cambiarFilas(SPRITE, { 21: CADERA, 22: CADERA, 23: PIE_ADELANTE, 24: PIE_ADELANTE });
// Con el ojo derecho entrecerrado.
const SIN_OJO = "....######..##............##";
const CONCENTRADO = cambiarFilas(EN_UN_PIE, {
    10: SIN_OJO,
    11: SIN_OJO.replace("..##..", "...##."),
});

const RASTRO: Pieza[] = [
    { x: 16, y: 8, puntos: ["OO", "OO"] },
    { x: 15, y: 11, puntos: ["O"] },
];

// Con 0 a 3 puntos suspensivos.
function nube(puntos: 0 | 1 | 2 | 3): Pieza[] {
    const centro = ["OOOOOOOOOOO", "OO.OOOOOOOO", "OO.OO.OOOOO", "OO.OO.OO.OO"][puntos]!;
    return [
        {
            x: 15,
            y: 0,
            puntos: [
                "..OO.OOOO..",
                ".OOOOOOOOO.",
                "OOOOOOOOOOO",
                centro,
                "OOOOOOOOOOO",
                ".OOOOOOOOO.",
                "..OOOO.OO..",
            ],
        },
        ...RASTRO,
    ];
}

function lupa(x: number): Pieza[] {
    return [
        { x: 14, y: 8, puntos: ["#".repeat(x + 2), "#".repeat(x + 2)] },
        {
            x: 16 + x,
            y: 0,
            puntos: [
                "...OOO..",
                "..O...O.",
                ".O...O.O",
                ".O.....O",
                ".O.....O",
                "..O...O.",
                ".O.OOO..",
                "OO......",
                "O.......",
            ],
        },
    ];
}

const TECLADO: Pieza = {
    x: 8,
    y: 14,
    puntos: ["..OO.OO.OO.OO.OO.", "OOOOOOOOOOOOOOOOO"],
};
const PIE_ARRIBA: Pieza[] = [TECLADO];
const PIE_ABAJO: Pieza[] = [{ x: 10, y: 12, puntos: ["##", "##", "##"] }, TECLADO];

const PICO_ARRIBA: Pieza[] = [
    { x: 14, y: 8, puntos: ["####", "####"] },
    {
        x: 14,
        y: 1,
        puntos: [
            "...OOO...",
            ".OOOOOOO.",
            "OO..O..OO",
            "O...O...O",
            "....O....",
            "....O....",
            "....O....",
            "....O....",
            "....O....",
            "....O....",
        ],
    },
];
const PICO_ABAJO: Pieza = {
    x: 14,
    y: 5,
    puntos: ["OOOO...", ".OOOO..", "....OO.", "...OOOO", "..OO.OO", ".OO..OO", "OO....O", "O.....O"],
};
const ESQUIRLAS: Pieza = { x: 18, y: 10, puntos: [".....O.", "......."] };
const ESQUIRLAS_LEJOS: Pieza = { x: 18, y: 7, puntos: ["......O", ".......", ".......", ".....O.", ".......", "......O"] };

// `x` es cuánto avanza null hacia el zócalo con el enchufe.
function enchufe(x: 0 | 2 | 3): Pieza[] {
    return [
        ...(x > 0 ? [{ x: 14, y: 6, puntos: ["#".repeat(x), "#".repeat(x)] }] : []),
        { x: 14 + x, y: 4, puntos: ["OO..", "OOOO", "OO..", "OO..", "OOOO", "OO.."] },
        { x: 14, y: 10, puntos: [".O", "O.", "O.", "OO", ".O", ".O"] },
        {
            x: 20,
            y: 4,
            puntos: ["OOO", x === 3 ? "OOO" : ".OO", "OOO", "OOO", x === 3 ? "OOO" : ".OO", "OOO", ".O.", ".O.", ".O.", ".O.", ".O.", ".O."],
        },
    ];
}
const CHISPAS: Pieza = { x: 17, y: 0, puntos: ["...O...", "O..O..O", ".O...O."] };

const POSES: Record<Actividad, Pose> = {
    pensando: {
        cuerpo: SPRITE,
        mirada: -1,
        ms: 400,
        fotogramas: [nube(0), nube(1), nube(2), nube(3), nube(3)],
    },
    explorando: {
        cuerpo: EN_UN_PIE,
        mirada: -1,
        ms: 220,
        fotogramas: [lupa(0), lupa(0), lupa(1), lupa(2), lupa(2), lupa(1)],
    },
    construyendo: {
        cuerpo: APOYADO,
        mirada: 0,
        ms: 180,
        fotogramas: [PICO_ARRIBA, PICO_ARRIBA, [PICO_ABAJO, ESQUIRLAS], [PICO_ABAJO, ESQUIRLAS_LEJOS]],
    },
    ejecutando: {
        cuerpo: EN_UN_PIE,
        mirada: 1,
        ms: 160,
        // Dos pulsaciones seguidas y una pausa.
        fotogramas: [PIE_ARRIBA, PIE_ABAJO, PIE_ARRIBA, PIE_ABAJO, PIE_ARRIBA, PIE_ARRIBA],
    },
    conectando: {
        cuerpo: CONCENTRADO,
        mirada: 0,
        ms: 240,
        fotogramas: [enchufe(0), enchufe(2), enchufe(3), [...enchufe(3), CHISPAS], enchufe(3), [...enchufe(3), CHISPAS]],
    },
};

// Qué puntos llena cada uno: null, el objeto o nadie.
export type Lienzo = readonly (readonly ("null" | "objeto" | undefined)[])[];

// Donde pueden estar los ojos, en puntos.
const CARA = { x: 6, y: 4, ancho: 6, alto: 5 };

// Mueve los ojos ya reducidos: en el sprite, un píxel los dejaría a medio punto y
// perderían su forma.
function mirar(puntos: boolean[][], abajo: number): boolean[][] {
    const enCara = (x: number, y: number) =>
        x >= CARA.x && x < CARA.x + CARA.ancho && y >= CARA.y && y < CARA.y + CARA.alto;
    return puntos.map((fila, y) =>
        fila.map((lleno, x) => (enCara(x, y) ? enCara(x, y - abajo) && puntos[y - abajo]![x]! : lleno)),
    );
}

const cuerpos = new Map<Actividad, boolean[][]>();

export function dibujarPose(actividad: Actividad, transcurrido: number): Lienzo {
    const { cuerpo, mirada, fotogramas } = POSES[actividad];
    let puntos = cuerpos.get(actividad);
    if (!puntos) {
        puntos = mirar(reducir(cuerpo, TAMANO_MINI), mirada);
        cuerpos.set(actividad, puntos);
    }
    const lienzo: ("null" | "objeto" | undefined)[][] = Array.from({ length: FILAS * 4 }, (_, y) =>
        Array.from({ length: COLUMNAS * 2 }, (_, x) => (puntos[y]?.[x] ? "null" : undefined)),
    );
    for (const pieza of fotogramas[fotogramaDe(actividad, transcurrido)]!) {
        pieza.puntos.forEach((fila, y) =>
            [...fila].forEach((punto, x) => {
                if (punto !== ".") {
                    lienzo[pieza.y + y]![pieza.x + x] = punto === "#" ? "null" : "objeto";
                }
            }),
        );
    }
    return lienzo;
}

export function fotogramaDe(actividad: Actividad, transcurrido: number) {
    const { ms, fotogramas } = POSES[actividad];
    return Math.floor(transcurrido / ms) % fotogramas.length;
}

type Pintar = (texto: string) => string;

// Las filas de la pose, cortadas a `columnas`. Una celda solo puede tener un color:
// si comparten una null y el objeto, es el de quien tenga más puntos.
export function pintarPose(lienzo: Lienzo, columnas: number, trazo: Trazo, deNull: Pintar, deObjeto: Pintar): string[] {
    return Array.from({ length: FILAS }, (_, fila) =>
        Array.from({ length: columnas }, (_, col) => {
            let bits = 0;
            let ventaja = 0;
            for (let i = 0; i < 8; i++) {
                const punto = lienzo[fila * 4 + (i >> 1)]![col * 2 + (i & 1)];
                bits |= punto ? 1 << i : 0;
                ventaja += punto === "null" ? 1 : punto === "objeto" ? -1 : 0;
            }
            return bits === 0 ? " " : (ventaja >= 0 ? deNull : deObjeto)(trazo(bits));
        }).join(""),
    );
}
