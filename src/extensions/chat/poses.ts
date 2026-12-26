import type { Activity } from "../../shared/activity.ts";
import { MINI_SIZE, reduce } from "../../shared/null/size.ts";
import { MINI_WIDTH, SPRITE } from "../../shared/pet.ts";
import type { Stroke } from "../../shared/dots.ts";

// null in miniature with what it carries in each activity: a cloud, a magnifier, a pickaxe, a
// keyboard or a plug. They are the user's drawings at half size, one dot for every two pixels,
// like the miniature. The body is always computed from the sprite; the objects were copied by
// hand from their pixels, moved just enough to fit in the four rows null already takes.

// Columns the objects add to the right of null.
export const OBJECT_WIDTH = 6;
const COLUMNS = MINI_WIDTH + OBJECT_WIDTH;
const ROWS = 4;

// `#` is null and `O` the object.
interface Piece {
    x: number;
    y: number;
    dots: readonly string[];
}

interface FrameImage {
    pieces: readonly Piece[];
    // Dots null moves right and down, whole: with more than one, it would bump into the object.
    dx?: 0 | 1;
    dy?: 0 | 1;
    // Dots the eyes move down in the face; negative moves up. Not sideways: the right one would
    // stick to the edge.
    glance?: -1 | 0 | 1;
}

interface Pose {
    body: readonly string[];
    // How long each frame lasts, in milliseconds.
    ms: number;
    frames: readonly FrameImage[];
}

function move(pieces: readonly Piece[], down: number): Piece[] {
    return pieces.map((piece) => ({ ...piece, y: piece.y + down }));
}

function changeRows(sprite: readonly string[], changes: Record<number, string>): string[] {
    return sprite.map((row, y) => changes[y] ?? row);
}

// With the right foot raised.
const FOOT_RAISED = "..........####..............";
const ON_ONE_FOOT = changeRows(SPRITE, { 23: FOOT_RAISED, 24: FOOT_RAISED });
// With the right foot forward, to push.
const HIP = "....########################";
const FOOT_FORWARD = "..........####..........####";
const RESTING = changeRows(SPRITE, { 21: HIP, 22: HIP, 23: FOOT_FORWARD, 24: FOOT_FORWARD });
// With the right eye half shut.
const NO_EYE = "....######..##............##";
const FOCUSED = changeRows(ON_ONE_FOOT, {
    10: NO_EYE,
    11: NO_EYE.replace("..##..", "...##."),
});

const TRAIL: Piece[] = [
    { x: 16, y: 8, dots: ["OO", "OO"] },
    { x: 15, y: 11, dots: ["O"] },
];

// With 0 to 3 ellipsis dots.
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

// `x` is how far it stretches its arm.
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
// The foot on the key that starts at `x`.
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

// `x` is how far null advances towards the socket with the plug.
function plug(x: 0 | 2 | 3): Piece[] {
    return [
        ...(x > 0 ? [{ x: 14, y: 6, dots: ["#".repeat(x), "#".repeat(x)] }] : []),
        { x: 14 + x, y: 4, dots: ["OO..", "OOOO", "OO..", "OO..", "OOOO", "OO.."] },
        // The cable hangs from the plug, without null stepping on it when pushing.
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
    // It floats slowly, and the cloud moves out of step.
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
    // It leans behind the magnifier and follows it with its eyes.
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
    // It takes a swing, stretches and falls with the blow.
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
    // It sways between two keys. Downwards it cannot: it would step on the keyboard.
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
    // It pushes the plug and, on connecting, shakes with the sparks.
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

// What fills the dots of each: null, the object or nobody.
export type Canvas = readonly (readonly ("null" | "obj" | undefined)[])[];

// Where the miniature has its eyes, in dots.
const EYES = { x: 6, y: 5, width: 6, height: 3 };
const inEyes = (x: number, y: number) =>
    x >= EYES.x && x < EYES.x + EYES.width && y >= EYES.y && y < EYES.y + EYES.height;

// Moves the eyes once reduced: in the sprite, a pixel would leave them half a dot off and they
// would lose their shape.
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

// The rows of the pose, cut to `columns`. A cell can only have one color: if null and the
// object share it, it is that of whoever has more dots.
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
