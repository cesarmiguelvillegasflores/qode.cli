// Convierte un mapa de píxeles («#» lleno, cualquier otro carácter vacío) en
// líneas de texto con medios bloques: un píxel por columna y dos filas por
// línea. Una celda mide el doble de alto que de ancho, así que cada píxel
// queda cuadrado.

const lleno = (mapa: string[], x: number, y: number) => mapa[y]?.[x] === "#";

function anchoDe(mapa: string[]) {
    return Math.max(0, ...mapa.map((fila) => fila.length));
}

export function aMedios(mapa: string[]) {
    const ancho = anchoDe(mapa);
    const lineas: string[] = [];
    for (let y = 0; y < mapa.length; y += 2) {
        let linea = "";
        for (let x = 0; x < ancho; x++) {
            const arriba = lleno(mapa, x, y);
            const abajo = lleno(mapa, x, y + 1);
            linea += arriba && abajo ? "█" : arriba ? "▀" : abajo ? "▄" : " ";
        }
        lineas.push(linea);
    }
    return lineas;
}
