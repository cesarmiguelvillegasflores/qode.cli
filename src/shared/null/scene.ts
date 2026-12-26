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

// Columnas que necesita null con su globo para ponerse al lado de un panel:
// como mínimo (con un globo estrecho) y lo que conviene reservarle.
export const MIN_BESIDE = PET_WIDTH + 1 + 21;
export const RESERVED_BESIDE = PET_WIDTH + 1 + 33;

// Lo que null explica en un momento dado.
export interface Stage {
    text: string;
    footer: Footer;
    // Lo que se explica: null va junto a ella y la enmarca.
    zone?: Zone;
    // Se señala sin marco (el logo, que ya destaca solo).
    noFrame?: boolean;
    // null y el globo van debajo de esta otra zona, para no taparla, aunque
    // tengan que tapar lo de abajo; en horizontal, centrados con `zona`.
    under?: Zone;
    // null se pone junto a esta zona en vez de junto a `zona`, que sigue
    // enmarcada: por ejemplo, debajo de un menú abierto.
    next?: Zone;
    // null se pone al lado de esta zona (un panel abierto), a su izquierda o
    // a su derecha, con el globo estrecho si hace falta. Si no cabe, va
    // debajo o encima, como con `junto`.
    beside?: Zone;
    // null habla desde su casa, en miniatura, sin moverse: el globo sale hacia
    // arriba (o abajo) de esta zona, que es él con lo que el globo no debe
    // tapar, como el chat escrito a su lado.
    atHome?: Zone;
    // Sin zona, dónde se pone: en el centro (por defecto), arriba a la
    // derecha o abajo en el centro.
    place?: "middle" | "up" | "down";
    // El globo resalta: null tiene el teclado.
    highlighted?: boolean;
    // null se queda flotando donde está, sin globo ni marco: habla en otro
    // globo que sale de él (bocadillo.ts).
    quiet?: boolean;
}

export interface SceneOptions {
    tui: TUI;
    topic: () => Theme;
    // Lo que se muestra ahora. Se pide en cada fotograma; sin escenario
    // (por ejemplo, mientras se esperan las zonas) no se dibuja nada.
    stage: () => Stage | undefined;
    // Su sitio (junto al chat), si está en pantalla: null sale de él al empezar
    // y vuelve a él al terminar.
    home?: () => Zone | undefined;
    // null ya está fuera, donde lo dejó otra escena: sale de ahí y no de su
    // casa, a la que vuelve igual al terminar.
    from?: Pose;
    // null se forma en espiral donde va a hablar, en vez de salir de su casa. Si al
    // terminar no tiene adónde volver, se deshace igual.
    appearance?: boolean;
    // Si se ve; por defecto, siempre.
    visible?: () => boolean;
    // Dónde está null en cada momento, para que no se vea también en su sitio.
    announce?: (place: NullPlace) => void;
    // Al terminar, se cierre o vuelva a casa.
    onClose?: () => void;
    // Un clic en un botón del pie del globo (Pie.acciones). Pi solo manda el
    // puntero en pantalla completa, y lo manda al overlay que está encima
    // aunque no tenga el foco: el menú abierto sigue con el teclado.
    onPress?: (action: string) => void;
}

const equals = (a: Pose, b: Pose) => a.row === b.row && a.col === b.col && a.size === b.size;

// Si tiene casa, null sale de ella al empezar («saliendo»), explica y vuelve a
// ella al terminar («volviendo»). Si su casa es la miniatura, crece al salir y
// encoge al volver. Entre medias puede hablar desde ella (Escenario.enCasa).
type Phase = "appearing" | "leaving" | "explaining" | "returning" | "vanishing";

