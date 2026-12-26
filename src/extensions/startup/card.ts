import { visibleWidth } from "@earendil-works/pi-tui";
import type { Role } from "../../shared/roles.ts";
import { trim } from "../../shared/text.ts";
import { LOGO } from "./logo.ts";
import { PET_WIDTH, PET } from "../../shared/pet.ts";
import type { Zone } from "../../shared/zones.ts";

export interface Shortcut {
    // Lo señala en las zonas: la acción que se ve cambia con el idioma.
    id: string;
    key: string;
    action: string;
}

// Una fila de la columna izquierda del resumen: la versión, la carpeta…
export interface Datum {
    label: string;
    value: string;
    // Por dónde se recorta el valor si no cabe: una ruta, por el principio.
    trimming?: "start" | "end";
    // Con el color de los datos, no el de los demás valores.
    highlighted?: boolean;
}

// Cómo se dibuja la mascota: «sin-mascota» deja su hueco (mientras viaja hasta
// el chat) y «solo-logo» centra «qode.cli» solo (cuando ya está allí).
export type CardStatus = "complete" | "no-mascot" | "logo-only";

// La línea que invita a empezar, con la tecla resaltada.
export interface Invitation {
    before: string;
    key: string;
    after: string;
}

export interface Data {
    version: string;
    // La columna izquierda del resumen; los atajos van en la derecha.
    info: Datum[];
    shortcuts: Shortcut[];
    mascot?: CardStatus;
    // Solo en la portada; después su sitio queda vacío, para que la tarjeta
    // no se mueva.
    invitation?: Invitation;
}

type Color = "accent" | "muted" | Exclude<Role, "cost">;
export type Paint = (color: Color, text: string) => string;

// La mascota a la izquierda del logo.
const SEPARATION = 4;
const ART = gather(PET, LOGO, SEPARATION);
// La misma disposición con el hueco de la mascota.
const ART_WITHOUT_MASCOT = gather(
    PET.map((line) => " ".repeat(visibleWidth(line))),
    LOGO,
    SEPARATION,
);

// La línea entre el dibujo y el resumen, la que hay antes de la invitación y la
// suya, y una línea de aire arriba y otra abajo: Pi deja una vacía sobre el
// editor. Las filas del resumen se suman.
const FIXED_LINES = 5;

// Espacios tras la etiqueta más larga, tras la tecla más larga y entre las
// dos columnas del resumen.
const AFTER_LABEL = 2;
const AFTER_KEY = 3;
const BETWEEN_COLUMNS = 6;

function widthOf(lines: string[]) {
    return Math.max(0, ...lines.map(visibleWidth));
}

// Pone un bloque al lado del otro, centrados en vertical entre sí.
function gather(left: string[], right: string[], separation: number) {
    const height = Math.max(left.length, right.length);
    const leftWidth = widthOf(left);
    const rightWidth = widthOf(right);
    const row = (block: string[], i: number) =>
        block[i - Math.floor((height - block.length) / 2)] ?? "";
    return Array.from({ length: height }, (_, i) => {
        const a = row(left, i);
        const b = row(right, i);
        return (
            a +
            " ".repeat(leftWidth - visibleWidth(a) + separation) +
            b +
            " ".repeat(rightWidth - visibleWidth(b))
        );
    });
}

function rowsOf(data: Data) {
    return Math.max(data.info.length, data.shortcuts.length);
}

// El resumen en dos columnas: a la izquierda cada dato con su etiqueta y a la
// derecha cada atajo con su tecla. Todas las filas miden lo mismo, para que al
// centrarlas queden alineadas, y nunca más que `ancho`: los valores se
// recortan, y si ni así cabe, se quitan los atajos. `zonas` da la fila y la
// columna de los datos y de cada atajo dentro del bloque.
function summary(data: Data, width: number, paint: Paint) {
    const labelWidth = widthOf(data.info.map(({ label }) => label)) + AFTER_LABEL;
    const keyWidth = widthOf(data.shortcuts.map(({ key }) => key)) + AFTER_KEY;
    const shortcutsWidth = widthOf(data.shortcuts.map(({ action }) => action)) + keyWidth;
    const withShortcuts =
        data.shortcuts.length > 0 && labelWidth + 1 + BETWEEN_COLUMNS + shortcutsWidth <= width;
    const right = withShortcuts ? BETWEEN_COLUMNS + shortcutsWidth : 0;

    const spot = Math.max(0, width - labelWidth - right);
    const values = data.info.map(({ value, trimming }) => trim(value, spot, trimming ?? "end"));
    // La tarjeta solo se dibuja con sitio para el dibujo, más ancho que las
    // etiquetas.
    const left = labelWidth + widthOf(values);

    const lines: string[] = [];
    const paintedOnes: string[] = [];
    // Los datos de la izquierda, juntos: la bienvenida los explica de una vez.
    const zones: Zone[] = [
        { id: "data", row: 0, col: 0, width: left, height: data.info.length },
    ];
    for (let i = 0; i < rowsOf(data); i++) {
        const datum = data.info[i];
        let line = "";
        let paintedOne = "";
        if (datum) {
            const gap = " ".repeat(labelWidth - visibleWidth(datum.label));
            line = datum.label + gap + values[i];
            paintedOne =
                paint("label", datum.label) +
                gap +
                paint(datum.highlighted ? "datum" : "value", values[i]!);
        }
        const filler = " ".repeat(left - visibleWidth(line));
        line += filler;
        paintedOne += filler;

        const shortcut = data.shortcuts[i];
        if (withShortcuts) {
            const separation = " ".repeat(BETWEEN_COLUMNS);
            const gap = shortcut ? " ".repeat(keyWidth - visibleWidth(shortcut.key)) : "";
            const text = shortcut ? shortcut.key + gap + shortcut.action : "";
            const rest = " ".repeat(shortcutsWidth - visibleWidth(text));
            if (shortcut) {
                zones.push({
                    id: `shortcut:${shortcut.id}`,
                    row: i,
                    col: left + BETWEEN_COLUMNS,
                    width: visibleWidth(text),
                    height: 1,
                });
            }
            line += separation + text + rest;
            paintedOne +=
                separation +
                (shortcut ? paint("accent", shortcut.key) + gap + paint("value", shortcut.action) : "") +
                rest;
        }
        lines.push(line);
        paintedOnes.push(paintedOne);
    }
    return { lines, paintedOnes, zones };
}

