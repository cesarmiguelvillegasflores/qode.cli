import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { OverlayHandle, TUI, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { paintWith } from "../roles.ts";
import { PET_WIDTH } from "../pet.ts";
import type { Tail } from "../frame.ts";
import { mark, makeTransparent } from "../transparency.ts";
import type { NullPlace, Zone } from "../zones.ts";
import { APPEARANCE_DURATION, drawAppearance, sharpness } from "./appearance.ts";
import { bubbleSpot } from "./bubble.ts";
import { FRAME_IMAGE, TRAVEL_FRAME, openLayer, move } from "./layer.ts";
import type { Layer } from "./layer.ts";
import { drawBalloon } from "./balloon.ts";
import type { BalloonButton, Footer } from "./balloon.ts";
import {
    MASCOT_HEIGHT,
    drawPose,
    durationOf,
    onTheWay,
    floating,
    blockMeasure,
    poseAt,
    balloonPosition,
    locate,
} from "./motion.ts";
import type { Measure, Screen, Pose, Point } from "./motion.ts";
import { frame } from "./parts.ts";
import type { Piece } from "./parts.ts";
import { FULL_SIZE, strokeOf } from "./size.ts";

// Columns null needs with its balloon to stand beside a panel: at least (with a narrow balloon)
// and what is worth reserving for it.
export const MIN_BESIDE = PET_WIDTH + 1 + 21;
export const RESERVED_BESIDE = PET_WIDTH + 1 + 33;

// What null explains at a given moment.
export interface Stage {
    text: string;
    footer: Footer;
    // What is explained: null goes beside it and frames it.
    zone?: Zone;
    // Pointed at without a frame (the logo, which already stands out by itself).
    noFrame?: boolean;
    // null and the balloon go below this other zone, so as not to cover it, even if they have
    // to cover what is below; horizontally, centered with `zone`.
    under?: Zone;
    // null stands beside this zone instead of beside `zone`, which stays framed: for example,
    // below an open menu.
    next?: Zone;
    // null stands next to this zone (an open panel), on its left or its right, with a narrow
    // balloon if needed. If it does not fit, it goes below or above, as with `beside`.
    beside?: Zone;
    // null talks from its home, in miniature, without moving: the balloon comes out upwards (or
    // downwards) from this zone, which is null with what the balloon must not cover, like the
    // chat written beside it.
    atHome?: Zone;
    // Without a zone, where it stands: in the center (by default), top right or bottom center.
    place?: "middle" | "up" | "down";
    // The balloon stands out: null has the keyboard.
    highlighted?: boolean;
    // null stays floating where it is, without balloon or frame: it talks in another balloon
    // that comes out of it (bubble.ts).
    quiet?: boolean;
}

export interface SceneOptions {
    tui: TUI;
    topic: () => Theme;
    // What is shown now. Asked on each frame; without a stage (for example, while waiting for
    // the zones) nothing is drawn.
    stage: () => Stage | undefined;
    // Its place (next to the chat), if on screen: null comes out of it on starting and returns
    // to it on finishing.
    home?: () => Zone | undefined;
    // null is already out, where another scene left it: it leaves from there and not from its
    // home, to which it returns all the same on finishing.
    from?: Pose;
    // null forms in a spiral where it is going to talk, instead of coming out of its home. If
    // on finishing it has nowhere to return to, it comes apart the same way.
    appearance?: boolean;
    // Whether it is seen; by default, always.
    visible?: () => boolean;
    // Where null is at each moment, so it is not also seen in its place.
    announce?: (place: NullPlace) => void;
    // On finishing, whether it closes or returns home.
    onClose?: () => void;
    // A click on a button of the balloon's footer (Footer.actions). Pi only sends the pointer
    // in full screen, and sends it to the overlay on top even if it has no focus: the open menu
    // keeps the keyboard.
    onPress?: (action: string) => void;
}

const equals = (a: Pose, b: Pose) => a.row === b.row && a.col === b.col && a.size === b.size;

// If it has a home, null comes out of it on starting ("leaving"), explains and returns to it on
// finishing ("returning"). If its home is the miniature, it grows on leaving and shrinks on
// returning. In between it can talk from it (Stage.atHome).
type Phase = "appearing" | "leaving" | "explaining" | "returning" | "vanishing";

// null on stage: it floats over the screen, travels next to what it explains, frames it and
// talks in a balloon. They are overlays without focus, so it takes no keys: whoever uses it
// decides when the stage changes.
export class Scene {
    private readonly o: SceneOptions;
    private readonly stroke = strokeOf(process.env);
    // Since when it has been floating.
    private beginning = Date.now();
    private clock: ReturnType<typeof setInterval> | undefined;
    private rhythm = 0;
    private phase: Phase = "explaining";
    private home: Zone | undefined;
    private prepared = false;
    // It talks from its home, or goes there to do so.
    private atHome = false;
    // It is already in it: the miniature is drawn by whoever has it, not by the scene.
    private stillOne = false;
    private place: NullPlace = "at-home";
    private from: Pose | undefined;
    private upTo: Pose | undefined;
    private travelStart = 0;
    private drawn = "";
    private partsKey = "";
    private lastPieces: Piece[] = [];
    private pieces: OverlayHandle[] = [];
    private mascot: Layer;
    private balloon: Layer;
    private closed = false;
    // The balloon's buttons as it was last drawn, and whether it is seen.
    private buttons: BalloonButton[] = [];
    private balloonVisible = false;

    constructor(options: SceneOptions) {
        this.o = options;
        // Outside null's silhouette and the borders, what is below is seen.
        makeTransparent(options.tui);
        this.mascot = openLayer(options.tui, true, undefined, this.o.visible);
        this.balloon = openLayer(options.tui, true, (event) => this.mouseInBalloon(event), this.o.visible);
        // The first frame is requested by whoever creates it, once it can give its stage.
        this.setRhythm(FRAME_IMAGE);
    }

    get opened() {
        return !this.closed;
    }

    get appearing() {
        return !this.prepared ? this.o.appearance === true : this.phase === "appearing";
    }

    get returning() {
        return this.phase === "returning" || this.phase === "vanishing";
    }

    // Where null floats, or where it is arriving; nothing if it is at home.
    get pose(): Pose | undefined {
        return this.atHome ? undefined : this.upTo;
    }

    // For the next frame: the screen was redrawn whole.
    invalidateCache() {
        this.drawn = "";
        this.partsKey = "";
    }

    // Opens its overlays again to be in front of those opened later, like a menu.
    inFront() {
        if (this.closed) {
            return;
        }
        const { tui } = this.o;
        for (const layer of [this.mascot, this.balloon]) {
            layer.handle.hide();
        }
        this.mascot = openLayer(tui, true, undefined, this.o.visible);
        this.balloon = openLayer(tui, true, (event) => this.mouseInBalloon(event), this.o.visible);
        const pieces = this.lastPieces;
        this.partsKey = "";
        this.setPieces(pieces);
        this.drawn = "";
        this.update();
    }

    update(now = Date.now()) {
        if (this.closed) {
            return;
        }
        const { tui } = this.o;
        const stage = this.o.stage();
        if (!stage) {
            return;
        }
        const screen = { rows: tui.terminal.rows, columnCount: tui.terminal.columns };
        // The first time it is drawn: if null is in its place, it comes out of it.
        if (!this.prepared) {
            this.prepared = true;
            this.home = this.o.home?.();
            if (this.o.appearance) {
                this.phase = "appearing";
                this.beginning = now;
            } else if (this.o.from) {
                this.from = this.upTo = this.o.from;
            } else if (this.home) {
                this.phase = "leaving";
                this.from = this.upTo = this.homePose(screen);
            }
        }
        // Silent, it stays where it was.
        if (!stage.quiet) {
            this.atHome = stage.atHome !== undefined && this.home !== undefined;
        }
        if (this.returning || this.phase === "appearing") {
            this.atHome = false;
        } else if (this.stillOne && !this.atHome) {
            this.phase = "leaving";
        }

        const topic = this.o.topic();
        const side = stage.beside ? freeSide(stage.beside, screen) : undefined;
        let buttons: BalloonButton[] = [];
        const draw = (textWidth?: number, tail?: Tail) =>
            drawBalloon(
                stage.text,
                stage.footer,
                tail ? screen.columnCount : (side?.columnCount ?? screen.columnCount) - PET_WIDTH - 1,
                (color, text) => topic.fg(color, text),
                textWidth,
                {
                    ...(stage.highlighted && { highlighted: true }),
                    ...(tail && { tail }),
                    buttons: (buttons = []),
                },
            );
        const measureIt = (lines: string[]) =>
            blockMeasure({ width: Math.max(0, ...lines.map(visibleWidth)), height: lines.length });
        let balloonLines = draw();
        let block = measureIt(balloonLines);
        // If it does not fit below its anchor, the balloon widens to take fewer rows.
        const anchorId = stage.under;
        if (anchorId && block.height > screen.rows - anchorId.row - anchorId.height) {
            balloonLines = draw(screen.columnCount);
            block = measureIt(balloonLines);
        }
        let balloonPoint: Point | undefined;
        if (this.atHome && stage.atHome) {
            ({ lines: balloonLines, dot: balloonPoint } = balloonAtHome(stage.atHome, screen, draw));
        }
        const target: Pose =
            this.phase === "returning" || this.atHome
                ? this.homePose(screen)
                : (stage.quiet || this.phase === "vanishing") && this.upTo
                  ? insideOf(this.upTo, screen)
                  : { ...locateStage(stage, block, screen), size: FULL_SIZE };
        if (!this.upTo || !this.from || this.phase === "appearing") {
            this.from = this.upTo = target;
        } else if (this.stillOne && this.atHome) {
            // Its place moved with the chat: it is already in it, it does not travel.
            this.from = this.upTo = target;
        } else if (!equals(target, this.upTo)) {
            this.from = onTheWay(this.from, this.upTo, now - this.travelStart);
            this.upTo = target;
            this.travelStart = now;
        }
        if (this.phase === "appearing" || this.phase === "vanishing") {
            const past = now - this.beginning;
            if (past < APPEARANCE_DURATION) {
                this.drawSpiral(this.upTo, this.phase === "appearing" ? past : APPEARANCE_DURATION - past, screen);
                return;
            }
            if (this.phase === "vanishing") {
                this.close();
                return;
            }
            this.phase = "explaining";
            this.beginning = now;
        }
        const travelling = now - this.travelStart < durationOf(this.from, this.upTo);
        const pose = onTheWay(this.from, this.upTo, now - this.travelStart);
        this.setRhythm(travelling ? TRAVEL_FRAME : FRAME_IMAGE);

        if (!travelling && this.phase === "returning") {
            // It is already in its place, where it is drawn again.
            this.close();
            return;
        }
        if (!travelling && this.phase === "leaving") {
            this.phase = "explaining";
            this.beginning = now;
        }
        this.stillOne = this.atHome && !travelling;
        this.say(
            this.stillOne
                ? "at-home"
                : this.atHome || this.phase === "returning"
                  ? "returning"
                  : this.phase === "leaving"
                    ? "leaving"
                    : "outside",
        );

        // It only floats once it is out: it leaves and returns to its place at rest.
        const lift = this.phase === "explaining" && !this.atHome ? floating(now - this.beginning) : 0;
        const { dot, lines } = drawPose(pose, lift, this.stroke);
        move(
            this.mascot,
            dot,
            lines.map((l) => paintWith(this.o.tui, topic, "logo", l)),
        );
        move(this.balloon, balloonPoint ?? balloonPosition(this.upTo), balloonLines);
        mark(this.mascot.lines);
        mark(balloonLines);
        this.buttons = buttons;
        // The balloon and the frame, only while null is explaining something.
        const explaining = this.phase === "explaining" && !travelling && !stage.quiet;
        this.setPieces(
            stage.zone && this.phase === "explaining" && !stage.noFrame && !stage.quiet
                ? frame(stage.zone, screen.rows, screen.columnCount)
                : [],
        );

        const settingKey = JSON.stringify([
            this.mascot.options,
            this.mascot.lines,
            this.balloon.options,
            balloonLines,
            explaining,
            this.stillOne,
        ]);
        this.balloonVisible = explaining;
        if (settingKey !== this.drawn) {
            this.drawn = settingKey;
            this.mascot.handle.setHidden(this.stillOne);
            this.balloon.handle.setHidden(!explaining);
            tui.requestRender();
        }
    }

    // null half formed, still without balloon or frame.
    private drawSpiral(pose: Pose, ms: number, screen: Screen) {
        const topic = this.o.topic();
        const light = sharpness(ms);
        const { dot, lines } = drawAppearance(pose, ms, this.stroke, screen);
        move(
            this.mascot,
            dot,
            lines.map((l) =>
                light < 0.8 ? topic.fg(light < 0.5 ? "dim" : "muted", l) : paintWith(this.o.tui, topic, "logo", l),
            ),
        );
        mark(this.mascot.lines);
        this.setRhythm(TRAVEL_FRAME);
        this.setPieces([]);
        this.say("outside");
        this.balloonVisible = false;
        this.balloon.handle.setHidden(true);
        this.mascot.handle.setHidden(false);
        this.drawn = "";
        this.o.tui.requestRender();
    }

    // Finishes: if null came out of its place, it returns to it first.
    goBack() {
        if (this.closed || this.returning) {
            return;
        }
        // If its place is no longer seen (the terminal shrank), there is nowhere to return to.
        // And if it is already in it, neither.
        if (this.stillOne || !this.home || (this.o.home && !this.o.home())) {
            if (this.o.appearance && this.upTo && !this.stillOne) {
                this.phase = "vanishing";
                this.beginning = Date.now();
                this.update();
            } else {
                this.close();
            }
            return;
        }
        this.phase = "returning";
        this.update();
    }

    // Removes everything at once.
    close() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        clearInterval(this.clock);
        for (const handle of [this.mascot.handle, this.balloon.handle, ...this.pieces]) {
            handle.hide();
        }
        this.say("at-home");
        this.o.onClose?.();
    }

    // Announces where null is, if it changed.
    private say(place: NullPlace) {
        if (place !== this.place) {
            this.place = place;
            this.o.announce?.(place);
        }
    }

    // A click on a footer button. It is handled on release (pi sends it as "click"); on press
    // it is only said to be ours, to receive the click.
    private mouseInBalloon(event: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (!this.balloonVisible || event.button !== "left") {
            return undefined;
        }
        const button = this.buttons.find(
            ({ row, col, width }) => event.y === row && event.x >= col && event.x < col + width,
        );
        if (!button || (event.type !== "press" && event.type !== "click")) {
            return undefined;
        }
        if (event.type === "click") {
            this.o.onPress?.(button.action);
        }
        return { handled: true };
    }

    private setPieces(newOnes: Piece[]) {
        const settingKey = JSON.stringify(newOnes);
        if (settingKey === this.partsKey) {
            return;
        }
        this.partsKey = settingKey;
        this.lastPieces = newOnes;
        for (const handle of this.pieces) {
            handle.hide();
        }
        const topic = this.o.topic();
        this.pieces = newOnes.map((piece) => {
            const layer = openLayer(this.o.tui, false, undefined, this.o.visible);
            const lines = piece.lines.map((l) => topic.fg("borderAccent", l));
            // The frame's lines go over the background of what they frame.
            mark(lines);
            move(layer, piece, lines);
            return layer.handle;
        });
    }

    // How often it is drawn: more often while it travels.
    private setRhythm(ms: number) {
        if (ms === this.rhythm) {
            return;
        }
        this.rhythm = ms;
        clearInterval(this.clock);
        this.clock = setInterval(() => this.update(), ms);
        this.clock.unref();
    }

    private homePose(screen: Screen) {
        return poseAt(this.o.home?.() ?? this.home!, screen);
    }
}

