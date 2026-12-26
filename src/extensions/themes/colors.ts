import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTES_FOLDER, SYSTEM, THEMES } from "./catalog.ts";

// Los temas de Pi no pintan el fondo general ni lo que se escribe en el editor:
// salen con los colores por defecto de la terminal. Con un tema de qode activo
// se le piden a la terminal el texto (OSC 10) y el fondo (OSC 11) del tema, y se
// le devuelven los suyos (OSC 110 y 111) al pasar a otro tema o al salir. Van
// siempre juntos: con uno solo, el texto podría no verse sobre el fondo.

export const RESTORE_COLORS = "\x1b]110\x1b\\\x1b]111\x1b\\";

export interface BaseColors {
    text: string;
    background: string;
}

export function colorSequence({ text, background }: BaseColors): string {
    return `\x1b]10;${text}\x1b\\\x1b]11;${background}\x1b\\`;
}

type Value = string | number;

interface ThemeJson {
    vars?: Record<string, Value>;
    colors?: { text?: Value };
    export?: { pageBg?: Value };
}

const HEX = /^#[0-9a-f]{6}$/i;

// Un color del tema, directo o como nombre de una variable.
function resolveIt(theme: ThemeJson, color: Value | undefined): string | undefined {
    let value = color;
    const seenItems = new Set<string>();
    while (typeof value === "string" && !HEX.test(value)) {
        if (seenItems.has(value)) {
            return undefined;
        }
        seenItems.add(value);
        value = theme.vars?.[value];
    }
    return typeof value === "string" ? value.toLowerCase() : undefined;
}

// El texto es `colors.text` y el fondo, `export.pageBg`.
export function themeColors(theme: ThemeJson): BaseColors | undefined {
    const text = resolveIt(theme, theme.colors?.text);
    const background = resolveIt(theme, theme.export?.pageBg);
    return text && background ? { text, background } : undefined;
}

export function readColors(): Map<string, BaseColors> {
    const colors = new Map<string, BaseColors>();
    for (const { name } of THEMES) {
        const path = join(PALETTES_FOLDER, `${name}.json`);
        const base = themeColors(JSON.parse(readFileSync(path, "utf8")));
        if (base) {
            colors.set(name, base);
        }
    }
    return colors;
}

// Con `system` o un par claro/oscuro guardados, Pi sigue los colores de la
// terminal: si qode los cambiara, la terminal avisaría del cambio y Pi
// volvería a aplicar el tema guardado encima de la vista previa de /settings.
// Solo es seguro con un tema fijo guardado, o mientras /theme está abierto,
// porque su vista previa deja de seguir a la terminal.
export function canChangeColors(
    setting: string | undefined,
    choosing: boolean,
): boolean {
    return choosing || (setting !== undefined && setting !== SYSTEM && !setting.includes("/"));
}

// Los colores que qode puso en la terminal, o undefined si son los de ella.
export type AppliedColors = BaseColors | undefined;

// La secuencia que lleva la terminal a los colores del tema activo, o undefined
// si ya los tiene. Un tema que no es de qode deja los de la terminal.
export function colorChange(
    placedItems: AppliedColors,
    activeTheme: string | undefined,
    colors: ReadonlyMap<string, BaseColors>,
): { sequence: string; placedItems: AppliedColors } | undefined {
    const desiredOnes = activeTheme ? colors.get(activeTheme) : undefined;
    if (desiredOnes?.text === placedItems?.text && desiredOnes?.background === placedItems?.background) {
        return undefined;
    }
    return {
        sequence: desiredOnes ? colorSequence(desiredOnes) : RESTORE_COLORS,
        placedItems: desiredOnes,
    };
}
