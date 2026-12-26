import { ANCHO_MINI } from "../../shared/pet.ts";
import { ANCHO_OBJETO } from "./poses.ts";

// null en miniatura ocupa la izquierda de la zona de abajo: sus primeras filas
// junto al chat y la última junto al pie.
export const FILAS_JUNTO_AL_CHAT = 3;
// Columna en la que empieza, y las que separan del borde izquierdo lo demás.
export const COL_MINI = 1;
const MARGEN = 2;
const SANGRIA = COL_MINI + ANCHO_MINI + MARGEN;
// Con menos columnas, el chat las necesita todas. Son las que quedan en una
// terminal de 110 con un panel de `lateral` y su barra.
const COLUMNAS_MINIMAS = 55;

// `objeto` son las columnas de más que ocupa lo que null lleva mientras el agente
// trabaja.
export function sangriaPara(ancho: number, objeto = 0) {
    return ancho < COLUMNAS_MINIMAS ? 0 : SANGRIA + objeto;
}

// El objeto se dibuja solo si al chat le queda el sitio de siempre.
export function cabeObjeto(ancho: number) {
    return ancho >= COLUMNAS_MINIMAS + ANCHO_OBJETO;
}

// Corre las líneas a la derecha y pone en el hueco las filas de `dibujo`, ya
// pintadas, con la primera junto a la línea `desde`. Sin dibujo (null está fuera),
// el hueco se queda vacío.
export function conNull(
    lineas: readonly string[],
    dibujo: readonly string[],
    desde: number,
    sangria: number,
): string[] {
    const antes = " ".repeat(COL_MINI);
    const despues = " ".repeat(MARGEN);
    return lineas.map((linea, i) => {
        const fila = dibujo[i - desde];
        return (fila === undefined ? " ".repeat(sangria) : antes + fila + despues) + linea;
    });
}
