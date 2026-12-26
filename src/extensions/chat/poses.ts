import type { Activity } from "../../shared/activity.ts";
import { MINI_SIZE, reduce } from "../../shared/null/size.ts";
import { MINI_WIDTH, SPRITE } from "../../shared/pet.ts";
import type { Stroke } from "../../shared/dots.ts";

// null en miniatura con lo que lleva en cada actividad: una nube, una lupa, un
// pico, un teclado o un enchufe. Son los dibujos del usuario a la mitad, un punto
// por cada dos píxeles, como la miniatura. El cuerpo se calcula siempre del sprite;
// los objetos se pasaron a mano de sus píxeles, movidos lo justo para caber en
// las cuatro filas que null ya ocupa.

// Columnas que añaden los objetos a la derecha de null.
export const OBJECT_WIDTH = 6;
const COLUMNS = MINI_WIDTH + OBJECT_WIDTH;
const ROWS = 4;

// `#` es null y `O` el objeto.
interface Piece {
    x: number;
    y: number;
    dots: readonly string[];
}

interface FrameImage {
    pieces: readonly Piece[];
    // Puntos que null se corre a la derecha y hacia abajo, entero: con más de uno,
    // chocaría con el objeto.
    dx?: 0 | 1;
    dy?: 0 | 1;
    // Puntos que bajan los ojos en la cara; en negativo, suben. A los lados no: el
    // derecho se pegaría al borde.
    glance?: -1 | 0 | 1;
}

interface Pose {
    body: readonly string[];
    // Lo que dura cada fotograma, en milisegundos.
    ms: number;
    frames: readonly FrameImage[];
}

function move(pieces: readonly Piece[], down: number): Piece[] {
    return pieces.map((piece) => ({ ...piece, y: piece.y + down }));
}

function changeRows(sprite: readonly string[], changes: Record<number, string>): string[] {
    return sprite.map((row, y) => changes[y] ?? row);
}

// Con el pie derecho levantado.
const FOOT_RAISED = "..........####..............";
const ON_ONE_FOOT = changeRows(SPRITE, { 23: FOOT_RAISED, 24: FOOT_RAISED });
// Con el pie derecho adelantado, para hacer fuerza.
const HIP = "....########################";
const FOOT_FORWARD = "..........####..........####";
const RESTING = changeRows(SPRITE, { 21: HIP, 22: HIP, 23: FOOT_FORWARD, 24: FOOT_FORWARD });
// Con el ojo derecho entrecerrado.
const NO_EYE = "....######..##............##";
const FOCUSED = changeRows(ON_ONE_FOOT, {
    10: NO_EYE,
    11: NO_EYE.replace("..##..", "...##."),
});

const TRAIL: Piece[] = [
    { x: 16, y: 8, dots: ["OO", "OO"] },
    { x: 15, y: 11, dots: ["O"] },
];

// Con 0 a 3 puntos suspensivos.
function cloud(dots: 0 | 1 | 2 | 3): Piece[] {
    const middle = ["OOOOOOOOOOO", "OO.OOOOOOOO", "OO.OO.OOOOO", "OO.OO.OO.OO"][dots]!;
    return [
        {
            x: 15,
            y: 0,
            dots: [
                "..OO.OOOO..",
                ".OOOOOOOOO.",
                "OOOOOOOOOOO",
                middle,
                "OOOOOOOOOOO",
                ".OOOOOOOOO.",
                "..OOOO.OO..",
            ],
        },
        ...TRAIL,
    ];
}

