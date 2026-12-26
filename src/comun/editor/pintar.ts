import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { celdasDe, mostrable } from "./celdas.ts";

export interface LineaPintada {
    theme: Theme;
    texto: string;
    // La misma ya coloreada, si lo está.
    coloreada: string | undefined;
    // De lo que no tiene color propio.
    color?: ThemeColor;
    // De lo que no está seleccionado.
    fondo?: Parameters<Theme["bg"]>[0] | undefined;
    // Lo seleccionado, en posiciones del texto; `hasta` no entra.
    elegido: { desde: number; hasta: number };
    cursor: number | undefined;
    // La primera columna que se ve, y cuántas.
    izquierda: number;
    ancho: number;
}

/** Lo que se ve de una línea, con sus colores, la selección y el cursor. */
export function pintarLinea(linea: LineaPintada) {
    const { theme, texto, coloreada, color = "text", fondo, elegido, cursor, izquierda, ancho } = linea;
    const estiloEn = leerEstilos(coloreada, mostrable(texto));

    const celdas = celdasDe(texto);
    const ultima = celdas.at(-1);
    // Una más para el cursor al final y para ver seleccionado el salto de línea.
    const x = ultima ? ultima.x + ultima.ancho : 0;
    celdas.push({ desde: texto.length, hasta: texto.length + 1, x, ancho: 1, texto: " " });

    let salida = "";
    let tramo = "";
    let actual = { estilo: "", elegido: false };
    const cerrar = () => {
        if (tramo !== "") {
            const pintado = actual.estilo === "" ? theme.fg(color, tramo) : `${actual.estilo}${tramo}\x1b[22;23;24;39m`;
            const debajo = actual.elegido ? "selectedBg" : fondo;
            salida += debajo ? theme.bg(debajo, pintado) : pintado;
            tramo = "";
        }
    };
    for (const celda of celdas) {
        const desde = celda.x - izquierda;
        if (desde + celda.ancho <= 0) {
            continue;
        }
        if (desde >= ancho) {
            break;
        }
        // Un carácter ancho cortado por un lado no se puede dibujar a medias.
        const visibles = Math.min(ancho, desde + celda.ancho) - Math.max(0, desde);
        const letra = visibles === celda.ancho ? celda.texto : " ".repeat(visibles);
        const estilo = estiloEn(celda.desde);
        const dentro = celda.desde >= elegido.desde && celda.desde < elegido.hasta;
        if (estilo !== actual.estilo || dentro !== actual.elegido) {
            cerrar();
            actual = { estilo, elegido: dentro };
        }
        if (celda.desde === cursor) {
            cerrar();
            salida += `${CURSOR_MARKER}\x1b[7m${letra}\x1b[27m`;
        } else {
            tramo += letra;
        }
    }
    cerrar();
    return salida;
}

// El estilo que tiene cada posición de una línea coloreada. Sin color si no es ese
// texto, por si el que colorea lo cambió.
function leerEstilos(coloreada: string | undefined, texto: string): (posicion: number) => string {
    if (coloreada === undefined) {
        return () => "";
    }
    const cambios: { desde: number; estilo: string }[] = [];
    let leido = "";
    const activos = new Map<string, string>();
    for (const [trozo, codigo] of coloreada.matchAll(/\x1b\[([\d;]*)m|[^\x1b]+/g)) {
        if (codigo === undefined) {
            leido += trozo;
            continue;
        }
        const primero = Number(codigo.split(";")[0]);
        if (primero === 0) {
            activos.clear();
        } else if (primero === 39 || primero === 22 || primero === 23 || primero === 24) {
            activos.delete(primero === 22 ? "1" : primero === 23 ? "3" : primero === 24 ? "4" : "color");
        } else {
            activos.set(primero < 10 ? String(primero === 2 ? 1 : primero) : "color", trozo);
        }
        cambios.push({ desde: leido.length, estilo: [...activos.values()].join("") });
    }
    if (leido !== texto) {
        return () => "";
    }
    return (posicion) => cambios.findLast(({ desde }) => desde <= posicion)?.estilo ?? "";
}
