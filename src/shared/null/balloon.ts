import { visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { RULE_RIGHT, RULE_LEFT, frameRules } from "../frame.ts";
import type { Tail } from "../frame.ts";
import { escapeText } from "../text.ts";

type Color = "borderAccent" | "accent" | "text" | "muted" | "dim";
export type Paint = (color: Color, text: string) => string;

// Lo que mide el texto como mucho, para que el globo se lea de un vistazo.
export const TEXT_WIDTH = 40;

// La fila del globo donde va la colita que apunta a la mascota.
export const TAIL_ROW = 2;

// Columnas mínimas entre la ayuda y la cuenta.
export const GAP = 2;

// El pie del globo: la ayuda de teclas a la izquierda y la cuenta (p. ej. el
// número de paso) a la derecha. `ancho` es lo que mide como mínimo, para que
// el globo no cambie de tamaño entre pasos con pies distintos.
export interface Footer {
    // Trozos separados por « · », como «enter seguir · ← volver».
    help: string;
    counter: string;
    width?: number;
    // La acción de cada trozo de la ayuda, en orden, para quien deja pulsarlos
    // con el puntero (undefined: no es un botón). Sin acciones, nada se pulsa.
    actions?: readonly (string | undefined)[];
}

const SEPARATOR = " · ";

// Un trozo del pie en su línea: lo que dice, en qué columna empieza y, si es
// un botón, qué hace.
export interface Chunk {
    text: string;
    col: number;
    action?: string;
}

// Un botón del globo, en las coordenadas de sus líneas.
export interface BalloonButton {
    row: number;
    col: number;
    width: number;
    action: string;
}

// El pie en líneas de `ancho` columnas: los trozos de la ayuda seguidos y, si
// no caben, en varias líneas, sin partir un trozo salvo que no quepa solo (en
// un globo estrecho es cuando más falta hace); la cuenta a la derecha de la
// última si cabe, o debajo.
export function buildFooter({ help, counter, actions }: Footer, width: number): Chunk[][] {
    // Cada trozo, partido en palabras si no cabe solo en una línea.
    const pieces: { text: string; action?: string; continues: boolean }[] = [];
    (help === "" ? [] : help.split(SEPARATOR)).forEach((chunk, i) => {
        const action = actions?.[i];
        const parts = visibleWidth(chunk) <= width ? [chunk] : wrapTextWithAnsi(chunk, width);
        parts.forEach((text, j) =>
            pieces.push({ text, continues: j > 0, ...(action !== undefined && { action }) }),
        );
    });
    const lines: Chunk[][] = [];
    let line: Chunk[] = [];
    let used = 0;
    for (const { text, action, continues } of pieces) {
        const joining = line.length === 0 ? "" : continues ? " " : SEPARATOR;
        if (line.length > 0 && used + visibleWidth(joining) + visibleWidth(text) > width) {
            lines.push(line);
            line = [];
            used = 0;
        }
        if (line.length > 0) {
            const separation = continues ? " " : SEPARATOR;
            line.push({ text: separation, col: used });
            used += visibleWidth(separation);
        }
        line.push({ text, col: used, ...(action !== undefined && { action }) });
        used += visibleWidth(text);
    }
    if (counter !== "" && visibleWidth(counter) <= width) {
        const inLast = line.length === 0 || used + GAP + visibleWidth(counter) <= width;
        if (!inLast) {
            lines.push(line);
            line = [];
        }
        line.push({ text: counter, col: width - visibleWidth(counter) });
    }
    if (line.length > 0) {
        lines.push(line);
    }
    return lines;
}

// Una línea del pie con sus trozos en su columna, pintados con `pintar`.
function combine(chunks: Chunk[], paint: (chunk: Chunk) => string) {
    let text = "";
    let col = 0;
    for (const chunk of chunks) {
        text += " ".repeat(Math.max(0, chunk.col - col)) + paint(chunk);
        col = chunk.col + visibleWidth(chunk.text);
    }
    return { text, measure: col };
}

// Las líneas del pie, sin color.
export function footerLines(footer: Footer, width: number): string[] {
    return buildFooter(footer, width).map((chunks) => combine(chunks, ({ text }) => text).text);
}

// El globo de la mascota, con borde redondeado: el texto en un ancho de como
// mucho `anchoTexto` o el pie (o lo que dejen `columnas`), una línea en blanco y el
// pie. La primera columna es la colita (◀) hacia la mascota, a su izquierda,
// salvo que `colita` la ponga en el borde de arriba o en el de abajo.
// Ninguna línea supera `columnas`.
export function drawBalloon(
    text: string,
    footer: Footer,
    columnCount: number,
    paint: Paint,
    textWidth = TEXT_WIDTH,
    extras: {
        // null tiene el teclado: el borde y el pie resaltan.
        highlighted?: boolean;
        // Se llena con dónde quedan los botones del pie.
        buttons?: BalloonButton[];
        tail?: Tail;
    } = {},
): string[] {
    const { highlighted = false, buttons, tail } = extras;
    // En algunos idiomas el pie no cabe en `ANCHO_TEXTO`: el globo se ensancha.
    const footerWidth = Math.max(
        footer.width ?? 0,
        visibleWidth(footer.help) + GAP + visibleWidth(footer.counter),
    );
    // La colita, los dos bordes y un espacio a cada lado.
    const available = Math.min(Math.max(textWidth, footerWidth), columnCount - 5);
    if (available < 1) {
        return [];
    }
    const lines = wrapTextWithAnsi(escapeText(text).replace(/\s+/g, " "), available);
    const width = Math.min(available, Math.max(...lines.map(visibleWidth), footerWidth));
    const footerColor: Color = highlighted ? "accent" : "dim";
    // Los botones, más claros que el resto del pie, para que se vea que se pulsan.
    const buttonColor: Color = highlighted ? "accent" : "muted";

    const border = (text: string) => paint(highlighted ? "accent" : "borderAccent", text);
    const row = (content: string, measure: number) =>
        border(`${RULE_LEFT} `) + content + " ".repeat(Math.max(0, width - measure)) + border(` ${RULE_RIGHT}`);
    // Los bordes y un espacio a cada lado.
    const { up, down } = frameRules(width + 4, border, tail);
    const body = [
        up,
        ...lines.map((line) => row(paint("text", line), visibleWidth(line))),
        row("", 0),
        ...buildFooter(footer, width).map((chunks) => {
            const { text, measure } = combine(chunks, ({ text, action }) =>
                paint(action === undefined ? footerColor : buttonColor, text),
            );
            return row(text, measure);
        }),
        down,
    ];
    if (buttons) {
        // Tras el borde de arriba, el texto y la línea en blanco; cada línea
        // empieza con la colita (o su hueco) si va a la izquierda, la raya y
        // un espacio.
        const before = tail ? 2 : 3;
        const first = 1 + lines.length + 1;
        buildFooter(footer, width).forEach((chunks, i) => {
            for (const { text, col, action } of chunks) {
                if (action !== undefined) {
                    buttons.push({ row: first + i, col: before + col, width: visibleWidth(text), action });
                }
            }
        });
    }
    if (tail) {
        return body;
    }
    return body.map((line, i) => (i === TAIL_ROW ? border("◀") : " ") + line);
}