function limitTo(value: number, maximum: number) {
    return Math.max(0, Math.min(value, maximum));
}

// The balloon that comes out of null at its home. Where the tail goes depends on what it
// measures. If it does not fit, it widens to take fewer rows.
function balloonAtHome(
    zone: Zone,
    screen: Screen,
    draw: (textWidth: number | undefined, tail: Tail) => string[],
): { lines: string[]; dot: Point } {
    const withValue = (textWidth?: number) => {
        const width = Math.max(0, ...draw(textWidth, { side: "down", col: 1 }).map(visibleWidth));
        const spot = bubbleSpot(zone, screen, width);
        return { spot, lines: draw(textWidth, spot.tail) };
    };
    let { spot, lines } = withValue();
    if (lines.length > spot.maxHeight) {
        ({ spot, lines } = withValue(screen.columnCount));
    }
    const row = spot.tail.side === "down" ? zone.row - lines.length : zone.row + zone.height;
    return { lines, dot: { row: Math.max(0, row), col: spot.col } };
}

// The same pose, or as close as fits if the terminal shrank.
function insideOf(pose: Pose, screen: Screen): Pose {
    return {
        row: limitTo(pose.row, screen.rows - MASCOT_HEIGHT),
        col: limitTo(pose.col, screen.columnCount - PET_WIDTH),
        size: FULL_SIZE,
    };
}

