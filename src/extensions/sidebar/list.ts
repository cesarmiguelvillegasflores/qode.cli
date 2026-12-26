import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";

// Una fila que se puede elegir con un clic o con el teclado.
export interface Option {
    id: string;
    line: Line;
}

export interface List {
    half: readonly Option[];
    // Siempre a la vista, debajo de las que se desplazan.
    down: readonly Option[];
    // Lo que dice cuando no hay nada que elegir.
    blank?: Line;
}

const all = ({ half, down }: List) => [...half, ...down];

export const rowsOf = (list: List) => all(list).length || 1;

/** La opción que hay a `pasos` de la elegida, sin salirse de la lista. */
export function move(list: List, chosen: string | undefined, steps: number): string | undefined {
    const options = all(list);
    const current = options.findIndex(({ id }) => id === chosen);
    const index = current < 0 ? 0 : current + steps;
    return options[Math.max(0, Math.min(index, options.length - 1))]?.id;
}

/** La elegida, o la primera si ya no está. */
export function isCurrent(list: List, chosen: string | undefined): string | undefined {
    const options = all(list);
    return (options.find(({ id }) => id === chosen) ?? options[0])?.id;
}

/**
 * Las opciones que caben en `alto` filas, con la elegida entre ellas y resaltada.
 */
export function drawList(list: List, height: number, chosen: string | undefined, theme: Theme) {
    const { half, down, blank } = list;
    if (blank !== undefined && all(list).length === 0) {
        return { lines: [blank].slice(0, Math.max(0, height)), ids: [] };
    }
    const spot = Math.max(0, height - down.length);
    const index = half.findIndex(({ id }) => id === chosen);
    // La elegida, en el centro mientras haya más por los dos lados.
    const from = Math.max(0, Math.min(index - Math.floor(spot / 2), half.length - spot));
    const visibleOnes = [...half.slice(from, from + spot), ...down].slice(0, Math.max(0, height));
    return {
        lines: visibleOnes.map(({ id, line }) =>
            id === chosen
                ? theme.bg("selectedBg", line + " ".repeat(Math.max(0, INNER - visibleWidth(line))))
                : line,
        ),
        ids: visibleOnes.map(({ id }) => id),
    };
}

/** Un texto a cada lado de la fila; el de la izquierda ya tiene que caber. */
export function onBothSides(left: Line, right: Line): Line {
    const gap = INNER - visibleWidth(left) - visibleWidth(right);
    return left + " ".repeat(Math.max(0, gap)) + right;
}
