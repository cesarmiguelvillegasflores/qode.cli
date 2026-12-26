import { MINI_WIDTH } from "../../shared/pet.ts";
import { OBJECT_WIDTH } from "./poses.ts";

// null en miniatura ocupa la izquierda de la zona de abajo: sus primeras filas
// junto al chat y la última junto al pie.
export const ROWS_BESIDE_CHAT = 3;
// Columna en la que empieza, y las que separan del borde izquierdo lo demás.
export const MINI_COL = 1;
const MARGIN = 2;
const INDENT = MINI_COL + MINI_WIDTH + MARGIN;
// Con menos columnas, el chat las necesita todas. Son las que quedan en una
// terminal de 110 con un panel de `lateral` y su barra.
const MIN_COLUMNS = 55;

// `objeto` son las columnas de más que ocupa lo que null lleva mientras el agente
// trabaja.
export function indentFor(width: number, obj = 0) {
    return width < MIN_COLUMNS ? 0 : INDENT + obj;
}

// El objeto se dibuja solo si al chat le queda el sitio de siempre.
export function objectFits(width: number) {
    return width >= MIN_COLUMNS + OBJECT_WIDTH;
}

// Corre las líneas a la derecha y pone en el hueco las filas de `dibujo`, ya
// pintadas, con la primera junto a la línea `desde`. Sin dibujo (null está fuera),
// el hueco se queda vacío.
export function withNull(
    lines: readonly string[],
    drawing: readonly string[],
    from: number,
    indentation: number,
): string[] {
    const before = " ".repeat(MINI_COL);
    const after = " ".repeat(MARGIN);
    return lines.map((line, i) => {
        const row = drawing[i - from];
        return (row === undefined ? " ".repeat(indentation) : before + row + after) + line;
    });
}