// Where null's block and the balloon go.
export function locateStage(stage: Stage, block: Measure, screen: Screen): Point {
    const { zone, under, next, beside, place = "middle" } = stage;
    if (beside) {
        const side = freeSide(beside, screen);
        if (!side) {
            return locate(beside, false, block, screen);
        }
        // At the height of the panel's top, where one looks.
        const row = limitTo(beside.row, screen.rows - block.height);
        const col =
            side.side === "left"
                ? Math.max(0, beside.col - 1 - block.width)
                : beside.col + beside.width + 1;
        return { row, col };
    }
    if (next) {
        return locate(next, false, block, screen);
    }
    if (zone) {
        const next = locate(zone, false, block, screen);
        if (!under) {
            return next;
        }
        // Below the anchor, but centered with its own zone.
        const underneath = locate(under, false, block, screen, true);
        return { row: underneath.row, col: next.col };
    }
    if (place === "up") {
        // Below the top bar, on the right.
        return {
            row: limitTo(1, screen.rows - block.height),
            col: limitTo(screen.columnCount - block.width - 1, screen.columnCount - block.width),
        };
    }
    if (place === "down") {
        return {
            row: limitTo(screen.rows - block.height, screen.rows - block.height),
            col: limitTo(Math.floor((screen.columnCount - block.width) / 2), screen.columnCount - block.width),
        };
    }
    return locate(undefined, false, block, screen);
}

// The side of a zone where null fits with its balloon, and how many columns it has: the left if
// it fits, otherwise the right.
export function freeSide(
    zone: Zone,
    screen: Screen,
): { side: "left" | "right"; columnCount: number } | undefined {
    const left = zone.col - 1;
    const right = screen.columnCount - (zone.col + zone.width) - 1;
    if (left >= MIN_BESIDE) {
        return { side: "left", columnCount: left };
    }
    if (right >= MIN_BESIDE) {
        return { side: "right", columnCount: right };
    }
    return undefined;
}
