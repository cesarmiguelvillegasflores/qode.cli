import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

export interface LineaDiff {
    tipo: "trozo" | "mas" | "menos" | "igual" | "aviso";
    // La del archivo nuevo o, en las borradas, la del anterior.
    numero?: number;
    texto: string;
}

export const COLORES: Record<LineaDiff["tipo"], ThemeColor> = {
    trozo: "accent",
    mas: "toolDiffAdded",
    menos: "toolDiffRemoved",
    igual: "toolDiffContext",
    aviso: "dim",
};

export const FONDOS: Partial<Record<LineaDiff["tipo"], Parameters<Theme["bg"]>[0]>> = {
    mas: "toolSuccessBg",
    menos: "toolErrorBg",
};

const segmentador = new Intl.Segmenter();

// Numera las líneas de un diff de git, que empieza en el primer trozo. Sin escapar.
export function leerLineas(diff: readonly string[]): LineaDiff[] {
    let antes = 0;
    let ahora = 0;
    return diff.map((linea): LineaDiff => {
        const trozo = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/s.exec(linea);
        if (trozo) {
            antes = Number(trozo[1]);
            ahora = Number(trozo[2]);
            // El nombre de la función, si git lo encontró.
            return { tipo: "trozo", texto: limpiar(trozo[3]!.trim()) };
        }
        const texto = limpiar(linea.slice(1));
        switch (linea[0]) {
            case "+":
                return { tipo: "mas", numero: ahora++, texto };
            case "-":
                return { tipo: "menos", numero: antes++, texto };
            case "\\":
                return { tipo: "aviso", texto };
            default:
                antes++;
                return { tipo: "igual", numero: ahora++, texto };
        }
    });
}

// El retorno de carro del final es de los archivos de Windows. Otro partiría la línea
// en dos al juntarlas.
function limpiar(texto: string) {
    return texto.replace(/\r$/, "").replace(/\r/g, "␍");
}

// Reparte un texto sin color en filas de `ancho` columnas, sin perder nada.
export function partir(texto: string, ancho: number): string[] {
    if (visibleWidth(texto) <= ancho) {
        return [texto];
    }
    const filas: string[] = [];
    let fila = "";
    let ocupado = 0;
    for (const { segment } of segmentador.segment(texto)) {
        const mide = visibleWidth(segment);
        if (ocupado + mide > ancho && fila !== "") {
            filas.push(fila);
            fila = "";
            ocupado = 0;
        }
        fila += segment;
        ocupado += mide;
    }
    return [...filas, fila];
}
