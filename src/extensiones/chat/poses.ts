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

interface Fotograma {
    piezas: readonly Pieza[];
    // Puntos que null se corre a la derecha y hacia abajo, entero: con más de uno,
    // chocaría con el objeto.
    dx?: 0 | 1;
    dy?: 0 | 1;
    // Puntos que bajan los ojos en la cara; en negativo, suben. A los lados no: el
    // derecho se pegaría al borde.
    mirada?: -1 | 0 | 1;
}

interface Pose {
    cuerpo: readonly string[];
    // Lo que dura cada fotograma, en milisegundos.
    ms: number;
    fotogramas: readonly Fotograma[];
}

function mover(piezas: readonly Pieza[], abajo: number): Pieza[] {
    return piezas.map((pieza) => ({ ...pieza, y: pieza.y + abajo }));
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

// `x` es cuánto alarga el brazo.
function lupa(x: 0 | 1 | 2): Pieza[] {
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
// El pie sobre la tecla que empieza en `x`.
const pulsar = (x: number): Pieza[] => [{ x, y: 12, puntos: ["##", "##", "##"] }, TECLADO];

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
        // El cable cuelga del enchufe, sin que null lo pise al empujar.
        { x: x === 3 ? 16 : 14, y: 10, puntos: [".O", "O.", "O.", "OO", ".O", ".O"] },
        {
            x: 20,
            y: 4,
            puntos: ["OOO", x === 3 ? "OOO" : ".OO", "OOO", "OOO", x === 3 ? "OOO" : ".OO", "OOO", ".O.", ".O.", ".O.", ".O.", ".O.", ".O."],
        },
    ];
}
const CHISPAS: Pieza = { x: 17, y: 0, puntos: ["...O...", "O..O..O", ".O...O."] };

const POSES: Record<Actividad, Pose> = {
    // Flota despacio, y la nube va a contratiempo.
    pensando: {
        cuerpo: SPRITE,
        ms: 350,
        fotogramas: [
            { piezas: mover(nube(0), 1), mirada: -1 },
            { piezas: mover(nube(1), 1), mirada: -1 },
            { piezas: nube(2), dy: 1, mirada: -1 },
            { piezas: nube(3), dy: 1, mirada: -1 },
            { piezas: mover(nube(3), 1), mirada: -1 },
            { piezas: mover(nube(3), 1), mirada: -1 },
            { piezas: nube(3), dy: 1, mirada: -1 },
            { piezas: nube(0), dy: 1, mirada: -1 },
        ],
    },
    // Se inclina tras la lupa y la sigue con los ojos.
    explorando: {
        cuerpo: EN_UN_PIE,
        ms: 180,
        fotogramas: [
            { piezas: lupa(0), mirada: -1 },
            { piezas: lupa(0), mirada: -1 },
            { piezas: mover(lupa(1), 1), dy: 1, mirada: -1 },
            { piezas: lupa(2), dx: 1, mirada: -1 },
            { piezas: lupa(2), dx: 1, mirada: -1 },
            { piezas: mover(lupa(2), 1), dx: 1, dy: 1 },
            { piezas: mover(lupa(2), 1), dx: 1, dy: 1 },
            { piezas: lupa(1), mirada: -1 },
        ],
    },
    // Toma impulso, se estira y cae con el golpe.
    construyendo: {
        cuerpo: APOYADO,
        ms: 130,
        fotogramas: [
            { piezas: mover(PICO_ARRIBA, 1), dy: 1, mirada: -1 },
            { piezas: PICO_ARRIBA, mirada: -1 },
            { piezas: mover(PICO_ARRIBA, -1), mirada: -1 },
            { piezas: mover([PICO_ABAJO, ESQUIRLAS], 1), dy: 1 },
            { piezas: mover([PICO_ABAJO, ESQUIRLAS_LEJOS], 1), dy: 1 },
            { piezas: [PICO_ABAJO] },
        ],
    },
    // Se balancea entre dos teclas. Hacia abajo no puede: pisaría el teclado.
    ejecutando: {
        cuerpo: EN_UN_PIE,
        ms: 130,
        fotogramas: [
            { piezas: [TECLADO], mirada: 1 },
            { piezas: pulsar(10), mirada: 1 },
            { piezas: [TECLADO], dx: 1, mirada: 1 },
            { piezas: pulsar(12), dx: 1, mirada: 1 },
            { piezas: [TECLADO], mirada: 1 },
            { piezas: pulsar(10), mirada: 1 },
            { piezas: [TECLADO] },
            { piezas: [TECLADO], dx: 1 },
        ],
    },
    // Empuja el enchufe y, al conectar, vibra con las chispas.
    conectando: {
        cuerpo: CONCENTRADO,
        ms: 150,
        fotogramas: [
            { piezas: enchufe(0) },
            { piezas: enchufe(0) },
            { piezas: enchufe(2) },
            { piezas: enchufe(3), dx: 1 },
            { piezas: [...enchufe(3), CHISPAS] },
            { piezas: enchufe(3), dx: 1 },
            { piezas: [...enchufe(3), CHISPAS] },
            { piezas: enchufe(3), dx: 1 },
            { piezas: enchufe(2) },
        ],
    },
};

// Qué puntos llena cada uno: null, el objeto o nadie.
export type Lienzo = readonly (readonly ("null" | "objeto" | undefined)[])[];

// Donde tiene los ojos la miniatura, en puntos.
const OJOS = { x: 6, y: 5, ancho: 6, alto: 3 };
const enOjos = (x: number, y: number) =>
    x >= OJOS.x && x < OJOS.x + OJOS.ancho && y >= OJOS.y && y < OJOS.y + OJOS.alto;

// Mueve los ojos ya reducidos: en el sprite, un píxel los dejaría a medio punto y
// perderían su forma.
function mirar(puntos: boolean[][], abajo: number): boolean[][] {
    return puntos.map((fila, y) =>
        fila.map((lleno, x) =>
            enOjos(x, y - abajo) ? puntos[y - abajo]![x]! : lleno && !enOjos(x, y),
        ),
    );
}

const cuerpos = new Map<Actividad, boolean[][]>();

export function dibujarPose(actividad: Actividad, transcurrido: number): Lienzo {
    const { cuerpo, fotogramas } = POSES[actividad];
    let puntos = cuerpos.get(actividad);
    if (!puntos) {
        puntos = reducir(cuerpo, TAMANO_MINI);
        cuerpos.set(actividad, puntos);
    }
    const { piezas, dx = 0, dy = 0, mirada = 0 } = fotogramas[fotogramaDe(actividad, transcurrido)]!;
    const quieto = mirar(puntos, mirada);
    const lienzo: ("null" | "objeto" | undefined)[][] = Array.from({ length: FILAS * 4 }, (_, y) =>
        Array.from({ length: COLUMNAS * 2 }, (_, x) => (quieto[y - dy]?.[x - dx] ? "null" : undefined)),
    );
    for (const pieza of piezas) {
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
