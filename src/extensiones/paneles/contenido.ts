import { stripVTControlCharacters } from "node:util";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";

export interface Fila {
    texto: string;
    // Línea del menú de Pi de la que sale, para llevarle el ratón.
    origen?: number;
    elegida?: true;
}

const SELECCION = /^( {0,3})[→›] /;

const textoVisible = (linea: string) =>
    stripVTControlCharacters(linea.replace(/\x1b_[^\x07]*\x07/g, "")).trimEnd();

// Adapta las líneas de un menú de Pi al panel: sin las rayas que lo separaban
// de la conversación ni líneas vacías de más, y con la fila elegida marcada en
// vez de con su flecha.
export function adaptar(lineas: readonly string[]): Fila[] {
    const visibles = lineas.map(textoVisible);
    const elegida = buscarElegida(visibles);
    const filas: Fila[] = [];
    let pendiente = false;
    visibles.forEach((visible, origen) => {
        if (/^─*$/.test(visible) && !lineas[origen]!.includes(CURSOR_MARKER)) {
            pendiente = filas.length > 0;
            return;
        }
        if (pendiente) {
            filas.push({ texto: "" });
            pendiente = false;
        }
        const texto = lineas[origen]!;
        filas.push(
            origen === elegida
                ? { texto: texto.replace(/[→›]/, " "), origen, elegida: true }
                : { texto, origen },
        );
    });
    return filas;
}

// La flecha con menos sangría y, si hay varias, la última: el texto que
// acompaña a una lista va delante de ella y podría empezar igual.
function buscarElegida(visibles: string[]) {
    let elegida: number | undefined;
    let sangria = Infinity;
    visibles.forEach((visible, indice) => {
        const encontrada = SELECCION.exec(visible)?.[1]?.length;
        if (encontrada !== undefined && encontrada <= sangria) {
            elegida = indice;
            sangria = encontrada;
        }
    });
    return elegida;
}

// Las filas que caben, alrededor de la elegida o del cursor. `antes` y
// `despues` son las que quedan fuera, contando la que ocupa cada aviso.
export function ventana(filas: Fila[], alto: number) {
    if (filas.length <= alto) {
        return { filas, antes: 0, despues: 0 };
    }
    const elegida = filas.findIndex((fila) => fila.elegida);
    const cursor = filas.findIndex(({ texto }) => texto.includes(CURSOR_MARKER));
    const centro = Math.max(0, elegida === -1 ? cursor : elegida);
    const inicio = Math.max(0, Math.min(centro - Math.floor(alto / 2), filas.length - alto));
    const fin = inicio + alto;
    // Con menos de tres filas un aviso taparía la elegida.
    const antes = inicio > 0 && alto >= 3 ? inicio + 1 : 0;
    const despues = fin < filas.length && alto >= 3 ? filas.length - fin + 1 : 0;
    return {
        filas: filas.slice(inicio + (antes ? 1 : 0), fin - (despues ? 1 : 0)),
        antes,
        despues,
    };
}
