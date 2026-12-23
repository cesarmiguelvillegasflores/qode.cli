// Por debajo de este ancho, los lados quitarían demasiado sitio al contenido.
const ANCHO_MINIMO = 12;

// Columnas que ocupa el marco a cada lado.
export function ladoDelMarco(ancho: number) {
    return ancho < ANCHO_MINIMO ? 0 : 1;
}

// Rodea las líneas con un borde redondeado. Cada una debe medir
// `ancho - 2 * ladoDelMarco(ancho)`. Siempre añade una fila arriba y otra
// abajo, vacías si no hay sitio para el borde.
export function enmarcar(
    lineas: readonly string[],
    ancho: number,
    borde: (texto: string) => string,
) {
    if (ladoDelMarco(ancho) === 0) {
        const vacia = " ".repeat(ancho);
        return [vacia, ...lineas, vacia];
    }
    const raya = "─".repeat(ancho - 2);
    const lado = borde("│");
    return [
        borde(`╭${raya}╮`),
        ...lineas.map((linea) => lado + linea + lado),
        borde(`╰${raya}╯`),
    ];
}
