import { ANCHO_MINI } from "../../comun/pet.ts";

// null en miniatura ocupa la izquierda de la zona de abajo: sus primeras filas
// junto al chat y la última junto al pie.
export const FILAS_JUNTO_AL_CHAT = 3;
// Columna en la que empieza, y las que separan del borde izquierdo lo demás.
export const COL_MINI = 1;
const SANGRIA = COL_MINI + ANCHO_MINI + 2;
// Con menos columnas, el chat las necesita todas. Son las que quedan en una
// terminal de 110 con un panel de `lateral` y su barra.
const COLUMNAS_MINIMAS = 55;

export function sangriaPara(ancho: number) {
    return ancho < COLUMNAS_MINIMAS ? 0 : SANGRIA;
}

// Corre las líneas a la derecha y pone en el hueco las filas de `dibujo`, con
// la primera junto a la línea `desde`. Sin dibujo (null está fuera), el hueco
// se queda vacío.
export function conNull(
    lineas: readonly string[],
    dibujo: readonly string[],
    desde: number,
    pintar: (texto: string) => string,
): string[] {
    const antes = " ".repeat(COL_MINI);
    const despues = " ".repeat(SANGRIA - COL_MINI - ANCHO_MINI);
    return lineas.map((linea, i) => {
        const fila = dibujo[i - desde];
        return (fila === undefined ? " ".repeat(SANGRIA) : antes + pintar(fila) + despues) + linea;
    });
}