function centeredMargin(text: string, width: number) {
    return Math.floor((width - visibleWidth(text)) / 2);
}

function center(text: string, width: number) {
    const left = centeredMargin(text, width);
    const right = width - visibleWidth(text) - left;
    return " ".repeat(left) + text + " ".repeat(right);
}

// La invitación centrada; si no cabe, recortada y sin resaltar.
function invite({ before, key, after }: Invitation, width: number, paint: Paint) {
    const text = before + key + after;
    return visibleWidth(text) > width
        ? paint("muted", trim(text, width, "end"))
        : center(paint("muted", before) + paint("accent", key) + paint("muted", after), width);
}

// Centrado en horizontal y en vertical. Pi falla si una línea supera el ancho
// de la terminal. `alto` son las líneas libres entre la barra superior y el
// editor: el resultado no las supera y deja arriba la mitad de las que sobran.
// Las zonas (la mascota, el logo, el resumen, sus datos y cada atajo) tienen la fila dentro de esas
// líneas, y no dependen de si la mascota está o no: si cabe se decide siempre
// con la tarjeta completa.
function compose(data: Data, width: number, height: number, paint: Paint) {
    if (widthOf(ART) > width || ART.length + FIXED_LINES + rowsOf(data) > height) {
        const content = [
            center(
                paint("logo", trim(`qode.cli v${data.version}`, width, "end")),
                width,
            ),
            ...(data.invitation && height >= 4 ? ["", invite(data.invitation, width, paint)] : []),
        ];
        return { lines: withPadding(content, height), zones: [] };
    }

    const { lines, paintedOnes, zones: parts } = summary(data, width, paint);
    const status = data.mascot ?? "complete";
    // Todas las líneas de cada dibujo miden lo mismo: al centrarlas no se
    // desalinean. Los tres miden lo mismo de alto, así que el pie no se mueve.
    const art =
        status === "complete" ? ART : status === "no-mascot" ? ART_WITHOUT_MASCOT : LOGO;
    const content = [
        ...art.map((l) => center(paint("logo", l), width)),
        "",
        ...paintedOnes.map((paintedOne) => center(paintedOne, width)),
        "",
        data.invitation ? invite(data.invitation, width, paint) : "",
    ];
    const up = topPadding(content, height);
    const summaryLeft = centeredMargin(lines[0] ?? "", width);
    const summaryRow = up + ART.length + 1;
    const zones: Zone[] = [
        // Donde está la mascota en la tarjeta completa: de donde sale.
        {
            id: "mascot",
            row: up + Math.floor((ART.length - PET.length) / 2),
            col: centeredMargin(ART[0] ?? "", width),
            width: PET_WIDTH,
            height: PET.length,
        },
        // Donde queda «qode.cli» solo y centrado.
        {
            id: "logo",
            row: up + Math.floor((ART.length - LOGO.length) / 2),
            col: centeredMargin(LOGO[0] ?? "", width),
            width: widthOf(LOGO),
            height: LOGO.length,
        },
        // El resumen entero: la bienvenida pone la mascota debajo, sin taparlo.
        {
            id: "summary",
            row: summaryRow,
            col: summaryLeft,
            width: widthOf(lines),
            height: lines.length,
        },
        ...parts.map((zone) => ({
            ...zone,
            row: zone.row + summaryRow,
            col: zone.col + summaryLeft,
        })),
    ];
    return { lines: withPadding(content, height), zones };
}

function topPadding(content: string[], height: number) {
    return Math.max(0, Math.floor((height - content.length) / 2));
}

function withPadding(content: string[], height: number) {
    return [...Array<string>(topPadding(content, height)).fill(""), ...content];
}

export function drawCard(
    data: Data,
    width: number,
    height: number,
    paint: Paint,
) {
    return compose(data, width, height, paint).lines;
}

export function cardZones(data: Data, width: number, height: number) {
    return compose(data, width, height, (_color, text) => text).zones;
}
