import { stripTerminalSequences } from "@earendil-works/pi-tui";
import type { EditorComponent, TuiMouseEvent } from "@earendil-works/pi-tui";
import { envolver } from "../../comun/envolver.ts";

// Columnas a cada lado: el borde y un espacio de aire.
export const LADO = 2;
// Con menos, los lados quitarían demasiado sitio al texto.
const ANCHO_MINIMO = 20;

type Pintar = (texto: string) => string;

const esRaya = (linea: string | undefined) =>
    linea !== undefined && stripTerminalSequences(linea).startsWith("─");

// Cierra por los lados lo que el editor de Pi dibuja entre dos rayas, en
// `ancho - 2 * LADO` columnas. Debajo de la segunda van las sugerencias, sin
// caja. Devuelve undefined si no tiene esa forma: es un editor de otra
// extensión, con su propio dibujo.
export function encajar(lineas: readonly string[], borde: Pintar): string[] | undefined {
    // Desde el final: en el texto también puede haber una línea con rayas, pero
    // en las sugerencias no.
    const fondo = lineas.findLastIndex(esRaya);
    if (fondo <= 0 || !esRaya(lineas[0])) {
        return undefined;
    }
    return lineas.map((linea, i) => {
        if (i === 0) {
            return borde("╭─") + linea + borde("─╮");
        }
        if (i === fondo) {
            return borde("╰─") + linea + borde("─╯");
        }
        return i < fondo ? `${borde("│")} ${linea} ${borde("│")}` : `  ${linea}  `;
    });
}

// Pone al editor bordes completos. Devuelve cómo quitárselos.
export function ponerCaja(editor: EditorComponent): () => void {
    let encajado = false;
    const quitarDibujo = envolver(editor, "render", (dibujar) => (ancho) => {
        const lineas =
            ancho < ANCHO_MINIMO
                ? undefined
                : encajar(dibujar(ancho - 2 * LADO), (texto) => editor.borderColor?.(texto) ?? texto);
        encajado = lineas !== undefined;
        return lineas ?? dibujar(ancho);
    });
    const quitarRaton = envolver(editor, "handleMouse", (atender) => (evento: TuiMouseEvent) =>
        atender(
            encajado
                ? { ...evento, x: Math.max(0, evento.x - LADO), width: evento.width - 2 * LADO }
                : evento,
        ),
    );
    return () => {
        quitarDibujo();
        quitarRaton();
    };
}