// null en escena: flota sobre la pantalla, viaja junto a lo que explica, lo
// enmarca y habla en un globo. Son overlays sin foco, así que no toma las
// teclas: quien la usa decide cuándo cambia el escenario.
export class Scene {
    private readonly o: SceneOptions;
    private readonly stroke = strokeOf(process.env);
    // Desde cuándo flota.
    private beginning = Date.now();
    private clock: ReturnType<typeof setInterval> | undefined;
    private rhythm = 0;
    private phase: Phase = "explaining";
    private home: Zone | undefined;
    private prepared = false;
    // Habla desde su casa, o va hacia ella para hacerlo.
    private atHome = false;
    // Ya está en ella: la miniatura la dibuja quien la tiene, no la escena.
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
    // Los botones del globo tal como se dibujó por última vez, y si se ve.
    private buttons: BalloonButton[] = [];
    private balloonVisible = false;

    constructor(options: SceneOptions) {
        this.o = options;
        // Fuera de la silueta de null y de los bordes se ve lo de debajo.
        makeTransparent(options.tui);
        this.mascot = openLayer(options.tui, true, undefined, this.o.visible);
        this.balloon = openLayer(options.tui, true, (event) => this.mouseInBalloon(event), this.o.visible);
        // El primer fotograma lo pide quien la crea, cuando ya puede dar su
        // escenario.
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

    // Dónde flota null, o adónde está llegando; nada si está en su casa.
    get pose(): Pose | undefined {
        return this.atHome ? undefined : this.upTo;
    }

    // Para el siguiente fotograma: la pantalla se volvió a dibujar entera.
    invalidateCache() {
        this.drawn = "";
        this.partsKey = "";
    }

    // Vuelve a abrir sus overlays para quedar delante de los que se abrieron
    // después, como un menú.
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
        // La primera vez que se dibuja: si null está en su sitio, sale
        // de él.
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
        // Callado sigue donde estaba.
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
        // Si no cabe debajo de su ancla, el globo se ensancha para ocupar
        // menos filas.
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
            // Su sitio se movió con el chat: ya está en él, no viaja.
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
            // Ya está en su sitio, donde se vuelve a dibujar.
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

        // Solo flota cuando ya está fuera: sale y vuelve a su sitio en reposo.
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
        // El globo y el marco, solo mientras null explica algo.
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

    // null a medio formar, aún sin globo ni marco.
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

    // Termina: si null salió de su sitio, antes vuelve a él.
    goBack() {
        if (this.closed || this.returning) {
            return;
        }
        // Si su sitio ya no se ve (la terminal encogió), no hay adónde volver.
        // Y si ya está en él, tampoco.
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

    // Quita todo en el acto.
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

    // Avisa de dónde está null, si cambió.
    private say(place: NullPlace) {
        if (place !== this.place) {
            this.place = place;
            this.o.announce?.(place);
        }
    }

    // Un clic en un botón del pie. Se atiende al soltar (Pi lo manda como
    // «click»); al pulsar solo se dice que es nuestro, para recibir el clic.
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
            // Las líneas del marco van sobre el fondo de lo que enmarcan.
            mark(lines);
            move(layer, piece, lines);
            return layer.handle;
        });
    }

    // Cada cuánto se dibuja: más a menudo mientras viaja.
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

// El globo que sale de null en su casa. Dónde va la colita depende de lo que
// mida. Si no cabe, se ensancha para ocupar menos filas.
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

// La misma pose, o lo más cerca que quepa si la terminal encogió.
function insideOf(pose: Pose, screen: Screen): Pose {
    return {
        row: limitTo(pose.row, screen.rows - MASCOT_HEIGHT),
        col: limitTo(pose.col, screen.columnCount - PET_WIDTH),
        size: FULL_SIZE,
    };
}

// Dónde va el bloque de null y el globo.
export function locateStage(stage: Stage, block: Measure, screen: Screen): Point {
    const { zone, under, next, beside, place = "middle" } = stage;
    if (beside) {
        const side = freeSide(beside, screen);
        if (!side) {
            return locate(beside, false, block, screen);
        }
        // A la altura de la parte de arriba del panel, donde se busca.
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
        // Debajo del ancla, pero centrado con su propia zona.
        const underneath = locate(under, false, block, screen, true);
        return { row: underneath.row, col: next.col };
    }
    if (place === "up") {
        // Bajo la barra superior, a la derecha.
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

// El lado de una zona donde cabe null con su globo, y cuántas columnas tiene:
// la izquierda si cabe, si no la derecha.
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