// `x` es cuánto alarga el brazo.
function magnifier(x: 0 | 1 | 2): Piece[] {
    return [
        { x: 14, y: 8, dots: ["#".repeat(x + 2), "#".repeat(x + 2)] },
        {
            x: 16 + x,
            y: 0,
            dots: [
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

const KEYBOARD: Piece = {
    x: 8,
    y: 14,
    dots: ["..OO.OO.OO.OO.OO.", "OOOOOOOOOOOOOOOOO"],
};
// El pie sobre la tecla que empieza en `x`.
const press = (x: number): Piece[] => [{ x, y: 12, dots: ["##", "##", "##"] }, KEYBOARD];

const BEAK_UP: Piece[] = [
    { x: 14, y: 8, dots: ["####", "####"] },
    {
        x: 14,
        y: 1,
        dots: [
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
const BEAK_DOWN: Piece = {
    x: 14,
    y: 5,
    dots: ["OOOO...", ".OOOO..", "....OO.", "...OOOO", "..OO.OO", ".OO..OO", "OO....O", "O.....O"],
};
const SHARDS: Piece = { x: 18, y: 10, dots: [".....O.", "......."] };
const FAR_SHARDS: Piece = { x: 18, y: 7, dots: ["......O", ".......", ".......", ".....O.", ".......", "......O"] };

// `x` es cuánto avanza null hacia el zócalo con el enchufe.
function plug(x: 0 | 2 | 3): Piece[] {
    return [
        ...(x > 0 ? [{ x: 14, y: 6, dots: ["#".repeat(x), "#".repeat(x)] }] : []),
        { x: 14 + x, y: 4, dots: ["OO..", "OOOO", "OO..", "OO..", "OOOO", "OO.."] },
        // El cable cuelga del enchufe, sin que null lo pise al empujar.
        { x: x === 3 ? 16 : 14, y: 10, dots: [".O", "O.", "O.", "OO", ".O", ".O"] },
        {
            x: 20,
            y: 4,
            dots: ["OOO", x === 3 ? "OOO" : ".OO", "OOO", "OOO", x === 3 ? "OOO" : ".OO", "OOO", ".O.", ".O.", ".O.", ".O.", ".O.", ".O."],
        },
    ];
}
const SPARKS: Piece = { x: 17, y: 0, dots: ["...O...", "O..O..O", ".O...O."] };

const POSES: Record<Activity, Pose> = {
    // Flota despacio, y la nube va a contratiempo.
    thinking: {
        body: SPRITE,
        ms: 350,
        frames: [
            { pieces: move(cloud(0), 1), glance: -1 },
            { pieces: move(cloud(1), 1), glance: -1 },
            { pieces: cloud(2), dy: 1, glance: -1 },
            { pieces: cloud(3), dy: 1, glance: -1 },
            { pieces: move(cloud(3), 1), glance: -1 },
            { pieces: move(cloud(3), 1), glance: -1 },
            { pieces: cloud(3), dy: 1, glance: -1 },
            { pieces: cloud(0), dy: 1, glance: -1 },
        ],
    },
    // Se inclina tras la lupa y la sigue con los ojos.
    exploring: {
        body: ON_ONE_FOOT,
        ms: 180,
        frames: [
            { pieces: magnifier(0), glance: -1 },
            { pieces: magnifier(0), glance: -1 },
            { pieces: move(magnifier(1), 1), dy: 1, glance: -1 },
            { pieces: magnifier(2), dx: 1, glance: -1 },
            { pieces: magnifier(2), dx: 1, glance: -1 },
            { pieces: move(magnifier(2), 1), dx: 1, dy: 1 },
            { pieces: move(magnifier(2), 1), dx: 1, dy: 1 },
            { pieces: magnifier(1), glance: -1 },
        ],
    },
    // Toma impulso, se estira y cae con el golpe.
    building: {
        body: RESTING,
        ms: 130,
        frames: [
            { pieces: move(BEAK_UP, 1), dy: 1, glance: -1 },
            { pieces: BEAK_UP, glance: -1 },
            { pieces: move(BEAK_UP, -1), glance: -1 },
            { pieces: move([BEAK_DOWN, SHARDS], 1), dy: 1 },
            { pieces: move([BEAK_DOWN, FAR_SHARDS], 1), dy: 1 },
            { pieces: [BEAK_DOWN] },
        ],
    },
    // Se balancea entre dos teclas. Hacia abajo no puede: pisaría el teclado.
    running: {
        body: ON_ONE_FOOT,
        ms: 130,
        frames: [
            { pieces: [KEYBOARD], glance: 1 },
            { pieces: press(10), glance: 1 },
            { pieces: [KEYBOARD], dx: 1, glance: 1 },
            { pieces: press(12), dx: 1, glance: 1 },
            { pieces: [KEYBOARD], glance: 1 },
            { pieces: press(10), glance: 1 },
            { pieces: [KEYBOARD] },
            { pieces: [KEYBOARD], dx: 1 },
        ],
    },
    // Empuja el enchufe y, al conectar, vibra con las chispas.
    connecting: {
        body: FOCUSED,
        ms: 150,
        frames: [
            { pieces: plug(0) },
            { pieces: plug(0) },
            { pieces: plug(2) },
            { pieces: plug(3), dx: 1 },
            { pieces: [...plug(3), SPARKS] },
            { pieces: plug(3), dx: 1 },
            { pieces: [...plug(3), SPARKS] },
            { pieces: plug(3), dx: 1 },
            { pieces: plug(2) },
        ],
    },
};

// Qué puntos llena cada uno: null, el objeto o nadie.
export type Canvas = readonly (readonly ("null" | "obj" | undefined)[])[];

// Donde tiene los ojos la miniatura, en puntos.
const EYES = { x: 6, y: 5, width: 6, height: 3 };
const inEyes = (x: number, y: number) =>
    x >= EYES.x && x < EYES.x + EYES.width && y >= EYES.y && y < EYES.y + EYES.height;

// Mueve los ojos ya reducidos: en el sprite, un píxel los dejaría a medio punto y
// perderían su forma.
function lookAt(dots: boolean[][], down: number): boolean[][] {
    return dots.map((row, y) =>
        row.map((filled, x) =>
            inEyes(x, y - down) ? dots[y - down]![x]! : filled && !inEyes(x, y),
        ),
    );
}

const bodies = new Map<Activity, boolean[][]>();

export function drawPose(activity: Activity, elapsed: number): Canvas {
    const { body, frames } = POSES[activity];
    let dots = bodies.get(activity);
    if (!dots) {
        dots = reduce(body, MINI_SIZE);
        bodies.set(activity, dots);
    }
    const { pieces, dx = 0, dy = 0, glance = 0 } = frames[frameOf(activity, elapsed)]!;
    const still = lookAt(dots, glance);
    const canvas: ("null" | "obj" | undefined)[][] = Array.from({ length: ROWS * 4 }, (_, y) =>
        Array.from({ length: COLUMNS * 2 }, (_, x) => (still[y - dy]?.[x - dx] ? "null" : undefined)),
    );
    for (const piece of pieces) {
        piece.dots.forEach((row, y) =>
            [...row].forEach((dot, x) => {
                if (dot !== ".") {
                    canvas[piece.y + y]![piece.x + x] = dot === "#" ? "null" : "obj";
                }
            }),
        );
    }
    return canvas;
}

export function frameOf(activity: Activity, elapsed: number) {
    const { ms, frames } = POSES[activity];
    return Math.floor(elapsed / ms) % frames.length;
}

type Paint = (text: string) => string;

// Las filas de la pose, cortadas a `columnas`. Una celda solo puede tener un color:
// si comparten una null y el objeto, es el de quien tenga más puntos.
export function paintPose(canvas: Canvas, columnCount: number, stroke: Stroke, ofNull: Paint, ofAnObject: Paint): string[] {
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: columnCount }, (_, col) => {
            let bits = 0;
            let advantage = 0;
            for (let i = 0; i < 8; i++) {
                const dot = canvas[row * 4 + (i >> 1)]![col * 2 + (i & 1)];
                bits |= dot ? 1 << i : 0;
                advantage += dot === "null" ? 1 : dot === "obj" ? -1 : 0;
            }
            return bits === 0 ? " " : (advantage >= 0 ? ofNull : ofAnObject)(stroke(bits));
        }).join(""),
    );
}
